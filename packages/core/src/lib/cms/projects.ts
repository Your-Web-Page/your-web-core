/**
 * CMS query helpers for fetching and caching portfolio projects.
 */

import { unstable_cache } from 'next/cache';
import { resolveMacrosInValue } from '../macros/macros.js';
import { getPayloadClient } from './client.js';
import { getCmsMacros } from './macros.js';
import { toProject } from './mappers.js';
import type { Project } from './types.js';

/** Query all project documents from Payload, sorted by `sortOrder`, with macros resolved. */
async function queryProjects(draft = false): Promise<Project[]> {
  const payload = await getPayloadClient();
  const result = await payload.find({
    collection: 'projects',
    draft,
    depth: 1,
    sort: 'sortOrder',
    limit: 100,
    where: draft ? undefined : { _status: { equals: 'published' } },
    overrideAccess: draft,
  });
  const macros = await getCmsMacros();
  return resolveMacrosInValue(result.docs, macros).map(toProject);
}

const getCachedProjects = unstable_cache(queryProjects, ['cms-projects'], {
  tags: ['collection-projects'],
  revalidate: false,
});

/** Returns all published projects, sorted by `sortOrder`, with macro values resolved. */
export function getCmsProjects(draft = false): Promise<Project[]> {
  return draft ? queryProjects(true) : getCachedProjects();
}

/**
 * queryProjectBySlug.
 * @param slug - The slug parameter.
 * @param draft - The draft parameter.
 */
async function queryProjectBySlug(slug: string, draft = false): Promise<Project | undefined> {
  const payload = await getPayloadClient();
  const result = await payload.find({
    collection: 'projects',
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
  return toProject(resolveMacrosInValue(result.docs[0], macros));
}

/** Module-scope wrapper: the slug argument is part of the cache key. */
const getCachedProjectBySlug = unstable_cache(
  async (slug: string) => queryProjectBySlug(slug),
  ['cms-project'],
  { tags: ['collection-projects'], revalidate: false },
);

/** Finds a single published project by its URL slug, returning undefined if not found. */
export function getCmsProjectBySlug(slug: string, draft = false): Promise<Project | undefined> {
  return draft ? queryProjectBySlug(slug, true) : getCachedProjectBySlug(slug);
}
