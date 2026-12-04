/**
 * Delete connections created by the removed social mock mode.
 *
 * Mock mode wrote made-up accounts and tokens into the real connection store.
 * Those rows cannot publish and would otherwise read as connected, so the last
 * startup step removes them. New connections never carry `mode`, so this is a
 * one-time cleanup on installs that used mock mode; it is safe on every boot.
 */
import type { Payload } from 'payload';
import { SOCIAL_CONNECTIONS_COLLECTION } from './constants.js';

let cleanupFailed = false;

/** True when boot could not remove legacy mock rows, so social reads must stay closed. */
export function legacyMockCleanupFailed(): boolean {
  return cleanupFailed;
}

/** Reset the boot result. Tests use this between cases. */
export function resetLegacyMockCleanupState(): void {
  cleanupFailed = false;
}

/** The MongoDB handle the Payload adapter exposes for a one-off cleanup. */
type MongoConnection = {
  connection?: {
    collection?: (name: string) => {
      deleteMany?: (filter: Record<string, unknown>) => Promise<{ deletedCount?: number }>;
    };
  };
};

/** Remove every social connection saved by the old mock mode. */
export async function removeLegacyMockConnections(payload: Payload): Promise<void> {
  cleanupFailed = false;
  const collection = (payload.db as unknown as MongoConnection).connection?.collection?.(
    SOCIAL_CONNECTIONS_COLLECTION,
  );
  if (!collection?.deleteMany) {
    // Without the collection handle the cleanup cannot be proven. Mock rows hold
    // made-up tokens that read as real connections, so stay closed rather than
    // serve them: failing open here would undo the whole guard.
    cleanupFailed = true;
    payload.logger.error(
      '[social] cannot inspect the connection store on this database adapter; social publishing stays closed until mock-mode connections can be removed',
    );
    return;
  }

  try {
    const result = await collection.deleteMany({ mode: 'mock' });
    if (result.deletedCount) {
      payload.logger.info(
        `[social] removed ${result.deletedCount} connection${
          result.deletedCount === 1 ? '' : 's'
        } left by the removed mock mode`,
      );
    }
  } catch (error) {
    // Leaving the rows in place is unsafe: they hold made-up tokens that would
    // read as connected. Close social reads until a later boot retries.
    cleanupFailed = true;
    payload.logger.error(
      `[social] could not remove mock-mode connections: ${
        error instanceof Error ? error.message : 'unknown error'
      }`,
    );
  }
}
