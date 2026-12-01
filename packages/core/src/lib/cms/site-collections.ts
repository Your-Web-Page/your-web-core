/**
 * Generic read layer for core-generated site collections.
 *
 * Site routes own their display mapping, but they should not reimplement the
 * Payload query, macro resolution and collection-slug cast. Both helpers use
 * the same public read path as the rest of the CMS layer.
 */
import type { Where } from 'payload';
import { getPayloadClient } from './client.js';
import { getCmsMacros } from './macros.js';
import { resolveMacrosInValue } from '../macros/macros.js';

/** Options accepted by a site-collection read. */
export interface SiteCollectionQuery {
  collection: string;
  depth?: number;
  limit?: number;
  pagination?: boolean;
  sort?: string;
  where?: Where;
}

/** Read documents from a site-owned collection and resolve CMS macros. */
export async function getSiteCollectionDocuments<T = Record<string, unknown>>(
  options: SiteCollectionQuery,
): Promise<T[]> {
  const payload = await getPayloadClient();
  const [result, macros] = await Promise.all([
    payload.find({
      ...options,
      // Site-owned collection; generated core types do not include it yet.
      collection: options.collection as any,
      depth: options.depth ?? 1,
      overrideAccess: false,
    }),
    getCmsMacros(),
  ]);

  return resolveMacrosInValue(result.docs as T[], macros);
}

/** Read one site-owned document by its slug. */
export async function getSiteCollectionDocument<T = Record<string, unknown>>(
  collection: string,
  slug: string,
): Promise<T | undefined> {
  const [document] = await getSiteCollectionDocuments<T>({
    collection,
    limit: 1,
    where: { slug: { equals: slug } },
  });
  return document;
}
