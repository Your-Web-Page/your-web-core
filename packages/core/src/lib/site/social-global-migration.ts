/**
 * Move the legacy Social Integration global row to its new slug.
 *
 * Payload stores every global in one MongoDB collection and uses `globalType`
 * as the discriminator. Renaming the slug only changes the discriminator, so
 * the existing credentials and templates are kept instead of recreated.
 */
import type { Payload } from 'payload';

type GlobalsCollection = {
  findOne(filter: Record<string, unknown>): Promise<{ _id: unknown } | null>;
  updateOne(filter: Record<string, unknown>, update: Record<string, unknown>): Promise<unknown>;
};

type MongoConnection = {
  db?: {
    collection(name: string): GlobalsCollection;
  };
};

/** Rename the old `social` global document once; safe to run on every startup. */
export async function migrateSocialGlobalSlug(payload: Payload): Promise<void> {
  const connection = (payload.db as unknown as { connection?: MongoConnection }).connection;
  const globals = connection?.db?.collection('globals');
  if (!globals) return;

  const [current, legacy] = await Promise.all([
    globals.findOne({ globalType: 'social-integration' }),
    globals.findOne({ globalType: 'social' }),
  ]);

  if (current || !legacy) return;

  await globals.updateOne(
    { _id: legacy._id },
    { $set: { globalType: 'social-integration' } },
  );
  payload.logger.info({
    msg: '[social-migration] moved the Social Integration global to social-integration',
  });
}