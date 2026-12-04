/**
 * Social credentials that can live in the CMS instead of the server environment.
 *
 * An administrator can paste the token key and the provider app credentials into
 * Social publishing in the admin. They are sealed with the vault key (derived
 * from `PAYLOAD_SECRET`) and stored on the hidden social-settings global; the
 * values are never returned to the browser, only whether each one is set.
 *
 * Environment variables still win. A deployment that manages a credential in its
 * environment keeps doing so, and the Settings field for it stays read-only.
 */
import { createHash } from 'node:crypto';
import type { Payload } from 'payload';
import { SOCIAL_CONNECTIONS_COLLECTION, SOCIAL_SETTINGS_GLOBAL } from './constants.js';
import { openSealed, sealValue } from './vault.js';

/** Everything the social providers read that used to be environment-only. */
export const SOCIAL_SECRET_NAMES = [
  'SOCIAL_TOKEN_KEY',
  'META_APP_ID',
  'META_APP_SECRET',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'LINKEDIN_CLIENT_ID',
  'LINKEDIN_CLIENT_SECRET',
] as const;

/** One credential's name. */
export type SocialSecretName = (typeof SOCIAL_SECRET_NAMES)[number];

/** Where a credential came from, or that it is absent. */
export type SocialSecretStatus = 'environment' | 'stored' | 'missing';

/**
 * Decrypted values from the CMS, kept on `globalThis` for the life of the
 * process: Next can load this module once per bundle, so a module-local cache
 * populated at boot would not be the one a route or task reads.
 */
type SecretStore = {
  values: Partial<Record<SocialSecretName, string>>;
  readable: boolean;
  error?: string;
  /** Hash of the sealed blob this process last saw, for save conflicts. */
  revision?: string;
};
type StoredRead = {
  values: Partial<Record<SocialSecretName, string>>;
  /** False when a blob exists but cannot be decrypted with this PAYLOAD_SECRET. */
  readable: boolean;
  error?: string;
  revision?: string;
};
const STORE_KEY = '__yourwebSocialSecrets__';

/** A short, stable fingerprint of one sealed blob. */
function revisionOf(sealed: string | undefined): string | undefined {
  return sealed ? createHash('sha256').update(sealed).digest('hex').slice(0, 16) : undefined;
}

/** The one store every bundle in this process shares. */
function secretStore(): SecretStore {
  const scope = globalThis as unknown as Record<string, SecretStore | undefined>;
  scope[STORE_KEY] ??= { values: {}, readable: true };
  return scope[STORE_KEY] as SecretStore;
}

