/** Module for wipe (payload/seed/lib/wipe.ts). */
import type { Payload } from 'payload';
import { getSiteRuntime } from '../../site-runtime.js';

/** SeedableCollection type. */
type SeedableCollection =
  | 'form-submissions'
  | 'forms'
  | 'pages'
  | 'services'
  | 'projects'
  | 'project-types'
  | 'posts'
  | 'post-categories'
  | 'faq-categories'
  | 'faqs'
  | 'testimonials'
  | 'testimonial-sources'
  | 'macros';

/** System collections that are not part of the declared page/group pairs. */
const SYSTEM_SEEDED_COLLECTIONS = [
  'form-submissions',
  'project-types',
  'post-categories',
  'faq-categories',
  'testimonial-sources',
  'macros',
  'forms',
] as const;

/** The page collection plus every declared group, resolved at seed time. */
function seededCollections(): string[] {
  const runtime = getSiteRuntime();
  return [
    ...SYSTEM_SEEDED_COLLECTIONS,
    runtime.pageSlug,
    ...runtime.groups.map((group) => group.collectionSlug),
  ];
}

/** wipeSeedCollections. */
export async function wipeSeedCollections(payload: Payload): Promise<void> {
  for (const collection of seededCollections()) {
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
