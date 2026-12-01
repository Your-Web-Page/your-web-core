/**
 * Universal dispatcher for the site's non-Payload API.
 *
 * A site mounts one optional catch-all route at `/api/core/[[...slug]]` and
 * delegates every method here. Payload gets its own single catch-all at
 * `(payload)/api/[[...slug]]`; this dispatcher never handles Payload collections
 * or admin traffic, so the two catch-alls do not overlap.
 *
 * The registry below is the only custom-route table: it decides both dispatch
 * and the `Allow` header returned for a wrong method. These endpoints are
 * same-origin only, so no CORS preflight surface is advertised.
 */
import { type NextRequest, NextResponse } from 'next/server';
import { GET as adminResolveDocumentGet } from './routes/admin-resolve-document.js';
import { GET as adminSessionGet } from './routes/admin-session.js';
import { GET as draftDisableGet } from './routes/draft-disable.js';
import { GET as draftEnableGet } from './routes/draft-enable.js';
import { POST as postsPublishPost } from './routes/posts-publish.js';
import { POST as postsSendPost } from './routes/posts-send.js';
import { POST as postsSubscribePost } from './routes/posts-subscribe.js';
import { POST as postsUnsubscribePost } from './routes/posts-unsubscribe.js';
import { POST as publishingPreviewPost } from './routes/publishing-preview.js';
import { POST as revalidateAllPost } from './routes/revalidate-all.js';
import { GET as searchGet } from './routes/search.js';
import { GET as socialsGoogleCallbackGet } from './routes/socials-google-callback.js';
import { GET as socialsGoogleConnectGet } from './routes/socials-google-connect.js';
import { POST as socialsGoogleDisconnectPost } from './routes/socials-google-disconnect.js';
import { POST as socialsGoogleRefreshPost } from './routes/socials-google-refresh.js';
import { GET as socialsInstagramImageGet } from './routes/socials-instagram-image.js';
import { GET as socialsLinkedinCallbackGet } from './routes/socials-linkedin-callback.js';
import { GET as socialsLinkedinConnectGet } from './routes/socials-linkedin-connect.js';
import { POST as socialsLinkedinDisconnectPost } from './routes/socials-linkedin-disconnect.js';
import { POST as socialsLinkedinRefreshPost } from './routes/socials-linkedin-refresh.js';
import { GET as socialsMetaCallbackGet } from './routes/socials-meta-callback.js';
import { GET as socialsMetaConnectGet } from './routes/socials-meta-connect.js';
import { POST as socialsMetaDisconnectPost } from './routes/socials-meta-disconnect.js';
import { POST as socialsMetaRefreshPost } from './routes/socials-meta-refresh.js';
import { POST as socialsPublishPost } from './routes/socials-publish.js';
import { GET as socialsStatusGet } from './routes/socials-status.js';

type ApiMethod = 'GET' | 'POST' | 'DELETE' | 'PATCH' | 'PUT';
type ApiContext = { params: Promise<{ slug?: string[] }> };
type ApiHandler = (request: NextRequest) => Promise<Response>;
type MethodMap = Partial<Record<ApiMethod, ApiHandler>>;

const routes: Record<string, MethodMap> = {
  search: { GET: searchGet },
  'admin/session': { GET: adminSessionGet },
  'admin/resolve-document': { GET: adminResolveDocumentGet },
  'draft/enable': { GET: draftEnableGet },
  'draft/disable': { GET: draftDisableGet },
  'posts/publish': { POST: postsPublishPost },
  'posts/send': { POST: postsSendPost },
  'posts/subscribe': { POST: postsSubscribePost },
  'posts/unsubscribe': { POST: postsUnsubscribePost },
  'publishing/preview': { POST: publishingPreviewPost },
  'revalidate-all': { POST: revalidateAllPost },
  'socials/publish': { POST: socialsPublishPost },
  'socials/status': { GET: socialsStatusGet },
  'socials/instagram-image': { GET: socialsInstagramImageGet },
};

/** Return a 405 with the methods the matched route accepts. */
function methodNotAllowed(methods: MethodMap): Response {
  return NextResponse.json(
    { error: 'Method not allowed.' },
    { status: 405, headers: { Allow: Object.keys(methods).join(', ') } },
  );
}

/** Match a custom path, including the provider-specific social routes. */
function routeFor(segments: string[]): MethodMap | null {
  const path = segments.join('/');
  const fixed = routes[path];
  if (fixed) return fixed;

  if (
    segments[0] === 'socials' &&
    (segments[1] === 'google' || segments[1] === 'linkedin') &&
    segments.length === 3
  ) {
    const action = segments[2];
    if (action === 'connect') {
      return {
        GET: segments[1] === 'google' ? socialsGoogleConnectGet : socialsLinkedinConnectGet,
      };
    }
    if (action === 'callback') {
      return {
        GET: segments[1] === 'google' ? socialsGoogleCallbackGet : socialsLinkedinCallbackGet,
      };
    }
    if (action === 'disconnect') {
      return {
        POST:
          segments[1] === 'google'
            ? socialsGoogleDisconnectPost
            : socialsLinkedinDisconnectPost,
      };
    }
    if (action === 'refresh') {
      return {
        POST:
          segments[1] === 'google' ? socialsGoogleRefreshPost : socialsLinkedinRefreshPost,
      };
    }
  }

  if (segments[0] === 'socials' && segments[1] === 'meta' && segments.length === 4) {
    const platform = segments[2];
    const action = segments[3];
    const context = { params: Promise.resolve({ platform }) };
    if (action === 'connect') {
      return { GET: (request) => socialsMetaConnectGet(request, context) };
    }
    if (action === 'callback') {
      return { GET: (request) => socialsMetaCallbackGet(request, context) };
    }
    if (action === 'disconnect') {
      return { POST: (request) => socialsMetaDisconnectPost(request, context) };
    }
    if (action === 'refresh') {
      return { POST: (request) => socialsMetaRefreshPost(request, context) };
    }
  }

  return null;
}

/**
 * Dispatch one `/api/core/...` request.
 *
 * @param request - The incoming Next request.
 * @param context - The optional catch-all params.
 * @param method - The HTTP method the site route is exporting.
 */
export async function handleApiRequest(
  request: NextRequest,
  context: ApiContext,
  method: ApiMethod,
): Promise<Response> {
  const segments = (await context.params).slug ?? [];
  const methods = routeFor(segments);

  if (!methods) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  const handler = methods[method];
  return handler ? handler(request) : methodNotAllowed(methods);
}

/** GET. */
export function GET(request: NextRequest, context: ApiContext) {
  return handleApiRequest(request, context, 'GET');
}

/** POST. */
export function POST(request: NextRequest, context: ApiContext) {
  return handleApiRequest(request, context, 'POST');
}

/** DELETE. */
export function DELETE(request: NextRequest, context: ApiContext) {
  return handleApiRequest(request, context, 'DELETE');
}

/** PATCH. */
export function PATCH(request: NextRequest, context: ApiContext) {
  return handleApiRequest(request, context, 'PATCH');
}

/** PUT. */
export function PUT(request: NextRequest, context: ApiContext) {
  return handleApiRequest(request, context, 'PUT');
}
