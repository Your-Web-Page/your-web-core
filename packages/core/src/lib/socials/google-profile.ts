/** Module for Google Business Profile publishing and OAuth token refresh (lib/socials/google-profile.ts). */

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_MY_BUSINESS_BASE = 'https://mybusiness.googleapis.com/v4';
const GOOGLE_PUBLISH_TIMEOUT_MS = 20_000;

/** GoogleErrorPayload type. */
type GoogleErrorPayload = {
  error?:
    | string
    | {
        message?: unknown;
      };
  error_description?: unknown;
};

/** googleError. */
function googleError(result: GoogleErrorPayload, fallback: string): string {
  if (typeof result.error_description === 'string' && result.error_description) {
    return result.error_description;
  }
  if (typeof result.error === 'string' && result.error) {
    return result.error;
  }
  if (result.error && typeof result.error === 'object' && typeof result.error.message === 'string') {
    return result.error.message;
  }
  return fallback;
}

/**
 * Refresh a Google OAuth 2.0 access token using a stored refresh token.
 * @param params - OAuth client credentials and refresh token.
 */
export async function refreshGoogleAccessToken({
  clientId,
  clientSecret,
  refreshToken,
}: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}): Promise<string> {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    cache: 'no-store',
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
    signal: AbortSignal.timeout(GOOGLE_PUBLISH_TIMEOUT_MS),
  });

  const result = (await response.json().catch(() => ({}))) as GoogleErrorPayload & {
    access_token?: unknown;
  };

  if (!response.ok || typeof result.access_token !== 'string' || !result.access_token) {
    throw new Error(googleError(result, 'Google refused to refresh the access token.'));
  }

  return result.access_token;
}

/** LocalPostState values Google returns for a created post. */
type GoogleLocalPostState = 'LIVE' | 'PROCESSING' | 'REJECTED' | 'SCHEDULED' | 'RECURRING';

/**
 * Publish a Local Post update to a Google Business Profile location.
 *
 * A created post is not necessarily visible: Google returns it as PROCESSING
 * until moderation finishes, and REJECTED when it breaks the posts content
 * policy. The returned state lets the caller say which one happened instead of
 * claiming the post is live.
 * @param params - Access token, location resource name, summary, optional CTA URL, and image URL.
 */
export async function publishGoogleProfilePost({
  accessToken,
  accountId,
  callToActionUrl,
  imageUrl,
  summary,
}: {
  accessToken: string;
  accountId: string;
  callToActionUrl?: string;
  imageUrl: string;
  summary: string;
}): Promise<{ id: string; state: string }> {
  const resource = accountId.replace(/^\/+|\/+$/g, '');
  // LocalPost.summary is limited to 1500 characters.
  const body: Record<string, unknown> = {
    languageCode: 'en',
    summary: summary.slice(0, 1500),
    topicType: 'STANDARD',
  };

  if (imageUrl) {
    body.media = [
      {
        mediaFormat: 'PHOTO',
        sourceUrl: imageUrl,
      },
    ];
  }

  if (callToActionUrl) {
    body.callToAction = {
      actionType: 'LEARN_MORE',
      url: callToActionUrl,
    };
  }

  const response = await fetch(`${GOOGLE_MY_BUSINESS_BASE}/${resource}/localPosts`, {
    cache: 'no-store',
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(GOOGLE_PUBLISH_TIMEOUT_MS),
  });

  const result = (await response.json().catch(() => ({}))) as GoogleErrorPayload & {
    name?: unknown;
    state?: unknown;
  };

  if (!response.ok || result.error) {
    throw new Error(googleError(result, 'Google Business Profile rejected the post.'));
  }

  const name = typeof result.name === 'string' ? result.name : '';
  if (!name) {
    throw new Error('Google Business Profile did not return a post resource name.');
  }

  const state = typeof result.state === 'string' ? result.state : '';

  if (state === 'REJECTED') {
    throw new Error(
      'Google rejected this post under its posts content policy. Check the profile in the Google Business Profile app, change the text or image, and retry.',
    );
  }

  return { id: name, state };
}

/**
 * Read one local post back from Google so its moderation state can be checked.
 * @param params - Access token and the local post resource name.
 */
export async function getGoogleLocalPost({
  accessToken,
  name,
}: {
  accessToken: string;
  name: string;
}): Promise<{ id: string; state: string }> {
  const resource = name.replace(/^\/+|\/+$/g, '');
  const response = await fetch(`${GOOGLE_MY_BUSINESS_BASE}/${resource}`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(GOOGLE_PUBLISH_TIMEOUT_MS),
  });

  const result = (await response.json().catch(() => ({}))) as GoogleErrorPayload & {
    name?: unknown;
    state?: unknown;
  };

  if (!response.ok || result.error) {
    throw new Error(googleError(result, 'Google refused to read that post back.'));
  }

  return {
    id: typeof result.name === 'string' ? result.name : resource,
    state: typeof result.state === 'string' ? result.state : '',
  };
}

/** Human wording for a Google local post state. */
export function describeGooglePostState(state: string): string {
  const normalized = state as GoogleLocalPostState | '';

  if (normalized === 'LIVE' || normalized === 'RECURRING') {
    return 'It is live on Search and Maps under "From the owner".';
  }
  if (normalized === 'PROCESSING') {
    return 'Google is reviewing it; it stays hidden until Google finishes, usually within a few hours. Check Posts in the Business Profile app.';
  }
  if (normalized === 'SCHEDULED') {
    return 'Google scheduled it for later.';
  }
  if (normalized === 'REJECTED') {
    return 'Google did not approve it under the posts content policy. Change the text or image and retry.';
  }
  return '';
}

/**
 * Upload a photo to a Google Business Profile location's media collection.
 * @param params - Access token, location resource name, image URL, and optional description.
 */
export async function uploadGoogleProfileMedia({
  accessToken,
  accountId,
  description,
  imageUrl,
}: {
  accessToken: string;
  accountId: string;
  description?: string;
  imageUrl: string;
}): Promise<string> {
  const resource = accountId.replace(/^\/+|\/+$/g, '');
  const body: Record<string, unknown> = {
    mediaFormat: 'PHOTO',
    locationAssociation: {
      category: 'ADDITIONAL',
    },
    sourceUrl: imageUrl,
  };

  if (description) {
    body.description = description.slice(0, 1000);
  }

  const response = await fetch(`${GOOGLE_MY_BUSINESS_BASE}/${resource}/media`, {
    cache: 'no-store',
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(GOOGLE_PUBLISH_TIMEOUT_MS),
  });

  const result = (await response.json().catch(() => ({}))) as GoogleErrorPayload & {
    name?: unknown;
  };

  if (!response.ok || result.error) {
    throw new Error(googleError(result, 'Google Business Profile rejected the photo upload.'));
  }

  const name = typeof result.name === 'string' ? result.name : '';
  if (!name) {
    throw new Error('Google Business Profile did not return a media resource name.');
  }

  return name;
}
