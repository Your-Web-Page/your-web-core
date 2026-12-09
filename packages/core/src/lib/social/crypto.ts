/**
 * Secret handling for social publishing.
 *
 * Provider tokens are encrypted with AES-256-GCM. OAuth state, media URLs and
 * unsubscribe links are HMAC-signed. Nothing here logs or serialises a secret.
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { socialSecret } from './secrets.js';

const VERSION = 'v1';

/**
 * The key that encrypts provider tokens.
 *
 * `SOCIAL_TOKEN_KEY` when the site supplies one. Outside production a key
 * derived from `PAYLOAD_SECRET` keeps a local checkout and the tests running
 * without a second env var; production requires the explicit key, so a stored
 * token never depends on a secret another part of the app might rotate.
 */
function tokenKey(): Buffer | null {
  // The key can come from the environment or from Social publishing itself;
  // `socialSecret` resolves which one is in effect.
  const raw = socialSecret('SOCIAL_TOKEN_KEY');
  if (raw) {
    const trimmed = raw;
    try {
      const decoded = /^[a-f0-9]{64}$/i.test(trimmed)
        ? Buffer.from(trimmed, 'hex')
        : /^[A-Za-z0-9+/=]{40,}$/.test(trimmed)
          ? Buffer.from(trimmed, 'base64')
          : Buffer.from(trimmed, 'utf8');
      if (decoded.length >= 16) {
        return createHash('sha256').update(decoded).digest();
      }
    } catch {
      // Fall through to the development key below.
    }
  }

  // Outside production a key can be derived from the existing Payload secret so
  // a local checkout and the unit tests run without a second env var.
  // Production always requires an explicit SOCIAL_TOKEN_KEY.
  if (process.env.NODE_ENV !== 'production') {
    const fallback = process.env.PAYLOAD_SECRET?.trim();
    if (fallback) return createHash('sha256').update(`social:${fallback}`).digest();
  }
  return null;
}

/** Whether a real encryption key is available. */
export function hasSocialKey(): boolean {
  return tokenKey() !== null;
}

/** The encryption key, throwing a message safe to show an administrator. */
export function socialKey(): Buffer {
  const key = tokenKey();
  if (!key) {
    throw new Error(
      'Social publishing needs SOCIAL_TOKEN_KEY. Set it to a long random value before connecting an account.',
    );
  }
  return key;
}

/**
 * The key that signs OAuth state, media URLs and unsubscribe links.
 *
 * Always derived from `PAYLOAD_SECRET`. A signature outlives the moment it was
 * made — a draft's image URL sits in a post, an unsubscribe link sits in a
 * delivered email — so adding or rotating `SOCIAL_TOKEN_KEY` must never change
 * it. Token encryption uses that key instead; this one only proves integrity.
 */
function signingKey(): Buffer {
  const payloadSecret = process.env.PAYLOAD_SECRET?.trim();
  if (payloadSecret) {
    return createHash('sha256').update(`social:${payloadSecret}`).digest();
  }
  throw new Error('PAYLOAD_SECRET is required to sign social links.');
}

/** Encrypt one UTF-8 secret. */
export function encryptSecret(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', socialKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), encrypted.toString('base64url')].join(
    '.',
  );
}

/** Decrypt one stored secret. */
export function decryptSecret(value: unknown): string {
  if (typeof value !== 'string' || !value.includes('.')) {
    throw new Error('The stored social token is not in the expected format.');
  }
  const [version, ivValue, tagValue, dataValue] = value.split('.');
  if (version !== VERSION || !ivValue || !tagValue || !dataValue) {
    throw new Error('The stored social token is not in the expected format.');
  }
  const decipher = createDecipheriv(
    'aes-256-gcm',
    socialKey(),
    Buffer.from(ivValue, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataValue, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

/** A URL-safe HMAC of one value. */
export function socialSignature(value: string): string {
  return createHmac('sha256', signingKey()).update(value).digest('base64url');
}

/** Constant-time signature comparison. */
export function signatureMatches(value: string, signature: string): boolean {
  try {
    const expected = Buffer.from(socialSignature(value));
    const received = Buffer.from(signature);
    return expected.length === received.length && timingSafeEqual(expected, received);
  } catch {
    return false;
  }
}

/** Hash an opaque state for indexed lookup without storing the state itself. */
export function hashState(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Create a signed single-use OAuth state value. */
export function createSignedState(): string {
  const nonce = randomBytes(32).toString('base64url');
  return `${nonce}.${socialSignature(nonce)}`;
}

/** Verify the signature on an OAuth state before touching the database. */
export function verifySignedState(state: string): { nonce: string } | null {
  const [nonce, signature, ...rest] = state.split('.');
  if (!nonce || !signature || rest.length) return null;
  return signatureMatches(nonce, signature) ? { nonce } : null;
}

/** A signed media rendition URL path and query, relative to the site origin. */
export function signedMediaQuery(args: {
  id: string;
  width: number;
  height: number;
  fit: string;
}): string {
  const base = `${args.id}:${args.width}:${args.height}:${args.fit}`;
  const params = new URLSearchParams({
    id: args.id,
    w: String(args.width),
    h: String(args.height),
    fit: args.fit,
    sig: socialSignature(`media:${base}`),
  });
  return `?${params.toString()}`;
}

/** A signed link to one original media file (a video), relative to the site origin. */
export function signedMediaFileQuery(args: { id: string; extension: string }): string {
  const params = new URLSearchParams({
    id: args.id,
    file: args.extension,
    sig: socialSignature(`media-file:${args.id}:${args.extension}`),
  });
  return `?${params.toString()}`;
}

/** Verify a media file link signature. */
export function verifyMediaFileSignature(args: {
  id: string;
  extension: string;
  signature: string;
}): boolean {
  return signatureMatches(`media-file:${args.id}:${args.extension}`, args.signature);
}

/** Verify a media query signature. */
export function verifyMediaSignature(args: {
  id: string;
  width: number;
  height: number;
  fit: string;
  signature: string;
}): boolean {
  return signatureMatches(
    `media:${args.id}:${args.width}:${args.height}:${args.fit}`,
    args.signature,
  );
}

/** Create a signed unsubscribe token for one recipient. */
export function unsubscribeToken(email: string): string {
  return socialSignature(`unsubscribe:${email.trim().toLowerCase()}`);
}

/** Verify an unsubscribe token. */
export function verifyUnsubscribeToken(email: string, token: string): boolean {
  return signatureMatches(`unsubscribe:${email.trim().toLowerCase()}`, token);
}
