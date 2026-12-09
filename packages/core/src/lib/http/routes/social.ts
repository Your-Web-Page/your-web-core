/**
 * Social publishing HTTP endpoints.
 *
 * The dispatcher serves these at `/api/core/social/*`. Every mutation checks
 * the admin session and the request origin; callbacks also require a session
 * and a single-use signed state. Tokens never appear in a response.
 */
import { type NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import type { Payload } from 'payload';
import { getPayloadClient } from '../../cms/client.js';
import { getRequestOrigin } from '../request-origin.js';
import { getSiteRuntime, type SiteGroup } from '../../../payload/site-runtime.js';
import {
  SOCIAL_CHANNELS,
  SOCIAL_CHANNEL_BY_KEY,
  type SocialChannelKey,
  type SocialProvider,
} from '../../social/types.js';
import { socialCallbackUrl, authorizationUrl, exchangeCode, missingCredentials, providerIsConfigured, providerUsesPkce } from '../../social/providers/oauth.js';
import { createOAuthState, consumeOAuthState } from '../../social/oauth-state.js';
import {
  disconnectProvider,
  findConnection,
  publicConnections,
  saveConnection,
  selectConnectionAccount,
} from '../../social/connections.js';
import {
  channelOffMessage,
  getSocialSettings,
  socialChannelEnabled,
  updateSocialSettings,
} from '../../social/settings.js';
import { getSocialSite } from '../../social/runtime.js';
import {
  loadSocialSecrets,
  saveSocialSecrets,
  socialSecretStatus,
  socialSecretsReadability,
  socialSecretsRequest,
  socialSecretsRevision,
} from '../../social/secrets.js';
import { applySamples, absoluteSocialUrl, tokensFromFields } from '../../social/tokens.js';
import { renderSocialPost } from '../../social/render.js';
import { composeSocialPostsForDocument } from '../../social/compose.js';
import { findSocialPost, listSocialPosts, documentTitle } from '../../social/posts.js';
import { queueSocialPost } from '../../social/jobs.js';
import { publishEmail } from '../../social/providers/email.js';
import { socialOrigin, isPublicImageUrl } from '../../social/images.js';
import { missingEmailSettings } from '../../../payload/plugins/email.js';
import {
  escapeHtml,
} from '../../posts/html.js';
import {
  hasSocialKey,
  verifyMediaFileSignature,
  verifyMediaSignature,
  verifyUnsubscribeToken,
} from '../../social/crypto.js';
import { SOCIAL_EMAIL_SUPPRESSIONS_COLLECTION } from '../../social/constants.js';
import type { SocialAdminState, SocialConnectionSelection } from '../../social/types.js';

const noStoreHeaders = {
  'Cache-Control': 'no-store',
  Vary: 'Cookie',
};

/** JSON with no-store headers by default. */
function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return NextResponse.json(body, {
    status,
    headers: { ...noStoreHeaders, ...headers },
  });
}

/** Read the authenticated user and enforce same-origin mutations. */
async function authenticated(
  request: NextRequest,
  mutation: boolean,
): Promise<{ payload: Payload; user: { id: string | number; email?: string } } | Response> {
  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: request.headers });
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (mutation) {
    const origin = request.headers.get('origin');
    if (origin && origin !== getRequestOrigin(request)) {
      return json({ error: 'Forbidden' }, 403);
    }
  }
  return { payload, user: user as { id: string | number; email?: string } };
}

/** Parse a JSON body without trusting its shape. */
async function bodyOf(request: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const value = await request.json();
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Resolve one group and reject an unknown or non-social group. */
function socialGroup(key: unknown): SiteGroup | null {
  if (typeof key !== 'string') return null;
  const group = getSiteRuntime().groups.find((entry) => entry.key === key);
  return group && group.social.length ? group : null;
}

/** True for one of the fixed channel keys. */
function channelKey(value: unknown): SocialChannelKey | null {
  return typeof value === 'string' && Object.hasOwn(SOCIAL_CHANNEL_BY_KEY, value)
    ? (value as SocialChannelKey)
    : null;
}

/** Turn a stored SMTP error into a safe admin message. */
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The request failed.';
}

