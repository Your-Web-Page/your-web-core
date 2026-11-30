/** Collections that have public detail URLs and therefore need redirect support. */
export const REDIRECT_COLLECTION_SLUGS = ['pages', 'services', 'projects', 'posts'] as const;

/** Collections indexed by the search plugin. */
export const SEARCH_COLLECTION_SLUGS = ['pages', 'services', 'projects', 'posts', 'faqs'] as const;

/** Collections with editor-facing SEO fields. */
export const SEO_COLLECTION_SLUGS = [
  'pages',
  'services',
  'projects',
  'posts',
  'testimonials',
  'faqs',
] as const;
