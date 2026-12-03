/** Google Business Profile v4 adapters. */
import { isMockMode } from '../crypto.js';
import { updateConnectionTokens } from '../connections.js';
import { googlePhotoCategory } from '../google-categories.js';
import { oauthCredentials } from './oauth.js';
import type { SocialPublishResult } from '../types.js';
import { postJson } from './http.js';
import {
  SocialProviderError,
  type SocialProviderContext,
} from './types.js';

const V4 = 'https://mybusiness.googleapis.com/v4';

/** Refresh a Google access token when it is expired or about to expire. */
async function googleAccessToken(context: SocialProviderContext): Promise<string> {
  const expires = context.connection.expiresAt
    ? Date.parse(context.connection.expiresAt)
    : Number.NaN;
  if (!Number.isNaN(expires) && expires > Date.now() + 60_000) {
    return context.connection.accessToken;
  }
  if (!context.connection.refreshToken) {
    throw new SocialProviderError('The Google connection has expired. Reconnect it in Settings.', {
      needsReconnect: true,
    });
  }

  const { clientId, clientSecret } = oauthCredentials('google');
  if (!clientId || !clientSecret) {
    throw new SocialProviderError('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first.');
  }
  const form = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: context.connection.refreshToken,
    grant_type: 'refresh_token',
  });
  let response: Response;
  try {
    response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new SocialProviderError('Google did not answer the token refresh.', {
      retryable: true,
    });
  }
  const body = (await response.json().catch(() => null)) as
    | { access_token?: string; expires_in?: number; refresh_token?: string; error?: string }
    | null;
  if (!response.ok || !body?.access_token) {
    throw new SocialProviderError(
      `Google token refresh failed: ${body?.error ?? response.statusText}`,
      {
        needsReconnect: response.status === 400 || response.status === 401,
        retryable: response.status >= 500 || response.status === 429,
      },
    );
  }
  const expiresAt = body.expires_in
    ? new Date(Date.now() + body.expires_in * 1000).toISOString()
    : undefined;
  await updateConnectionTokens(context.payload, context.connection.id, {
    accessToken: body.access_token,
    ...(body.refresh_token ? { refreshToken: body.refresh_token } : {}),
    ...(expiresAt ? { expiresAt } : {}),
  });
  return body.access_token;
}

/** The selected account and location. */
function googleLocation(context: SocialProviderContext): {
  accountId: string;
  locationId: string;
} {
  const { googleAccountId, googleLocationId } = context.connection.selected;
  if (!googleAccountId || !googleLocationId) {
    throw new SocialProviderError(
      'Choose a Google Business account and location in Settings before publishing.',
    );
  }
  return { accountId: googleAccountId, locationId: googleLocationId };
}

/** Google local post (Google Update). */
async function googleUpdate(context: SocialProviderContext): Promise<SocialPublishResult> {
  const { accountId, locationId } = googleLocation(context);
  const summary = String(context.rendered.summary ?? '').trim();
  if (!summary) throw new SocialProviderError('A Google update needs a summary.');

  if (isMockMode()) {
    return {
      remoteId: `mock-google-update-${locationId}-${Date.now()}`,
      remoteUrl: 'https://business.google.com/',
      response: { mock: true },
    };
  }

  const accessToken = await googleAccessToken(context);
  const ctaType = context.rendered.ctaType || 'NONE';
  const callToAction =
    ctaType !== 'NONE'
      ? {
          actionType: ctaType,
          ...(context.rendered.ctaUrl ? { url: context.rendered.ctaUrl } : {}),
        }
      : undefined;
  const media = context.images[0]
    ? [{ mediaFormat: 'PHOTO', sourceUrl: context.images[0].providerUrl || context.images[0].url }]
    : undefined;

  const result = await postJson(
    `${V4}/accounts/${accountId}/locations/${locationId}/localPosts`,
    {
      languageCode: process.env.SOCIAL_DEFAULT_LOCALE?.trim() || 'en',
      summary,
      ...(callToAction ? { callToAction } : {}),
      ...(media ? { media } : {}),
      topicType: 'STANDARD',
    },
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  const remoteId = String(result.body?.name ?? '');
  if (!remoteId) throw new SocialProviderError('Google did not return a local post name.');
  return {
    remoteId,
    ...(result.body?.searchUrl ? { remoteUrl: String(result.body.searchUrl) } : {}),
    response: { name: remoteId, state: result.body?.state ?? null },
  };
}

/** Google Business photo (Google Photo). */
async function googlePhoto(context: SocialProviderContext): Promise<SocialPublishResult> {
  const { accountId, locationId } = googleLocation(context);
  const image = context.images[0];
  if (!image) throw new SocialProviderError('A Google photo needs an image.');
  const category = googlePhotoCategory(context.rendered.category);

  if (isMockMode()) {
    return {
      remoteId: `mock-google-photo-${locationId}-${Date.now()}`,
      remoteUrl: 'https://business.google.com/',
      response: { mock: true, category },
    };
  }

  const accessToken = await googleAccessToken(context);
  const result = await postJson(
    `${V4}/accounts/${accountId}/locations/${locationId}/media`,
    {
      mediaFormat: 'PHOTO',
      locationAssociation: { category },
      sourceUrl: image.providerUrl || image.url,
    },
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  const remoteId = String(result.body?.name ?? '');
  if (!remoteId) throw new SocialProviderError('Google did not return a media name.');
  return {
    remoteId,
    remoteUrl: 'https://business.google.com/',
    response: { name: remoteId, category },
  };
}

/** Dispatch one Google channel. */
export async function publishGoogle(
  context: SocialProviderContext,
): Promise<SocialPublishResult> {
  if (context.channel === 'googleUpdate') return googleUpdate(context);
  if (context.channel === 'googlePhoto') return googlePhoto(context);
  throw new SocialProviderError('That channel is not a Google channel.');
}
