/** Handler for `api/core/admin/resolve-document`, called by the universal API dispatcher. */
import { getPayloadClient } from '../../cms/client.js';
import { headers } from 'next/headers';
import { type NextRequest, NextResponse } from 'next/server';
import {
  contentRoutesWithDefaults,
  sectionForSegment,
} from '../../../routing/content-routes.js';
import {
  getSiteGroup,
  getSiteRuntime,
} from '../../../payload/site-runtime.js';

/** GET. */
export async function GET(request: NextRequest): Promise<Response> {
  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: await headers() });

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rawPath = request.nextUrl.searchParams.get('path') || '/';
  const cleanPath = rawPath.split('?')[0].split('#')[0].replace(/^\/+|\/+$/g, '');
  const segments = cleanPath ? cleanPath.split('/').filter(Boolean) : [];

  const settings = await payload
    .findGlobal({ slug: 'settings', depth: 0, overrideAccess: true })
    .catch(() => null);
  const routes = contentRoutesWithDefaults(settings);
  const section = segments[0] ? sectionForSegment(segments[0], routes) : null;

  const runtime = getSiteRuntime();
  const pageCollection = runtime.pageSlug;
  // Section roots are globals, not page documents.
  if (segments.length === 1 && section) {
    const group = getSiteGroup(section);
    return NextResponse.json({
      collection: null,
      id: null,
      title: routes[section].label,
      editUrl: `/admin/globals/${group?.pageSlug ?? section}`,
    });
  }

  let targetCollection = pageCollection;
  let targetSlug = 'home';

  if (segments.length === 0) {
    targetCollection = pageCollection;
    targetSlug = 'home';
  } else if (segments.length === 2 && section) {
    const group = getSiteGroup(section);
    if (group) {
      targetCollection = group.collectionSlug;
      targetSlug = segments[1];
    } else {
      targetCollection = pageCollection;
      targetSlug = segments.join('/');
    }
  } else if (segments.length === 1) {
    targetCollection = pageCollection;
    targetSlug = segments[0];
  } else {
    targetCollection = pageCollection;
    targetSlug = segments.join('/');
  }

  try {
    // Match the catch-all renderer, which gives CMS pages precedence over detail routes.
    if (targetCollection !== pageCollection) {
      const page = await payload.find({
        collection: pageCollection as any,
        where: { slug: { equals: cleanPath } },
        limit: 1,
        draft: true,
        overrideAccess: true,
        pagination: false,
      });
      if (page.docs.length > 0) {
        const doc = page.docs[0] as Record<string, any>;
        return NextResponse.json({
          collection: pageCollection,
          id: String(doc.id),
          title: String(doc.title || cleanPath),
          editUrl: `/admin/collections/${pageCollection}/${doc.id}`,
        });
      }
    }

    const result = await payload.find({
      collection: targetCollection as any,
      where: { slug: { equals: targetSlug } },
      limit: 1,
      draft: true,
      overrideAccess: true,
      pagination: false,
    });

    if (result.docs.length > 0) {
      const doc = result.docs[0] as Record<string, any>;
      return NextResponse.json({
        collection: targetCollection,
        id: String(doc.id),
        title: String(doc.title || doc.name || targetSlug),
        editUrl: `/admin/collections/${targetCollection}/${doc.id}`,
      });
    }

    return NextResponse.json({
      collection: null,
      id: null,
      title: null,
      editUrl: null,
    });
  } catch (error) {
    return NextResponse.json({
      collection: null,
      id: null,
      title: null,
      editUrl: null,
      error: error instanceof Error ? error.message : 'Failed to resolve document',
    });
  }
}
