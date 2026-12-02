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
} from '../../routing/content-routes.js';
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

const CATEGORY_COLLECTIONS: Partial<Record<string, CollectionSlug>> = {
  faqs: 'faq-categories',
  projects: 'project-types',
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

  const collection = CATEGORY_COLLECTIONS[relationTo];
  if (!collection) return '';

  const category = (await payload
    .findByID({
      collection,
      id: candidate,
      depth: 0,
      overrideAccess: true,
      disableErrors: true,
    })
    .catch(() => null)) as { title?: unknown } | null;
  return text(category?.title);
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

  const categoryValue =
    source.category || (relationTo === 'projects' ? source.type : undefined);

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

    if (collection === 'posts' && disabled.has('posts')) {
      return NextResponse.json({ docs: [], totalDocs: 0, source: 'collection' });
    }

    if (collection === 'posts') {
      const conditions: Where[] = [{ _status: { equals: 'published' } }];
      if (q) conditions.push({ or: [
        { title: { contains: q } }, { excerpt: { contains: q } },
        { 'meta.title': { contains: q } }, { 'meta.description': { contains: q } },
        { 'tags.tag': { contains: q } },
      ] });
      if (category && category.toLowerCase() !== 'all') {
        const matchedCategory = await payload.find({
          collection: 'post-categories',
          limit: 200,
          depth: 0,
          overrideAccess: true,
        });
        const wanted = category.trim().toLowerCase();
        const categoryId = matchedCategory.docs.find(
          (doc) => String(doc.title ?? '').trim().toLowerCase() === wanted,
        )?.id;
        if (!categoryId) {
          return NextResponse.json({ docs: [], totalDocs: 0, source: 'collection' });
        }
        conditions.push({ category: { equals: categoryId } });
      }
      const result = await payload.find({
        collection: 'posts', where: { and: conditions }, limit: 100,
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
