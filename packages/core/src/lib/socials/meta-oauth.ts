/** Module for meta oauth (lib/socials/meta-oauth.ts). */
import { randomBytes } from 'node:crypto';

/** META_PLATFORMS. */
export const META_PLATFORMS = ['facebook', 'instagram'] as const;

/** MetaPlatform type. */
export type MetaPlatform = (typeof META_PLATFORMS)[number];

/** META_PLATFORM_LABEL. */
export const META_PLATFORM_LABEL: Record<MetaPlatform, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
};

// Instagram uses Facebook Login and the Instagram Graph API so both channels
// can share the Meta app ID and secret configured in the Social Integration global.
/** META_GRAPH_VERSION. */
export const META_GRAPH_VERSION = process.env.META_GRAPH_VERSION?.trim() || 'v27.0';
const GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
const DIALOG_BASE = `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth`;
const META_REQUEST_TIMEOUT_MS = 15_000;

const SCOPES: Record<MetaPlatform, string[]> = {
  facebook: [
    'business_management',
    'pages_show_list',
    'pages_read_engagement',
    'pages_manage_posts',
  ],
  instagram: [
    'business_management',
    'instagram_basic',
    'instagram_content_publish',
    'pages_show_list',
    'pages_read_engagement',
  ],
};

/** MetaJson type. */
type MetaJson = Record<string, unknown>;
/** MetaPage type. */
type MetaPage = MetaJson & {
  access_token?: unknown;
  id?: unknown;
  instagram_business_account?: unknown;
  name?: unknown;
};

/** MetaAccount type. */
export type MetaAccount = {
  accessToken: string;
  id: string;
  name: string;
  pageId?: string;
};

/** MetaConnection type. */
export type MetaConnection = {
  accessToken: string;
  accountId: string;
  accountName: string;
  accounts: MetaAccount[];
};

/** Return true when a string is one of the supported Meta OAuth platforms (`facebook` or `instagram`). */
export function isMetaPlatform(value: string): value is MetaPlatform {
  return META_PLATFORMS.includes(value as MetaPlatform);
}

/** Generate a cryptographically random URL-safe OAuth state token. */
export function createMetaOAuthState(): string {
  return randomBytes(32).toString('base64url');
}

/** Build the OAuth callback URL for a Meta platform under the given site base URL. */
export function metaCallbackUrl(baseUrl: string, platform: MetaPlatform): string {
  return `${baseUrl.replace(/\/+$/, '')}/api/core/socials/meta/${platform}/callback`;
}

/** Return the HTTP cookie name used to store the OAuth state token for a platform. */
export function metaStateCookieName(platform: MetaPlatform): string {
  return `meta_oauth_state_${platform}`;
}

/** Return the HTTP cookie path scope for a platform's OAuth state cookie. */
export function metaStateCookiePath(platform: MetaPlatform): string {
  return `/api/core/socials/meta/${platform}`;
}

/** Build the Facebook Login OAuth authorization URL with the required scopes for the platform. */
export function buildMetaAuthorizationUrl({
  appId,
  callbackUrl,
  platform,
  state,
}: {
  appId: string;
  callbackUrl: string;
  platform: MetaPlatform;
  state: string;
}): string {
  const url = new URL(DIALOG_BASE);
  url.search = new URLSearchParams({
    auth_type: 'rerequest',
    client_id: appId,
    redirect_uri: callbackUrl,
    response_type: 'code',
    scope: SCOPES[platform].join(','),
    state,
  }).toString();

  return url.toString();
}

/** Fetch the currently connected Facebook Page or Instagram Business account using an access token. */
export async function fetchCurrentMetaAccount({
  platform,
  token,
}: {
  platform: MetaPlatform;
  token: string;
}): Promise<MetaAccount> {
  const url = new URL(`${GRAPH_BASE}/me`);
  url.search = new URLSearchParams({
    access_token: token,
    fields:
      platform === 'facebook'
        ? 'id,name'
        : 'id,name,instagram_business_account{id,username}',
  }).toString();

  const result = await fetchMetaJson(url);

  if (platform === 'facebook') {
    const id = readString(result.id);
    const name = readString(result.name);

    if (!id || !name) {
      throw new Error('Meta did not return the connected Facebook Page.');
    }

    return { accessToken: token, id, name };
  }

  const instagram = result.instagram_business_account;
  const id = isRecord(instagram) ? readString(instagram.id) : null;
  const name = isRecord(instagram) ? readString(instagram.username) : null;
  const pageId = readString(result.id);

  if (!id) {
    throw new Error('Meta did not return the connected Instagram account.');
  }

  return {
    accessToken: token,
    id,
    name: name ?? 'Instagram account',
    pageId: pageId ?? undefined,
  };
}

