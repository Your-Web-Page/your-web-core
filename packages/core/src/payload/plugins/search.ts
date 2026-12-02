/** Module for search (payload/plugins/search.ts). */
import { searchPlugin } from '@payloadcms/plugin-search';
import type { CollectionSlug, Payload, PayloadRequest } from 'payload';
import { categoryTitle } from '../../lib/cms/mappers.js';
import { lexicalToPlainText } from '../../lib/lexical/text.js';
import { SEARCH_COLLECTION_SLUGS } from '../collection-slugs.js';
import { taxonomyRelationFor } from '../site-runtime.js';

/**
 * The search index stores plain text, so resolve a category relationship to its
 * title. `value` may be a populated document, an id or an ObjectId, depending
 * on where the sync runs from.
 */
async function resolveCategory(
  value: unknown,
  payload: Payload,
  req: PayloadRequest,
  collection: string,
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
      collection: collection as CollectionSlug,
      id,
      depth: 0,
      req,
      overrideAccess: false,
    })
    .catch(() => null);
  if (!parent) return '';
  const resolved = parent as { title?: unknown; name?: unknown };
  return String(resolved.title ?? resolved.name ?? '');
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
    beforeSync: async ({ collectionSlug, originalDoc, payload, req, searchDoc }) => {
      // The declared group collection names both the field and the taxonomy
      // collection, so a site can rename or replace either without a core
      // change. FAQs still use `question`/`keyId` instead of `title`/`slug`.
      const relation = taxonomyRelationFor(collectionSlug);
      return {
        ...searchDoc,
        title: searchDoc.title || originalDoc?.question || originalDoc?.title,
        category: relation
          ? await resolveCategory(originalDoc?.[relation.field], payload, req, relation.collection)
          : categoryTitle(originalDoc?.category),
        excerpt:
          lexicalToPlainText(originalDoc?.excerpt) ||
          lexicalToPlainText(originalDoc?.summary) ||
          lexicalToPlainText(originalDoc?.short) ||
          lexicalToPlainText(originalDoc?.answer).slice(0, 300),
        slug: originalDoc?.slug || originalDoc?.keyId,
      };
    },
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
