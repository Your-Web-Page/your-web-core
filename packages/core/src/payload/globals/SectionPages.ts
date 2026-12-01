/**
 * The section landing pages live in globals instead of the Pages collection.
 * Their public URL, visible name and visibility come from Settings → Sections,
 * so changing a slug, label or switch needs no page edit.
 */
import type { GlobalConfig } from 'payload';
import { cmsGlobalCacheHooks } from '../../lib/cache/cms-cache.js';
import { livePreviewBreakpoints, livePreviewUrl } from '../../lib/preview/live-preview.js';
import {
  DEFAULT_CONTENT_ROUTES,
  SECTION_PAGE_GLOBALS,
  type ContentSectionKey,
} from '../../lib/routing/content-routes.js';
import { sectionPageLabel } from '../../lib/site/collection-labels.js';
import { pageLayoutField } from '../fields/pageLayout.js';

/** Re-export the shared section global slugs for callers that import them here. */
export { SECTION_PAGE_GLOBALS };

/** Build one section landing page global with the shared page blocks. */
function sectionPageGlobal({
  slug,
  section,
}: {
  slug: string;
  section: ContentSectionKey;
}): GlobalConfig {
  return {
    slug,
    label: () => sectionPageLabel(section as any),
    admin: {
      group: DEFAULT_CONTENT_ROUTES[section].label,
      livePreview: {
        url: ({ req }) =>
          livePreviewUrl({ data: {}, globalSlug: slug, payload: req.payload }),
        breakpoints: livePreviewBreakpoints,
        openByDefault: false,
      },
    },
    access: {
      read: () => true,
      update: ({ req }) => Boolean(req.user),
    },
    hooks: {
      ...cmsGlobalCacheHooks(slug),
    },
    custom: { cmsCacheHooks: true },
    // The SEO plugin adds the SEO tab (title, description, image and preview)
    // to every section page global.
    fields: [pageLayoutField],
  };
}

/** The Projects section landing page. */
export const ProjectsPage = sectionPageGlobal({
  slug: SECTION_PAGE_GLOBALS.projects,
  section: 'projects',
});

/** The Posts section landing page. */
export const PostsPage = sectionPageGlobal({
  slug: SECTION_PAGE_GLOBALS.posts,
  section: 'posts',
});

/** The Services section landing page. */
export const ServicesPage = sectionPageGlobal({
  slug: SECTION_PAGE_GLOBALS.services,
  section: 'services',
});

/** The Testimonials section landing page. */
export const TestimonialsPage = sectionPageGlobal({
  slug: SECTION_PAGE_GLOBALS.testimonials,
  section: 'testimonials',
});

/** The FAQs section landing page. */
export const FaqsPage = sectionPageGlobal({
  slug: SECTION_PAGE_GLOBALS.faqs,
  section: 'faqs',
});

/** All section page globals, ready for the Payload config. */
export const SECTION_PAGES = [
  ProjectsPage,
  PostsPage,
  ServicesPage,
  TestimonialsPage,
  FaqsPage,
];
