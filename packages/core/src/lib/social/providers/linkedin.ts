/** LinkedIn versioned Posts API adapter. */
import { updateConnectionTokens } from '../connections.js';
import { oauthCredentials } from './oauth.js';
import { linkedinVersion } from './linkedin-version.js';
import type { SocialPublishResult } from '../types.js';
import { fetchBytes, fetchJson, postJson } from './http.js';
import {
  SocialProviderError,
  type SocialProviderContext,
} from './types.js';

const RESTLI = '2.0.0';

/**
 * Refresh an expiring LinkedIn token before publishing.
 *
 * LinkedIn only issues refresh tokens to some apps; when there is none the
 * connection needs a deliberate reconnect rather than a publish that fails
 * halfway through an image upload.
 */
async function linkedinAccessToken(context: SocialProviderContext): Promise<string> {
  const expires = context.connection.expiresAt ? Date.parse(context.connection.expiresAt) : Number.NaN;
  if (Number.isNaN(expires) || expires > Date.now() + 60_000) {
    return context.connection.accessToken;
  }
  if (!context.connection.refreshToken) {
    throw new SocialProviderError('The LinkedIn connection has expired. Reconnect it in Settings.', {
      needsReconnect: true,
    });
  }

  const { clientId, clientSecret } = oauthCredentials('linkedin');
  if (!clientId || !clientSecret) {
    throw new SocialProviderError('Set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET first.');
  }
  const form = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: context.connection.refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });
  let response: Response;
  try {
    response = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new SocialProviderError('LinkedIn did not answer the token refresh.', {
      retryable: true,
    });
  }
  const body = (await response.json().catch(() => null)) as
    | { access_token?: string; expires_in?: number; refresh_token?: string }
    | null;
  if (!response.ok || !body?.access_token) {
    throw new SocialProviderError(
      `LinkedIn token refresh failed (${response.status}). Reconnect it in Settings.`,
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
  context.connection.accessToken = body.access_token;
  return body.access_token;
}

/** Headers every LinkedIn request needs. */
function linkedinHeaders(context: SocialProviderContext, json = true): Record<string, string> {
  return {
    Authorization: `Bearer ${context.connection.accessToken}`,
    'Linkedin-Version': linkedinVersion(),
    'X-Restli-Protocol-Version': RESTLI,
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  };
}

/** The selected author URN. */
function authorUrn(context: SocialProviderContext): string {
  const urn = context.connection.selected.linkedinUrn;
  if (urn) return urn;
  const profile = context.connection.accounts.find(
    (account) => account.kind === 'linkedinProfile',
  );
  if (profile) return `urn:li:person:${profile.remoteId}`;
  throw new SocialProviderError(
    'Choose a LinkedIn profile or company page in Settings before publishing.',
  );
}

/**
 * Escape LinkedIn's Little Text formatting characters. Mentions and hashtags
 * remain live; standalone reserved characters are shown literally instead of
 * truncating or reformatting the post.
 */
export function linkedinLittleText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/([\(\)\[\]\{\}\<\>\*\_\~\|])/g, '\\$1')
    .replace(/@(?![A-Za-z0-9_-])/g, '\\@')
    .replace(/#(?![A-Za-z0-9_])/g, '\\#');
}