/** Read a group document with its relationships populated. */
async function loadGroupDocument(
  payload: Payload,
  group: SiteGroup,
  id: string | number,
): Promise<Record<string, unknown> | null> {
  try {
    return (await payload.findByID({
      collection: group.collectionSlug as never,
      id,
      depth: 3,
      overrideAccess: true,
    })) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Choose the requested item or the newest document. */
async function previewDocument(
  payload: Payload,
  group: SiteGroup,
  itemId: unknown,
): Promise<Record<string, unknown> | null> {
  if (typeof itemId === 'string' || typeof itemId === 'number') {
    return loadGroupDocument(payload, group, itemId);
  }
  const result = await payload.find({
    collection: group.collectionSlug as never,
    limit: 1,
    sort: '-updatedAt',
    depth: 3,
    overrideAccess: true,
  });
  return (result.docs[0] as Record<string, unknown> | undefined) ?? null;
}

/** The absolute callback URL list. */
function callbacks(origin: string): Record<string, string> {
  return {
    meta: socialCallbackUrl('meta', origin),
    google: socialCallbackUrl('google', origin),
    linkedin: socialCallbackUrl('linkedin', origin),
    email: '',
  };
}

/** Build the Settings state payload. */
async function adminState(payload: Payload, origin: string): Promise<SocialAdminState> {
  // Re-read the sealed credentials instead of trusting the boot-time cache, so a
  // boot that could not reach the database heals as soon as the admin loads.
  await loadSocialSecrets(payload);
  const settings = await getSocialSettings(payload, getSocialSite());
  const connections = await publicConnections(payload);
  const missingEmail = missingEmailSettings();
  return {
    tokenKey: hasSocialKey(),
    // Only where each credential came from; the values never leave the server.
    secrets: socialSecretStatus(),
    secretsReadable: socialSecretsReadability().readable,
    ...(socialSecretsReadability().error ? { secretsError: socialSecretsReadability().error } : {}),
    ...(socialSecretsRevision() ? { secretsRevision: socialSecretsRevision() } : {}),
    emailReady: { configured: missingEmail.length === 0, missing: missingEmail },
    callbacks: callbacks(origin),
    providers: {
      meta: { configured: providerIsConfigured('meta'), missing: missingCredentials('meta') },
      google: { configured: providerIsConfigured('google'), missing: missingCredentials('google') },
      linkedin: {
        configured: providerIsConfigured('linkedin'),
        missing: missingCredentials('linkedin'),
      },
    },
    connections,
    channels: settings.channels,
    email: settings.email,
    groups: getSiteRuntime()
      .groups.filter((group) => group.social.length)
      .map((group) => ({
        key: group.key,
        label: group.label,
        pluralLabel: group.pluralLabel,
        globalSlug: group.socialGlobalSlug ?? '',
        channels: group.social,
      })),
  };
}

/** GET `/social/state` — connections, switches, email identity and callbacks. */
export async function GET(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, false);
  if (context instanceof Response) return context;
  try {
    return json(await adminState(context.payload, socialOrigin(getRequestOrigin(request))));
  } catch (error) {
    return json({ error: errorMessage(error) }, 500);
  }
}

/** POST `/social/state` — channel switches and email identity. */
export async function statePost(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, true);
  if (context instanceof Response) return context;
  const body = await bodyOf(request);
  if (!body) return json({ error: 'Invalid body.' }, 400);

  const channels: Record<string, boolean> = {};
  if (body.channels && typeof body.channels === 'object') {
    for (const [key, value] of Object.entries(body.channels as Record<string, unknown>)) {
      if (channelKey(key) && typeof value === 'boolean') channels[key] = value;
    }
  }
  const email: Record<string, unknown> = {};
  if (body.email && typeof body.email === 'object') {
    for (const key of ['brand', 'fromName', 'fromAddress', 'replyTo', 'postalAddress']) {
      const value = (body.email as Record<string, unknown>)[key];
      if (typeof value === 'string') email[key] = value.trim();
    }
    const recipients = (body.email as Record<string, unknown>).recipients;
    if (Array.isArray(recipients) || typeof recipients === 'string') {
      email.recipients = (Array.isArray(recipients) ? recipients : recipients.split(','))
        .map((value) => (typeof value === 'string' ? value.trim() : ''))
        .filter(Boolean);
    }
  }

  try {
    await updateSocialSettings(context.payload, {
      ...(Object.keys(channels).length ? { channels } : {}),
      ...(Object.keys(email).length ? { email: email as never } : {}),
    });
    return json(await adminState(context.payload, socialOrigin(getRequestOrigin(request))));
  } catch (error) {
    return json({ error: errorMessage(error) }, 400);
  }
}

