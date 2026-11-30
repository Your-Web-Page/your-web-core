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

/**
 * Publish a Local Post update to a Google Business Profile location.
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
}): Promise<string> {
  const resource = accountId.replace(/^\/+|\/+$/g, '');
  const body: Record<string, unknown> = {
    languageCode: 'en',
    summary: summary.slice(0, 1500),
    topicType: 'STANDARD',
    media: [
      {
        mediaFormat: 'PHOTO',
        sourceUrl: imageUrl,
      },
    ],
  };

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
  };

  if (!response.ok || result.error) {
    throw new Error(googleError(result, 'Google Business Profile rejected the post.'));
  }

  const name = typeof result.name === 'string' ? result.name : '';
  if (!name) {
    throw new Error('Google Business Profile did not return a post resource name.');
  }

  return name;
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
