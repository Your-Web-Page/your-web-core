/**
 * Helper for resolving catch-all Next.js route slugs to CMS page documents,
 * section landing page globals, and route metadata.
 */

import { getCmsPage, getCmsSectionPage, getCmsSettings } from '../cms.js';
import { contentRoutes, sectionForSegment } from '../../routing/content-routes.js';
import type { ContentRoutes, ContentSectionKey } from '../../routing/content-routes.js';

/** Shape returned by {@link resolvePageContent}. */
export interface ResolvedPage {
  /** The fetched CMS page or section page, or `null` for a detail route. */
  page: Awaited<ReturnType<typeof getCmsPage>>;
  /** Whether the slug resolves to the site root. */
  isHome: boolean;
  /** All configured content routes derived from Settings. */
  routes: ContentRoutes;
  /** The raw Settings document. */
  settings: Awaited<ReturnType<typeof getCmsSettings>>;
  /** Set when the slug is a section landing page. */
  section?: ContentSectionKey;
}

/**
 * Resolves a catch-all slug to its CMS page or section landing page.
 *
 * Section roots read their content from a global and take their public URL
 * and visible name from Settings, so a route rename never needs a page edit.
 *
 * @param slug - Path segments from the Next.js `params.slug` array.
 * @param draft - Pass `true` to read from the Payload draft API.
 */
export async function resolvePageContent(slug: string[], draft: boolean): Promise<ResolvedPage> {
  const settings = await getCmsSettings(draft);
  const routes = contentRoutes(settings);

  if (slug.length === 1) {
    const section = sectionForSegment(slug[0], routes);
    if (section) {
      const sectionPage = await getCmsSectionPage(section, draft);
      return {
        page: sectionPage
          ? {
              ...sectionPage,
              slug: routes[section].slug,
              title: routes[section].label,
            }
          : null,
        isHome: false,
        routes,
        settings,
        section,
      };
    }
  }

  const page = await getCmsPage(slug.join('/'), draft);
  return { page, isHome: slug.length === 0, routes, settings };
}
