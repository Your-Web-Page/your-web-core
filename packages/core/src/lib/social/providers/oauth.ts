/**
 * OAuth and account discovery for the three social providers.
 *
 * The callback URL is always built from the site's public origin, the state is
 * supplied by the caller, and PKCE is used where the provider supports it.
 * Tokens returned here are encrypted by `saveConnection`, never serialised.
 */
import {
  SOCIAL_CHANNEL_BY_KEY,
  type SocialConnectionAccount,
  type SocialConnectionSelection,
  type SocialProvider,
} from '../types.js';
import { SocialProviderError } from './types.js';
import { linkedinVersion } from './linkedin-version.js';

/** The OAuth-capable providers. */
export type OAuthProvider = Exclude<SocialProvider, 'email'>;

/** The redirect URI for one provider. */
export function socialCallbackUrl(provider: SocialProvider, origin: string): string {
  return `${origin.replace(/\/+$/, '')}/api/core/social/callback/${provider}`;
}

/** Read an env value, trimming accidental quotes. */
function env(name: string): string {
  return (process.env[name] ?? '').trim().replace(/^["']|["']$/g, '');
}

/** The credentials required by one provider. */
export function oauthCredentials(provider: OAuthProvider): {
  clientId: string;
  clientSecret: string;
} {
  const prefix =
    provider === 'meta' ? 'META' : provider === 'google' ? 'GOOGLE' : 'LINKEDIN';
  return {
    clientId: env(`${prefix}_APP_ID`) || env(`${prefix}_CLIENT_ID`),
    clientSecret: env(`${prefix}_APP_SECRET`) || env(`${prefix}_CLIENT_SECRET`),
  };
}

/** A human-readable list of missing credential names. */
export function missingCredentials(provider: OAuthProvider): string[] {
  const credentials = oauthCredentials(provider);
  const prefix =
    provider === 'meta' ? 'META' : provider === 'google' ? 'GOOGLE' : 'LINKEDIN';
  const idName = provider === 'meta' ? 'META_APP_ID' : `${prefix}_CLIENT_ID`;
  const secretName = provider === 'meta' ? 'META_APP_SECRET' : `${prefix}_CLIENT_SECRET`;
  const missing: string[] = [];
  if (!credentials.clientId) missing.push(idName);
  if (!credentials.clientSecret) missing.push(secretName);
  return missing;
}

/**
 * Whether a provider uses PKCE in its standard web flow.
 *
 * Google supports it. Meta's web OAuth flow and LinkedIn's standard
 * confidential web flow do not; LinkedIn's PKCE flow is a separate native-app
 * endpoint and is not used here.
 */
export function providerUsesPkce(provider: OAuthProvider): boolean {
  return provider === 'google';
}

/** Build the provider authorization URL. */
export function authorizationUrl(args: {
  provider: OAuthProvider;
  origin: string;
  state: string;
  codeChallenge?: string;
}): string {
  const { provider, origin, state, codeChallenge } = args;
  const { clientId } = oauthCredentials(provider);
  const redirectUri = socialCallbackUrl(provider, origin);

  if (provider === 'meta') {
    const url = new URL(`https://www.facebook.com/${env('META_GRAPH_VERSION') || 'v23.0'}/dialog/oauth`);
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('state', state);
    url.searchParams.set(
      'scope',
      env('META_SCOPES') ||
        'pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish,business_management',
    );
    url.searchParams.set('response_type', 'code');
    return url.toString();
  }

  if (provider === 'google') {
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set(
      'scope',
      env('GOOGLE_SCOPES') || 'https://www.googleapis.com/auth/business.manage',
    );
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
    url.searchParams.set('state', state);
    if (codeChallenge) {
      url.searchParams.set('code_challenge', codeChallenge);
      url.searchParams.set('code_challenge_method', 'S256');
    }
    return url.toString();
  }

  const url = new URL('https://www.linkedin.com/oauth/v2/authorization');
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set(
    'scope',
    env('LINKEDIN_SCOPES') ||
      'openid profile w_member_social w_organization_social r_organization_admin',
  );
  url.searchParams.set('state', state);
  return url.toString();
}

/** POST a form body and parse JSON. */
async function postForm(url: string, form: URLSearchParams): Promise<any> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new SocialProviderError('The provider token endpoint did not respond.', {
      retryable: true,
      unknownOutcome: true,
    });
  }
  const text = await response.text();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  if (!response.ok) {
    throw new SocialProviderError(
      `OAuth token exchange failed (${response.status}): ${
        body?.error_description || body?.error?.message || body?.error || response.statusText
      }`,
      { status: response.status, retryable: response.status >= 500 },
    );
  }
  return body;
}

