/** Module for meta publish (lib/socials/meta-publish.ts). */
import { META_GRAPH_VERSION } from './meta-oauth.js';

const GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
const META_PUBLISH_TIMEOUT_MS = 20_000;
const META_PUBLISH_ATTEMPTS = 4;
const META_RETRY_BASE_DELAY_MS = 600;
const META_RETRY_MAX_DELAY_MS = 4_000;
const INSTAGRAM_CONTAINER_ATTEMPTS = 30;
const INSTAGRAM_CONTAINER_DELAY_MS = 2_000;
const INSTAGRAM_CONTAINER_ATTEMPTS_TOTAL = 2;
const INSTAGRAM_CONTAINER_RETRY_DELAY_MS = 1_500;

// Meta reports these as temporary API, service or rate-limit failures. A
// retry after a short backoff normally succeeds without any content changes.
const RETRYABLE_GRAPH_CODES = new Set([
  1, // API Unknown
  2, // API Service
  4, // Application request limit
  17, // User request limit
  32, // Page request limit
  613, // API rate limit
  1200, // Temporary service error
  9004, // Instagram media download failed
  2207042, // Too many actions
]);

/** GraphError type. */
type GraphError = {
  code?: unknown;
  error_subcode?: unknown;
  is_transient?: unknown;
  message?: unknown;
};

/** GraphErrorPayload type. */
type GraphErrorPayload = {
  error?: GraphError;
};

/** GraphResponse type. */
type GraphResponse = Record<string, unknown> & GraphErrorPayload;

/** A failed Instagram container that can safely be recreated before publishing. */
class InstagramContainerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InstagramContainerError';
  }
}

/** An error from Meta with enough information to decide whether retrying is safe. */
class MetaRequestError extends Error {
  constructor(
    message: string,
    readonly options: {
      network?: boolean;
      retryable: boolean;
      retryAfterMs?: number;
    },
  ) {
    super(message);
    this.name = 'MetaRequestError';
  }
}

/** graphError. */
function graphError(result: GraphResponse): string {
  const message = result.error?.message;
  return typeof message === 'string' && message
    ? message
    : 'Meta rejected the publishing request.';
}

/** withRetryHint. */
function withRetryHint(message: string): string {
  if (/try again|temporar|rate limit/i.test(message)) return message;
  return `${message.replace(/[.\s]+$/, '')}. Try again in a moment.`;
}

/** readNumber. */
function readNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return null;
}

/** readRetryAfter. */
function readRetryAfter(response: Response): number | undefined {
  const raw = response.headers.get('retry-after');
  if (!raw) return undefined;

  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1_000, META_RETRY_MAX_DELAY_MS);
  }

  const date = Date.parse(raw);
  if (!Number.isFinite(date)) return undefined;
  return Math.min(Math.max(date - Date.now(), 0), META_RETRY_MAX_DELAY_MS);
}

/** graphFailure. */
function graphFailure(result: GraphResponse, response: Response): MetaRequestError {
  const error = result.error;
  const code = readNumber(error?.code);
  const retryable =
    error?.is_transient === true ||
    response.status === 429 ||
    response.status >= 500 ||
    (code !== null && RETRYABLE_GRAPH_CODES.has(code));
  const message = withRetryHint(graphError(result));

  return new MetaRequestError(message, {
    retryable,
    retryAfterMs: readRetryAfter(response),
  });
}

/** networkFailure. */
function networkFailure(error: unknown): MetaRequestError {
  const timedOut =
    error instanceof Error &&
    (error.name === 'TimeoutError' || error.name === 'AbortError');

  return new MetaRequestError(
    timedOut
      ? 'Meta did not respond in time. Check the social account before retrying.'
      : 'Could not reach Meta. Check the connection and try again.',
    { network: true, retryable: true },
  );
}

/** sleep. */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry transient Meta errors with a short exponential backoff. Network
 * failures are only retried on operations where a duplicate cannot be
 * published: reads and Instagram container creation.
 */
