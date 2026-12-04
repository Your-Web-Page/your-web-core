/**
 * Sealing for secrets an administrator enters in the CMS.
 *
 * These are the credentials that used to exist only in the server environment.
 * They must be readable by the application on the next boot without any extra
 * key, so the envelope is keyed from `PAYLOAD_SECRET`, which every Payload site
 * already has and must keep stable. Provider tokens use a different key
 * (`SOCIAL_TOKEN_KEY`) so rotating that one never re-encrypts this blob.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/** Marks a sealed value so a future format can be migrated. */
const VERSION = 'sv1';

/** The key that seals admin-entered secrets. */
function vaultKey(): Buffer {
  const secret = (process.env.PAYLOAD_SECRET ?? '').trim();
  if (!secret) {
    throw new Error('PAYLOAD_SECRET is required to store social secrets in the CMS.');
  }
  return createHash('sha256').update(`social-vault:${secret}`).digest();
}

/** AES-256-GCM seal of one UTF-8 string. */
export function sealValue(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', vaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), encrypted.toString('base64url')].join(
    '.',
  );
}

/** The plaintext of one sealed string, or a message safe to show an administrator. */
export function openSealed(sealed: string): string {
  const [version, iv, tag, payload] = sealed.split('.');
  if (version !== VERSION || !iv || !tag || payload === undefined) {
    throw new Error('The stored secrets could not be read. Save them again from Social publishing.');
  }
  const decipher = createDecipheriv('aes-256-gcm', vaultKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(payload, 'base64url')), decipher.final()]).toString(
    'utf8',
  );
}
