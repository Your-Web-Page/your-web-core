/** Handler for `api/core/search`, called by the universal API dispatcher. */
import { type CollectionSlug, type Payload, type Where } from 'payload';
import { getPayloadClient } from '../../cms/client.js';
import { categoryTitle, toPost } from '../../cms/mappers.js';
import { lexicalToPlainText } from '../../lexical/text.js';
import {
  contentSectionKeys,
  contentRoutesWithDefaults,
  feedGroup,
  type ContentSectionKey,
} from '../../../routing/content-routes.js';
import { getSiteGroup, taxonomyRelationFor } from '../../../payload/site-runtime.js';
import { type NextRequest, NextResponse } from 'next/server';

type PayloadReader = Pick<Payload, 'findByID'>;

/** One document returned by the search plugin's internal index. */
export type SearchIndexItem = {
  id: string | number;
  title?: unknown;
  slug?: unknown;
  category?: unknown;
  excerpt?: unknown;
  doc?: { relationTo?: unknown; value?: unknown } | null;
};

/** A search result that can be linked to a public route. */
export type PublicSearchDocument = {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  tags: string[];
  publishDate: string;
  readTime: number;
  sections: unknown[];
};

const OBJECT_ID = /^[a-f0-9]{24}$/i;

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function publicTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((tag) => {
    if (typeof tag === 'string') return [tag];
    if (tag && typeof tag === 'object' && typeof (tag as { tag?: unknown }).tag === 'string') {
      return [(tag as { tag: string }).tag];
    }
    return [];
  });
}

function relationId(value: unknown): string | number | null {
  if (typeof value === 'string' || typeof value === 'number') return value;
  if (!value || typeof value !== 'object') return null;

  const id = (value as { id?: unknown }).id;
  if (typeof id === 'string' || typeof id === 'number') return id;

  const stringValue = String(value);
  return stringValue && stringValue !== '[object Object]' ? stringValue : null;
}

async function categoryLabel(
  value: unknown,
  item: SearchIndexItem,
  payload: PayloadReader,
  relationTo: string,
): Promise<string> {
  const populated = categoryTitle(value);
  if (populated) return populated;

  const candidate = text(value) || text(item.category);
  if (!candidate || !OBJECT_ID.test(candidate)) return candidate;

  // The group's own declaration names the taxonomy collection; core keeps no
  // map of section names to taxonomy slugs.
  const collection = taxonomyRelationFor(relationTo)?.collection;
  if (!collection) return '';

  const category = (await payload
    .findByID({
      collection: collection as CollectionSlug,
      id: candidate,
      depth: 0,
      overrideAccess: true,
      disableErrors: true,
    })
    .catch(() => null)) as { title?: unknown; name?: unknown } | null;
  return text(category?.title) || text(category?.name);
}

async function normalizeSearchDocument(
  source: Record<string, unknown>,
  item: SearchIndexItem,
  payload: PayloadReader,
  relationTo: string,
): Promise<PublicSearchDocument | null> {
  if (typeof source._status === 'string' && source._status !== 'published') return null;

  const title = text(source.title) || text(source.question) || text(item.title);
  const slug = text(source.slug) || text(source.keyId) || text(item.slug);
  if (!title || !slug) return null;

  const excerpt = (
    text(source.excerpt) ||
    text(source.summary) ||
    text(source.short) ||
    lexicalToPlainText(source.answer).trim() ||
    text(item.excerpt)
  ).slice(0, 300);

  // A section stores its taxonomy in whatever field its collection declares;
  // `category` remains the fallback for older index rows.
  const relationField = taxonomyRelationFor(relationTo)?.field;
  const categoryValue =
    (relationField ? source[relationField] : undefined) ||
    source.category ||
    source.type;

  return {
    id: String(source.id ?? item.id),
    title,
    slug,
    category: await categoryLabel(categoryValue, item, payload, relationTo),
    excerpt,
    tags: publicTags(source.tags),
    publishDate: text(source.publishDate),
    readTime: 5,
    sections: [],
  };
}

/** Filter already-normalized results so stale index rows still search correctly. */
export function filterPublicSearchDocuments(
  docs: PublicSearchDocument[],
  q: string,
  category: string,
): PublicSearchDocument[] {
  const query = q.trim().toLowerCase();
  const categoryFilter = category.trim().toLowerCase();

  return docs.filter((doc) => {
    if (
      categoryFilter &&
      categoryFilter !== 'all' &&
      doc.category.toLowerCase() !== categoryFilter
    ) {
      return false;
    }

    if (!query) return true;
    return [doc.title, doc.slug, doc.category, doc.excerpt, ...doc.tags]
      .join('\n')
      .toLowerCase()
      .includes(query);
  });
}

/**
 * Resolve a search-index row into a public document. Older seed rows may store
 * only the related document id, and FAQ rows index `question` rather than
 * `title`; both are normalized here so the public API never returns an id as a
 * slug or a result without a title.
 */