/** Trim whitespace and accidental quotes around a pasted value. */
export function cleanSecret(value: string | undefined | null): string {
  return (value ?? '').trim().replace(/^["']|["']$/g, '');
}

/** Whether the server environment supplies this credential. */
export function secretFromEnvironment(name: SocialSecretName): boolean {
  return Boolean(cleanSecret(process.env[name]));
}

/**
 * The effective value of a credential: the environment first, then the value
 * stored in the CMS. Every provider and the token encryption read this.
 */
export function socialSecret(name: string): string {
  const fromEnvironment = cleanSecret(process.env[name]);
  if (fromEnvironment) return fromEnvironment;
  return secretStore().values[name as SocialSecretName] ?? '';
}

/** The status of every credential, safe to send to the admin. */
export function socialSecretStatus(): Array<{
  name: SocialSecretName;
  status: SocialSecretStatus;
  storedSet: boolean;
}> {
  const stored = secretStore().values;
  return SOCIAL_SECRET_NAMES.map((name) => ({
    name,
    status: secretFromEnvironment(name) ? 'environment' : stored[name] ? 'stored' : 'missing',
    // A value can be both stored and shadowed by the environment; the card
    // still needs to offer removing the stored copy.
    storedSet: Boolean(stored[name]),
  }));
}

/** Decrypt the stored blob, or return nothing when it has never been saved. */
async function readStoredSecrets(payload: Payload): Promise<StoredRead> {
  let sealed: unknown;
  try {
    const global = (await payload.findGlobal({
      slug: SOCIAL_SETTINGS_GLOBAL,
      depth: 0,
      overrideAccess: true,
    })) as { secrets?: unknown } | null;
    sealed = global?.secrets;
  } catch (error) {
    payload.logger.error(
      `[social] stored secrets could not be loaded: ${
        error instanceof Error ? error.message : 'unknown error'
      }`,
    );
    return {
      values: {},
      readable: false,
      error: 'The stored credentials could not be read from the CMS.',
    };
  }
  if (typeof sealed !== 'string' || !sealed) return { values: {}, readable: true };
  const revision = revisionOf(sealed);
  try {
    const parsed = JSON.parse(openSealed(sealed)) as Record<string, unknown>;
    const values: Partial<Record<SocialSecretName, string>> = {};
    for (const name of SOCIAL_SECRET_NAMES) {
      if (typeof parsed[name] === 'string' && parsed[name]) values[name] = parsed[name];
    }
    return { values, readable: true, ...(revision ? { revision } : {}) };
  } catch (error) {
    payload.logger.error(
      `[social] stored secrets could not be read: ${
        error instanceof Error ? error.message : 'unknown error'
      }`,
    );
    return {
      values: {},
      readable: false,
      error:
        'The stored credentials could not be decrypted. If PAYLOAD_SECRET changed, paste them again; saving will replace the old values.',
    };
  }
}

/**
 * Load the stored credentials into memory. Called on boot and after a save, so
 * tokens and OAuth URLs work without redeploying with new environment values.
 */
export async function loadSocialSecrets(payload: Payload): Promise<void> {
  const read = await readStoredSecrets(payload);
  secretStore().values = read.values;
  secretStore().readable = read.readable;
  secretStore().error = read.error;
  secretStore().revision = read.revision;
}

/** Whether any provider connection is stored, so its tokens depend on the key. */
async function hasStoredConnections(payload: Payload): Promise<boolean> {
  // A row left by the removed mock mode holds a made-up token, not one encrypted
  // with the current key, so it must not lock the key. A failure to check must
  // refuse the change rather than risk orphaning every real token.
  const result = await payload.find({
    collection: SOCIAL_CONNECTIONS_COLLECTION as never,
    where: { mode: { not_equals: 'mock' } },
    limit: 1,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  return result.docs.length > 0;
}

/**
 * Store the credentials an administrator entered. Blank fields keep the value
 * already stored; environment-supplied credentials are ignored because the
 * environment wins. Changing `SOCIAL_TOKEN_KEY` while accounts are connected is
 * refused: their tokens are encrypted with it and would become unreadable.
 */
export async function saveSocialSecrets(
  payload: Payload,
  input: Record<string, unknown>,
  options: { remove?: string[]; replaceUnreadable?: boolean; expectedRevision?: string } = {},
): Promise<void> {
  const stored = await readStoredSecrets(payload);
  // Two administrators saving at once must not silently replace each other's
  // credentials: the card sends the revision it loaded.
  if (options.expectedRevision && options.expectedRevision !== stored.revision) {
    throw new Error('The stored credentials changed in another session. Reload Settings and try again.');
  }
  if (!stored.readable && !options.replaceUnreadable) {
    throw new Error(
      stored.error ??
        'The stored credentials could not be read, so saving would replace them. Confirm to replace them.',
    );
  }
  const next = { ...stored.values };
  let tokenKeyChanged = false;

  for (const name of options.remove ?? []) {
    if (!SOCIAL_SECRET_NAMES.includes(name as SocialSecretName)) continue;
    // Removing a key is as dangerous as changing it, unless the environment
    // already supplies the key and only a shadowed stored copy is removed.
    if (name === 'SOCIAL_TOKEN_KEY' && next[name] && !secretFromEnvironment(name)) {
      tokenKeyChanged = true;
    }
    delete next[name as SocialSecretName];
  }

  for (const name of SOCIAL_SECRET_NAMES) {
    if (secretFromEnvironment(name)) continue;
    const raw = input[name];
    if (typeof raw !== 'string') continue;
    const value = cleanSecret(raw);
    if (!value) continue;
    if (value.length > 512) {
      throw new Error(`${name} is too long. A credential is at most 512 characters.`);
    }
    if (name === 'SOCIAL_TOKEN_KEY' && Buffer.byteLength(value, 'utf8') < 16) {
      throw new Error('SOCIAL_TOKEN_KEY must be at least 16 characters long.');
    }
    if (name === 'SOCIAL_TOKEN_KEY' && value !== (next[name] ?? '')) tokenKeyChanged = true;
    next[name] = value;
  }

  if (tokenKeyChanged) {
    const connected = await hasStoredConnections(payload).catch(() => {
      throw new Error(
        'The connected accounts could not be checked, so SOCIAL_TOKEN_KEY was not changed. Try again.',
      );
    });
    if (connected) {
      throw new Error(
        'Disconnect the connected accounts before changing SOCIAL_TOKEN_KEY. Their provider tokens are encrypted with the current key.',
      );
    }
  }

  const sealed = sealValue(JSON.stringify(next));
  await payload.updateGlobal({
    slug: SOCIAL_SETTINGS_GLOBAL,
    data: { secrets: sealed },
    overrideAccess: true,
  });
  secretStore().values = next;
  secretStore().readable = true;
  secretStore().error = undefined;
  secretStore().revision = revisionOf(sealed);
}

/** Forget what is in memory. Used by tests so one case cannot leak into another. */
export function resetSocialSecrets(): void {
  secretStore().values = {};
  secretStore().readable = true;
  secretStore().error = undefined;
  secretStore().revision = undefined;
}

/** Whether the stored blob could be decrypted, and why not when it could not. */
export function socialSecretsReadability(): { readable: boolean; error?: string } {
  const store = secretStore();
  return { readable: store.readable, ...(store.error ? { error: store.error } : {}) };
}

/** The revision the admin loaded, so a save can refuse a stale copy. */
export function socialSecretsRevision(): string | undefined {
  return secretStore().revision;
}

/**
 * Read a `/social/secrets` body. A request may save values, remove names, or
 * both; it is invalid only when it would change nothing.
 */
export function socialSecretsRequest(
  body: unknown,
): {
  input: Record<string, unknown>;
  remove: string[];
  replaceUnreadable: boolean;
  revision?: string;
} | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  const raw = record.secrets;
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const remove = Array.isArray(record.remove)
    ? record.remove.filter((name): name is string => typeof name === 'string')
    : [];
  if (!Object.keys(input).length && remove.length === 0) return null;
  return {
    input,
    remove,
    replaceUnreadable: record.replaceUnreadable === true,
    ...(typeof record.revision === 'string' ? { revision: record.revision } : {}),
  };
}
