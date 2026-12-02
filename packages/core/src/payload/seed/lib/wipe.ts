/** Module for wipe (payload/seed/lib/wipe.ts). */
import type { Payload } from 'payload';
import { declaredTaxonomyCollections, getSiteRuntime } from '../../site-runtime.js';
import type { SeedTotals } from '../pack.js';

/** Core-owned collections that hold seeded data. */
const SYSTEM_SEEDED_COLLECTIONS = ['form-submissions'] as const;

/**
 * The collections a pack reports as seeded. Core never wipes a collection a
 * group merely references: only the page collection, the groups and the
 * taxonomies the pack counts are seeded content.
 */
function seededCollections(totals: SeedTotals): string[] {
  const runtime = getSiteRuntime();
  const seeded = new Set(Object.keys(totals));
  return [
    ...new Set([
      ...SYSTEM_SEEDED_COLLECTIONS,
      ...(seeded.has('macros') ? ['macros'] : []),
      ...(seeded.has('forms') ? ['forms'] : []),
      ...declaredTaxonomyCollections().filter((slug) => seeded.has(slug)),
      ...(seeded.has('pages') ? [runtime.pageSlug] : []),
      ...runtime.groups
        .filter((group) => seeded.has(group.key))
        .map((group) => group.collectionSlug),
    ]),
  ];
}

/** wipeSeedCollections. */
export async function wipeSeedCollections(
  payload: Payload,
  totals: SeedTotals,
): Promise<void> {
  for (const collection of seededCollections(totals)) {
    const existing = await payload.find({
      collection: collection as any,
      limit: 1000,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    });
    for (const doc of existing.docs as { id: string | number }[]) {
      await payload.delete({
        collection: collection as any,
        id: doc.id,
        overrideAccess: true,
        // The run rebuilds every seeded document and global after this wipe,
        // so the macro usage check would block removing the macros that the
        // still-existing globals reference.
        context: { skipMacroUsageCheck: true },
      });
    }
  }
}

/** wipeSearchIndex. */
export async function wipeSearchIndex(payload: Payload): Promise<void> {
  const results = await payload.find({
    collection: 'search',
    limit: 1000,
    pagination: false,
    overrideAccess: true,
  });
  for (const doc of results.docs) {
    await payload.delete({ collection: 'search', id: doc.id, overrideAccess: true });
  }
}
