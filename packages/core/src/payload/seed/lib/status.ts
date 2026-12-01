/** Module for status (payload/seed/lib/status.ts). */
import type { Payload } from 'payload';
import { SECTION_PAGE_GLOBALS } from '../../../lib/routing/content-routes.js';
import type { SeedPack, SeedTotals } from '../pack.js';
import type { SeedStatus } from './types.js';

/** Compare one count shape against the seed's declared totals. */
export function findSeedCountMismatches(
  counts: Partial<Record<keyof SeedTotals, number>>,
  totals: SeedTotals,
): string[] {
  return (Object.keys(totals) as (keyof SeedTotals)[]).flatMap((key) =>
    counts[key] === totals[key]
      ? []
      : [`${key} expected ${totals[key]}, got ${counts[key] ?? 'missing'}`],
  );
}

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

/**
 * Verify the seeded database as a whole, not just a collection count. The
 * search index should contain every seeded page and section entry, and every
 * section landing global should have its seeded layout.
 */
export async function verifyPayloadSeed(
  payload: Payload,
  totals: SeedTotals,
): Promise<{ status: SeedStatus; mismatches: string[] }> {
  const status = await getPayloadSeedStatus(payload, totals);
  const mismatches = findSeedCountMismatches(status.counts, totals);

  const expectedSearch =
    totals.pages + totals.services + totals.projects + totals.posts + totals.faqs;
  const search = await payload.count({ collection: 'search', overrideAccess: true });
  if (search.totalDocs !== expectedSearch) {
    mismatches.push(`search expected ${expectedSearch}, got ${search.totalDocs}`);
  }

  for (const globalSlug of Object.values(SECTION_PAGE_GLOBALS)) {
    const section = (await payload
      .findGlobal({ slug: globalSlug as never, depth: 0, overrideAccess: true })
      .catch(() => null)) as { layout?: unknown[] } | null;
    if (!Array.isArray(section?.layout) || section.layout.length === 0) {
      mismatches.push(`${globalSlug} has no seeded layout`);
    }
  }

  return { status, mismatches };
}

/** Verify the generic seed surfaces plus every site-owned seed check. */
export async function verifySeedPack(
  payload: Payload,
  pack: SeedPack,
): Promise<{ status: SeedStatus; mismatches: string[] }> {
  const generic = await verifyPayloadSeed(payload, pack.totals);
  const siteMismatches = pack.verify ? await pack.verify(payload) : [];
  return {
    status: generic.status,
    mismatches: [...generic.mismatches, ...siteMismatches],
  };
}
