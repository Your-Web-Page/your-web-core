/**
 * CMS query helpers for fetching and caching blog post categories.
 */

import { unstable_cache } from 'next/cache';
import type { CollectionSlug } from 'payload';
import { resolveMacrosInValue } from '../macros/macros.js';
import { getPayloadClient } from './client.js';
import { getCmsMacros } from './macros.js';
import type { PostCategoryEntry } from './types.js';
import { postCategoryCache } from './postCategoriesCache.js';
import { getSiteFeedGroup, taxonomyRelationFor } from '../../payload/site-runtime.js';

/** The taxonomy collection the feed group declares, if any. */
function feedTaxonomyCollection(): string | undefined {
  const feed = getSiteFeedGroup();
  return feed ? taxonomyRelationFor(feed.collectionSlug)?.collection : undefined;
}

/** Query all post category documents from Payload and resolve inline macros. */
async function queryPostCategories(collection: string): Promise<PostCategoryEntry[]> {
  const payload = await getPayloadClient();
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

type CachedPostCategories = (collection: string) => Promise<PostCategoryEntry[]>;

// The taxonomy slug is only known once the site runtime is installed, so build
// the cached reader lazily and tag it with the collection it actually reads. A
// site that renames its categories starts from a fresh cache entry, and its
// writes invalidate `collection-<slug>` through the shared cache hooks.
let cached: { collection: string; reader: CachedPostCategories } | undefined;

function cachedPostCategories(collection: string): CachedPostCategories {
  if (cached?.collection !== collection) {
    const cache = postCategoryCache(collection);
    cached = {
      collection,
      reader: unstable_cache(queryPostCategories, cache.keyParts, {
        tags: cache.tags,
        revalidate: false,
      }),
    };
  }
  return cached.reader;
}

/** Returns all post categories, sorted by `sortOrder`. Always served from cache; categories have no draft mode. */
export async function getCmsPostCategories(): Promise<PostCategoryEntry[]> {
  const collection = feedTaxonomyCollection();
  if (!collection) return [];
  return cachedPostCategories(collection)(collection);
}
