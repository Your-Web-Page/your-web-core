/** Email-specific helpers shared by the preview, the job and the email adapter. */
import type { SocialEmailSettings, SocialSiteConfig } from './types.js';
import { escapeHtml } from '../posts/html.js';
import { unsubscribeToken } from './crypto.js';

/** One parsed address field. */
export function parseRecipients(value: unknown): string[] {
  const raw = Array.isArray(value)
    ? value.map((entry) => (typeof entry === 'string' ? entry : '')).join(',')
    : typeof value === 'string'
      ? value
      : '';
  return [
    ...new Set(
      raw
        .split(/[,;\n]+/)
        .map((entry) => entry.trim())
        .filter(Boolean),
    ),
  ];
}

/** A practical email address check for recipient fields. */
export function isValidEmail(value: string): boolean {
  return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(value.trim());
}

/** Convert a full email HTML document to a readable plain-text fallback. */
export function htmlToPlainText(html: string): string {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h[1-6]|li)>/gi, '\n')
    .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** A signed unsubscribe URL for one recipient. */
export function unsubscribeUrl(origin: string, email: string): string {
  const token = unsubscribeToken(email);
  const params = new URLSearchParams({ e: email, t: token });
  return `${origin.replace(/\/+$/, '')}/api/core/social/unsubscribe?${params.toString()}`;
}

/** The consent sentence shared by the HTML row and the text paragraph. */
function consentSentence(args: {
  brand: string;
  postalAddress: string;
  consentBasis: string;
}): string {
  const brand = args.brand.trim() || 'This business';
  const address = args.postalAddress.trim();
  const basis = args.consentBasis.trim() || 'your request';
  return `You are receiving this from ${brand} because of ${basis}.${address ? ` ${address}` : ''}`;
}

/** The opening of the unsubscribe sentence, shared by both parts. */
const COMMERCIAL_PREFIX = 'This is a commercial message.';

/** The compliance row appended to every marketing email. */
export function complianceFooter(args: {
  brand: string;
  postalAddress: string;
  consentBasis: string;
  origin: string;
  recipient: string;
}): string {
  const consent = escapeHtml(consentSentence(args));
  const unsubscribe = unsubscribeUrl(args.origin, args.recipient);
  return `<tr data-social-compliance-footer="true"><td style="padding:18px 24px 26px;border-top:1px solid rgba(0,0,0,0.12);font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.7;color:#6b5b62;text-align:center;">
    <p style="margin:0 0 5px;">${consent}</p>
    <p style="margin:0;">${COMMERCIAL_PREFIX} <a data-social-unsubscribe="true" href="${unsubscribe}" style="color:inherit;text-decoration:underline;">Unsubscribe</a> from future emails.</p>
  </td></tr>`;
}

/** True when a template already contains its own document wrapper. */
export function isFullHtml(value: string): boolean {
  return /<!doctype|<html[\s>]/i.test(value);
}

/** The same compliance wording as plain text, for the text part of an email. */
export function complianceText(args: {
  brand: string;
  postalAddress: string;
  consentBasis: string;
  unsubscribe: string;
}): string {
  return [
    consentSentence(args),
    `${COMMERCIAL_PREFIX} Unsubscribe from future emails: ${args.unsubscribe}`,
  ].join('\n');
}

/** Append the compliance footer inside the email body, once. */
export function withComplianceFooter(args: {
  html: string;
  brand: string;
  postalAddress: string;
  consentBasis: string;
  origin: string;
  recipient: string;
  /**
   * The body the document was wrapped around. The row goes in the table that
   * holds it, which keeps it inside the message card instead of in the outer
   * layout table.
   */
  anchor?: string;
}): string {
  if (args.html.includes('data-social-compliance-footer="true"')) return args.html;
  const footer = complianceFooter(args);
  if (isFullHtml(args.html)) {
    const anchorAt = args.anchor ? args.html.lastIndexOf(args.anchor) : -1;
    if (anchorAt !== -1 && args.anchor) {
      const anchorTableEnd = args.html.indexOf('</table>', anchorAt + args.anchor.length);
      if (anchorTableEnd !== -1) {
        return `${args.html.slice(0, anchorTableEnd)}${footer}${args.html.slice(anchorTableEnd)}`;
      }
    }
    // A `<tr>` belongs inside the message table, before `</table>`. Placing it
    // directly before `</body>` puts the row after the table closes, where
    // clients may drop the legally required consent and unsubscribe text.
    const tableEnd = lastClosingTag(args.html, 'table');
    if (tableEnd !== -1) {
      return `${args.html.slice(0, tableEnd)}${footer}${args.html.slice(tableEnd)}`;
    }
    // A document with no table of its own still needs the row inside one:
    // clients drop a bare `<tr>` that sits directly in `<body>`.
    const wrapped = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tbody>${footer}</tbody></table>`;
    if (/<\/body>/i.test(args.html)) {
      return args.html.replace(/<\/body>/i, `${wrapped}</body>`);
    }
    return `${args.html}${wrapped}`;
  }
  return `${args.html}${footer}`;
}

/** Index of the last closing tag for `name`, case-insensitively, or -1. */
function lastClosingTag(html: string, name: string): number {
  return html.toLowerCase().lastIndexOf(`</${name}>`);
}

/** The plain core shell used when a site does not provide a branded wrapper. */
export function coreEmailDocument(args: {
  title: string;
  preheader: string;
  body: string;
}): string {
  const title = escapeHtml(args.title);
  const preheader = escapeHtml(args.preheader);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="margin:0;padding:0;background:#f4f4f4;color:#222;font-family:Arial,Helvetica,sans-serif;">
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>` : ''}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background:#f4f4f4;"><tr><td align="center" style="padding:24px 12px 40px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:640px;background:#fff;border:1px solid #e4e4e4;border-radius:6px;overflow:hidden;">${args.body}</table>
  </td></tr></table></body></html>`;
}

/** Wrap a body in the site's branded shell, or the plain core shell. */
export function wrapEmailDocument(args: {
  title: string;
  preheader: string;
  body: string;
  groupLabel: string;
  url: string;
  imageUrl?: string;
  site?: SocialSiteConfig;
}): string {
  const siteDocument = args.site?.email?.document;
  if (siteDocument) {
    try {
      return siteDocument({
        title: args.title,
        preheader: args.preheader,
        body: args.body,
        groupLabel: args.groupLabel,
        url: args.url,
        imageUrl: args.imageUrl,
      });
    } catch {
      // A site wrapper that throws must not prevent the preview or the email.
    }
  }
  return coreEmailDocument(args);
}

/** Fill sender identity from the site defaults and the saved social settings. */
export function emailIdentity(
  site: SocialSiteConfig | undefined,
  saved: SocialEmailSettings,
): SocialEmailSettings {
  return {
    brand: saved.brand || site?.email?.brand || '',
    fromName:
      saved.fromName ||
      site?.email?.fromName ||
      site?.email?.brand ||
      'Website',
    fromAddress: saved.fromAddress || site?.email?.fromAddress || '',
    replyTo: saved.replyTo || site?.email?.replyTo || '',
    recipients: saved.recipients.length
      ? saved.recipients
      : (site?.email?.recipients ?? []),
    postalAddress: saved.postalAddress || site?.email?.postalAddress || '',
  };
}
