/** Module for search (payload/plugins/search.ts). */
import { searchPlugin } from '@payloadcms/plugin-search';
import type { Payload, PayloadRequest } from 'payload';
import { categoryTitle } from '../../lib/cms/mappers.js';
import { lexicalToPlainText } from '../../lib/lexical/text.js';
import { SEARCH_COLLECTION_SLUGS } from '../collection-slugs.js';

/**
 * The search index stores plain text, so resolve a category relationship to its
 * title. `value` may be a populated document, an id or an ObjectId, depending
 * on where the sync runs from.
 */
async function resolveCategory(
  value: unknown,
  payload: Payload,
  req: PayloadRequest,
  collection: 'post-categories' | 'faq-categories' | 'project-types' = 'post-categories',
): Promise<string> {
  const title = categoryTitle(value);
  if (title) return title;
  if (typeof value !== 'object' || value === null) return '';

  const record = value as { id?: unknown; toString?: () => string };
  const id =
    typeof record.id === 'string'
      ? record.id
      : typeof record.toString === 'function'
        ? record.toString()
        : '';
  if (!id || id === '[object Object]') return '';

  const parent = await payload
    .findByID({
      collection,
      id,
      depth: 0,
      req,
      overrideAccess: false,
    })
    .catch(() => null);
  return parent ? String(parent.title) : '';
}

/** createSearchPlugin. */
export function createSearchPlugin(
  options: { collections?: readonly string[] } = {},
) {
  return searchPlugin({
    collections: [...(options.collections ?? SEARCH_COLLECTION_SLUGS)],
    defaultPriorities: {
      pages: 20,
      services: 15,
      projects: 12,
      posts: 10,
      faqs: 8,
    },
    beforeSync: async ({ collectionSlug, originalDoc, payload, req, searchDoc }) => ({
      ...searchDoc,
      // FAQs use `question`/`keyId` instead of `title`/`slug`; map them so the
      // index has usable result labels and links.
      title: searchDoc.title || originalDoc?.question || originalDoc?.title,
      category:
        collectionSlug === 'posts'
          ? await resolveCategory(originalDoc?.category, payload, req)
          : collectionSlug === 'faqs'
            ? await resolveCategory(originalDoc?.category, payload, req, 'faq-categories')
            : collectionSlug === 'projects'
              ? await resolveCategory(originalDoc?.type, payload, req, 'project-types')
              : categoryTitle(originalDoc?.category),
      excerpt:
        lexicalToPlainText(originalDoc?.excerpt) ||
        lexicalToPlainText(originalDoc?.summary) ||
        lexicalToPlainText(originalDoc?.short) ||
        lexicalToPlainText(originalDoc?.answer).slice(0, 300),
      slug: originalDoc?.slug || originalDoc?.keyId,
    }),
    searchOverrides: {
      // The index is internal and the public search route reads it with
      // overrideAccess. Without this, Payload's own /api/search would expose
      // every indexed document to anonymous REST callers.
      access: {
        read: ({ req }) => Boolean(req.user),
      },
      admin: { group: 'System' },
      fields: ({ defaultFields }) => [
        ...defaultFields,
        { name: 'category', type: 'text' },
        { name: 'excerpt', type: 'textarea' },
        { name: 'slug', type: 'text' },
      ],
    },
  });
}
