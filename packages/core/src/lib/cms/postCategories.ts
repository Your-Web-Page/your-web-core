/**
 * CMS query helpers for fetching and caching blog post categories.
 */

import { unstable_cache } from 'next/cache';
import type { CollectionSlug } from 'payload';
import { resolveMacrosInValue } from '../macros/macros.js';
import { getPayloadClient } from './client.js';
import { getCmsMacros } from './macros.js';
import type { PostCategoryEntry } from './types.js';
import { getSiteFeedGroup, taxonomyRelationFor } from '../../payload/site-runtime.js';

/** Query all post category documents from Payload and resolve inline macros. */
async function queryPostCategories(): Promise<PostCategoryEntry[]> {
  // Resolve the Payload client first: the runtime is installed alongside the
  // config, and a cache entry must never be written from an unconfigured one.
  const payload = await getPayloadClient();
  // The feed group declares its taxonomy collection; core keeps no slug.
  const feed = getSiteFeedGroup();
  const collection = feed ? taxonomyRelationFor(feed.collectionSlug)?.collection : undefined;
  if (!collection) return [];

  const result = await payload.find({
    collection: collection as CollectionSlug,
    sort: 'sortOrder',
    limit: 100,
    pagination: false,
    overrideAccess: false,
  });
  const macros = await getCmsMacros();
  return resolveMacrosInValue(result.docs, macros).map((value) => {
    const doc = value as unknown as Record<string, unknown>;
    return {
      id: String(doc.id),
      title: String(doc.title ?? doc.name ?? ''),
      slug: String(doc.slug ?? ''),
    };
  });
}

const getCachedPostCategories = unstable_cache(
  queryPostCategories,
  ['cms-post-categories'],
  {
    tags: ['collection-post-categories'],
    revalidate: false,
  },
);

/** Returns all post categories, sorted by `sortOrder`. Always served from cache; categories have no draft mode. */
export function getCmsPostCategories(): Promise<PostCategoryEntry[]> {
  return getCachedPostCategories();
}
