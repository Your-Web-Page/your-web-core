/**
 * Newsletter subscriber state and confirmation email.
 *
 * Delivery is deliberately separate from storage: the subscribe route can
 * record consent first, then send the confirmation. A mail failure does not
 * lose the pending record, and a repeated request can resend the same link.
 */
import type { Payload } from 'payload';
import { NEWSLETTER_SUBSCRIBERS_SLUG } from '../../payload/collections/NewsletterSubscribers.js';
import {
  createConfirmationToken,
  createUnsubscribeToken,
  normalizeEmail,
} from './tokens.js';

/** Stored lifecycle states. */
export type NewsletterStatus = 'pending' | 'subscribed' | 'unsubscribed';

/** Raw subscriber shape used by the helpers. */
export interface NewsletterSubscriber {
  id: string | number;
  email: string;
  name?: string | null;
  status: NewsletterStatus;
  source?: string | null;
  consentAt?: string | null;
  confirmedAt?: string | null;
  unsubscribedAt?: string | null;
}

/**
 * The action for an address. A previously unsubscribed address must explicitly
 * opt in again, so it restarts at pending rather than silently becoming active.
 */
export function signupAction(
  status: NewsletterStatus | null | undefined,
): 'pending' | 'subscribed' {
  return status === 'subscribed' ? 'subscribed' : 'pending';
}

