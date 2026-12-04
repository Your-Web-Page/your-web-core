/** Connection storage helpers. Secrets stay encrypted and never leave the server. */
import type { Payload } from 'payload';
import { SOCIAL_CONNECTIONS_COLLECTION } from './constants.js';
import { decryptSecret, encryptSecret } from './crypto.js';
import type {
  PublicSocialConnection,
  SocialConnectionAccount,
  SocialConnectionSelection,
  SocialProvider,
} from './types.js';

/** Raw connection document shape used by the helpers. */
export interface RawSocialConnection {
  id: string | number;
  provider: SocialProvider;
  status?: 'connected' | 'needs-reconnect' | 'disconnected';
  accessToken?: string | null;
  refreshToken?: string | null;
  tokenExpiresAt?: string | null;
  scopes?: string | null;
  displayName?: string | null;
  externalUserId?: string | null;
  lastError?: string | null;
  lastCheckedAt?: string | null;
  mode?: 'oauth' | 'mock' | null;
  accounts?: SocialConnectionAccount[] | null;
  selected?: SocialConnectionSelection | null;
}

/** True for a row saved by the removed mock mode: its tokens and accounts are fake. */
export function isLegacyMockConnection(connection: { mode?: string | null }): boolean {
  return connection.mode === 'mock';
}

