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
import { GET as adminLiveEditingGet, POST as adminLiveEditingPost } from './routes/admin-live-editing.js';
import { GET as adminResolveDocumentGet } from './routes/admin-resolve-document.js';
import { GET as adminSessionGet } from './routes/admin-session.js';
import { GET as draftDisableGet } from './routes/draft-disable.js';
import { GET as draftEnableGet } from './routes/draft-enable.js';
import { POST as revalidateAllPost } from './routes/revalidate-all.js';
import { GET as searchGet } from './routes/search.js';
import { GET as healthGet } from './routes/health.js';
import { exportSubmissions as formsExport } from './routes/forms.js';
import {
  exportSubscribers as newsletterExport,
  subscribe as newsletterSubscribe,
  confirm as newsletterConfirm,
  confirmPost as newsletterConfirmPost,
  unsubscribe as newsletterUnsubscribe,
} from './routes/newsletter.js';
import {
  GET as socialGet,
  statePost as socialStatePost,
  secretsPost as socialSecretsPost,
  connect as socialConnect,
  disconnect as socialDisconnect,
  account as socialAccount,
  tokens as socialTokens,
  documents as socialDocuments,
  preview as socialPreview,
  postsGet as socialPostsGet,
  postsPost as socialPostsPost,
  publish as socialPublish,
  retry as socialRetry,
  testEmail as socialTestEmail,
  media as socialMedia,
  mediaFile as socialMediaFile,
  unsubscribe as socialUnsubscribe,
  metaCallback as socialMetaCallback,
  googleCallback as socialGoogleCallback,
  linkedinCallback as socialLinkedinCallback,
} from './routes/social.js';

type ApiMethod = 'GET' | 'POST' | 'DELETE' | 'PATCH' | 'PUT';
type ApiContext = { params: Promise<{ slug?: string[] }> };
type ApiHandler = (request: NextRequest) => Promise<Response>;
type MethodMap = Partial<Record<ApiMethod, ApiHandler>>;

const routes: Record<string, MethodMap> = {
  search: { GET: searchGet },
  health: { GET: healthGet },
  'forms/export': { GET: formsExport },
  'newsletter/subscribe': { POST: newsletterSubscribe },
  'newsletter/confirm': { GET: newsletterConfirm, POST: newsletterConfirmPost },
  'newsletter/unsubscribe': { GET: newsletterUnsubscribe, POST: newsletterUnsubscribe },
  'newsletter/export': { GET: newsletterExport },
  'admin/session': { GET: adminSessionGet },
  'admin/resolve-document': { GET: adminResolveDocumentGet },
  'admin/live-editing': { GET: adminLiveEditingGet, POST: adminLiveEditingPost },
  'draft/enable': { GET: draftEnableGet },
  'draft/disable': { GET: draftDisableGet },
  'revalidate-all': { POST: revalidateAllPost },
  'social/state': { GET: socialGet, POST: socialStatePost },
  'social/secrets': { POST: socialSecretsPost },
  'social/connect': { POST: socialConnect },
  'social/callback/meta': { GET: socialMetaCallback },
  'social/callback/google': { GET: socialGoogleCallback },
  'social/callback/linkedin': { GET: socialLinkedinCallback },
  'social/disconnect': { POST: socialDisconnect },
  'social/account': { POST: socialAccount },
  'social/tokens': { GET: socialTokens },
  'social/documents': { GET: socialDocuments },
  'social/preview': { POST: socialPreview },
  'social/posts': { GET: socialPostsGet, POST: socialPostsPost },
  'social/posts/publish': { POST: socialPublish },
  'social/posts/retry': { POST: socialRetry },
  'social/test-email': { POST: socialTestEmail },
  'social/media': { GET: socialMedia },
  'social/media-file': { GET: socialMediaFile },
  // GET opens the page from an email footer; POST is RFC 8058 one-click.
  'social/unsubscribe': { GET: socialUnsubscribe, POST: socialUnsubscribe },
};

/** Return a 405 with the methods the matched route accepts. */
function methodNotAllowed(methods: MethodMap): Response {
  return NextResponse.json(
    { error: 'Method not allowed.' },
    { status: 405, headers: { Allow: Object.keys(methods).join(', ') } },
  );
}

/** Match a custom path in the dispatcher table. */
function routeFor(segments: string[]): MethodMap | null {
  return routes[segments.join('/')] ?? null;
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
