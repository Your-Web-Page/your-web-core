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
type SecretStore = { values: Partial<Record<SocialSecretName, string>> };
const STORE_KEY = '__yourwebSocialSecrets__';

/** The one store every bundle in this process shares. */
function secretStore(): SecretStore {
  const scope = globalThis as unknown as Record<string, SecretStore | undefined>;
  scope[STORE_KEY] ??= { values: {} };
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
export function socialSecretStatus(): Array<{ name: SocialSecretName; status: SocialSecretStatus }> {
  const stored = secretStore().values;
  return SOCIAL_SECRET_NAMES.map((name) => ({
    name,
    status: secretFromEnvironment(name) ? 'environment' : stored[name] ? 'stored' : 'missing',
  }));
}

/** Decrypt the stored blob, or return nothing when it has never been saved. */
async function readStoredSecrets(payload: Payload): Promise<Partial<Record<SocialSecretName, string>>> {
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
    return {};
  }
  if (typeof sealed !== 'string' || !sealed) return {};
  try {
    const parsed = JSON.parse(openSealed(sealed)) as Record<string, unknown>;
    const values: Partial<Record<SocialSecretName, string>> = {};
    for (const name of SOCIAL_SECRET_NAMES) {
      if (typeof parsed[name] === 'string' && parsed[name]) values[name] = parsed[name];
    }
    return values;
  } catch (error) {
    payload.logger.error(
      `[social] stored secrets could not be read: ${
        error instanceof Error ? error.message : 'unknown error'
      }`,
    );
    return {};
  }
}

/**
 * Load the stored credentials into memory. Called on boot and after a save, so
 * tokens and OAuth URLs work without redeploying with new environment values.
 */
export async function loadSocialSecrets(payload: Payload): Promise<void> {
  secretStore().values = await readStoredSecrets(payload);
}

/** Whether any provider connection is stored, so its tokens depend on the key. */
async function hasStoredConnections(payload: Payload): Promise<boolean> {
  try {
    const result = await payload.find({
      collection: SOCIAL_CONNECTIONS_COLLECTION as never,
      limit: 1,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    });
    return result.docs.length > 0;
  } catch {
    // A missing collection means no connection has ever been saved.
    return false;
  }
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
): Promise<void> {
  const next = { ...(await readStoredSecrets(payload)) };
  let tokenKeyChanged = false;

  for (const name of SOCIAL_SECRET_NAMES) {
    if (secretFromEnvironment(name)) continue;
    const raw = input[name];
    if (typeof raw !== 'string') continue;
    const value = cleanSecret(raw);
    if (!value) continue;
    if (value.length > 512) {
      throw new Error(`${name} is too long. A credential is at most 512 characters.`);
    }
    if (name === 'SOCIAL_TOKEN_KEY' && value !== (next[name] ?? '')) tokenKeyChanged = true;
    next[name] = value;
  }

  if (tokenKeyChanged && (await hasStoredConnections(payload))) {
    throw new Error(
      'Disconnect the connected accounts before changing SOCIAL_TOKEN_KEY. Their provider tokens are encrypted with the current key.',
    );
  }

  await payload.updateGlobal({
    slug: SOCIAL_SETTINGS_GLOBAL,
    data: { secrets: sealValue(JSON.stringify(next)) },
    overrideAccess: true,
  });
  secretStore().values = next;
}

/** Forget what is in memory. Used by tests so one case cannot leak into another. */
export function resetSocialSecrets(): void {
  secretStore().values = {};
}
