/**
 * Signed newsletter links.
 *
 * Newsletter consent must not depend on the social publishing key: every site
 * has PAYLOAD_SECRET, while SOCIAL_TOKEN_KEY is only needed by sites that
 * connect social providers. These tokens therefore derive their own HMAC key
 * from the Payload secret.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const CONFIRMATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

/** Trim and lowercase an address for storage and comparison. */
export function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/** A deliberately practical address check; the real mailbox is verified by email. */
export function isNewsletterEmail(value: unknown): boolean {
  const email = normalizeEmail(value);
  return (
    email.length <= 254 &&
    /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)
  );
}

/** The secret used only for newsletter link signatures. */
function newsletterKey(): string {
  const secret = process.env.PAYLOAD_SECRET?.trim();
  if (!secret) {
    throw new Error('Newsletter links need PAYLOAD_SECRET to sign confirmation and unsubscribe links.');
  }
  return createHmac('sha256', secret).update('newsletter-links:v1').digest('base64url');
}

/** One HMAC over a purpose and address. */
function sign(purpose: 'confirm' | 'unsubscribe', email: string, issuedAt = ''): string {
  return createHmac('sha256', newsletterKey())
    .update(`${purpose}:${normalizeEmail(email)}:${issuedAt}`)
    .digest('base64url');
}

/** Constant-time comparison of two signatures. */
function sameSignature(expected: string, received: string): boolean {
  try {
    const a = Buffer.from(expected);
    const b = Buffer.from(received);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** A signed, seven-day confirmation token. */
export function createConfirmationToken(email: string, now = Date.now()): string {
  const address = normalizeEmail(email);
  const issuedAt = String(now);
  return ['c1', Buffer.from(address, 'utf8').toString('base64url'), issuedAt, sign('confirm', address, issuedAt)].join('.');
}

/** Verify a confirmation token and return its normalized address. */
export function verifyConfirmationToken(
  token: unknown,
  now = Date.now(),
): { email: string } | null {
  if (typeof token !== 'string') return null;
  const [version, encoded, issuedAtValue, signature, ...rest] = token.split('.');
  if (version !== 'c1' || !encoded || !issuedAtValue || !signature || rest.length) return null;

  const issuedAt = Number(issuedAtValue);
  if (!Number.isFinite(issuedAt) || issuedAt <= 0) return null;
  if (now - issuedAt > CONFIRMATION_TTL_MS || issuedAt - now > CLOCK_SKEW_MS) return null;

  let email: string;
  try {
    email = normalizeEmail(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!email || !isNewsletterEmail(email)) return null;
  if (!sameSignature(sign('confirm', email, issuedAtValue), signature)) return null;
  return { email };
}

/** A signed unsubscribe token with no expiry, safe for every message footer. */
export function createUnsubscribeToken(email: string): string {
  const address = normalizeEmail(email);
  return ['u1', Buffer.from(address, 'utf8').toString('base64url'), sign('unsubscribe', address)].join('.');
}

/** Verify an unsubscribe token and return its normalized address. */
export function verifyUnsubscribeToken(token: unknown): { email: string } | null {
  if (typeof token !== 'string') return null;
  const [version, encoded, signature, ...rest] = token.split('.');
  if (version !== 'u1' || !encoded || !signature || rest.length) return null;

  let email: string;
  try {
    email = normalizeEmail(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!email || !isNewsletterEmail(email)) return null;
  if (!sameSignature(sign('unsubscribe', email), signature)) return null;
  return { email };
}

/** Exposed for tests and documentation. */
export const NEWSLETTER_CONFIRMATION_TTL_MS = CONFIRMATION_TTL_MS;