/** Find one subscriber by normalized address. */
export async function findSubscriber(
  payload: Payload,
  email: string,
): Promise<NewsletterSubscriber | null> {
  const result = await payload.find({
    collection: NEWSLETTER_SUBSCRIBERS_SLUG as any,
    where: { email: { equals: normalizeEmail(email) } },
    limit: 1,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  return (result.docs[0] as NewsletterSubscriber | undefined) ?? null;
}

/** Store a pending signup, or refresh one that is already pending/unsubscribed. */
export async function recordSignup(
  payload: Payload,
  args: { email: string; name?: string; source?: string },
): Promise<{ action: 'pending' | 'subscribed'; subscriber: NewsletterSubscriber }> {
  const email = normalizeEmail(args.email);
  const existing = await findSubscriber(payload, email);
  const action = signupAction(existing?.status);
  if (action === 'subscribed' && existing) return { action, subscriber: existing };

  const now = new Date().toISOString();
  const safeName = typeof args.name === 'string' ? args.name.trim().slice(0, 120) : '';
  const source = (args.source || 'website').trim().slice(0, 120) || 'website';

  if (existing) {
    const updated = await payload.update({
      collection: NEWSLETTER_SUBSCRIBERS_SLUG as any,
      id: existing.id,
      data: {
        status: 'pending',
        ...(safeName ? { name: safeName } : {}),
        source,
        consentAt: now,
        confirmedAt: null,
        unsubscribedAt: null,
      },
      depth: 0,
      overrideAccess: true,
    });
    return { action: 'pending', subscriber: updated as NewsletterSubscriber };
  }

  try {
    const created = await payload.create({
      collection: NEWSLETTER_SUBSCRIBERS_SLUG as any,
      data: {
        email,
        ...(safeName ? { name: safeName } : {}),
        status: 'pending',
        source,
        consentAt: now,
      },
      depth: 0,
      overrideAccess: true,
    });
    return { action: 'pending', subscriber: created as NewsletterSubscriber };
  } catch (error) {
    // A simultaneous request can win the unique-index race. Return the row it
    // created instead of turning a legitimate signup into a server error.
    const raced = await findSubscriber(payload, email);
    if (raced) return { action: signupAction(raced.status), subscriber: raced };
    throw error;
  }
}

/** Mark an address confirmed. Idempotent. */
export async function confirmSubscriber(
  payload: Payload,
  email: string,
): Promise<NewsletterSubscriber | null> {
  const existing = await findSubscriber(payload, email);
  if (!existing) return null;
  if (existing.status === 'subscribed') return existing;
  const updated = await payload.update({
    collection: NEWSLETTER_SUBSCRIBERS_SLUG as any,
    id: existing.id,
    data: {
      status: 'subscribed',
      confirmedAt: new Date().toISOString(),
      consentAt: existing.consentAt || new Date().toISOString(),
      unsubscribedAt: null,
    },
    depth: 0,
    overrideAccess: true,
  });
  return updated as NewsletterSubscriber;
}

/** Mark an address unsubscribed. Missing rows still make the link idempotent. */
export async function unsubscribeSubscriber(
  payload: Payload,
  email: string,
): Promise<boolean> {
  const existing = await findSubscriber(payload, email);
  if (!existing) return true;
  await payload.update({
    collection: NEWSLETTER_SUBSCRIBERS_SLUG as any,
    id: existing.id,
    data: { status: 'unsubscribed', unsubscribedAt: new Date().toISOString() },
    depth: 0,
    overrideAccess: true,
  });
  return true;
}

/** Escape one value for HTML text and attributes. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Absolute links used by email and the confirmation page. */
export function newsletterLinks(origin: string, email: string): {
  confirm: string;
  unsubscribe: string;
} {
  const base = origin.replace(/\/+$/, '');
  return {
    confirm: `${base}/api/core/newsletter/confirm?token=${encodeURIComponent(createConfirmationToken(email))}`,
    unsubscribe: `${base}/api/core/newsletter/unsubscribe?token=${encodeURIComponent(createUnsubscribeToken(email))}`,
  };
}

/** The branded confirmation email body. */
export function confirmationEmail(args: {
  brand: string;
  email: string;
  confirmUrl: string;
  unsubscribeUrl: string;
}): { subject: string; html: string; text: string } {
  const brand = args.brand.trim() || 'Our newsletter';
  const subject = `Confirm your subscription to ${brand}`;
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;padding:24px;background:#f7f2ec;color:#241a16;font-family:Georgia,serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#fffdf9;border:1px solid #e6d9cd;">
    <tr><td style="padding:32px 30px 12px;">
      <p style="margin:0 0 10px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#8a5a44;">${escapeHtml(brand)}</p>
      <h1 style="margin:0 0 14px;font-size:28px;line-height:1.2;">One more step</h1>
      <p style="margin:0 0 12px;font-size:16px;line-height:1.6;">You asked to hear from ${escapeHtml(brand)}. Confirm your email address to join the list.</p>
      <p style="margin:24px 0;"><a href="${escapeHtml(args.confirmUrl)}" style="display:inline-block;padding:12px 20px;background:#7c2d3a;color:#fff;text-decoration:none;border-radius:4px;">Confirm subscription</a></p>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#5f5049;">If you did not ask for this, ignore this email. Nothing is added until you confirm.</p>
      <p style="margin:0;font-size:12px;line-height:1.6;color:#7b6c63;">The link expires in seven days. <a href="${escapeHtml(args.unsubscribeUrl)}" style="color:#7c2d3a;">Unsubscribe</a> at any time.</p>
    </td></tr>
    <tr><td style="padding:0 30px 28px;font-size:11px;line-height:1.5;color:#8b7c72;">Sent to ${escapeHtml(args.email)}.</td></tr>
  </table>
</body></html>`;
  const text = `One more step\n\nYou asked to hear from ${brand}. Confirm your email address to join the list:\n${args.confirmUrl}\n\nIf you did not ask for this, ignore this email. Nothing is added until you confirm. The link expires in seven days.\n\nUnsubscribe: ${args.unsubscribeUrl}\n\nSent to ${args.email}.`;
  return { subject, html, text };
}

/** Send the confirmation email through the site's configured email adapter. */
export async function sendConfirmationEmail(
  payload: Payload,
  args: { email: string; brand: string; origin: string },
): Promise<void> {
  const links = newsletterLinks(args.origin, args.email);
  const message = confirmationEmail({
    brand: args.brand,
    email: args.email,
    confirmUrl: links.confirm,
    unsubscribeUrl: links.unsubscribe,
  });
  await payload.sendEmail({
    to: args.email,
    subject: message.subject,
    html: message.html,
    text: message.text,
    headers: {
      'List-Unsubscribe': `<${links.unsubscribe}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
}

/** Basic per-key request limit; enough to stop a single client hammering the form. */
const attempts = new Map<string, { count: number; resetAt: number }>();

/** Whether this key may make another subscribe request. */
export function allowNewsletterAttempt(key: string, now = Date.now()): boolean {
  const current = attempts.get(key);
  if (!current || current.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (current.count >= 5) return false;
  current.count += 1;
  return true;
}

/** Test helper: clear the in-memory limiter. */
export function resetNewsletterRateLimit(): void {
  attempts.clear();
}

/** Escape a CSV cell and neutralise spreadsheet formulas. */
export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** A complete subscriber export. */
export function subscribersCsv(
  rows: Array<{
    email?: unknown;
    name?: unknown;
    source?: unknown;
    confirmedAt?: unknown;
  }>,
): string {
  const lines = [['email', 'name', 'source', 'confirmedAt'].map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(
      [row.email, row.name, row.source, row.confirmedAt].map(csvCell).join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}