async function withMetaRetry<T>(
  run: () => Promise<T>,
  { retryNetwork = true }: { retryNetwork?: boolean } = {},
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (!(error instanceof MetaRequestError)) throw error;

      const canRetry =
        error.options.retryable &&
        (!error.options.network || retryNetwork) &&
        attempt < META_PUBLISH_ATTEMPTS - 1;

      if (!canRetry) throw error;

      const delay =
        error.options.retryAfterMs ??
        Math.min(
          META_RETRY_BASE_DELAY_MS * 2 ** attempt,
          META_RETRY_MAX_DELAY_MS,
        );
      await sleep(delay);
    }
  }
}

/** Parse a Graph response and convert Meta errors into retry-aware failures. */
async function readGraphResponse(response: Response): Promise<GraphResponse> {
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    throw networkFailure(error);
  }

  let result: GraphResponse = {};
  if (text) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        result = parsed as GraphResponse;
      }
    } catch {
      const retryable = response.status === 429 || response.status >= 500;
      throw new MetaRequestError(
        retryable
          ? `Meta is temporarily unavailable (${response.status}). Try again in a moment.`
          : `Meta returned an unreadable response (${response.status}).`,
        { retryable, retryAfterMs: readRetryAfter(response) },
      );
    }
  }

  if (!response.ok || result.error) {
    throw graphFailure(result, response);
  }

  return result;
}

/**
 * graphRequest.
 * @param path - The path parameter.
 * @param params - The params parameter.
 * @param method - The method parameter.
 * @param options - Retry behavior for the operation.
 */
async function graphRequest(
  path: string,
  params: Record<string, string>,
  method: 'GET' | 'POST',
  options: { retryNetwork?: boolean } = {},
): Promise<GraphResponse> {
  return withMetaRetry(async () => {
    const url = new URL(`${GRAPH_BASE}/${path.replace(/^\/+/, '')}`);
    url.search = new URLSearchParams(params).toString();

    let response: Response;
    try {
      response = await fetch(url, {
        cache: 'no-store',
        method,
        signal: AbortSignal.timeout(META_PUBLISH_TIMEOUT_MS),
      });
    } catch (error) {
      throw networkFailure(error);
    }

    return readGraphResponse(response);
  }, options);
}

/** readId. */
function readId(result: GraphResponse): string {
  const id = typeof result.id === 'string' ? result.id : '';
  if (!id) throw new Error('Meta did not return a post ID.');
  return id;
}

/** Upload a photo with a caption directly to a connected Facebook Page via the Graph API. */
export async function publishFacebookPagePhoto({
  accessToken,
  bytes,
  caption,
  contentType,
  filename,
  pageId,
}: {
  accessToken: string;
  bytes: Uint8Array;
  caption: string;
  contentType: string;
  filename: string;
  pageId: string;
}): Promise<string> {
  const result = await withMetaRetry(
    async () => {
      const form = new FormData();
      form.set('access_token', accessToken);
      form.set('caption', caption);
      form.set('published', 'true');
      const imageBuffer = new Uint8Array(bytes).buffer;
      form.set('source', new Blob([imageBuffer], { type: contentType }), filename);

      let response: Response;
      try {
        response = await fetch(`${GRAPH_BASE}/${pageId}/photos`, {
          cache: 'no-store',
          method: 'POST',
          body: form,
          signal: AbortSignal.timeout(META_PUBLISH_TIMEOUT_MS),
        });
      } catch (error) {
        throw networkFailure(error);
      }

      return readGraphResponse(response);
    },
    // A timeout after Facebook accepted the photo could otherwise create a
    // duplicate post. Retry only failures Meta explicitly reports as transient.
    { retryNetwork: false },
  );

  const postId = typeof result.post_id === 'string' ? result.post_id : '';
  return postId || readId(result);
}

