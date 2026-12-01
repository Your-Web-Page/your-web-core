/**
 * CMS query helpers for fetching, normalizing, and caching site macro definitions.
 *
 * A macro's link is the shared CMS link field, so it either holds a custom URL
 * or points at a page, service, project or post. Both are resolved here to one
 * absolute `url` on the macro, which is what the site, the emails and the
 * rich-text renderer consume.
 */

import { unstable_cache } from 'next/cache';
import type { Payload } from 'payload';
import {
  macroHref,
  normalizeMacroKey,
  type MacroDefinition,
  type MacroMap,
} from '../macros/macros.js';
import {
  DEFAULT_CONTENT_ROUTES,
  contentRoutesWithDefaults,
  isContentSectionKey,
  publicPagePath,
  sectionPath,
  type ContentRoutes,
} from '../routing/content-routes.js';
import { linkUrl } from '../routing/links.js';
import { getSiteRuntime } from '../../payload/site-runtime.js';
import { getPayloadClient } from './client.js';

/** Public path of a populated internal relationship, or null when unusable. */
function internalMacroPath(internal: unknown, routes: ContentRoutes): string | null {
  if (!internal || typeof internal !== 'object' || Array.isArray(internal)) return null;

  const relation = internal as { relationTo?: unknown; value?: unknown };
  const relationTo = typeof relation.relationTo === 'string' ? relation.relationTo : '';
  const doc = relation.value;
  if (!relationTo || !doc || typeof doc !== 'object' || Array.isArray(doc)) return null;

  const slugValue = (doc as { slug?: unknown }).slug;
  const slug = typeof slugValue === 'string' ? slugValue.trim() : '';
  if (!slug) return null;

  const runtime = getSiteRuntime();
  if (relationTo === runtime.pageSlug) return publicPagePath(slug);
  const group = runtime.groups.find((candidate) => candidate.collectionSlug === relationTo);
  if (!group) return null;
  if (group.key === 'faqs' || group.key === 'testimonials') return null;
  return sectionPath(group.key, routes, slug);
}

/**
 * Resolve a macro's link group to a site path or URL: the selected page or
 * entry when the link is internal, otherwise the custom URL field (which may
 * itself hold a Macro block).
 */
function macroTarget(link: Record<string, unknown>, routes: ContentRoutes): string | null {
  const type = typeof link.type === 'string' ? link.type : '';
  if (type === 'section') {
    const section = link.section;
    return isContentSectionKey(section) ? sectionPath(section, routes) : null;
  }
  if (type !== 'external') {
    const internalPath = internalMacroPath(link.internal, routes);
    if (internalPath) return internalPath;
  }
  return linkUrl(link.url);
}

/** Normalize a raw CMS macro document into a MacroDefinition, or return null if invalid. */
function toMacro(value: unknown, routes: ContentRoutes): MacroDefinition | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const doc = value as Record<string, unknown>;
  const key = normalizeMacroKey(doc.key);
  const macroValue = typeof doc.value === 'string' ? doc.value.trim() : '';
  if (!key || !macroValue) return null;

  const link =
    doc.link && typeof doc.link === 'object' && !Array.isArray(doc.link)
      ? (doc.link as Record<string, unknown>)
      : {};

  // `macroHref` derives tel:/mailto: links from the current value and turns a
  // site path into a full URL, so both link modes end up as one absolute href.
  const href = macroHref({
    key,
    value: macroValue,
    url: macroTarget(link, routes) ?? undefined,
  });

  return {
    ...(doc.id !== undefined && doc.id !== null ? { id: String(doc.id) } : {}),
    key,
    value: macroValue,
    ...(typeof doc.title === 'string' && doc.title.trim() ? { title: doc.title.trim() } : {}),
    ...(href ? { url: href } : {}),
    ...(typeof link.newTab === 'boolean' ? { newTab: link.newTab } : {}),
  };
}

/** Converts an array of raw CMS macro documents into a keyed MacroMap. */
export function macrosFromDocs(
  docs: unknown[],
  routes: ContentRoutes = DEFAULT_CONTENT_ROUTES,
): MacroMap {
  const macros: MacroMap = {};
  for (const doc of docs) {
    const macro = toMacro(doc, routes);
    if (macro) macros[macro.key] = macro;
  }
  return macros;
}

/** Raw query used by email jobs, which do not run inside a Next request. */
export async function queryMacroMap(payload: Payload): Promise<MacroMap> {
  const result = await payload.find({
    collection: 'macros',
    limit: 200,
    pagination: false,
    // Depth 1 populates a macro's linked page/entry so its slug is available.
    depth: 1,
    overrideAccess: false,
  });

  // Section URLs are configurable in Settings, so resolve internal macro links
  // against the configured routes rather than the seeded defaults.
  const settings = await Promise.resolve()
    .then(() => payload.findGlobal({ slug: 'settings', depth: 0, overrideAccess: true }))
    .catch(() => null);

  return macrosFromDocs(result.docs, contentRoutesWithDefaults(settings));
}

const getCachedMacroMap = unstable_cache(
  // Use the same statically imported client as every other CMS reader. A
  // dynamic import can resolve to a second module instance, which would start
  // a second Payload initialization and re-register its Mongoose models.
  async () => queryMacroMap(await getPayloadClient()),
  ['cms-macros'],
  { tags: ['collection-macros'], revalidate: false },
);

/**
 * Returns all published macros as a keyed map, served from the Next.js cache.
 * Draft mode and email jobs bypass the cache via `queryMacroMap`.
 */
export function getCmsMacros(): Promise<MacroMap> {
  return getCachedMacroMap();
}
