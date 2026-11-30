/**
 * CMS query helpers for fetching and caching blog posts.
 */

import { unstable_cache } from 'next/cache';
import { resolveMacrosInValue } from '../macros/macros.js';
import { getPayloadClient } from './client.js';
import { getCmsMacros } from './macros.js';
import { toPost } from './mappers.js';
import type { PostEntry } from './types.js';

/** Query all post documents from Payload, sorted newest first, with macros resolved. */
async function queryPosts(draft = false): Promise<PostEntry[]> {
  const payload = await getPayloadClient();
  const result = await payload.find({
    collection: 'posts',
    draft,
    depth: 2,
    where: draft ? undefined : { _status: { equals: 'published' } },
    // Newest first, strictly by publication date and creation time.
    sort: ['-isoDate', '-createdAt'],
    limit: 100,
    overrideAccess: draft,
  });
  const macros = await getCmsMacros();
  return resolveMacrosInValue(result.docs, macros).map(toPost);
}

const getCachedPosts = unstable_cache(queryPosts, ['cms-posts'], {
  tags: ['collection-posts'],
  revalidate: false,
});

/** Returns all published posts, newest first, with macro values resolved. */
export function getCmsPosts(draft = false): Promise<PostEntry[]> {
  return draft ? queryPosts(true) : getCachedPosts();
}

/**
 * queryPostBySlug.
 * @param slug - The slug parameter.
 * @param draft - The draft parameter.
 */
async function queryPostBySlug(slug: string, draft = false): Promise<PostEntry | undefined> {
  const payload = await getPayloadClient();
  const result = await payload.find({
    collection: 'posts',
    draft,
    depth: 2,
    where: draft ? { slug: { equals: slug } } : { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
    limit: 1,
    overrideAccess: draft,
  });
  if (!result.docs[0]) return undefined;
  const macros = await getCmsMacros();
  return toPost(resolveMacrosInValue(result.docs[0], macros));
}

/** Module-scope wrapper: the slug argument is part of the cache key. */
const getCachedPostBySlug = unstable_cache(
  async (slug: string) => queryPostBySlug(slug),
  ['cms-post-item'],
  { tags: ['collection-posts'], revalidate: false },
);

/** Finds a single published post by its URL slug, returning undefined if not found. */
export function getCmsPostBySlug(slug: string, draft = false): Promise<PostEntry | undefined> {
  return draft ? queryPostBySlug(slug, true) : getCachedPostBySlug(slug);
}
