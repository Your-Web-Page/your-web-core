/**
 * Payload CMS client initialization helper.
 */

import { getPayload, type Payload } from 'payload';
import { getPayloadConfig } from '../../payload/config-registry.js';

/** Return the initialized Payload instance with background jobs enabled. */
export async function getPayloadClient(): Promise<Payload> {
  // `cron: true` initializes Payload's jobs autoRun so scheduled publishes run.
  return getPayload({ config: await getPayloadConfig(), cron: true });
}