/** LinkedIn sometimes returns its upload URL without a scheme. */
function absoluteUploadUrl(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (raw.startsWith('//')) return `https:${raw}`;
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

/**
 * Wait for LinkedIn to finish processing an uploaded image.
 *
 * Reading an image status needs a read scope that a write-only member token
 * does not have. That read is best effort: skip it when the token cannot read,
 * then let the post itself report a still-processing image. Reading is never
 * allowed to hold up a post that could otherwise succeed.
 */
async function waitForImage(
  context: SocialProviderContext,
  imageUrn: string,
): Promise<void> {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    let status: Awaited<ReturnType<typeof fetchJson>>;
    try {
      status = await fetchJson(
        `https://api.linkedin.com/rest/images/${imageUrn}`,
        { headers: linkedinHeaders(context) },
      );
    } catch (error) {
      if (
        error instanceof SocialProviderError &&
        (error.needsReconnect ||
          error.status === 400 ||
          error.status === 404)
      ) {
        return;
      }
      if (attempt === 14) {
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
      continue;
    }
    const value = String(status.body?.status ?? '').toUpperCase();
    if (!value || value === 'AVAILABLE') return;
    if (value === 'FAILED' || value === 'ERROR') {
      throw new SocialProviderError('LinkedIn could not process the image.', { retryable: false });
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  // The image may still be processing. Let the post report that, rather than
  // failing here where the user cannot see whether a post was created.
}

/** Upload one image and return its LinkedIn asset URN. */
async function uploadImage(context: SocialProviderContext, author: string): Promise<string> {
  const sourceImage = context.images[0];
  if (!sourceImage) throw new SocialProviderError('LinkedIn needs an image for an image post.');

  const registered = await postJson(
    'https://api.linkedin.com/rest/images?action=initializeUpload',
    {
      initializeUploadRequest: {
        owner: author,
      },
    },
    { headers: linkedinHeaders(context) },
  );

  const value = registered.body?.value;
  const uploadUrl = absoluteUploadUrl(value?.uploadUrl);
  const imageUrn = value?.image;
  if (!uploadUrl || !imageUrn) {
    throw new SocialProviderError('LinkedIn did not return an image upload URL.');
  }

  const { bytes, contentType } = await fetchBytes(sourceImage.providerUrl || sourceImage.url);
  let uploaded: Response;
  try {
    uploaded = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${context.connection.accessToken}`,
        'Content-Type': contentType || 'application/octet-stream',
      },
      body: Buffer.from(bytes) as unknown as BodyInit,
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new SocialProviderError('LinkedIn did not answer the image upload.', {
      retryable: true,
      unknownOutcome: true,
    });
  }
  if (!uploaded.ok) {
    throw new SocialProviderError(`LinkedIn rejected the image upload (${uploaded.status}).`, {
      retryable: uploaded.status >= 500,
      needsReconnect: uploaded.status === 401 || uploaded.status === 403,
      status: uploaded.status,
    });
  }
  const image = String(imageUrn);
  await waitForImage(context, image);
  return image;
}

/**
 * Upload one video and return its LinkedIn asset URN.
 *
 * LinkedIn takes videos in several parts. A file under 4 MB goes in one part;
 * a larger file is split. LinkedIn then processes the upload, and the post is
 * sent only once LinkedIn says the video is available.
 */
async function uploadVideo(context: SocialProviderContext, author: string): Promise<string> {
  const sourceVideo = context.images[0];
  if (!sourceVideo) throw new SocialProviderError('LinkedIn needs a video for a video post.');
  const source = sourceVideo.videoUrl || sourceVideo.url;

  const { bytes, contentType } = await fetchBytes(source, 200 * 1024 * 1024);
  const size = bytes.byteLength;
  const partSize = 4 * 1024 * 1024;
  const partCount = Math.max(1, Math.ceil(size / partSize));

  const registered = await postJson(
    'https://api.linkedin.com/rest/videos?action=initializeUpload',
    {
      initializeUploadRequest: {
        owner: author,
        fileSize: size,
        uploadCaptions: false,
        uploadThumbnail: false,
      },
    },
    { headers: linkedinHeaders(context) },
  );
  const value = registered.body?.value;
  const videoUrn = value?.video;
  const instruction = value?.uploadInstructions;
  if (!videoUrn || !instruction) {
    throw new SocialProviderError('LinkedIn did not return a video upload URL.');
  }

  // LinkedIn returns one instruction for each part, in order.
  const uploadParts = instruction.uploadUrls ?? [instruction];
  const partIds: string[] = [];
  for (let index = 0; index < partCount && index < uploadParts.length; index += 1) {
    const part = uploadParts[index];
    const uploadUrl = absoluteUploadUrl(part?.uploadUrl);
    if (!uploadUrl) {
      throw new SocialProviderError('LinkedIn did not return a video part upload URL.');
    }
    const chunk = bytes.slice(index * partSize, Math.min(size, (index + 1) * partSize));
    const uploaded = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${context.connection.accessToken}`,
        'Content-Type': contentType || 'video/mp4',
      },
      body: Buffer.from(chunk) as unknown as BodyInit,
      signal: AbortSignal.timeout(120_000),
    }).catch(() => {
      throw new SocialProviderError('LinkedIn did not answer the video upload.', {
        retryable: true,
        unknownOutcome: true,
      });
    });
    if (!uploaded.ok) {
      throw new SocialProviderError(`LinkedIn rejected the video upload (${uploaded.status}).`, {
        retryable: uploaded.status >= 500,
        needsReconnect: uploaded.status === 401 || uploaded.status === 403,
        status: uploaded.status,
      });
    }
  }
  for (const part of instruction.uploadUrls ?? []) {
    const id = String(part?.uploadId ?? '');
    if (id) partIds.push(id);
  }

  await postJson(
    'https://api.linkedin.com/rest/videos?action=finalizeUpload',
    {
      finalizeUploadRequest: {
        video: videoUrn,
        uploadToken: '',
        uploadedPartIds: partIds,
      },
    },
    { headers: linkedinHeaders(context) },
  );

  // The post can be sent before processing ends, but waiting reports a broken
  // video as a failed upload instead of an empty post on the feed.
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const status = await fetchJson(
      `https://api.linkedin.com/rest/videos/${encodeURIComponent(String(videoUrn))}`,
      { headers: linkedinHeaders(context) },
    ).catch(() => null);
    const state = String(status?.body?.status ?? '').toUpperCase();
    if (state === 'AVAILABLE') return String(videoUrn);
    if (state === 'FAILED') {
      throw new SocialProviderError('LinkedIn could not process the video.', { retryable: false });
    }
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  throw new SocialProviderError(
    'LinkedIn is still processing the video. Check the feed before trying again.',
    { unknownOutcome: true },
  );
}

