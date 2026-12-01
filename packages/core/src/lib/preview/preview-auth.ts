/** Module for preview auth (lib/preview/preview-auth.ts). */
import { cache } from 'react';
import { headers } from 'next/headers';
import { getPayloadClient } from '../cms/client.js';

/**
 * Per-request preview session lookup. Preview queries bypass collection access
 * for drafts, so both metadata and rendering must be gated by this check.
 */
export const getPreviewUser = cache(async () => {
  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: await headers() });
  return user;
});
