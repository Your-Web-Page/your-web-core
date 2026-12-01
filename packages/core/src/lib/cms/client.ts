/**
 * Payload CMS client initialization helper.
 */

import { getPayload, type Payload } from 'payload';
import { getPayloadConfig } from '../../payload/config-registry.js';

// Payload initialization registers the same Mongoose models on every call. Two
// readers asking at once (a page and the preview auth check) would initialize
// twice and fail with a duplicate model/discriminator error, so share one init.
// The promise lives on globalThis because Next can load this module once per
// layer; a module-local value would then still initialize Payload twice.
const clientStore = globalThis as typeof globalThis & {
  __yourwebPayloadClient?: Promise<Payload>;
};

/** Return the initialized Payload instance with background jobs enabled. */
export function getPayloadClient(): Promise<Payload> {
  // `cron: true` initializes Payload's jobs autoRun so scheduled publishes run.
  clientStore.__yourwebPayloadClient ??= getPayload({
    config: getPayloadConfig(),
    cron: true,
  }).catch((error: unknown) => {
    // A failed init must be retried by the next reader, not cached forever.
    clientStore.__yourwebPayloadClient = undefined;
    throw error;
  });
  return clientStore.__yourwebPayloadClient;
}