/** Publish a LinkedIn feed post with the current versioned Posts API. */
export async function publishLinkedIn(
  context: SocialProviderContext,
): Promise<SocialPublishResult> {
  const author = authorUrn(context);
  const commentary = String(context.rendered.commentary ?? '').trim();
  if (!commentary) throw new SocialProviderError('LinkedIn needs commentary.');

  await linkedinAccessToken(context);

  const isVideo = context.images[0]?.kind === 'video';
  const image = context.images.length
    ? isVideo
      ? await uploadVideo(context, author)
      : await uploadImage(context, author)
    : undefined;
  const link = context.rendered.link?.trim();
  const content = image
    ? {
        media: {
          id: image,
          ...(!isVideo && context.images[0]?.alt
            ? { altText: context.images[0].alt.slice(0, 300) }
            : {}),
        },
      }
    : link
      ? {
          article: {
            source: link,
            title: commentary.slice(0, 80),
            description: commentary.slice(0, 200),
          },
        }
      : undefined;

  const result = await postJson(
    'https://api.linkedin.com/rest/posts',
    {
      author,
      commentary: linkedinLittleText(commentary),
      visibility: 'PUBLIC',
      distribution: {
        feedDistribution: 'MAIN_FEED',
        targetEntities: [],
        thirdPartyDistributionChannels: [],
      },
      ...(content ? { content } : {}),
      lifecycleState: 'PUBLISHED',
      isReshareDisabledByAuthor: false,
    },
    { headers: linkedinHeaders(context) },
  );

  const remoteId =
    result.headers.get('x-restli-id') ||
    String(result.body?.id ?? '');
  if (!remoteId) {
    throw new SocialProviderError(
      'LinkedIn accepted the request but did not return a post id. Check the feed before retrying.',
      { unknownOutcome: true },
    );
  }
  return {
    remoteId,
    remoteUrl: `https://www.linkedin.com/feed/update/${encodeURIComponent(remoteId)}/`,
    response: {
      id: remoteId,
      author,
      media: image ? (isVideo ? 'video' : 'image') : link ? 'article' : 'none',
    },
  };
}

/** A small helper used by tests: the current LinkedIn API version header. */
export function linkedinVersionHeader(): string {
  return linkedinVersion();
}

/** Fetch LinkedIn userinfo for a token; used during OAuth account discovery. */
export async function linkedinUserInfo(accessToken: string): Promise<any> {
  return fetchJson('https://api.linkedin.com/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  }).then((result) => result.body);
}
