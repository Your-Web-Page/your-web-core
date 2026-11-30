/** Core implementation for api/search. Mounted by the site's thin Next route binding. */
/** Module for route (app/api/search/route.ts). */
import { type Where } from 'payload';
import { getPayloadClient } from '../../cms/client.js';
import { toPost } from '../../cms/mappers.js';
import {
  CONTENT_SECTION_KEYS,
  contentRoutesWithDefaults,
  type ContentSectionKey,
} from '../../routing/content-routes.js';
import { type NextRequest, NextResponse } from 'next/server';

/** GET. */
export async function GET(request: NextRequest): Promise<Response> {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get('q')?.trim() || '';
  const collection = searchParams.get('collection')?.trim() || 'posts';
  const category = searchParams.get('category')?.trim() || '';

  const payload = await getPayloadClient();

  try {
    // A section can be switched off in Settings; when it is, nothing from
    // that collection should surface in search results.
    const settings = await payload
      .findGlobal({ slug: 'settings', depth: 0, overrideAccess: true })
      .catch(() => null);
    const routes = contentRoutesWithDefaults(settings);
    const disabled = new Set<ContentSectionKey>(
      CONTENT_SECTION_KEYS.filter((section) => routes[section].enabled === false),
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
      if (category && category !== 'All') {
        const matchedCategory = await payload.find({
          collection: 'post-categories',
          where: { title: { equals: category } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        });
        const categoryId = matchedCategory.docs[0]?.id;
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

    const andConditions: Where[] = [];

    if (collection) {
      andConditions.push({
        'doc.relationTo': {
          equals: collection,
        },
      });
    }

    if (q) {
      andConditions.push({
        or: [
          { title: { contains: q } },
          { excerpt: { contains: q } },
        ],
      });
    }

    if (category && category !== 'All') {
      andConditions.push({
        category: {
          equals: category,
        },
      });
    }

    const where: Where = andConditions.length > 0 ? { and: andConditions } : {};

    const searchResults = await payload.find({
      collection: 'search',
      where,
      limit: 100,
      depth: 1,
      overrideAccess: true,
    });

    const searchDocs = searchResults.docs.filter((item: any) => {
      const relationTo = item.doc?.relationTo;
      return !CONTENT_SECTION_KEYS.includes(relationTo) || !disabled.has(relationTo);
    });

    if (searchDocs.length > 0) {
      const docs = searchDocs
        .map((item: any) => {
          const populated = typeof item.doc?.value === 'object' ? item.doc.value : null;
          if (populated) return populated;
          return {
            id: item.id,
            title: item.title,
            slug: item.slug || item.doc?.value || '',
            category: item.category || 'Guide',
            excerpt: item.excerpt || '',
            tags: [],
            publishDate: '',
            readTime: 5,
            sections: [],
          };
        })
        .filter(Boolean);

      return NextResponse.json({
        docs,
        totalDocs: docs.length,
        source: 'payload-search-plugin',
      });
    }

    return NextResponse.json({ docs: [], totalDocs: 0, source: 'payload-search-plugin' });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Search failed' },
      { status: 500 }
    );
  }
}
