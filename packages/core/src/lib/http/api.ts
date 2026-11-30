/**
 * Universal dispatcher for the site's non-Payload API.
 *
 * A site mounts one optional catch-all route at `/api/core/[[...slug]]` and
 * delegates every method here. Payload gets its own single catch-all at
 * `(payload)/api/[[...slug]]`; this dispatcher never handles Payload collections
 * or admin traffic, so the two catch-alls do not overlap.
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

type ApiMethod = 'GET' | 'POST' | 'DELETE' | 'PATCH' | 'PUT' | 'OPTIONS';
type ApiContext = { params: Promise<{ slug?: string[] }> };

/** Return a small, explicit 405 instead of silently falling through. */
function methodNotAllowed(allowed: string): Response {
  return NextResponse.json(
    { error: 'Method not allowed.' },
    { status: 405, headers: { Allow: allowed } },
  );
}

/** Reply to a preflight for a custom endpoint. */
function options(allowed: string): Response {
  return new Response(null, { status: 204, headers: { Allow: allowed } });
}

/** The method one known custom path accepts, or null for an unknown path. */
function allowedMethods(path: string, segments: string[]): string | null {
  if (path === 'search') return 'GET';
  if (path === 'admin/session' || path === 'admin/resolve-document') return 'GET';
  if (path === 'draft/enable' || path === 'draft/disable') return 'GET';
  if (
    path === 'posts/publish' ||
    path === 'posts/send' ||
    path === 'posts/subscribe' ||
    path === 'posts/unsubscribe' ||
    path === 'revalidate-all' ||
    path === 'socials/publish'
  ) {
    return 'POST';
  }
  if (path === 'socials/status' || path === 'socials/instagram-image') return 'GET';

  if (
    (segments[0] === 'socials' &&
      (segments[1] === 'google' || segments[1] === 'linkedin') &&
      segments.length === 3)
  ) {
    return segments[2] === 'connect' || segments[2] === 'callback'
      ? 'GET'
      : segments[2] === 'disconnect' || segments[2] === 'refresh'
        ? 'POST'
        : null;
  }

  if (
    segments[0] === 'socials' &&
    segments[1] === 'meta' &&
    segments.length === 4
  ) {
    return segments[3] === 'connect' || segments[3] === 'callback'
      ? 'GET'
      : segments[3] === 'disconnect' || segments[3] === 'refresh'
        ? 'POST'
        : null;
  }

  return null;
}

/**
 * Dispatch one `/api/...` request.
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
  const path = segments.join('/');

  if (method === 'OPTIONS') {
    const allowed = allowedMethods(path, segments);
    return allowed
      ? options(allowed)
      : NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  // Site endpoints owned by core. Unknown paths stay 404 here; Payload's own
  // `(payload)/api/[[...slug]]` binding handles collections and GraphQL.
  if (path === 'search') {
    return method === 'GET' ? searchGet(request) : methodNotAllowed('GET');
  }
  if (path === 'admin/session') {
    return method === 'GET' ? adminSessionGet(request) : methodNotAllowed('GET');
  }
  if (path === 'admin/resolve-document') {
    return method === 'GET'
      ? adminResolveDocumentGet(request)
      : methodNotAllowed('GET');
  }
  if (path === 'draft/enable') {
    return method === 'GET' ? draftEnableGet(request) : methodNotAllowed('GET');
  }
  if (path === 'draft/disable') {
    return method === 'GET' ? draftDisableGet(request) : methodNotAllowed('GET');
  }
  if (path === 'posts/publish') {
    return method === 'POST' ? postsPublishPost(request) : methodNotAllowed('POST');
  }
  if (path === 'posts/send') {
    return method === 'POST' ? postsSendPost(request) : methodNotAllowed('POST');
  }
  if (path === 'posts/subscribe') {
    return method === 'POST' ? postsSubscribePost(request) : methodNotAllowed('POST');
  }
  if (path === 'posts/unsubscribe') {
    return method === 'POST' ? postsUnsubscribePost(request) : methodNotAllowed('POST');
  }
  if (path === 'revalidate-all') {
    return method === 'POST' ? revalidateAllPost(request) : methodNotAllowed('POST');
  }
  if (path === 'socials/publish') {
    return method === 'POST' ? socialsPublishPost(request) : methodNotAllowed('POST');
  }
  if (path === 'socials/status') {
    return method === 'GET' ? socialsStatusGet(request) : methodNotAllowed('GET');
  }
  if (path === 'socials/instagram-image') {
    return method === 'GET'
      ? socialsInstagramImageGet(request)
      : methodNotAllowed('GET');
  }

  if (segments[0] === 'socials' && segments[1] === 'google' && segments.length === 3) {
    const action = segments[2];
    if (action === 'connect' || action === 'callback') {
      return method === 'GET'
        ? action === 'connect'
          ? socialsGoogleConnectGet(request)
          : socialsGoogleCallbackGet(request)
        : methodNotAllowed('GET');
    }
    if (action === 'disconnect' || action === 'refresh') {
      return method === 'POST'
        ? action === 'disconnect'
          ? socialsGoogleDisconnectPost(request)
          : socialsGoogleRefreshPost(request)
        : methodNotAllowed('POST');
    }
  }

  if (segments[0] === 'socials' && segments[1] === 'linkedin' && segments.length === 3) {
    const action = segments[2];
    if (action === 'connect' || action === 'callback') {
      return method === 'GET'
        ? action === 'connect'
          ? socialsLinkedinConnectGet(request)
          : socialsLinkedinCallbackGet(request)
        : methodNotAllowed('GET');
    }
    if (action === 'disconnect' || action === 'refresh') {
      return method === 'POST'
        ? action === 'disconnect'
          ? socialsLinkedinDisconnectPost(request)
          : socialsLinkedinRefreshPost(request)
        : methodNotAllowed('POST');
    }
  }

  if (
    segments[0] === 'socials' &&
    segments[1] === 'meta' &&
    segments.length === 4
  ) {
    const platform = segments[2];
    const action = segments[3];
    const socialContext = {
      params: Promise.resolve({ platform }),
    };
    if (action === 'connect' || action === 'callback') {
      return method === 'GET'
        ? action === 'connect'
          ? socialsMetaConnectGet(request, socialContext)
          : socialsMetaCallbackGet(request, socialContext)
        : methodNotAllowed('GET');
    }
    if (action === 'disconnect' || action === 'refresh') {
      return method === 'POST'
        ? action === 'disconnect'
          ? socialsMetaDisconnectPost(request, socialContext)
          : socialsMetaRefreshPost(request, socialContext)
        : methodNotAllowed('POST');
    }
  }

  return NextResponse.json({ error: 'Not found.' }, { status: 404 });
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

/** OPTIONS. */
export function OPTIONS(request: NextRequest, context: ApiContext) {
  return handleApiRequest(request, context, 'OPTIONS');
}
