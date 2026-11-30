/** Module for status (payload/seed/lib/status.ts). */
import type { Payload } from 'payload';
import type { SeedTotals } from '../pack.js';
import type { SeedStatus } from './types.js';

/** getPayloadSeedStatus. */
export async function getPayloadSeedStatus(
  payload: Payload,
  totals: SeedTotals,
): Promise<SeedStatus> {
  const [services, projectTypes, projects, postCategories, posts, faqCategories, faqs, testimonials, macros, pages, forms] =
    await Promise.all([
      payload.count({ collection: 'services', overrideAccess: true }),
      payload.count({ collection: 'project-types', overrideAccess: true }),
      payload.count({ collection: 'projects', overrideAccess: true }),
      payload.count({ collection: 'post-categories', overrideAccess: true }),
      payload.count({ collection: 'posts', overrideAccess: true }),
      payload.count({ collection: 'faq-categories', overrideAccess: true }),
      payload.count({ collection: 'faqs', overrideAccess: true }),
      payload.count({ collection: 'testimonials', overrideAccess: true }),
      payload.count({ collection: 'macros', overrideAccess: true }),
      payload.count({ collection: 'pages', overrideAccess: true }),
      payload.count({ collection: 'forms', overrideAccess: true }),
    ]);

  return {
    counts: {
      services: services.totalDocs,
      projectTypes: projectTypes.totalDocs,
      projects: projects.totalDocs,
      postCategories: postCategories.totalDocs,
      posts: posts.totalDocs,
      faqCategories: faqCategories.totalDocs,
      faqs: faqs.totalDocs,
      testimonials: testimonials.totalDocs,
      macros: macros.totalDocs,
      pages: pages.totalDocs,
      forms: forms.totalDocs,
    },
    totals,
  };
}
