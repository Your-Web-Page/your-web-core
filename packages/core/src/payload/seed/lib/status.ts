/** Module for status (payload/seed/lib/status.ts). */
import type { Payload } from 'payload';
import { declaredTaxonomyCollections, getSiteRuntime } from '../../site-runtime.js';
import type { SeedPack, SeedTotals } from '../pack.js';
import type { SeedStatus } from './types.js';

/** Compare one count shape against the seed's declared totals. */
export function findSeedCountMismatches<T extends object>(
  counts: T,
  totals: SeedTotals,
): string[] {
  const observed = counts as Record<string, unknown>;
  return Object.keys(totals).flatMap((key) =>
    observed[key] === totals[key]
      ? []
      : [`${key} expected ${totals[key]}, got ${observed[key] ?? 'missing'}`],
  );
}

/**
 * Count every seeded collection: core's system collections, the declared page
 * and group collections, and the taxonomies those groups reference. Keys are
 * the group keys and taxonomy collection slugs the site declared, so core
 * keeps no list of content collections.
 */
export async function getPayloadSeedStatus(
  payload: Payload,
  totals: SeedTotals,
): Promise<SeedStatus> {
  const runtime = getSiteRuntime();
  const taxonomyCollections = declaredTaxonomyCollections();
  const [macros, pages, forms, groupCounts, taxonomyCounts] = await Promise.all([
    payload.count({ collection: 'macros', overrideAccess: true }),
    payload.count({ collection: runtime.pageSlug as any, overrideAccess: true }),
    payload.count({ collection: 'forms', overrideAccess: true }),
    Promise.all(
      runtime.groups.map(
        async (group) =>
          [
            group.key,
            (
              await payload.count({
                collection: group.collectionSlug as any,
                overrideAccess: true,
              })
            ).totalDocs,
          ] as const,
      ),
    ),
    Promise.all(
      taxonomyCollections.map(
        async (collection) =>
          [
            collection,
            (await payload.count({ collection: collection as any, overrideAccess: true }))
              .totalDocs,
          ] as const,
      ),
    ),
  ]);

  return {
    counts: {
      macros: macros.totalDocs,
      pages: pages.totalDocs,
      forms: forms.totalDocs,
      ...Object.fromEntries(groupCounts),
      ...Object.fromEntries(taxonomyCounts),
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

  // Every declared group collection is indexed, including root-only groups
  // such as testimonials. Count the same surfaces the search plugin receives.
  const expectedSearch = getSiteRuntime().groups.reduce(
    (total, group) => total + (status.counts[group.key] ?? 0),
    status.counts.pages ?? 0,
  );
  const search = await payload.count({ collection: 'search', overrideAccess: true });
  if (search.totalDocs !== expectedSearch) {
    mismatches.push(`search expected ${expectedSearch}, got ${search.totalDocs}`);
  }

  for (const group of getSiteRuntime().groups) {
    const section = (await payload
      .findGlobal({ slug: group.pageSlug as never, depth: 0, overrideAccess: true })
      .catch(() => null)) as { layout?: unknown[] } | null;
    if (!Array.isArray(section?.layout) || section.layout.length === 0) {
      mismatches.push(`${group.pageSlug} has no seeded layout`);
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
