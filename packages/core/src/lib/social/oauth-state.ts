/**
 * Single-use, expiring OAuth state backed by a hidden collection.
 *
 * The state value is random, signed and hashed before storage. The callback
 * verifies the signature, binds the row to the signed-in administrator and
 * marks it used before exchanging the code.
 */
import type { Payload } from 'payload';
import {
  createSignedState,
  decryptSecret,
  encryptSecret,
  hashState,
  verifySignedState,
} from './crypto.js';
import { SOCIAL_OAUTH_STATES_COLLECTION } from './constants.js';

/** Create and persist a state for one provider and user. */
export async function createOAuthState(
  payload: Payload,
  args: {
    provider: string;
    userId: string | number;
    codeVerifier?: string;
    ttlMinutes?: number;
  },
): Promise<string> {
  const state = createSignedState();
  const expiresAt = new Date(
    Date.now() + (args.ttlMinutes ?? 15) * 60 * 1000,
  ).toISOString();

  await payload.create({
    collection: SOCIAL_OAUTH_STATES_COLLECTION as any,
    data: {
      stateHash: hashState(state),
      provider: args.provider,
      user: args.userId,
      codeVerifier: args.codeVerifier ? encryptSecret(args.codeVerifier) : null,
      expiresAt,
    },
    overrideAccess: true,
    depth: 0,
  });

  return state;
}

/** Consume a state exactly once, or return null for any invalid condition. */
export async function consumeOAuthState(
  payload: Payload,
  args: {
    state: string;
    provider: string;
    userId: string | number;
  },
): Promise<{ id: string | number; codeVerifier?: string } | null> {
  if (!verifySignedState(args.state)) return null;

  const found = await payload.find({
    collection: SOCIAL_OAUTH_STATES_COLLECTION as any,
    where: {
      and: [
        { stateHash: { equals: hashState(args.state) } },
        { provider: { equals: args.provider } },
        { user: { equals: args.userId as never } },
        { usedAt: { exists: false } },
        { expiresAt: { greater_than: new Date().toISOString() } },
      ],
    },
    limit: 1,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });

  const row = found.docs[0] as
    | { id: string | number; codeVerifier?: string | null }
    | undefined;
  if (!row) return null;

  await payload.update({
    collection: SOCIAL_OAUTH_STATES_COLLECTION as any,
    id: row.id,
    data: { usedAt: new Date().toISOString() },
    overrideAccess: true,
  });

  return {
    id: row.id,
    ...(row.codeVerifier ? { codeVerifier: decryptSecret(row.codeVerifier) } : {}),
  };
}