/** POST `/social/secrets` — store provider credentials in the CMS. */
export async function secretsPost(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, true);
  if (context instanceof Response) return context;
  const body = await bodyOf(request);
  const secretRequest = socialSecretsRequest(body);
  if (!secretRequest) {
    return json({ error: 'Send the credentials as a `secrets` object or name one to remove.' }, 400);
  }
  try {
    await saveSocialSecrets(context.payload, secretRequest.input, {
      remove: secretRequest.remove,
      replaceUnreadable: secretRequest.replaceUnreadable,
      ...(secretRequest.revision ? { expectedRevision: secretRequest.revision } : {}),
    });
    return json(await adminState(context.payload, socialOrigin(getRequestOrigin(request))));
  } catch (error) {
    return json({ error: errorMessage(error) }, 400);
  }
}

/** POST `/social/connect` — the provider's OAuth authorization URL. */
export async function connect(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, true);
  if (context instanceof Response) return context;
  const body = await bodyOf(request);
  const provider = String(body?.provider ?? '');
  if (!['meta', 'google', 'linkedin'].includes(provider)) {
    return json({ error: 'Choose Meta, Google or LinkedIn.' }, 400);
  }
  const typed = provider as 'meta' | 'google' | 'linkedin';
  const origin = socialOrigin(getRequestOrigin(request));

  try {
    const missing = missingCredentials(typed);
    if (missing.length) {
      return json(
        {
          error: `Set ${missing.join(', ')} in the environment before connecting ${typed}.`,
        },
        400,
      );
    }

    let codeVerifier: string | undefined;
    let codeChallenge: string | undefined;
    if (providerUsesPkce(typed)) {
      const { createHash, randomBytes } = await import('node:crypto');
      codeVerifier = randomBytes(48).toString('base64url');
      codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    }
    const state = await createOAuthState(context.payload, {
      provider: typed,
      userId: context.user.id,
      ...(codeVerifier ? { codeVerifier } : {}),
    });
    return json({
      url: authorizationUrl({ provider: typed, origin, state, ...(codeChallenge ? { codeChallenge } : {}) }),
    });
  } catch (error) {
    return json({ error: errorMessage(error) }, 400);
  }
}

