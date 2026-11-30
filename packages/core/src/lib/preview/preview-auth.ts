/** Module for preview auth (lib/preview/preview-auth.ts). */
import { cache } from 'react';
import { headers } from 'next/headers';
import { getPayload } from 'payload';
import { getPayloadConfig } from '../../payload/config-registry.js';

/**
 * Per-request preview session lookup. Preview queries bypass collection access
 * for drafts, so both metadata and rendering must be gated by this check.
 */
export const getPreviewUser = cache(async () => {
  const payload = await getPayload({ config: await getPayloadConfig() });
  const { user } = await payload.auth({ headers: await headers() });
  return user;
});