/** Upload a photo privately and publish it as a Facebook Page story. */
export async function publishFacebookPhotoStory({
  accessToken,
  bytes,
  contentType,
  filename,
  pageId,
}: {
  accessToken: string;
  bytes: Uint8Array;
  contentType: string;
  filename: string;
  pageId: string;
}): Promise<string> {
  const photo = await withMetaRetry(
    async () => {
      const form = new FormData();
      form.set('access_token', accessToken);
      form.set('published', 'false');
      const imageBuffer = new Uint8Array(bytes).buffer;
      form.set('source', new Blob([imageBuffer], { type: contentType }), filename);

      let response: Response;
      try {
        response = await fetch(`${GRAPH_BASE}/${pageId}/photos`, {
          cache: 'no-store',
          method: 'POST',
          body: form,
          signal: AbortSignal.timeout(META_PUBLISH_TIMEOUT_MS),
        });
      } catch (error) {
        throw networkFailure(error);
      }

      return readGraphResponse(response);
    },
    { retryNetwork: false },
  );

  const photoId = typeof photo.id === 'string' ? photo.id : '';
  if (!photoId) throw new Error('Facebook did not return an uploaded photo ID.');

  const story = await graphRequest(
    `${pageId}/photo_stories`,
    { access_token: accessToken, photo_id: photoId },
    'POST',
    { retryNetwork: false },
  );

  return typeof story.post_id === 'string' ? story.post_id : readId(story);
}

/** waitForInstagramContainer. */
async function waitForInstagramContainer({
  accessToken,
  containerId,
}: {
  accessToken: string;
  containerId: string;
}): Promise<void> {
  for (let attempt = 0; attempt < INSTAGRAM_CONTAINER_ATTEMPTS; attempt += 1) {
    const result = await graphRequest(
      containerId,
      {
        access_token: accessToken,
        fields: 'status_code,status',
      },
      'GET',
    );
    const status = typeof result.status_code === 'string' ? result.status_code : '';

    if (status === 'FINISHED' || status === 'PUBLISHED') return;
    if (status === 'ERROR' || status === 'EXPIRED') {
      const detail = typeof result.status === 'string' ? result.status : '';
      throw new InstagramContainerError(
        detail || `Instagram media processing ${status.toLowerCase()}.`,
      );
    }

    await sleep(INSTAGRAM_CONTAINER_DELAY_MS);
  }

  throw new Error(
    'Instagram accepted the image but is still processing it. Wait a minute and publish again.',
  );
}

/** Create an Instagram media container, wait for processing, and publish it. */
export async function publishInstagramImage({
  accessToken,
  caption,
  imageUrl,
  instagramUserId,
  mediaType,
}: {
  accessToken: string;
  caption: string;
  imageUrl: string;
  instagramUserId: string;
  mediaType?: 'STORIES';
}): Promise<string> {
  for (let attempt = 0; attempt < INSTAGRAM_CONTAINER_ATTEMPTS_TOTAL; attempt += 1) {
    // Recreating an unpublished container is harmless, so a network failure
    // here can be retried. Publishing an existing container is not retried
    // after an ambiguous network failure, to avoid a duplicate post.
    const container = await graphRequest(
      `${instagramUserId}/media`,
      {
        access_token: accessToken,
        ...(mediaType === 'STORIES'
          ? { image_url: imageUrl, media_type: 'STORIES' }
          : { caption, image_url: imageUrl }),
      },
      'POST',
      { retryNetwork: true },
    );
    const containerId = readId(container);

    try {
      await waitForInstagramContainer({ accessToken, containerId });
    } catch (error) {
      const canRecreate = error instanceof InstagramContainerError;
      if (!canRecreate || attempt === INSTAGRAM_CONTAINER_ATTEMPTS_TOTAL - 1) {
        throw error;
      }

      // A fresh container is safe because the failed one was never published.
      await sleep(INSTAGRAM_CONTAINER_RETRY_DELAY_MS);
      continue;
    }

    const published = await graphRequest(
      `${instagramUserId}/media_publish`,
      {
        access_token: accessToken,
        creation_id: containerId,
      },
      'POST',
      { retryNetwork: false },
    );

    return readId(published);
  }

  throw new Error('Instagram could not prepare the image for publishing. Try again in a minute.');
}

/** Publish an image as an Instagram story (no caption). */
export async function publishInstagramStory({
  accessToken,
  imageUrl,
  instagramUserId,
}: {
  accessToken: string;
  imageUrl: string;
  instagramUserId: string;
}): Promise<string> {
  return publishInstagramImage({
    accessToken,
    caption: '',
    imageUrl,
    instagramUserId,
    mediaType: 'STORIES',
  });
}