/** OAuth callback for one provider. */
async function handleCallback(
  request: NextRequest,
  provider: 'meta' | 'google' | 'linkedin',
): Promise<Response> {
  const context = await authenticated(request, false);
  if (context instanceof Response) {
    return new Response(
      '<!doctype html><html><body style="font-family:system-ui;padding:40px"><h1>Sign in required</h1><p>Open the CMS admin and connect the account from Settings.</p></body></html>',
      { status: 401, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
  const payload = context.payload;
  const origin = socialOrigin(getRequestOrigin(request));
  const admin = String(payload.config.routes?.admin ?? '/admin');
  const redirectTo = (query: string) =>
    Response.redirect(`${origin}${admin}/globals/settings?${query}#social`, 302);

  const params = request.nextUrl.searchParams;
  const providerError = params.get('error_description') || params.get('error');
  if (providerError) {
    return redirectTo(`socialError=${encodeURIComponent(providerError)}`);
  }
  const code = params.get('code');
  const state = params.get('state');
  if (!code || !state) {
    return redirectTo(`socialError=${encodeURIComponent('The provider did not return a code and state.')}`);
  }

  const record = await consumeOAuthState(payload, {
    state,
    provider,
    userId: context.user.id,
  }).catch(() => null);
  if (!record) {
    return redirectTo(
      `socialError=${encodeURIComponent('This connection link is invalid, expired or already used. Start again from Settings.')}`,
    );
  }

  try {
    const exchanged = await exchangeCode({
      provider,
      code,
      redirectUri: socialCallbackUrl(provider, origin),
      ...(record.codeVerifier ? { codeVerifier: record.codeVerifier } : {}),
    });
    await saveConnection(payload, {
      provider,
      ...exchanged,
    });
    return redirectTo('social=connected');
  } catch (error) {
    return redirectTo(`socialError=${encodeURIComponent(errorMessage(error))}`);
  }
}

/** GET `/social/callback/meta`. */
export function metaCallback(request: NextRequest): Promise<Response> {
  return handleCallback(request, 'meta');
}

/** GET `/social/callback/google`. */
export function googleCallback(request: NextRequest): Promise<Response> {
  return handleCallback(request, 'google');
}

/** GET `/social/callback/linkedin`. */
export function linkedinCallback(request: NextRequest): Promise<Response> {
  return handleCallback(request, 'linkedin');
}

/** POST `/social/disconnect`. */
export async function disconnect(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, true);
  if (context instanceof Response) return context;
  const body = await bodyOf(request);
  const provider = body?.provider;
  if (!['meta', 'google', 'linkedin'].includes(String(provider))) {
    return json({ error: 'Choose a provider.' }, 400);
  }
  try {
    await disconnectProvider(context.payload, provider as SocialProvider);
    return json(await adminState(context.payload, socialOrigin(getRequestOrigin(request))));
  } catch (error) {
    return json({ error: errorMessage(error) }, 400);
  }
}

/** POST `/social/account` — persist the chosen page/location/profile. */
export async function account(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, true);
  if (context instanceof Response) return context;
  const body = await bodyOf(request);
  const provider = String(body?.provider ?? '');
  const selection = body?.selection;
  if (!['meta', 'google', 'linkedin'].includes(provider)) {
    return json({ error: 'Choose a provider.' }, 400);
  }
  if (!selection || typeof selection !== 'object' || Array.isArray(selection)) {
    return json({ error: 'Choose an account.' }, 400);
  }
  try {
    const updated = await selectConnectionAccount(
      context.payload,
      provider as SocialProvider,
      selection as SocialConnectionSelection,
    );
    if (!updated) return json({ error: 'Connect this provider first.' }, 404);
    return json(await adminState(context.payload, socialOrigin(getRequestOrigin(request))));
  } catch (error) {
    return json({ error: errorMessage(error) }, 400);
  }
}

/** GET `/social/tokens` — schema tokens and samples for a group. */
export async function tokens(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, false);
  if (context instanceof Response) return context;
  const group = socialGroup(request.nextUrl.searchParams.get('group'));
  if (!group) return json({ error: 'Unknown social group.' }, 404);
  const collection = context.payload.collections[group.collectionSlug]?.config;
  const schema = tokensFromFields((collection?.fields ?? group.collection?.fields ?? []) as unknown[]);
  const itemId = request.nextUrl.searchParams.get('document');
  const document = itemId
    ? await loadGroupDocument(context.payload, group, itemId)
    : await previewDocument(context.payload, group, null);
  return json({
    tokens: applySamples(schema, document).tokens,
    imageFields: schema.imageFields,
    group: { key: group.key, label: group.label },
  });
}