/** Fetch a JSON endpoint without exposing its token in an error. */
async function getJson(
  url: string,
  accessToken: string,
  extraHeaders: Record<string, string> = {},
): Promise<any> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        // Token-exchange URLs take credentials in the query; sending an empty
        // bearer token there can make Meta reject an otherwise valid request.
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...extraHeaders,
      },
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new SocialProviderError('The provider account endpoint did not respond.', {
      retryable: true,
      unknownOutcome: true,
    });
  }
  const text = await response.text();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  if (!response.ok) {
    throw new SocialProviderError(
      `Account discovery failed (${response.status}): ${
        body?.error?.message || body?.message || response.statusText
      }`,
      {
        status: response.status,
        needsReconnect: response.status === 401 || response.status === 403,
        retryable: response.status >= 500,
      },
    );
  }
  return body;
}

/** The result of exchanging an authorization code. */
export interface OAuthConnectionResult {
  accessToken: string;
  refreshToken?: string;
  tokenExpiresAt?: string;
  scopes?: string;
  displayName?: string;
  externalUserId?: string;
  accounts: SocialConnectionAccount[];
  selected: SocialConnectionSelection;
}

/** Exchange one authorization code and discover its accounts. */
export async function exchangeCode(args: {
  provider: OAuthProvider;
  code: string;
  redirectUri: string;
  codeVerifier?: string;
}): Promise<OAuthConnectionResult> {
  const { provider, code, redirectUri, codeVerifier } = args;
  const { clientId, clientSecret } = oauthCredentials(provider);
  if (!clientId || !clientSecret) {
    throw new SocialProviderError(
      `Set ${provider === 'meta' ? 'META_APP_ID and META_APP_SECRET' : provider === 'google' ? 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET' : 'LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET'} first.`,
    );
  }

  if (provider === 'meta') {
    const tokenUrl = new URL(
      `https://graph.facebook.com/${env('META_GRAPH_VERSION') || 'v23.0'}/oauth/access_token`,
    );
    tokenUrl.searchParams.set('client_id', clientId);
    tokenUrl.searchParams.set('client_secret', clientSecret);
    tokenUrl.searchParams.set('redirect_uri', redirectUri);
    tokenUrl.searchParams.set('code', code);
    const token = await getJson(tokenUrl.toString(), '');
    const accessToken = String(token?.access_token ?? '');
    if (!accessToken) throw new SocialProviderError('Meta did not return an access token.');

    const longLived = new URL(
      `https://graph.facebook.com/${env('META_GRAPH_VERSION') || 'v23.0'}/oauth/access_token`,
    );
    longLived.searchParams.set('grant_type', 'fb_exchange_token');
    longLived.searchParams.set('client_id', clientId);
    longLived.searchParams.set('client_secret', clientSecret);
    longLived.searchParams.set('fb_exchange_token', accessToken);
    // Page tokens are only long-lived when they come from a long-lived user
    // token. Do not save a connection that will expire in hours while showing
    // as healthy.
    const exchanged = await getJson(longLived.toString(), '').catch((error) => {
      throw new SocialProviderError(
        `Meta connected, but could not extend the access token: ${
          error instanceof Error ? error.message : 'unknown error'
        }. Try connecting again.`,
        { retryable: true },
      );
    });
    const finalToken = String(exchanged?.access_token ?? '');
    if (!finalToken) {
      throw new SocialProviderError(
        'Meta did not return a long-lived access token. Try connecting again.',
        { retryable: true },
      );
    }
    const expiresIn = Number(exchanged?.expires_in ?? token?.expires_in ?? 0);

    const me = await getJson(
      `https://graph.facebook.com/${env('META_GRAPH_VERSION') || 'v23.0'}/me?fields=id,name`,
      finalToken,
    );
    const pages = await getJson(
      `https://graph.facebook.com/${env('META_GRAPH_VERSION') || 'v23.0'}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username,name,profile_picture_url}`,
      finalToken,
    );

    const accounts: SocialConnectionAccount[] = [];
    for (const page of pages?.data ?? []) {
      if (!page?.id) continue;
      accounts.push({
        kind: 'facebookPage',
        remoteId: String(page.id),
        name: String(page.name ?? 'Facebook Page'),
        ...(page.access_token ? { accessToken: String(page.access_token) } : {}),
      });
      const instagram = page.instagram_business_account;
      if (instagram?.id) {
        accounts.push({
          kind: 'instagram',
          remoteId: String(instagram.id),
          name: String(instagram.name ?? instagram.username ?? 'Instagram'),
          ...(instagram.username ? { username: String(instagram.username) } : {}),
          ...(instagram.profile_picture_url
            ? { avatarUrl: String(instagram.profile_picture_url) }
            : {}),
          parentId: String(page.id),
        });
      }
    }
    const page = accounts.find((account) => account.kind === 'facebookPage');
    const instagram = accounts.find((account) => account.kind === 'instagram');

    return {
      accessToken: finalToken,
      ...(expiresIn > 0
        ? { tokenExpiresAt: new Date(Date.now() + expiresIn * 1000).toISOString() }
        : {}),
      scopes: env('META_SCOPES') || 'pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish,business_management',
      displayName: String(me?.name ?? page?.name ?? 'Meta'),
      externalUserId: String(me?.id ?? ''),
      accounts,
      selected: {
        ...(page ? { pageId: page.remoteId } : {}),
        ...(instagram ? { instagramId: instagram.remoteId } : {}),
      },
    };
  }

  if (provider === 'google') {
    const form = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });
    if (codeVerifier) form.set('code_verifier', codeVerifier);
    const token = await postForm('https://oauth2.googleapis.com/token', form);
    const accessToken = String(token?.access_token ?? '');
    if (!accessToken) throw new SocialProviderError('Google did not return an access token.');

    const accounts: SocialConnectionAccount[] = [];
    const accountList = await getJson(
      'https://mybusinessaccountmanagement.googleapis.com/v1/accounts',
      accessToken,
    );
    for (const account of accountList?.accounts ?? []) {
      const accountName = String(account.name ?? '');
      const accountId = accountName.split('/').pop() || accountName;
      if (!accountId) continue;
      accounts.push({
        kind: 'googleAccount',
        remoteId: accountId,
        name: String(account.accountName ?? account.name ?? 'Google Business Profile'),
      });
      const locations = await getJson(
        `https://mybusinessbusinessinformation.googleapis.com/v1/${accountName}/locations?readMask=name,title,storeCode`,
        accessToken,
      ).catch(() => ({ locations: [] }));
      for (const location of locations?.locations ?? []) {
        const locationName = String(location.name ?? '');
        const locationId = locationName.split('/').pop() || locationName;
        if (!locationId) continue;
        accounts.push({
          kind: 'googleLocation',
          remoteId: locationId,
          name: String(location.title ?? location.storeCode ?? 'Location'),
          parentId: accountId,
        });
      }
    }
    const googleAccount = accounts.find((account) => account.kind === 'googleAccount');
    const location = accounts.find(
      (account) => account.kind === 'googleLocation' && account.parentId === googleAccount?.remoteId,
    );

    return {
      accessToken,
      ...(token.refresh_token ? { refreshToken: String(token.refresh_token) } : {}),
      ...(token.expires_in
        ? { tokenExpiresAt: new Date(Date.now() + Number(token.expires_in) * 1000).toISOString() }
        : {}),
      scopes: env('GOOGLE_SCOPES') || 'https://www.googleapis.com/auth/business.manage',
      displayName: accounts[0]?.name ?? 'Google Business Profile',
      accounts,
      selected: {
        ...(googleAccount ? { googleAccountId: googleAccount.remoteId } : {}),
        ...(location ? { googleLocationId: location.remoteId } : {}),
      },
    };
  }

  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret,
  });
  if (codeVerifier) form.set('code_verifier', codeVerifier);
  const token = await postForm('https://www.linkedin.com/oauth/v2/accessToken', form);
  const accessToken = String(token?.access_token ?? '');
  if (!accessToken) throw new SocialProviderError('LinkedIn did not return an access token.');

  const accounts: SocialConnectionAccount[] = [];
  let displayName = 'LinkedIn';
  try {
    const user = await getJson('https://api.linkedin.com/v2/userinfo', accessToken);
    const id = String(user?.sub ?? '');
    displayName = String(user?.name ?? user?.given_name ?? 'LinkedIn profile');
    if (id) {
      accounts.push({
        kind: 'linkedinProfile',
        remoteId: id,
        name: displayName,
        ...(user?.picture ? { avatarUrl: String(user.picture) } : {}),
      });
    }
  } catch {
    // A profile is optional when the app only has organization scopes.
  }

  try {
    const headers = {
      'Linkedin-Version': linkedinVersion(),
      'X-Restli-Protocol-Version': '2.0.0',
    };
    const orgs = await getJson(
      'https://api.linkedin.com/rest/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED',
      accessToken,
      headers,
    );
    for (const element of orgs?.elements ?? []) {
      if (element?.state && String(element.state) !== 'APPROVED') continue;
      const raw = element?.organization ?? element?.organizationTarget;
      const urn = typeof raw === 'string' ? raw : String(raw?.urn ?? '');
      const id = urn.replace(/^urn:li:organization:/, '') || String(raw?.id ?? '');
      if (!id) continue;
      let name = String(raw?.localizedName ?? raw?.vanityName ?? '');
      if (!name) {
        try {
          const organization = await getJson(
            `https://api.linkedin.com/rest/organizations/${encodeURIComponent(id)}`,
            accessToken,
            headers,
          );
          name = String(
            organization?.localizedName ?? organization?.vanityName ?? organization?.name ?? '',
          );
        } catch {
          // The ACL still identifies the page; a missing name is not fatal.
        }
      }
      accounts.push({
        kind: 'linkedinOrganization',
        remoteId: id,
        name: name || `LinkedIn page ${id}`,
      });
    }
  } catch {
    // Organization access depends on the app's approved scopes.
  }

  const profile = accounts.find((account) => account.kind === 'linkedinProfile');
  const organization = accounts.find((account) => account.kind === 'linkedinOrganization');
  const selected = organization
    ? { linkedinUrn: `urn:li:organization:${organization.remoteId}`, linkedinKind: 'organization' as const }
    : profile
      ? { linkedinUrn: `urn:li:person:${profile.remoteId}`, linkedinKind: 'profile' as const }
      : {};

  return {
    accessToken,
    ...(token.refresh_token ? { refreshToken: String(token.refresh_token) } : {}),
    ...(token.expires_in
      ? { tokenExpiresAt: new Date(Date.now() + Number(token.expires_in) * 1000).toISOString() }
      : {}),
    scopes: env('LINKEDIN_SCOPES') || 'openid profile w_member_social w_organization_social r_organization_admin',
    displayName,
    accounts,
    selected,
  };
}

