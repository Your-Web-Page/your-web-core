/** Email channel using the site's existing SMTP adapter. */
import { SOCIAL_EMAIL_SUPPRESSIONS_COLLECTION } from '../constants.js';
import type { SocialPublishResult, SocialRenderedContent } from '../types.js';
import { complianceText, htmlToPlainText, unsubscribeUrl } from '../email-template.js';
import { fetchBytes } from './http.js';
import {
  SocialProviderError,
  type SocialProviderContext,
} from './types.js';

/** Swap the preview recipient's unsubscribe link for one recipient's link. */
export function personalizeUnsubscribe(html: string, url: string): string {
  return html.replace(
    /(<a\b[^>]*data-social-unsubscribe="true"[^>]*href=")[^"]*(")/i,
    (_match, prefix: string, suffix: string) => `${prefix}${url}${suffix}`,
  );
}

/** Swap the preview recipient's unsubscribe URL in a plain-text part. */
export function personalizePlainText(text: string, url: string): string {
  return text.replace(/https?:\/\/[^\s<>"')]+\/api\/core\/social\/unsubscribe\?[^\s<>"')]+/gi, url);
}

/**
 * True when a stored text part is the author's own copy.
 *
 * Drafts saved before `plainTextCustom` existed carry the generated part when
 * the template had no text field. A stored part that differs from the generated
 * one is therefore custom, so those drafts keep the author's words instead of
 * silently losing them.
 */
export function isCustomPlainText(plainText: unknown, html: unknown): boolean {
  if (typeof plainText !== 'string' || !plainText.trim()) return false;
  return plainText.trim() !== htmlToPlainText(String(html ?? '')).trim();
}

/**
 * The plain-text part for one recipient.
 *
 * An auto-generated part is rebuilt from that recipient's personalized HTML, so
 * its unsubscribe link names them and not the preview recipient. A custom text
 * template has no footer of its own, so the consent and unsubscribe paragraph
 * is appended unless the template already carries an unsubscribe link.
 */
function plainTextFor(
  rendered: SocialRenderedContent,
  personalizedHtml: string,
  unsubscribe: string,
): string {
  const custom = rendered.plainTextCustom ?? isCustomPlainText(rendered.plainText, rendered.html);
  if (!custom) return htmlToPlainText(personalizedHtml);
  const text = personalizePlainText(String(rendered.plainText ?? ''), unsubscribe);
  if (/\/api\/core\/social\/unsubscribe\?/i.test(text)) return text;
  return `${text.trimEnd()}\n\n${complianceText({
    brand: rendered.complianceBrand?.trim() || rendered.fromName?.trim() || 'Website',
    postalAddress: rendered.postalAddress ?? '',
    consentBasis: rendered.consentBasis ?? '',
    unsubscribe,
  })}`;
}

/** Read the suppressed addresses among a recipient list. */
async function suppressedRecipients(
  context: SocialProviderContext,
  recipients: string[],
): Promise<Set<string>> {
  if (!recipients.length) return new Set();
  try {
    const result = await context.payload.find({
      collection: SOCIAL_EMAIL_SUPPRESSIONS_COLLECTION as any,
      where: { email: { in: recipients.map((email) => email.toLowerCase()) } },
      limit: 1000,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    });
    return new Set(
      (result.docs as Array<{ email?: string }>).map((doc) =>
        String(doc.email ?? '').toLowerCase(),
      ),
    );
  } catch {
    // A missing collection during startup must not silently send to someone
    // who asked to be removed; fail closed.
    throw new SocialProviderError('Could not check the email suppression list.', {
      retryable: true,
    });
  }
}

/** Build the attachments for a post. */
async function emailAttachments(context: SocialProviderContext) {
  if (!context.rendered.includeImages || !context.images.length) return [];
  const image = context.images[0];
  try {
    const { bytes, contentType } = await fetchBytes(image.providerUrl || image.url);
    return [
      {
        filename: image.alt?.trim()
          ? `${image.alt.replace(/[^\w.-]+/g, '-').slice(0, 60)}.jpg`
          : 'social-image.jpg',
        content: Buffer.from(bytes),
        contentType: contentType || 'image/jpeg',
      },
    ];
  } catch {
    return [];
  }
}

/** Publish a marketing email through the site's SMTP adapter. */
export async function publishEmail(
  context: SocialProviderContext,
): Promise<SocialPublishResult> {
  const rendered = context.rendered;
  const html = String(rendered.html ?? '');
  const recipients = (rendered.recipients ?? []).filter(Boolean);
  if (!html) throw new SocialProviderError('Email needs HTML content.');
  if (!recipients.length) throw new SocialProviderError('Email needs at least one recipient.');
  if (!rendered.subject?.trim()) throw new SocialProviderError('Email needs a subject.');
  if (!rendered.fromAddress?.trim()) {
    throw new SocialProviderError('Email needs a from address. Set it in the Email tab or Settings.');
  }
  // Re-check at send time: a row drafted before the setting was removed must
  // not send without CASL sender identification or a recorded consent basis.
  if (!rendered.postalAddress?.trim()) {
    throw new SocialProviderError(
      'Set the mailing address for marketing email in Settings (CASL).',
      { retryable: false },
    );
  }
  if (!rendered.consentBasis?.trim()) {
    throw new SocialProviderError(
      'Choose the consent basis for this marketing email (CASL).',
      { retryable: false },
    );
  }

  const cc = rendered.cc?.filter(Boolean) ?? [];
  const bcc = rendered.bcc?.filter(Boolean) ?? [];
  // Everyone who receives a copy must be checked, not only the To list.
  const suppressed = await suppressedRecipients(context, [...recipients, ...cc, ...bcc]);
  const allowed = recipients.filter((email) => !suppressed.has(email.toLowerCase()));
  const allowedCc = cc.filter((email) => !suppressed.has(email.toLowerCase()));
  const allowedBcc = bcc.filter((email) => !suppressed.has(email.toLowerCase()));
  if (!allowed.length) {
    throw new SocialProviderError('Every recipient has unsubscribed.', { retryable: false });
  }
  // A retry after a partial SMTP failure must not resend to addresses this
  // post already delivered to.
  const alreadySent = new Set((context.sentRecipients ?? []).map((email) => email.toLowerCase()));
  const pending = allowed.filter((email) => !alreadySent.has(email.toLowerCase()));
  if (!pending.length) {
    return {
      remoteId: `email-${Date.now()}`,
      response: {
        recipients: 0,
        alreadySent: alreadySent.size,
        suppressed: suppressed.size,
        attachments: 0,
      },
    };
  }

  const attachments = await emailAttachments(context);
  const fromName = rendered.fromName?.trim() || 'Website';
  const from = `${fromName} <${rendered.fromAddress.trim()}>`;
  const sent: string[] = [];

  for (const recipient of pending) {
    const unsubscribe = unsubscribeUrl(context.origin, recipient);
    const personalized = personalizeUnsubscribe(html, unsubscribe);
    const text = plainTextFor(rendered, personalized, unsubscribe);
    // Every primary recipient gets a private To: line. CC/BCC are copies of
    // the message as a whole, so they go on the first message only, and not at
    // all on a retry where an earlier message already carried them.
    const sendCopies = alreadySent.size === 0 && sent.length === 0;
    try {
      await context.payload.sendEmail({
        to: recipient,
        ...(sendCopies && allowedCc.length ? { cc: allowedCc.join(', ') } : {}),
        ...(sendCopies && allowedBcc.length ? { bcc: allowedBcc.join(', ') } : {}),
        from,
        replyTo: rendered.replyTo || undefined,
        subject: rendered.subject,
        html: personalized,
        text: text || undefined,
        headers: {
          'List-Unsubscribe': `<${unsubscribe}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
        ...(attachments.length ? { attachments } : {}),
      });
      sent.push(recipient);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'unknown error';
      // A dropped connection or timeout may have been accepted after the
      // server read the message, so it is an unknown outcome, not a clean
      // failure: the row goes to needs-check instead of retrying blindly.
      const unknownOutcome = /timeout|timed out|ETIMEDOUT|ECONNRESET|socket hang up|ESOCKET/i.test(
        detail,
      );
      throw new SocialProviderError(`SMTP rejected the email: ${detail}`, {
        retryable: true,
        unknownOutcome,
        delivered: sent,
      });
    }
  }

  return {
    remoteId: `email-${Date.now()}`,
    response: {
      recipients: sent.length,
      alreadySent: alreadySent.size,
      suppressed: suppressed.size,
      attachments: attachments.length,
    },
  };
}
