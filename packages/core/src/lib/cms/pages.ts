/**
 * CMS query helpers for fetching and caching page documents.
 */

import { unstable_cache } from 'next/cache';
import { resolveMacrosInValue } from '../macros/macros.js';
import { canonicalPageSlug } from '../routing/links.js';
import { getPayloadClient } from './client.js';
import { getCmsMacros } from './macros.js';
import { getSiteRuntime } from '../../payload/site-runtime.js';

/** Query a single page document by slug from Payload and resolve inline macros. */
async function queryPage(slug: string, draft = false): Promise<any | null> {
  const payload = await getPayloadClient();
  const normalized = canonicalPageSlug(slug || 'home');

  const result = await payload.find({
    collection: getSiteRuntime().pageSlug as any,
    draft,
    where: draft
      ? { slug: { equals: normalized } }
      : { and: [{ slug: { equals: normalized } }, { _status: { equals: 'published' } }] },
    limit: 1,
    depth: 2,
    overrideAccess: draft,
  });
  const doc = result.docs[0] as Record<string, any> | undefined;
  if (!doc) return null;

  return resolveMacrosInValue(
    { ...doc, slug: canonicalPageSlug(String(doc.slug ?? normalized)) },
    await getCmsMacros(),
  );
}

/** Module-scope wrapper: the normalized slug argument is part of the cache key. */
const getCachedPage = unstable_cache(
  async (slug: string) => queryPage(slug),
  ['cms-page'],
  { tags: ['collection-pages', `collection-${getSiteRuntime().pageSlug}`], revalidate: false },
);

/** Fetch a single published (or draft) page by slug with macros resolved. */
export function getCmsPage(slug: string, draft = false): Promise<any | null> {
  const normalized = canonicalPageSlug(slug || 'home');
  return draft ? queryPage(normalized, true) : getCachedPage(normalized);
}
/** queryPages. */
async function queryPages(draft = false): Promise<any[]> {
  const payload = await getPayloadClient();
  const result = await payload.find({
    collection: getSiteRuntime().pageSlug as any,
    draft,
    sort: 'slug',
    limit: 100,
    where: draft ? undefined : { _status: { equals: 'published' } },
    pagination: false,
    overrideAccess: draft,
  });
  const pages = resolveMacrosInValue(result.docs as any[], await getCmsMacros());

  return pages.flatMap((page: Record<string, any>) => {
    const slug = canonicalPageSlug(String(page.slug ?? ''));
    return slug ? [{ ...page, slug }] : [];
  });
}

const getCachedPages = unstable_cache(queryPages, ['cms-pages'], {
  tags: ['collection-pages', `collection-${getSiteRuntime().pageSlug}`],
  revalidate: false,
});

/** Fetch all published (or draft) pages sorted by slug with macros resolved. */
export function getCmsPages(draft = false): Promise<any[]> {
  return draft ? queryPages(true) : getCachedPages();
}