/** A complete offline connection used by mock mode. */
export function mockConnection(provider: OAuthProvider): OAuthConnectionResult {
  if (provider === 'meta') {
    return {
      accessToken: 'mock-meta-token',
      scopes: 'pages_manage_posts,instagram_content_publish',
      displayName: 'Your Seamstress (mock)',
      externalUserId: 'mock-user',
      accounts: [
        { kind: 'facebookPage', remoteId: 'mock-page', name: 'Your Seamstress', accessToken: 'mock-page-token' },
        { kind: 'instagram', remoteId: 'mock-instagram', name: 'yourseamstress', username: 'yourseamstress', parentId: 'mock-page' },
      ],
      selected: { pageId: 'mock-page', instagramId: 'mock-instagram' },
    };
  }
  if (provider === 'google') {
    return {
      accessToken: 'mock-google-token',
      refreshToken: 'mock-google-refresh',
      scopes: 'https://www.googleapis.com/auth/business.manage',
      displayName: 'Your Seamstress (mock)',
      accounts: [
        { kind: 'googleAccount', remoteId: 'mock-account', name: 'Your Seamstress' },
        { kind: 'googleLocation', remoteId: 'mock-location', name: 'Halifax studio', parentId: 'mock-account' },
      ],
      selected: { googleAccountId: 'mock-account', googleLocationId: 'mock-location' },
    };
  }
  return {
    accessToken: 'mock-linkedin-token',
    scopes: 'w_member_social,w_organization_social',
    displayName: 'Your Seamstress (mock)',
    accounts: [
      { kind: 'linkedinProfile', remoteId: 'mock-profile', name: 'Your Seamstress' },
      { kind: 'linkedinOrganization', remoteId: 'mock-org', name: 'Your Seamstress' },
    ],
    selected: { linkedinUrn: 'urn:li:organization:mock-org', linkedinKind: 'organization' },
  };
}

/** True when this provider can connect in live mode. */
export function providerIsConfigured(provider: OAuthProvider): boolean {
  return missingCredentials(provider).length === 0;
}

/** The channel's provider, used by connect/preview copy. */
export function channelProvider(channel: keyof typeof SOCIAL_CHANNEL_BY_KEY): SocialProvider {
  return SOCIAL_CHANNEL_BY_KEY[channel].provider;
}
