/**
 * Public newsletter routes: subscribe, confirm, unsubscribe and export.
 *
 * Subscribe responses are intentionally generic. The only person who learns
 * whether an address was already subscribed is the mailbox owner, in the
 * confirmation email.
 */
import { type NextRequest, NextResponse } from 'next/server';
import { getPayloadClient } from '../../cms/client.js';
import { queryMacroMap } from '../../cms/macros.js';
import { resolveMacrosInValue } from '../../macros/macros.js';
import { getRequestOrigin } from '../request-origin.js';
import { feedGroup } from '../../../routing/content-routes.js';
import {
  allowNewsletterAttempt,
  confirmSubscriber,
  escapeHtml,
  findSubscriber,
  recordSignup,
  sendConfirmationEmail,
  subscribersCsv,
  unsubscribeSubscriber,
} from '../../newsletter/subscription.js';
import {
  isNewsletterEmail,
  normalizeEmail,
  verifyConfirmationToken,
  verifyUnsubscribeToken,
} from '../../newsletter/tokens.js';
import { NEWSLETTER_SUBSCRIBERS_SLUG } from '../../../payload/collections/NewsletterSubscribers.js';

const noStoreHeaders = {
  'Cache-Control': 'no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

/** JSON with no-store headers. */
function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return NextResponse.json(body, { status, headers: { ...noStoreHeaders, ...headers } });
}

/**
 * True when the mounted Payload config includes the core newsletter collection.
 *
 * A site may run its own newsletter and filter this collection out. Its visitors
 * must then see these paths as absent, not as a server error.
 */
export function hasNewsletterCollection(collections: Record<string, unknown> | undefined): boolean {
  return Boolean(collections?.[NEWSLETTER_SUBSCRIBERS_SLUG]);
}

/** A 404 for a site that does not mount the core newsletter, or null. */
async function newsletterMissing(): Promise<Response | null> {
  try {
    const payload = await getPayloadClient();
    return hasNewsletterCollection(payload.collections)
      ? null
      : json({ error: 'Not found.' }, 404);
  } catch {
    // An unreachable database is not evidence that the site lacks the
    // newsletter; the handler reports its own failure.
    return null;
  }
}

/**
 * What this site calls its updates.
 *
 * The feed section is the site's dated content and Settings owns its label, so
 * a site that calls the section "Threads" — or renames it there — sees that
 * name on the confirmation pages instead of one core chose for it.
 */
async function updatesName(): Promise<string> {
  try {
    const group = feedGroup();
    if (!group) return '';
    const payload = await getPayloadClient();
    const settings = (await payload.findGlobal({
      slug: 'settings',
      depth: 0,
      overrideAccess: true,
    })) as { contentRoutes?: Record<string, { label?: unknown }> };
    const label = settings?.contentRoutes?.[group.key]?.label;
    return typeof label === 'string' && label.trim() ? label.trim() : group.label;
  } catch {
    return '';
  }
}

/** A tiny self-contained result page; no site route is required. */
async function page(args: {
  title: string;
  message: string;
  origin: string;
  status?: number;
  confirmToken?: string;
}): Promise<Response> {
  const eyebrow = await updatesName();
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(args.title)}</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f7f2ec;color:#241a16;font-family:Georgia,serif;">
  <main style="width:100%;max-width:520px;padding:36px 32px;background:#fffdf9;border:1px solid #e6d9cd;box-sizing:border-box;">
    ${eyebrow ? `<p style="margin:0 0 10px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#8a5a44;">${escapeHtml(eyebrow)}</p>` : ''}
    <h1 style="margin:0 0 14px;font-size:30px;line-height:1.2;">${escapeHtml(args.title)}</h1>
    <p style="margin:0 0 24px;font-size:16px;line-height:1.65;color:#4d413b;">${escapeHtml(args.message)}</p>
    ${
      args.confirmToken
        ? `<form method="post" action="/api/core/newsletter/confirm" style="margin:0 0 18px;">
      <input type="hidden" name="token" value="${escapeHtml(args.confirmToken)}">
      <button type="submit" style="padding:11px 18px;background:#7c2d3a;color:#fff;border:0;border-radius:4px;font:inherit;cursor:pointer;">Confirm subscription</button>
    </form>`
        : ''
    }
    <a href="${escapeHtml(args.origin)}" style="display:inline-block;padding:11px 18px;background:#7c2d3a;color:#fff;text-decoration:none;border-radius:4px;">Return to the site</a>
  </main>