/** GET `/social/documents` — a small searchable item list. */
export async function documents(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, false);
  if (context instanceof Response) return context;
  const group = socialGroup(request.nextUrl.searchParams.get('group'));
  if (!group) return json({ error: 'Unknown social group.' }, 404);
  const query = (request.nextUrl.searchParams.get('q') ?? '').trim().toLowerCase();
  const result = await context.payload.find({
    collection: group.collectionSlug as never,
    limit: 100,
    sort: '-updatedAt',
    depth: 0,
    overrideAccess: true,
  });
  const docs = (result.docs as Record<string, unknown>[])
    .map((doc) => ({
      id: doc.id,
      title: documentTitle(doc, String(doc.id)),
      status: doc._status,
    }))
    .filter((doc) => !query || doc.title.toLowerCase().includes(query))
    .slice(0, 30);
  return json({ docs });
}

/** POST `/social/preview` — render an unsaved template against a real item. */
export async function preview(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, true);
  if (context instanceof Response) return context;
  const body = await bodyOf(request);
  const group = socialGroup(body?.group);
  const channel = channelKey(body?.channel);
  if (!group || !channel) return json({ error: 'Choose a social group and channel.' }, 400);
  if (!group.social.includes(channel)) {
    return json({ error: 'That channel is not enabled for this group.' }, 400);
  }
  const template =
    body?.template && typeof body.template === 'object' && !Array.isArray(body.template)
      ? (body.template as Record<string, unknown>)
      : {};
  const item = await previewDocument(context.payload, group, body?.itemId);
  if (!item) return json({ error: 'Choose a preview item.' }, 404);

  try {
    const rendered = await renderSocialPost({
      payload: context.payload,
      group,
      document: item,
      channel,
      template,
      origin: socialOrigin(getRequestOrigin(request)),
      site: getSocialSite(),
    });
    return json({
      channel,
      itemTitle: documentTitle(item),
      // The mock names the account and says when the newest item stood in for
      // an unselected preview item, so an editor always knows what they see.
      itemFallback: typeof body?.itemId !== 'string' && typeof body?.itemId !== 'number',
      brand: getSocialSite()?.email?.brand?.trim() ?? '',
      rendered: rendered.rendered,
      images: rendered.images,
      ...(rendered.imageSource ? { imageSource: rendered.imageSource } : {}),
      counts: rendered.counts,
      warnings: rendered.warnings,
      errors: rendered.errors,
    });
  } catch (error) {
    return json({ error: errorMessage(error) }, 400);
  }
}

/** GET `/social/posts` — the log, filtered. */
export async function postsGet(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, false);
  if (context instanceof Response) return context;
  const params = request.nextUrl.searchParams;
  const posts = await listSocialPosts(context.payload, {
    groupKey: params.get('group') ?? undefined,
    documentId: params.get('documentId') ?? undefined,
    status: params.get('status') ?? undefined,
    channel: params.get('channel') ?? undefined,
    limit: Number(params.get('limit') ?? 50),
  });
  return json({ posts });
}

/** POST `/social/posts` — create one draft per enabled channel. */
export async function postsPost(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, true);
  if (context instanceof Response) return context;
  const body = await bodyOf(request);
  const group = socialGroup(body?.group);
  const documentId = body?.documentId;
  if (!group) return json({ error: 'Choose a social group.' }, 400);
  if (typeof documentId !== 'string' && typeof documentId !== 'number') {
    return json({ error: 'Choose a document.' }, 400);
  }
  const document = await loadGroupDocument(context.payload, group, documentId);
  if (!document) return json({ error: 'That document no longer exists.' }, 404);

  const requested = Array.isArray(body?.channels)
    ? body.channels.map(channelKey).filter((value): value is SocialChannelKey => Boolean(value))
    : undefined;

  try {
    const composed = await composeSocialPostsForDocument({
      payload: context.payload,
      group,
      document,
      ...(requested?.length ? { channels: requested } : {}),
      origin: socialOrigin(getRequestOrigin(request)),
      site: getSocialSite(),
      createdBy: context.user.id,
    });
    return json({
      posts: composed.posts.map((entry) => entry.post),
      skipped: composed.skipped,
      errors: composed.posts.flatMap((entry) => entry.errors),
    });
  } catch (error) {
    return json({ error: errorMessage(error) }, 400);
  }
}

