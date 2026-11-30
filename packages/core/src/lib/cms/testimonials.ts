/** Module for testimonials (lib/cms/testimonials.ts). */
import { unstable_cache } from 'next/cache';
import { lexicalToPlainText } from '../lexical/text.js';
import { resolveMacrosInValue } from '../macros/macros.js';
import { getPayloadClient } from './client.js';
import { getCmsMacros } from './macros.js';
import type { Testimonial, TestimonialSource } from './types.js';

/** Read the populated source relationship. */
function testimonialSource(value: unknown): TestimonialSource | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;

  const source = value as Record<string, unknown>;
  const name = typeof source.name === 'string' ? source.name.trim() : '';
  if (!name) return null;

  return {
    id: String(source.id ?? name),
    name,
    sortOrder:
      typeof source.sortOrder === 'number' && Number.isFinite(source.sortOrder)
        ? source.sortOrder
        : 100,
  };
}

/** queryApprovedTestimonials. */
async function queryApprovedTestimonials(draft = false): Promise<Testimonial[]> {
  const payload = await getPayloadClient();
  const result = await payload.find({
    collection: 'testimonials',
    draft,
    where: draft
      ? { approved: { equals: true } }
      : {
          and: [
            { approved: { equals: true } },
            { _status: { equals: 'published' } },
          ],
        },
    // Newest first, so a newly approved quote appears on /testimonials and in
    // the home page block (which shows only its first few).
    sort: '-createdAt',
    limit: 50,
    depth: 1,
    overrideAccess: draft,
  });
  const macros = await getCmsMacros();
  return resolveMacrosInValue(result.docs, macros).map((value) => {
    const doc = value as unknown as Record<string, unknown>;
    return {
      id: String(doc.keyId || doc.id),
      docId: String(doc.id),
      quote: lexicalToPlainText(doc.quote),
      authorName: String(doc.authorName),
      source: testimonialSource(doc.source),
      location: String(doc.location),
      approved: Boolean(doc.approved),
    };
  });
}

const getCachedApprovedTestimonials = unstable_cache(queryApprovedTestimonials, ['cms-testimonials'], {
  tags: ['collection-testimonials'],
  revalidate: false,
});

/** Returns all approved and published testimonials, newest first, with macro values resolved. */
export function getCmsApprovedTestimonials(draft = false): Promise<Testimonial[]> {
  return draft ? queryApprovedTestimonials(true) : getCachedApprovedTestimonials();
}