/** Exchange an OAuth authorization code for a long-lived token and list connected Meta accounts. */
export async function completeMetaOAuth({
  appId,
  appSecret,
  code,
  platform,
  preferredAccountId,
  redirectUri,
}: {
  appId: string;
  appSecret: string;
  code: string;
  platform: MetaPlatform;
  preferredAccountId?: string;
  redirectUri: string;
}): Promise<MetaConnection> {
  const shortLivedToken = await exchangeCode({ appId, appSecret, code, redirectUri });
  const userToken = await exchangeForLongLivedToken({ appId, appSecret, token: shortLivedToken });
  const pages = await fetchPages(userToken);

  if (platform === 'facebook') {
    const accounts = pages.flatMap((page) => {
      const id = readString(page.id);
      const name = readString(page.name);
      const accessToken = readString(page.access_token);
      return id && name && accessToken ? [{ id, name, accessToken }] : [];
    });

    if (!accounts.length) {
      throw new Error(
        'No Facebook Page was returned. Make sure this account has a Page role and grant business_management when the Page belongs to a business portfolio.',
      );
    }

    return selectConnection(accounts, preferredAccountId);
  }

  const accounts = pages.flatMap((page) => {
    const accessToken = readString(page.access_token);
    const pageId = readString(page.id);
    const instagram = page.instagram_business_account;

    if (!accessToken || !isRecord(instagram)) return [];

    const id = readString(instagram.id);
    if (!id) return [];

    const name =
      readString(instagram.username) ?? readString(page.name) ?? 'Instagram account';

    return [{ id, name, accessToken, pageId: pageId ?? undefined }];
  });

  if (!accounts.length) {
    throw new Error(
      'No Instagram Business account is linked to a Facebook Page returned for this account. Ensure the Page has a linked Instagram professional account and grant business_management when the Page belongs to a business portfolio.',
    );
  }

  return selectConnection(accounts, preferredAccountId);
}

/**
 * selectConnection.
 * @param accounts - The accounts parameter.
 * @param preferredAccountId - The preferred account id parameter.
 */
function selectConnection(
  accounts: MetaAccount[],
  preferredAccountId?: string,
): MetaConnection {
  const selected =
    accounts.find((account) => account.id === preferredAccountId) ?? accounts[0];

  return {
    accessToken: selected.accessToken,
    accountId: selected.id,
    accountName: selected.name,
    accounts,
  };
}

/** exchangeCode. */
async function exchangeCode({
  appId,
  appSecret,
  code,
  redirectUri,
}: {
  appId: string;
  appSecret: string;
  code: string;
  redirectUri: string;
}): Promise<string> {
  const url = new URL(`${GRAPH_BASE}/oauth/access_token`);
  url.search = new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    code,
    redirect_uri: redirectUri,
  }).toString();

  const result = await fetchMetaJson(url);
  return readAccessToken(result, 'Meta did not return an access token.');
}

/** exchangeForLongLivedToken. */
async function exchangeForLongLivedToken({
  appId,
  appSecret,
  token,
}: {
  appId: string;
  appSecret: string;
  token: string;
}): Promise<string> {
  const url = new URL(`${GRAPH_BASE}/oauth/access_token`);
  url.search = new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: token,
    grant_type: 'fb_exchange_token',
  }).toString();

  const result = await fetchMetaJson(url);
  return readAccessToken(result, 'Meta did not return a long-lived access token.');
}

/** fetchPages. */
async function fetchPages(userToken: string): Promise<MetaPage[]> {
  const url = new URL(`${GRAPH_BASE}/me/accounts`);
  url.search = new URLSearchParams({
    access_token: userToken,
    fields: 'id,name,access_token,instagram_business_account{id,username}',
    limit: '100',
  }).toString();

  const result = await fetchMetaJson(url);
  if (!Array.isArray(result.data)) return [];

  return result.data.filter(isRecord).map((page) => page as MetaPage);
}

/** fetchMetaJson. */
async function fetchMetaJson(url: URL): Promise<MetaJson> {
  let response: Response;

  try {
    response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(META_REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    ) {
      throw new Error('Meta did not respond in time. Try connecting again.');
    }

    throw new Error('Could not reach Meta. Check the connection and try again.');
  }

  const text = await response.text();

  let payload: unknown = {};
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error(`Meta returned an unreadable response (${response.status}).`);
    }
  }

  if (!response.ok) {
    throw new Error(readMetaError(payload) ?? `Meta request failed (${response.status}).`);
  }

  if (!isRecord(payload)) {
    throw new Error('Meta returned an unexpected response.');
  }

  return payload;
}

/**
 * readAccessToken.
 * @param value - The value parameter.
 * @param fallback - The fallback parameter.
 */
function readAccessToken(value: MetaJson, fallback: string): string {
  const token = readString(value.access_token);
  if (!token) throw new Error(fallback);
  return token;
}

/** readMetaError. */
function readMetaError(value: unknown): string | null {
  if (!isRecord(value)) return null;

  if (isRecord(value.error)) {
    const message = readString(value.error.message);
    if (message) return message;
  }

  return readString(value.error_message) ?? readString(value.error_description) ?? null;
}

/** readString. */
function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** isRecord. */
function isRecord(value: unknown): value is MetaJson {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
