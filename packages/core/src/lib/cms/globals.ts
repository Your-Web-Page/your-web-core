/**
 * CMS query helpers for site-wide globals (settings, navigation, and footer).
 */

import { unstable_cache } from 'next/cache';
import type { ContentSectionKey } from '../routing/content-routes.js';
import { contentRoutesWithDefaults } from '../routing/content-routes.js';
import { SECTION_PAGE_GLOBALS } from '../../payload/globals/SectionPages.js';
import { getSiteGroup } from '../../payload/site-runtime.js';
import { resolveContact } from '../site/contact.js';
import { resolveMacrosInValue } from '../macros/macros.js';
import { getPayloadClient } from './client.js';
import { getCmsMacros } from './macros.js';

/** Query the Settings global from Payload and merge resolved macros, contact info, and route defaults. */
async function querySettings(draft = false): Promise<any> {
  const payload = await getPayloadClient();
  const [settings, macros] = await Promise.all([
    payload.findGlobal({ slug: 'settings', draft, depth: 1, overrideAccess: draft }),
    getCmsMacros(),
  ]);

  const resolved = resolveMacrosInValue(settings, macros);
  const contact = resolveContact(macros, resolved?.location);
  // The wordmark stays short on the site; SEO surfaces (meta titles, Open Graph
  // site name, JSON-LD name) use the fuller business name when one is set.
  const seoName =
    (typeof resolved?.seoName === 'string' ? resolved.seoName.trim() : '') ||
    (typeof resolved?.brand === 'string' ? resolved.brand.trim() : '');

  // Contact details live in Macros. They are merged back onto Settings so the
  // header, footer, JSON-LD, feeds and emails keep one stable shape.
  return {
    ...resolved,
    seoName,
    ...contact,
    contentRoutes: contentRoutesWithDefaults(resolved),
  };
}

const getCachedSettings = unstable_cache(() => querySettings(false), ['cms-global-settings-v3'], {
  tags: ['global-settings'],
  revalidate: false,
});

/** Fetch Settings (with macros and contact details resolved) from the CMS or cache. */
export function getCmsSettings(draft = false): Promise<any> {
  return draft ? querySettings(true) : getCachedSettings();
}

/** Query a Payload global at depth 2 and resolve any inline macros. */
async function queryGlobalWithMacros(slug: string, draft = false): Promise<any> {
  const payload = await getPayloadClient();
  const [doc, macros] = await Promise.all([
    payload.findGlobal({ slug, draft, depth: 2, overrideAccess: draft } as any),
    getCmsMacros(),
  ]);
  return resolveMacrosInValue(doc, macros);
}

const getCachedNavigation = unstable_cache(
  () => queryGlobalWithMacros('navigation', false),
  ['cms-global-navigation'],
  { tags: ['global-navigation'], revalidate: false },
);

/** Fetch the site Navigation global (with macros resolved) from the CMS or cache. */
export function getCmsNavigation(draft = false): Promise<any> {
  return draft ? queryGlobalWithMacros('navigation', true) : getCachedNavigation();
}

const getCachedFooter = unstable_cache(
  () => queryGlobalWithMacros('footer', false),
  ['cms-global-footer'],
  { tags: ['global-footer'], revalidate: false },
);

/** Fetch the site Footer global (with macros resolved) from the CMS or cache. */
export function getCmsFooter(draft = false): Promise<any> {
  return draft ? queryGlobalWithMacros('footer', true) : getCachedFooter();
}

/**
 * One cached reader per section landing page global. Its cache tag matches
 * the tag the global's afterChange hook revalidates.
 */
function sectionGlobalSlug(section: ContentSectionKey): string {
  return (
    getSiteGroup(section)?.pageSlug ??
    SECTION_PAGE_GLOBALS[section as keyof typeof SECTION_PAGE_GLOBALS] ??
    section
  );
}

const dynamicSectionPages = new Map<string, () => Promise<any>>();

const cachedSectionPages: Record<string, () => Promise<any>> = {
  projects: unstable_cache(
    () => queryGlobalWithMacros(SECTION_PAGE_GLOBALS.projects, false),
    ['cms-global-projects-page'],
    { tags: [`global-${SECTION_PAGE_GLOBALS.projects}`], revalidate: false },
  ),
  posts: unstable_cache(
    () => queryGlobalWithMacros(SECTION_PAGE_GLOBALS.posts, false),
    ['cms-global-posts-page'],
    { tags: [`global-${SECTION_PAGE_GLOBALS.posts}`], revalidate: false },
  ),
  services: unstable_cache(
    () => queryGlobalWithMacros(SECTION_PAGE_GLOBALS.services, false),
    ['cms-global-services-page'],
    { tags: [`global-${SECTION_PAGE_GLOBALS.services}`], revalidate: false },
  ),
  testimonials: unstable_cache(
    () => queryGlobalWithMacros(SECTION_PAGE_GLOBALS.testimonials, false),
    ['cms-global-testimonials-page'],
    { tags: [`global-${SECTION_PAGE_GLOBALS.testimonials}`], revalidate: false },
  ),
  faqs: unstable_cache(
    () => queryGlobalWithMacros(SECTION_PAGE_GLOBALS.faqs, false),
    ['cms-global-faqs-page'],
    { tags: [`global-${SECTION_PAGE_GLOBALS.faqs}`], revalidate: false },
  ),
};

/** Fetch one section landing page global (with macros resolved). */
export function getCmsSectionPage(
  section: ContentSectionKey,
  draft = false,
): Promise<any> {
  const slug = sectionGlobalSlug(section);
  if (draft) return queryGlobalWithMacros(slug, true);

  const cached = cachedSectionPages[section];
  if (cached) return cached();

  let dynamic = dynamicSectionPages.get(slug);
  if (!dynamic) {
    dynamic = unstable_cache(
      () => queryGlobalWithMacros(slug, false),
      [`cms-global-${slug}`],
      { tags: [`global-${slug}`], revalidate: false },
    );
    dynamicSectionPages.set(slug, dynamic);
  }
  return dynamic();
}