export async function resolveSearchDocument(
  item: SearchIndexItem,
  payload: PayloadReader,
): Promise<PublicSearchDocument | null> {
  const relationTo = text(item.doc?.relationTo);
  const raw = item.doc?.value;
  let source =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;

  if (!source && relationTo) {
    const id = relationId(raw);
    if (id !== null) {
      source = (await payload
        .findByID({
          collection: relationTo as CollectionSlug,
          id,
          depth: 0,
          overrideAccess: true,
          disableErrors: true,
        })
        .catch(() => null)) as Record<string, unknown> | null;
    }
  }

  return source ? normalizeSearchDocument(source, item, payload, relationTo) : null;
}

/** GET. */
export async function GET(request: NextRequest): Promise<Response> {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get('q')?.trim() || '';
    const declared = contentSectionKeys();
    const feedKey = feedGroup()?.key;
    const collection =
      searchParams.get('collection')?.trim() || feedKey || declared[0] || '';
  const category = searchParams.get('category')?.trim() || '';

  try {
    const payload = await getPayloadClient();

    // A section can be switched off in Settings; when it is, nothing from
    // that collection should surface in search results.
    const settings = await payload
      .findGlobal({ slug: 'settings', depth: 0, overrideAccess: true })
      .catch(() => null);
    const routes = contentRoutesWithDefaults(settings);
    const disabled = new Set<ContentSectionKey>(
      declared.filter((section) => routes[section].enabled === false),
    );

    // The feed group gets a direct collection query: its dated entries need
    // the published fields the search index does not store. Everything else
    // reads the index below.
    const feedCollection = feedGroup();
    const feedGroupDefinition =
      feedCollection?.key === collection ? getSiteGroup(collection) : undefined;
    const feedTaxonomy = feedGroupDefinition
      ? taxonomyRelationFor(feedGroupDefinition.collectionSlug)
      : undefined;

    if (feedGroupDefinition && disabled.has(collection)) {
      return NextResponse.json({ docs: [], totalDocs: 0, source: 'collection' });
    }

    if (feedGroupDefinition) {
      const conditions: Where[] = [{ _status: { equals: 'published' } }];
      if (q) conditions.push({ or: [
        { title: { contains: q } }, { excerpt: { contains: q } },
        { 'meta.title': { contains: q } }, { 'meta.description': { contains: q } },
        { 'tags.tag': { contains: q } },
      ] });
      if (category && category.toLowerCase() !== 'all' && feedTaxonomy) {
        const matchedCategory = await payload.find({
          collection: feedTaxonomy.collection as CollectionSlug,
          limit: 200,
          depth: 0,
          overrideAccess: true,
        });
        const wanted = category.trim().toLowerCase();
        const categoryId = matchedCategory.docs.find(
          (doc) =>
            String((doc as { title?: unknown }).title ?? '').trim().toLowerCase() === wanted,
        )?.id;
        if (!categoryId) {
          return NextResponse.json({ docs: [], totalDocs: 0, source: 'collection' });
        }
        conditions.push({ [feedTaxonomy.field]: { equals: categoryId } });
      }
      const result = await payload.find({
        collection: feedGroupDefinition.collectionSlug as CollectionSlug,
        where: { and: conditions }, limit: 100,
        depth: 1, sort: ['-isoDate', '-createdAt'], overrideAccess: false,
      });
      return NextResponse.json({
        docs: result.docs.map((doc) => toPost(doc)),
        totalDocs: result.totalDocs,
        source: 'collection',
      });
    }

    // Search filters are applied after normalization: older index rows do
    // not contain FAQ questions or project types, so filtering the index
    // directly would hide matching documents. Fetch the full index so a
    // filtered result is never truncated by a fixed page size.
    const where: Where = {
      'doc.relationTo': {
        equals: collection,
      },
    };

    const searchResults = await payload.find({
      collection: 'search',
      where,
      pagination: false,
      depth: 1,
      overrideAccess: true,
    });

    const searchDocs = (searchResults.docs as SearchIndexItem[]).filter((item) => {
      const relationTo = text(item.doc?.relationTo);
      return !declared.includes(relationTo) ||
        !disabled.has(relationTo as ContentSectionKey);
    });

    if (searchDocs.length > 0) {
      const resolved = await Promise.all(
        searchDocs.map((item) => resolveSearchDocument(item, payload)),
      );
      const normalized = resolved.filter(
        (item): item is PublicSearchDocument => item !== null,
      );
      const docs = filterPublicSearchDocuments(normalized, q, category);

      return NextResponse.json({
        docs,
        totalDocs: docs.length,
        source: 'payload-search-plugin',
      });
    }

    return NextResponse.json({ docs: [], totalDocs: 0, source: 'payload-search-plugin' });
  } catch (error) {
    console.error('[api/search]', error);
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