</body></html>`;
  return new NextResponse(html, {
    status: args.status ?? 200,
    headers: { ...noStoreHeaders, 'Content-Type': 'text/html; charset=utf-8' },
  });
}

/** Best-effort client key for the in-memory limiter. */
function requestKey(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || request.headers.get('x-real-ip')?.trim() || 'unknown';
}

/** Site brand for the confirmation email, with macro tokens resolved. */
async function brandFor(payload: Awaited<ReturnType<typeof getPayloadClient>>): Promise<string> {
  try {
    const settings = (await payload.findGlobal({
      slug: 'settings',
      depth: 0,
      overrideAccess: true,
    })) as { brand?: unknown };
    const brand = typeof settings?.brand === 'string' ? settings.brand.trim() : '';
    if (!brand || !/\{\{\s*macros-/i.test(brand)) return brand;

    // Settings store the site name as a macro token. The confirmation email is
    // built in the route rather than by the Next renderer, so resolve the
    // token here instead of sending `{{macros-site-name}}` to the subscriber.
    const macros = await queryMacroMap(payload);
    const resolved = resolveMacrosInValue(brand, macros);
    return typeof resolved === 'string' && resolved.trim() ? resolved.trim() : brand;
  } catch {
    return '';
  }
}

/** POST `/newsletter/subscribe` — record consent and send the double opt-in email. */
export async function subscribe(request: NextRequest): Promise<Response> {
  const missing = await newsletterMissing();
  if (missing) return missing;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: 'Enter a valid email address.' }, 400);
  }

  // A real person never fills this visually hidden field. Pretend success so a
  // bot cannot learn which defence fired.
  if (typeof body.website === 'string' && body.website.trim()) {
    return json({ ok: true, message: newsletterGenericMessage });
  }

  if (!allowNewsletterAttempt(requestKey(request))) {
    return json({ error: 'Too many requests. Please try again in a minute.' }, 429);
  }

  const email = normalizeEmail(body.email);
  if (!isNewsletterEmail(email)) {
    return json({ error: 'Enter a valid email address.' }, 400);
  }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const source =
    typeof body.source === 'string' && /^[a-z0-9_-]{1,80}$/i.test(body.source.trim())
      ? body.source.trim()
      : 'website';
  const origin = getRequestOrigin(request);

  let payload: Awaited<ReturnType<typeof getPayloadClient>>;
  let action: 'pending' | 'subscribed';
  try {
    payload = await getPayloadClient();
    action = (await recordSignup(payload, { email, name, source })).action;
  } catch (error) {
    console.error('[newsletter/subscribe]', error);
    return json({ error: 'Could not save that request. Please try again.' }, 503);
  }

  if (action === 'pending') {
    try {
      await sendConfirmationEmail(payload, {
        email,
        brand: await brandFor(payload),
        origin,
      });
    } catch (error) {
      // A mail failure must not become an account-existence oracle. The row is
      // stored and the next request resends; the visitor sees the same generic
      // answer as every other address.
      console.error('[newsletter/subscribe]', error);
    }
  }
  return json({ ok: true, message: newsletterGenericMessage });
}

/** GET `/newsletter/confirm` — show an explicit confirmation form. */
export async function confirm(request: NextRequest): Promise<Response> {
  const missing = await newsletterMissing();
  if (missing) return missing;

  const origin = getRequestOrigin(request);
  const token = request.nextUrl.searchParams.get('token') ?? '';
  const verified = verifyConfirmationToken(token);
  if (!verified) {
    return page({
      title: 'This link has expired',
      message: 'Request a new confirmation email from the site footer and try again.',
      origin,
      status: 400,
    });
  }

  // A GET is safe to prefetch: email scanners and link previews must not be
  // able to complete consent. The visitor confirms with the POST form below.
  return page({
    title: 'Confirm your subscription',
    message: 'Click the button below to confirm your email address and join the list.',
    origin,
    confirmToken: token,
  });
}

/** POST `/newsletter/confirm` — complete the opt-in after an explicit click. */
export async function confirmPost(request: NextRequest): Promise<Response> {
  const missing = await newsletterMissing();
  if (missing) return missing;

  const origin = getRequestOrigin(request);
  const requestOrigin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || request.headers.get('host');
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const protocol = forwardedProto || request.nextUrl.protocol.replace(':', '') || 'http';
  const actualOrigin = host ? `${protocol}://${host}` : '';
  if (
    (requestOrigin && requestOrigin !== origin && requestOrigin !== actualOrigin) ||
    (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none')
  ) {
    return page({
      title: 'That request was blocked',
      message: 'Open the confirmation link from your email again and use its button.',
      origin,
      status: 403,
    });
  }

  const form = await request.formData().catch(() => null);
  const token = String(form?.get('token') || request.nextUrl.searchParams.get('token') || '');
  const verified = verifyConfirmationToken(token);
  if (!verified) {
    return page({
      title: 'This link has expired',
      message: 'Request a new confirmation email from the site footer and try again.',
      origin,
      status: 400,
    });
  }

  try {
    const payload = await getPayloadClient();
    const subscriber = await confirmSubscriber(payload, verified.email);
    if (!subscriber) {
      return page({
        title: 'This link is no longer valid',
        message: 'Subscribe again from the site footer to receive a fresh confirmation email.',
        origin,
        status: 400,
      });
    }
    return page({
      title: 'You are subscribed',
      message: 'Your email is confirmed. You can unsubscribe from any message at any time.',
      origin,
    });
  } catch (error) {
    console.error('[newsletter/confirm]', error);
    return page({
      title: 'We could not confirm that link',
      message: 'Please try the link again, or subscribe again from the site footer.',
      origin,
      status: 500,
    });
  }
}