/** Find one provider connection. */
export async function findConnection(
  payload: Payload,
  provider: SocialProvider,
): Promise<RawSocialConnection | null> {
  const result = await payload.find({
    collection: SOCIAL_CONNECTIONS_COLLECTION as any,
    where: { provider: { equals: provider } },
    limit: 1,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  return (result.docs[0] as RawSocialConnection | undefined) ?? null;
}

/** All provider connections, without secrets. */
export async function publicConnections(payload: Payload): Promise<PublicSocialConnection[]> {
  const result = await payload.find({
    collection: SOCIAL_CONNECTIONS_COLLECTION as any,
    limit: 10,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  return (result.docs as RawSocialConnection[]).map((doc) => {
    // A connection saved by the removed mock mode holds fake tokens and fake
    // accounts. Never report one as connected, and never show its made-up Page,
    // Instagram, Google or LinkedIn names: Disconnect removes the row.
    const legacyMock = isLegacyMockConnection(doc);
    return {
      provider: doc.provider,
      status:
        doc.status === 'needs-reconnect' || legacyMock
          ? 'needs-reconnect'
          : doc.accessToken
            ? 'connected'
            : 'disconnected',
      ...(!legacyMock && doc.displayName ? { displayName: doc.displayName } : {}),
      ...(doc.tokenExpiresAt ? { tokenExpiresAt: doc.tokenExpiresAt } : {}),
      ...(doc.scopes ? { scopes: doc.scopes } : {}),
      ...(doc.lastError ? { lastError: doc.lastError } : {}),
      ...(doc.lastCheckedAt ? { lastCheckedAt: doc.lastCheckedAt } : {}),
      accounts: legacyMock
        ? []
        : (doc.accounts ?? []).map((account) => {
            const { accessToken: _access, refreshToken: _refresh, ...safe } = account;
            return safe;
          }),
      selected: legacyMock ? {} : (doc.selected ?? {}),
    };
  });
}

/** Encrypt optional tokens in an account list. */
export function encryptAccounts(accounts: SocialConnectionAccount[]): SocialConnectionAccount[] {
  return accounts.map((account) => ({
    ...account,
    ...(account.accessToken ? { accessToken: encryptSecret(account.accessToken) } : {}),
    ...(account.refreshToken ? { refreshToken: encryptSecret(account.refreshToken) } : {}),
  }));
}

/** Decrypt account tokens in place for a provider call. */
export function decryptAccounts(accounts: SocialConnectionAccount[] | null | undefined): SocialConnectionAccount[] {
  return (accounts ?? []).map((account) => ({
    ...account,
    ...(account.accessToken ? { accessToken: decryptSecret(account.accessToken) } : {}),
    ...(account.refreshToken ? { refreshToken: decryptSecret(account.refreshToken) } : {}),
  }));
}

/** Read the provider token. */
export function connectionAccessToken(connection: RawSocialConnection): string {
  if (!connection.accessToken) throw new Error('This provider is not connected.');
  return decryptSecret(connection.accessToken);
}

/** Read the refresh token, when one exists. */
export function connectionRefreshToken(connection: RawSocialConnection): string | undefined {
  return connection.refreshToken ? decryptSecret(connection.refreshToken) : undefined;
}

/** Upsert a connection, replacing encrypted secrets and selections. */
export async function saveConnection(
  payload: Payload,
  args: {
    provider: SocialProvider;
    accessToken: string;
    refreshToken?: string;
    tokenExpiresAt?: string;
    scopes?: string;
    displayName?: string;
    externalUserId?: string;
    accounts?: SocialConnectionAccount[];
    selected?: SocialConnectionSelection;
  },
): Promise<RawSocialConnection> {
  const existing = await findConnection(payload, args.provider);
  const data = {
    provider: args.provider,
    status: 'connected',
    accessToken: encryptSecret(args.accessToken),
    refreshToken: args.refreshToken ? encryptSecret(args.refreshToken) : null,
    tokenExpiresAt: args.tokenExpiresAt ?? null,
    scopes: args.scopes ?? null,
    displayName: args.displayName ?? null,
    externalUserId: args.externalUserId ?? null,
    lastError: null,
    lastCheckedAt: new Date().toISOString(),
    mode: 'oauth',
    accounts: encryptAccounts(args.accounts ?? []),
    selected: args.selected ?? {},
  };

  if (existing) {
    const updated = await payload.update({
      collection: SOCIAL_CONNECTIONS_COLLECTION as any,
      id: existing.id,
      data,
      overrideAccess: true,
      depth: 0,
    });
    return updated as RawSocialConnection;
  }

  const created = await payload.create({
    collection: SOCIAL_CONNECTIONS_COLLECTION as any,
    data,
    overrideAccess: true,
    depth: 0,
  });
  return created as RawSocialConnection;
}

/** Update just the selection on a connection. */
export async function selectConnectionAccount(
  payload: Payload,
  provider: SocialProvider,
  selected: SocialConnectionSelection,
): Promise<RawSocialConnection | null> {
  const existing = await findConnection(payload, provider);
  if (!existing) return null;
  const updated = await payload.update({
    collection: SOCIAL_CONNECTIONS_COLLECTION as any,
    id: existing.id,
    data: { selected },
    overrideAccess: true,
    depth: 0,
  });
  return updated as RawSocialConnection;
}

/** Store refreshed tokens without touching the selected accounts. */
export async function updateConnectionTokens(
  payload: Payload,
  id: string | number,
  args: { accessToken: string; refreshToken?: string; expiresAt?: string },
): Promise<void> {
  await payload.update({
    collection: SOCIAL_CONNECTIONS_COLLECTION as any,
    id,
    data: {
      accessToken: encryptSecret(args.accessToken),
      ...(args.refreshToken ? { refreshToken: encryptSecret(args.refreshToken) } : {}),
      ...(args.expiresAt ? { tokenExpiresAt: args.expiresAt } : {}),
      status: 'connected',
      lastError: null,
      lastCheckedAt: new Date().toISOString(),
    },
    overrideAccess: true,
  });
}

/** Record a provider error without clearing the connection. */
export async function recordConnectionError(
  payload: Payload,
  provider: SocialProvider,
  message: string,
  needsReconnect = false,
): Promise<void> {
  const existing = await findConnection(payload, provider);
  if (!existing) return;
  await payload.update({
    collection: SOCIAL_CONNECTIONS_COLLECTION as any,
    id: existing.id,
    data: {
      lastError: message.slice(0, 2000),
      lastCheckedAt: new Date().toISOString(),
      ...(needsReconnect ? { status: 'needs-reconnect' } : {}),
    },
    overrideAccess: true,
  });
}

/** Disconnect one provider. */
export async function disconnectProvider(
  payload: Payload,
  provider: SocialProvider,
): Promise<void> {
  const existing = await findConnection(payload, provider);
  if (!existing) return;
  await payload.delete({
    collection: SOCIAL_CONNECTIONS_COLLECTION as any,
    id: existing.id,
    overrideAccess: true,
  });
}