/** POST `/social/posts/publish` — publish now or schedule. */
export async function publish(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, true);
  if (context instanceof Response) return context;
  const body = await bodyOf(request);
  const id = body?.id;
  if (typeof id !== 'string' && typeof id !== 'number') {
    return json({ error: 'Choose a post.' }, 400);
  }
  const post = await findSocialPost(context.payload, id);
  if (!post) return json({ error: 'That post no longer exists.' }, 404);
  if (post.status === 'published') return json({ post });
  if (post.status === 'queued' || post.status === 'publishing') {
    // A job that died with its process leaves the row pending forever. Treat a
    // row past its window as stale so the admin can re-queue it deliberately;
    // a fresh one stays protected from a double submit.
    const changed = Date.parse(post.updatedAt ?? '');
    const staleAfter = (post.status === 'queued' ? 10 : 30) * 60_000;
    const stale = Number.isFinite(changed) && Date.now() - changed > staleAfter;
    if (!stale) {
      return json({ error: 'This post is already queued. Reload the log to see its status.' }, 409);
    }
  }
  if (post.status === 'needs-check' && body?.confirm !== true) {
    return json(
      {
        error:
          'This post timed out with an unknown outcome. Check the provider, then retry with confirmation so it is not published twice.',
      },
      409,
    );
  }
  if (post.status === 'draft' && post.error) {
    return json({ error: `Fix the template first: ${post.error}` }, 400);
  }

  const when = body?.when;
  if (when !== undefined && when !== null && typeof when !== 'string') {
    return json({ error: 'Schedule time must be an ISO date.' }, 400);
  }
  if (typeof when === 'string' && when.trim()) {
    const date = new Date(when);
    if (Number.isNaN(date.getTime())) return json({ error: 'Schedule time is not a valid date.' }, 400);
    if (date.getTime() < Date.now() - 60_000) {
      return json({ error: 'Schedule time must be in the future.' }, 400);
    }
  }

  try {
    const queued = await queueSocialPost(
      context.payload,
      post.id,
      typeof when === 'string' && when.trim() ? when : null,
    );
    return json({ post: queued.post, jobId: queued.jobId });
  } catch (error) {
    return json({ error: errorMessage(error) }, 400);
  }
}

/** POST `/social/posts/retry` — re-queue a failed post. */
export async function retry(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, true);
  if (context instanceof Response) return context;
  const body = await bodyOf(request);
  const id = body?.id;
  if (typeof id !== 'string' && typeof id !== 'number') {
    return json({ error: 'Choose a post.' }, 400);
  }
  const post = await findSocialPost(context.payload, id);
  if (!post) return json({ error: 'That post no longer exists.' }, 404);
  if (post.status === 'published') return json({ error: 'This post is already published.' }, 400);
  if (post.status === 'queued' || post.status === 'publishing' || post.status === 'scheduled') {
    return json({ error: 'This post is already queued.' }, 409);
  }
  if (post.status !== 'failed' && post.status !== 'needs-check') {
    return json({ error: 'Only a failed post can be retried.' }, 400);
  }
  if (post.status === 'needs-check' && body?.confirm !== true) {
    return json({ error: 'This post timed out with an unknown outcome. Check the provider, then retry with confirmation.' }, 409);
  }
  try {
    const queued = await queueSocialPost(context.payload, post.id);
    return json({ post: queued.post, jobId: queued.jobId });
  } catch (error) {
    return json({ error: errorMessage(error) }, 400);
  }
}

