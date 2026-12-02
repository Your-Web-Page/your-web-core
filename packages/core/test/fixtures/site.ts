/**
 * The generic five-group site core tests build their routes, links and cache
 * plans against.
 *
 * This is a fixture, not the production site definition: the slugs and labels
 * are deliberately plain so a failing assertion points at core, not at a
 * brand. Core ships no groups of its own, so every test that needs a section
 * route must declare one here first.
 */
import type { CollectionConfig, GlobalConfig } from 'payload';
import { configureSiteRuntime } from '../../src/payload/site-runtime.js';

/** One child collection, optionally with a slug and taxonomy relationships. */
function collection(
  slug: string,
  relations: string[] = [],
  withSlug = true,
): CollectionConfig {
  return {
    slug,
    fields: [
      ...(withSlug ? [{ name: 'slug', type: 'text' as const }] : []),
      ...relations.map((relationTo, index) => ({
        name: `relation${index + 1}`,
        type: 'relationship' as const,
        relationTo,
      })),
    ],
  } as CollectionConfig;
}

/** One landing-page global. */
function landing(slug: string): GlobalConfig {
  return { slug, fields: [] } as GlobalConfig;
}

/** The groups every core test fixture declares, in declaration order. */
export const fixtureGroups = [
  {
    key: 'projects',
    label: 'Projects',
    singularLabel: 'Project',
    pluralLabel: 'Projects',
    slug: 'projects',
    page: landing('projects-page'),
    collection: collection('projects', ['project-types']),
  },
  {
    key: 'posts',
    label: 'Posts',
    singularLabel: 'Post',
    pluralLabel: 'Posts',
    slug: 'posts',
    feed: true,
    page: landing('posts-page'),
    collection: collection('posts', ['post-categories']),
  },
  {
    key: 'services',
    label: 'Services',
    singularLabel: 'Service',
    pluralLabel: 'Services',
    slug: 'services',
    page: landing('services-page'),
    collection: collection('services'),
  },
  {
    key: 'testimonials',
    label: 'Testimonials',
    singularLabel: 'Testimonial',
    pluralLabel: 'Testimonials',
    slug: 'testimonials',
    page: landing('testimonials-page'),
    // Root-only: entries render on the landing page and have no slug.
    collection: collection('testimonials', ['testimonial-sources'], false),
  },
  {
    key: 'faqs',
    label: 'FAQs',
    singularLabel: 'FAQ',
    pluralLabel: 'FAQs',
    slug: 'faq',
    page: landing('faqs-page'),
    // Root-only: entries render on the landing page and have no slug.
    collection: collection('faqs', ['faq-categories'], false),
  },
] as const;

/** Install the fixture site as the process runtime. */
export function configureFixtureSite(): void {
  configureSiteRuntime({
    pageSlug: 'pages',
    page: collection('pages'),
    groups: fixtureGroups.map((group) => ({ ...group })),
  });
}
