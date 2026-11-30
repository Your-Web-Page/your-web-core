/** Module for services (lib/cms/services.ts). */
import { unstable_cache } from 'next/cache';
import { resolveMacrosInValue } from '../macros/macros.js';
import { getPayloadClient } from './client.js';
import { getCmsMacros } from './macros.js';
import { toService } from './mappers.js';
import type { Service } from './types.js';

/** queryServices. */
async function queryServices(draft = false): Promise<Service[]> {
  const payload = await getPayloadClient();
  const result = await payload.find({
    collection: 'services',
    draft,
    depth: 1,
    sort: 'sortOrder',
    limit: 100,
    where: draft ? undefined : { _status: { equals: 'published' } },
    overrideAccess: draft,
  });
  const macros = await getCmsMacros();
  return resolveMacrosInValue(result.docs, macros).map(toService);
}

const getCachedServices = unstable_cache(queryServices, ['cms-services'], {
  tags: ['collection-services'],
  revalidate: false,
});

/** Returns all published services, sorted by `sortOrder`, with macro values resolved. */
export function getCmsServices(draft = false): Promise<Service[]> {
  return draft ? queryServices(true) : getCachedServices();
}

/**
 * queryServiceBySlug.
 * @param slug - The slug parameter.
 * @param draft - The draft parameter.
 */
async function queryServiceBySlug(slug: string, draft = false): Promise<Service | undefined> {
  const payload = await getPayloadClient();
  const result = await payload.find({
    collection: 'services',
    draft,
    depth: 1,
    where: draft
      ? { slug: { equals: slug } }
      : { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
    limit: 1,
    overrideAccess: draft,
  });
  if (!result.docs[0]) return undefined;
  const macros = await getCmsMacros();
  return toService(resolveMacrosInValue(result.docs[0], macros));
}

/** Module-scope wrapper: unstable_cache keys on the slug argument, so creating
 * a new cached function per call only fragments the cache. */
const getCachedServiceBySlug = unstable_cache(
  async (slug: string) => queryServiceBySlug(slug),
  ['cms-service'],
  { tags: ['collection-services'], revalidate: false },
);

/** Finds a single published service by its URL slug, returning undefined if not found. */
export function getCmsServiceBySlug(slug: string, draft = false): Promise<Service | undefined> {
  return draft ? queryServiceBySlug(slug, true) : getCachedServiceBySlug(slug);
}