/** POST `/social/test-email` — validate a test to the signed-in user. */
export async function testEmail(request: NextRequest): Promise<Response> {
  const context = await authenticated(request, true);
  if (context instanceof Response) return context;
  if (!context.user.email) return json({ error: 'Your admin account has no email address.' }, 400);
  const body = await bodyOf(request);
  const group = socialGroup(body?.group);
  const channel = channelKey(body?.channel);
  if (!group || channel !== 'email') return json({ error: 'Choose the Email channel.' }, 400);
  // A test send really sends; it obeys the same switch.
  if (!(await socialChannelEnabled(context.payload, group.key, 'email'))) {
    return json({ error: channelOffMessage('email') }, 400);
  }
  const template =
    body?.template && typeof body.template === 'object' && !Array.isArray(body.template)
      ? (body.template as Record<string, unknown>)
      : {};
  const item = await previewDocument(context.payload, group, body?.itemId);
  if (!item) return json({ error: 'Choose a preview item.' }, 404);

  try {
    const rendered = await renderSocialPost({
      payload: context.payload,
      group,
      document: item,
      channel: 'email',
      template,
      origin: socialOrigin(getRequestOrigin(request)),
      site: getSocialSite(),
    });
    if (rendered.errors.length) return json({ error: rendered.errors.join(' ') }, 400);
    const result = await publishEmail({
      payload: context.payload,
      channel: 'email',
      // A test goes only to the signed-in administrator, never to the real
      // To/CC/BCC lists saved on the template.
      rendered: {
        ...rendered.rendered,
        recipients: [context.user.email],
        cc: [],
        bcc: [],
      },
      images: rendered.images,
      origin: socialOrigin(getRequestOrigin(request)),
      connection: { id: 'test', accessToken: '', selected: {}, accounts: [] },
    });
    return json({
      to: context.user.email,
      remoteId: result.remoteId,
    });
  } catch (error) {
    return json({ error: errorMessage(error) }, 400);
  }
}

/** GET `/social/media` — a signed JPEG rendition for a provider. */
export async function media(request: NextRequest): Promise<Response> {
  const params = request.nextUrl.searchParams;
  const id = params.get('id') ?? '';
  const width = Number(params.get('w') ?? 1080);
  const height = Number(params.get('h') ?? 1080);
  const fit = params.get('fit') === 'inside' ? 'inside' : 'cover';
  const signature = params.get('sig') ?? '';
  if (!id || !Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    return new Response('Invalid image request.', { status: 400 });
  }
  if (
    !verifyMediaSignature({
      id,
      width: Math.min(Math.round(width), 2400),
      height: Math.min(Math.round(height), 2400),
      fit,
      signature,
    })
  ) {
    return new Response('Invalid image signature.', { status: 403 });
  }

  try {
    const payload = await getPayloadClient();
    const doc = (await payload.findByID({
      collection: 'media',
      id,
      depth: 0,
      overrideAccess: true,
    })) as { url?: string; mimeType?: string };
    if (!doc?.url) return new Response('Image not found.', { status: 404 });
    if (doc.mimeType && !doc.mimeType.startsWith('image/')) {
      return new Response('Not an image.', { status: 415 });
    }
    const source = absoluteSocialUrl(doc.url, socialOrigin(getRequestOrigin(request)));
    if (!isPublicImageUrl(source) && process.env.NODE_ENV === 'production') {
      return new Response('The image is not publicly reachable.', { status: 422 });
    }
    const response = await fetch(source, {
      signal: AbortSignal.timeout(20_000),
      redirect: 'follow',
    });
    if (!response.ok) return new Response('Could not read the image.', { status: 502 });
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > 20 * 1024 * 1024) {
      return new Response('Image is too large.', { status: 413 });
    }
    const jpeg = await sharp(buffer)
      .rotate()
      .resize({
        width: Math.min(Math.round(width), 2400),
        height: Math.min(Math.round(height), 2400),
        fit,
        position: 'centre',
        withoutEnlargement: false,
      })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    return new Response(jpeg, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Content-Length': String(jpeg.byteLength),
      },
    });
  } catch {
    return new Response('Could not render the image.', { status: 500 });
  }
}

