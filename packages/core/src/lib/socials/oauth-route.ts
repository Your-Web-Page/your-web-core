/** Shared response, cookie and origin helpers for social OAuth routes. */
import { type NextRequest, NextResponse } from 'next/server';
import { getServerSideURL } from '../http/get-url.js';

const SOCIAL_SETTINGS_PATH = '/admin/globals/social-integration';
const MAX_REDIRECT_VALUE_LENGTH = 300;
const STATE_COOKIE_MAX_AGE_SECONDS = 60 * 10;

/** Return the public site URL, falling back to the request origin in local development. */
export function getSocialBaseUrl(request: NextRequest): string {
  return getServerSideURL() || request.nextUrl.origin;
}

/** Redirect back to Social Integration with query feedback and no caching. */
export function socialSettingsRedirect(
  baseUrl: string,
  params: Record<string, string>,
): NextResponse {
  const url = new URL(SOCIAL_SETTINGS_PATH, baseUrl);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value.slice(0, MAX_REDIRECT_VALUE_LENGTH));
  }

  const response = NextResponse.redirect(url);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

/** Send an unauthenticated editor to the Payload login and back to Social Integration. */
export function socialLoginRedirect(baseUrl: string): NextResponse {
  const loginUrl = new URL('/admin/login', baseUrl);
  loginUrl.searchParams.set('redirect', SOCIAL_SETTINGS_PATH);

  const response = NextResponse.redirect(loginUrl);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

/** Attach the short-lived OAuth state cookie to a provider redirect. */
export function setSocialStateCookie(
  response: NextResponse,
  {
    name,
    path,
    secure,
    value,
  }: {
    name: string;
    path: string;
    secure: boolean;
    value: string;
  },
): NextResponse {
  response.cookies.set({
    name,
    value,
    httpOnly: true,
    maxAge: STATE_COOKIE_MAX_AGE_SECONDS,
    path,
    sameSite: 'lax',
    secure,
  });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

/** Expire an OAuth state cookie on callback completion or failure. */
export function clearSocialStateCookie(
  response: NextResponse,
  {
    name,
    path,
    secure,
  }: {
    name: string;
    path: string;
    secure: boolean;
  },
): NextResponse {
  response.cookies.set({
    name,
    value: '',
    httpOnly: true,
    maxAge: 0,
    path,
    sameSite: 'lax',
    secure,
  });
  return response;
}

/** Reject a browser mutation from an origin other than this site. */
export function socialRequestOriginAllowed(request: NextRequest, baseUrl: string): boolean {
  const origin = request.headers.get('origin');
  return !origin || origin === baseUrl || origin === request.nextUrl.origin;
}