/** GET/POST `/newsletter/unsubscribe` — RFC 8058 one-click unsubscribe. */
export async function unsubscribe(request: NextRequest): Promise<Response> {
  const missing = await newsletterMissing();
  if (missing) return missing;

  const origin = getRequestOrigin(request);
  let token = request.nextUrl.searchParams.get('token') || '';
  if (!token && request.method === 'POST') {
    const form = await request.formData().catch(() => null);
    token = String(form?.get('token') || '');
  }
  const verified = verifyUnsubscribeToken(token);
  if (!verified) {
    return page({
      title: 'This unsubscribe link is not valid',
      message: 'You can unsubscribe from any of these emails using the link in its footer.',
      origin,
      status: 400,
    });
  }

  try {
    const payload = await getPayloadClient();
    await unsubscribeSubscriber(payload, verified.email);
    return page({
      title: 'You are unsubscribed',
      message: 'That address will not receive any more of these emails. You can subscribe again at any time.',
      origin,
    });
  } catch (error) {
    console.error('[newsletter/unsubscribe]', error);
    return page({
      title: 'We could not unsubscribe that address',
      message: 'Please try the link again in a moment.',
      origin,
      status: 500,
    });
  }
}

/** GET `/newsletter/export` — authenticated CSV of confirmed subscribers. */
export async function exportSubscribers(request: NextRequest): Promise<Response> {
  const missing = await newsletterMissing();
  if (missing) return missing;

  try {
    const payload = await getPayloadClient();
    const { user } = await payload.auth({ headers: request.headers });
    if (!user) return json({ error: 'Unauthorized' }, 401);

    // The download is a same-origin GET from the admin sidebar. Reject a
    // cross-site request so another site cannot trigger an admin download.
    const origin = request.headers.get('origin');
    const fetchSite = request.headers.get('sec-fetch-site');
    if (
      (origin && origin !== getRequestOrigin(request)) ||
      (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none')
    ) {
      return json({ error: 'Forbidden' }, 403);
    }

    const result = await payload.find({
      collection: NEWSLETTER_SUBSCRIBERS_SLUG as any,
      where: { status: { equals: 'subscribed' } },
      pagination: false,
      depth: 0,
      sort: 'email',
      overrideAccess: true,
    });
    const csv = subscribersCsv(result.docs as any[]);
    const date = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        ...noStoreHeaders,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="newsletter-subscribers-${date}.csv"`,
      },
    });
  } catch (error) {
    console.error('[newsletter/export]', error);
    return json({ error: 'Could not export subscribers.' }, 500);
  }
}

/** Used by tests to check the generic subscribe response without a database. */
export const newsletterGenericMessage =
  'If that address can join, check your inbox for a confirmation link.';

/** Re-exported for route wiring and tests. */
export { findSubscriber };