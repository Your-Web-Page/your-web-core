/**
 * CMS query helpers for fetching and caching FAQ groups and featured FAQ items.
 */

import { unstable_cache } from 'next/cache';
import { lexicalToPlainText, lexicalValue } from '../lexical/text.js';
import { resolveMacrosInValue } from '../macros/macros.js';
import { getPayloadClient } from './client.js';
import { getCmsMacros } from './macros.js';
import type { FaqGroup, FaqItem } from './types.js';

/** Query FAQ documents from Payload, resolve macros, and group them by category. */
async function queryFaqGroups(draft = false): Promise<FaqGroup[]> {
  const payload = await getPayloadClient();
  const [result, categories] = await Promise.all([
    payload.find({
      collection: 'faqs',
      draft,
      sort: 'sortOrder',
      limit: 200,
      depth: 1,
      where: draft ? undefined : { _status: { equals: 'published' } },
      overrideAccess: draft,
    }),
    // The taxonomy is site-owned; a site without it still renders its FAQs,
    // grouped by the legacy `groupTitle` value. A real query failure is not
    // swallowed: only the missing collection falls back.
    payload.collections?.['faq-categories']
      ? payload.find({
          collection: 'faq-categories',
          draft: false,
          sort: 'sortOrder',
          limit: 200,
          depth: 0,
          overrideAccess: true,
        })
      : Promise.resolve({ docs: [] as Record<string, unknown>[] }),
  ]);
  const categoryById = new Map<string, { title: string; slug?: string; order: number }>();
  (categories.docs as Record<string, any>[]).forEach((category, index) => {
    categoryById.set(String(category.id), {
      title: String(category.title || ''),
      slug: typeof category.slug === 'string' ? category.slug : undefined,
      order: index,
    });
  });

  const groups = new Map<string, { title: string; slug?: string; order: number; items: FaqItem[] }>();
  const macros = await getCmsMacros();

  for (const value of result.docs) {
    const doc = resolveMacrosInValue(value, macros) as unknown as Record<string, unknown>;
    const relation = doc.category;
    const categoryId =
      relation && typeof relation === 'object'
        ? String((relation as { id?: unknown }).id ?? '')
        : String(relation ?? '');
    const category = categoryById.get(categoryId);
    // `groupTitle` is the pre-categories value; it lets a site render before
    // the startup migration has linked every FAQ to a category.
    const title = category?.title || String(doc.groupTitle || 'General');
    const key = categoryId || title;
    const group = groups.get(key) ?? {
      title,
      slug: category?.slug,
      order: category?.order ?? Number.MAX_SAFE_INTEGER,
      items: [],
    };
    const item: FaqItem = {
      id: String(doc.keyId || doc.id),
      docId: String(doc.id),
      question: String(doc.question),
      answer: lexicalToPlainText(doc.answer),
      answerContent: lexicalValue(doc.answer),
      featuredOnHome: Boolean(doc.featuredOnHome),
    };
    group.items.push(item);
    groups.set(key, group);
  }

  return Array.from(groups.values())
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
    .map(({ title, slug, items }) => ({ title, slug, items }));
}

const getCachedFaqGroups = unstable_cache(queryFaqGroups, ['cms-faq-groups'], {
  tags: ['collection-faqs'],
  revalidate: false,
});

/** Returns all published FAQ groups (or draft if `draft` is true), with macro values resolved. */
export function getCmsFaqGroups(draft = false): Promise<FaqGroup[]> {
  return draft ? queryFaqGroups(true) : getCachedFaqGroups();
}

/** Returns only the FAQ items marked `featuredOnHome`, suitable for the home page block. */
export async function getCmsFeaturedFaqs(draft = false): Promise<FaqItem[]> {
  return (await getCmsFaqGroups(draft))
    .flatMap((group) => group.items)
    .filter((item) => item.featuredOnHome);
}