/**
 * GET `/social/media-file` — the original upload file, streamed to a provider.
 *
 * Meta and LinkedIn have no video upload endpoint that takes a raw link the way
 * photos do, so a video post needs a public URL for the file itself. Only a
 * signed link is served, and only the file's own content type is returned.
 */
export async function mediaFile(request: NextRequest): Promise<Response> {
  const params = request.nextUrl.searchParams;
  const id = params.get('id') ?? '';
  const extension = params.get('file') ?? '';
  const signature = params.get('sig') ?? '';
  if (!id || !extension) return new Response('Invalid media request.', { status: 400 });
  if (!verifyMediaFileSignature({ id, extension, signature })) {
    return new Response('Invalid media signature.', { status: 403 });
  }

  try {
    const payload = await getPayloadClient();
    const doc = (await payload.findByID({
      collection: 'media',
      id,
      depth: 0,
      overrideAccess: true,
    })) as { url?: string; mimeType?: string };
    if (!doc?.url) return new Response('File not found.', { status: 404 });
    const source = absoluteSocialUrl(doc.url, socialOrigin(getRequestOrigin(request)));
    if (!isPublicImageUrl(source) && process.env.NODE_ENV === 'production') {
      return new Response('The file is not publicly reachable.', { status: 422 });
    }
    const upstream = await fetch(source, {
      signal: AbortSignal.timeout(20_000),
      redirect: 'follow',
    });
    if (!upstream.ok || !upstream.body) {
      return new Response('Could not read the file.', { status: 502 });
    }
    return new Response(upstream.body, {
      headers: {
        'Content-Type': doc.mimeType || 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
        ...(upstream.headers.get('content-length')
          ? { 'Content-Length': upstream.headers.get('content-length') as string }
          : {}),
      },
    });
  } catch {
    return new Response('Could not read the file.', { status: 500 });
  }
}

/** GET `/social/unsubscribe` — CASL one-click unsubscribe. */
export async function unsubscribe(request: NextRequest): Promise<Response> {
  const email = (request.nextUrl.searchParams.get('e') ?? '').trim().toLowerCase();
  const token = request.nextUrl.searchParams.get('t') ?? '';
  if (!email || !token || !verifyUnsubscribeToken(email, token)) {
    return new Response(
      '<!doctype html><html><body style="font-family:system-ui;padding:40px"><h1>Link not valid</h1><p>This unsubscribe link is invalid or has expired.</p></body></html>',
      { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
  try {
    const payload = await getPayloadClient();
    const existing = await payload.find({
      collection: SOCIAL_EMAIL_SUPPRESSIONS_COLLECTION as any,
      where: { email: { equals: email } },
      limit: 1,
      pagination: false,
      overrideAccess: true,
    });
    if (!existing.docs.length) {
      await payload.create({
        collection: SOCIAL_EMAIL_SUPPRESSIONS_COLLECTION as any,
        data: { email, reason: 'recipient request', source: 'unsubscribe-link' },
        overrideAccess: true,
      });
    }
    return new Response(
      `<!doctype html><html><body style="font-family:system-ui;padding:40px;line-height:1.6"><h1>You are unsubscribed</h1><p>${escapeHtml(email)} will not receive future marketing email from this site.</p></body></html>`,
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  } catch {
    return new Response(
      '<!doctype html><html><body style="font-family:system-ui;padding:40px"><h1>Could not unsubscribe</h1><p>Please try again later.</p></body></html>',
      { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

/** GET `/social/connections` is intentionally not exposed; use state. */

/** Export the channel catalogue for the settings UI's generated labels. */
export const SOCIAL_SETTINGS_CHANNELS = SOCIAL_CHANNELS;
