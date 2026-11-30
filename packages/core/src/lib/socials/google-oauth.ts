/** Module for Google Business Profile OAuth helpers (lib/socials/google-oauth.ts). */
import { randomBytes } from 'node:crypto';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const GOOGLE_ACCOUNTS_URL = 'https://mybusinessaccountmanagement.googleapis.com/v1/accounts';
const GOOGLE_LOCATIONS_URL = 'https://mybusinessbusinessinformation.googleapis.com/v1';
const GOOGLE_REQUEST_TIMEOUT_MS = 20_000;
const MAX_GOOGLE_ACCOUNTS = 20;

/** Scopes required to read locations and publish Google Business Profile updates. */
const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/business.manage',
  'openid',
  'email',
];

/** A business location selectable in the Social Integration settings. */
export type GoogleLocation = {
  id: string;
  name: string;
};

/** Google cookie / redirect path helpers. */
export function googleStateCookieName(): string {
  return 'google_oauth_state';
}

export function googleStateCookiePath(): string {
  return '/api/core/socials/google';
}

export function googleCallbackUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/api/core/socials/google/callback`;
}

/** Generate a cryptographically random URL-safe OAuth state token. */
export function createGoogleOAuthState(): string {
  return randomBytes(32).toString('base64url');
}

/** Build the Google OAuth consent URL for the Business Profile APIs. */
export function buildGoogleAuthorizationUrl({
  clientId,
  callbackUrl,
  state,
}: {
  clientId: string;
  callbackUrl: string;
  state: string;
}): string {
  const url = new URL(GOOGLE_AUTH_URL);
  url.search = new URLSearchParams({
    access_type: 'offline',
    client_id: clientId,
    include_granted_scopes: 'true',
    // `select_account` asks Google which account to use every time. Without it
    // Google silently reuses the browser's signed-in account, so an editor who
    // first connected one email can never connect a different one.
    prompt: 'select_account consent',
    redirect_uri: callbackUrl,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    state,
  }).toString();
  return url.toString();
}

/**
 * Revoke a Google OAuth token, ending the grant the app holds.
 *
 * Clearing the stored tokens alone leaves the app in the account's connected
 * apps and makes the next consent silently return the same account. Revoking
 * the refresh token revokes the whole grant. Returns false when Google refused
 * or could not be reached; a disconnect still clears the local connection.
 */
export async function revokeGoogleToken(token: string): Promise<boolean> {
  if (!token) return false;

  try {
    const response = await fetch(GOOGLE_REVOKE_URL, {
      cache: 'no-store',
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
      signal: AbortSignal.timeout(GOOGLE_REQUEST_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** googleError. */
function googleError(
  result: { error?: unknown; error_description?: unknown },
  fallback: string,
): string {
  if (typeof result.error_description === 'string' && result.error_description) {
    return result.error_description;
  }
  if (typeof result.error === 'string' && result.error) {
    return result.error;
  }
  if (result.error && typeof result.error === 'object') {
    const message = (result.error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

/** Exchange an authorization code for Google access and refresh tokens. */
export async function exchangeGoogleCode({
  clientId,
  clientSecret,
  code,
  redirectUri,
}: {
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
}): Promise<{ accessToken: string; refreshToken: string }> {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    cache: 'no-store',
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    }).toString(),
    signal: AbortSignal.timeout(GOOGLE_REQUEST_TIMEOUT_MS),
  });

  const result = (await response.json().catch(() => ({}))) as {
    access_token?: unknown;
    error?: unknown;
    error_description?: unknown;
    refresh_token?: unknown;
  };

  if (!response.ok || typeof result.access_token !== 'string' || !result.access_token) {
    throw new Error(googleError(result, `Google token exchange failed (${response.status}).`));
  }

  return {
    accessToken: result.access_token,
    refreshToken: typeof result.refresh_token === 'string' ? result.refresh_token : '',
  };
}

/** Business location resource name, e.g. `accounts/123/locations/456`. */
function locationResource(accountName: string, locationName: string): string {
  const account = accountName.replace(/^\/+|\/+$/g, '');
  const location = locationName.replace(/^\/+|\/+$/g, '');
  return `${account}/${location}`;
}

/**
 * List the business locations the connected Google account can manage.
 *
 * Google hides why a location list failed: an unapproved Cloud project (0 QPM
 * quota), a disabled API and a Workspace account with Business Profile turned
 * off all surface here. The first refusal is kept and included in the thrown
 * error so the settings page can say what is actually wrong.
 * @param accessToken - A valid Google OAuth access token with business.manage scope.
 */
export async function listGoogleLocations(accessToken: string): Promise<GoogleLocation[]> {
  let firstLocationError = '';
  const accountsResponse = await fetch(`${GOOGLE_ACCOUNTS_URL}?pageSize=${MAX_GOOGLE_ACCOUNTS}`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(GOOGLE_REQUEST_TIMEOUT_MS),
  });

  const accountsResult = (await accountsResponse.json().catch(() => ({}))) as {
    accounts?: unknown;
    error?: unknown;
    error_description?: unknown;
  };

  if (!accountsResponse.ok) {
    throw new Error(
      googleError(accountsResult, `Google refused the account list (${accountsResponse.status}).`),
    );
  }

  const accounts = Array.isArray(accountsResult.accounts) ? accountsResult.accounts : [];
  const locations: GoogleLocation[] = [];

  for (const entry of accounts.slice(0, MAX_GOOGLE_ACCOUNTS)) {
    if (!entry || typeof entry !== 'object') continue;

    const account = entry as { accountName?: unknown; name?: unknown };
    const accountName = typeof account.name === 'string' ? account.name : '';
    const accountTitle = typeof account.accountName === 'string' ? account.accountName : '';
    if (!accountName) continue;

    const locationsUrl = new URL(`${GOOGLE_LOCATIONS_URL}/${accountName}/locations`);
    locationsUrl.search = new URLSearchParams({
      pageSize: '100',
      readMask: 'name,title',
    }).toString();

    const locationsResponse = await fetch(locationsUrl, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(GOOGLE_REQUEST_TIMEOUT_MS),
    });

    // A business account without access to the Business Information API is not
    // fatal: the other accounts may still expose their locations. Remember the
    // first refusal so an empty result can explain itself.
    if (!locationsResponse.ok) {
      if (!firstLocationError) {
        const errorBody = (await locationsResponse.json().catch(() => ({}))) as {
          error?: { message?: unknown };
        };
        firstLocationError = `Google refused the location list for ${accountName || 'that account'} (${locationsResponse.status})${
          typeof errorBody.error?.message === 'string' && errorBody.error.message
            ? `: ${errorBody.error.message}`
            : ''
        }.`;
      }
      continue;
    }

    const locationsResult = (await locationsResponse.json().catch(() => ({}))) as {
      locations?: unknown;
    };
    const list = Array.isArray(locationsResult.locations) ? locationsResult.locations : [];

    for (const item of list) {
      if (!item || typeof item !== 'object') continue;

      const location = item as { name?: unknown; title?: unknown };
      const locationName = typeof location.name === 'string' ? location.name : '';
      if (!locationName) continue;

      const title = typeof location.title === 'string' ? location.title : '';
      locations.push({
        id: locationResource(accountName, locationName),
        name: title || accountTitle || locationName,
      });
    }
  }

  if (!locations.length && firstLocationError) {
    throw new Error(
      `${firstLocationError} Enable the My Business Account Management and My Business Business Information APIs for the Cloud project and make sure it is approved for Business Profile API access, then try again.`,
    );
  }

  return locations;
}
