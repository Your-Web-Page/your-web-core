/**
 * Serve a stored image when the requested representation cannot be read.
 *
 * The S3-compatible bucket intermittently answers a read for an existing object
 * with 403 (which Payload's adapter turns into a 500), especially when a page
 * asks for many images at once. The first response to that is a bounded retry
 * of the same object with a small jittered backoff, which recovers the
 * transient case without changing which image is served. Only when the retries
 * keep failing does the wrapper try another stored representation, and any
 * substitute is marked uncacheable so a CDN cannot pin different bytes under
 * the requested variant's URL.
 */
import type { UploadConfig, Where } from 'payload';

/** One handler from Payload's upload collection configuration. */
export type MediaFileHandler = NonNullable<UploadConfig['handlers']>[number];

/** Bounded retry schedule for the requested representation. */
const DEFAULT_RETRY_DELAYS_MS = [150, 500] as const;

/** Jitter stops a burst of page images from retrying in lockstep. */
const RETRY_JITTER_MS = 100;

/** Other stored representations tried after the requested one keeps failing. */
const MAX_FALLBACK_REPRESENTATIONS = 3;

/** HTTP statuses that describe a transient storage failure. */
const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

/** Socket and SDK errors that describe a transient storage failure. */
const RETRYABLE_ERROR_CODES = new Set([
  'EAI_AGAIN',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENOTFOUND',
  'EPIPE',
  'ETIMEDOUT',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
]);

const RETRYABLE_ERROR_NAMES = new Set([
  'InternalError',
  'RequestTimeout',
  'ServiceUnavailable',
  'SlowDown',
  'ThrottlingException',
  'TimeoutError',
  'TooManyRequestsException',
]);

/** Remember which files already produced a warning, so a page reload is quiet. */
const warnedFiles = new Set<string>();
const WARNED_FILES_LIMIT = 200;

/** Tuning for tests; production uses the defaults. */
export interface MediaFallbackOptions {
  /** Delays between same-key attempts. An empty list disables retries. */
  retryDelaysMs?: readonly number[];
}

type MediaVariant = {
  filename?: unknown;
  width?: unknown;
} | null;

type MediaDocument = {
  filename?: unknown;
  original?: { filename?: unknown } | null;
  /** Pre-Payload-4 documents store generated sizes here. */
  sizes?: Record<string, MediaVariant> | null;
  variants?: Record<string, MediaVariant> | null;
} | null;

type Candidate = {
  filename: string;
  isOriginal: boolean;
};

/** Read a non-empty filename from a variant entry. */
function filenameOf(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const filename = (value as { filename?: unknown }).filename;
  return typeof filename === 'string' && filename ? filename : null;
}

type HandlerAttempt = {
  error: unknown;
  response: Response | null;
};

/** Run one handler call without letting a thrown storage error stop the retry. */
async function callHandler(
  handler: MediaFileHandler,
  req: Parameters<MediaFileHandler>[0],
  args: Parameters<MediaFileHandler>[1],
): Promise<HandlerAttempt> {
  try {
    const result = await handler(req, args);
    return { error: null, response: result instanceof Response ? result : null };
  } catch (error) {
    return { error, response: null };
  }
}

/** A response that can be sent without hitting the fallback chain. */
function isUsable(response: Response | null): boolean {
  return Boolean(response && (response.ok || response.status === 304));
}

/** Release a failed response's body before another attempt. */
async function discard(response: Response | null): Promise<void> {
  if (!(response instanceof Response) || !response.body) return;
  try {
    await response.body.cancel();
  } catch {
    // The body may already be closed; there is nothing to clean up.
  }
}

/** Wait between attempts, returning early when the request is aborted. */
function wait(ms: number, signal: AbortSignal | null | undefined): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal?.addEventListener('abort', finish, { once: true });
  });
}

/** Whether a thrown error describes a transient storage failure. */
function isTransientError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const status = (error as { $metadata?: { httpStatusCode?: unknown } }).$metadata
    ?.httpStatusCode;
  if (typeof status === 'number') {
    return status === 408 || status === 429 || status >= 500;
  }
  const code = (error as { code?: unknown }).code;
  if (typeof code === 'string' && RETRYABLE_ERROR_CODES.has(code)) return true;
  const name = (error as { name?: unknown }).name;
  return typeof name === 'string' && RETRYABLE_ERROR_NAMES.has(name);
}

/** Whether another attempt with the same object could succeed. */
function isRetryable(attempt: HandlerAttempt): boolean {
  if (attempt.response) return RETRYABLE_STATUSES.has(attempt.response.status);
  return isTransientError(attempt.error);
}

/**
 * Request one object, retrying only that object.
 *
 * Retrying the same key is what recovers a transient 403: substituting a
 * different image would mask a momentary storage hiccup as wrong content.
 */
async function withSameKeyRetries(
  handler: MediaFileHandler,
  req: Parameters<MediaFileHandler>[0],
  args: Parameters<MediaFileHandler>[1],
  delays: readonly number[],
): Promise<HandlerAttempt> {
  const signal = (req as { signal?: AbortSignal | null }).signal;
  let attempt = await callHandler(handler, req, args);

  for (const delay of delays) {
    if (!isRetryable(attempt) || signal?.aborted) break;
    await wait(delay > 0 ? delay + Math.random() * RETRY_JITTER_MS : 0, signal);
    if (signal?.aborted) break;

    const next = await callHandler(handler, req, args);
    await discard(attempt.response);
    attempt = next;
    if (isUsable(next.response)) break;
  }

  return attempt;
}

/**
 * Keep a substitute representation out of every cache.
 *
 * Edge responses for `/api/media/file/*.jpg` are cached for four hours
 * (`Cache-Control: max-age=14400`), so a transient failure that was answered
 * with the original image would otherwise stay pinned under the variant's URL
 * long after the bucket recovered. The substitute also carries the wrong size
 * for the URL, so its validators are dropped along with the cache policy.
 */
function withoutCaching(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store, max-age=0');
  headers.set('CDN-Cache-Control', 'no-store');
  for (const name of ['age', 'etag', 'expires', 'last-modified']) {
    headers.delete(name);
  }
  return new Response(response.body, {
    headers,
    status: response.status,
    statusText: response.statusText,
  });
}

/** Variant entries ordered from largest to smallest. */
function variantFilenames(doc: MediaDocument): string[] {
  return Object.values({ ...(doc?.sizes ?? {}), ...(doc?.variants ?? {}) })
    .map((entry) => ({ filename: filenameOf(entry), width: Number(entry?.width) || 0 }))
    .filter((entry): entry is { filename: string; width: number } => Boolean(entry.filename))
    .sort((a, b) => b.width - a.width)
    .map((entry) => entry.filename);
}

/** Every stored representation to try after the requested one failed. */
export function mediaFallbackCandidates(
  doc: MediaDocument,
  requestedFilename: string,
): Candidate[] {
  const candidates: Candidate[] = [];
  const seen = new Set([requestedFilename]);

  const add = (filename: string | null, isOriginal: boolean) => {
    if (!filename || seen.has(filename)) return;
    seen.add(filename);
    candidates.push({ filename, isOriginal });
  };

  // The original keeps the true aspect ratio, so it is the safest substitute.
  add(filenameOf(doc?.original), true);
  add(typeof doc?.filename === 'string' ? doc.filename : null, false);
  for (const filename of variantFilenames(doc)) add(filename, false);

  return candidates;
}

/**
 * Find the upload document for a file request.
 *
 * The storage adapter resolves the same document to build the object prefix,
 * but it does not return it. The wrapper needs the sibling filenames, so it
 * repeats the adapter's lookup with the same access rules and hidden fields.
 * Access is evaluated for the current request; the lookup never widens
 * visibility.
 */
async function resolveMediaDocument(
  req: Parameters<MediaFileHandler>[0],
  args: Parameters<MediaFileHandler>[1],
): Promise<MediaDocument> {
  if (args.doc && typeof args.doc === 'object') return args.doc as MediaDocument;

  const { collection: slug, filename, prefix } = args.params;
  if (!slug || !filename) return null;

  const payload = req.payload as unknown as {
    config?: {
      collections?: Array<{
        slug?: string;
        fields?: Array<{ name?: unknown }>;
        upload?: { variants?: Array<{ name?: string }> | null };
      }>;
    };
    find?: (query: Record<string, unknown>) => Promise<{ docs?: unknown[] }>;
  };
  const collection = payload.config?.collections?.find((entry) => entry.slug === slug);
  const variants = collection?.upload?.variants ?? [];
  const filenameConditions: Where[] = [
    { filename: { equals: filename } },
    { 'original.filename': { equals: filename } },
  ];
  for (const variant of variants) {
    if (variant?.name) {
      filenameConditions.push({
        [`variants.${variant.name}.filename`]: { equals: filename },
      });
    }
  }

  // Querying a `prefix` field the collection does not persist throws, so the
  // query param may only narrow the lookup when that field exists.
  const hasPrefixField = (collection?.fields ?? []).some(
    (field) => field && typeof field === 'object' && field.name === 'prefix',
  );

  const constraints: Where[] = [{ or: filenameConditions }];
  if (typeof prefix === 'string' && prefix && hasPrefixField) {
    constraints.push({ prefix: { equals: prefix } });
  }

  const result = await payload.find?.({
    collection: slug,
    depth: 0,
    draft: true,
    limit: 1,
    overrideAccess: false,
    pagination: false,
    req,
    showHiddenFields: true,
    where: constraints.length > 1 ? { and: constraints } : constraints[0],
  });
  const found = result?.docs?.[0];
  return found && typeof found === 'object' ? (found as MediaDocument) : null;
}

/** Emit one warning per file so a repeated page load does not flood the log. */
function warnMediaFailure(
  req: Parameters<MediaFileHandler>[0],
  details: Record<string, unknown>,
): void {
  const logger = (req as { payload?: { logger?: { warn?: (data: unknown, msg?: string) => void } } })
    .payload?.logger;
  if (!logger?.warn) return;

  const outcome = details.substitute ? 'substitute' : 'failed';
  const key = `${String(details.collection)}:${String(details.filename)}:${outcome}`;
  if (warnedFiles.has(key)) return;
  if (warnedFiles.size >= WARNED_FILES_LIMIT) warnedFiles.clear();
  warnedFiles.add(key);
  logger.warn(details, 'media read failed');
}

/**
 * Wrap the storage adapter's file handler with retries and a variant fallback.
 * Transform requests must keep their exact source and are never redirected.
 */
export function withMediaFallback(
  handler: MediaFileHandler,
  options: MediaFallbackOptions = {},
): MediaFileHandler {
  const retryDelays = options.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;

  const wrapped = async (
    req: Parameters<MediaFileHandler>[0],
    args: Parameters<MediaFileHandler>[1],
  ): Promise<Response | void> => {
    const requested = args.params.filename;
    const first = await withSameKeyRetries(handler, req, args, retryDelays);
    if (first.response && isUsable(first.response)) return first.response;
    if (args.params.operation === 'transform' || args.params.isOriginal) {
      if (first.response) return first.response;
      if (first.error) throw first.error;
      return;
    }

    // The client is gone; another storage read cannot help anyone.
    if ((req as { signal?: AbortSignal | null }).signal?.aborted) {
      if (first.response) return first.response;
      if (first.error) throw first.error;
      return;
    }

    let doc: MediaDocument = null;
    try {
      doc = await resolveMediaDocument(req, args);
    } catch {
      // A failed lookup must not turn a successful fallback into a new error.
    }

    const candidates = mediaFallbackCandidates(doc, requested).slice(
      0,
      MAX_FALLBACK_REPRESENTATIONS,
    );
    for (const candidate of candidates) {
      const attempt = await callHandler(handler, req, {
        ...args,
        headers: new Headers(args.headers),
        params: {
          ...args.params,
          filename: candidate.filename,
          isOriginal: candidate.isOriginal,
        },
      });
      if (attempt.response && isUsable(attempt.response)) {
        await discard(first.response);
        warnMediaFailure(req, {
          collection: args.params.collection,
          filename: requested,
          substitute: candidate.filename,
        });
        return withoutCaching(attempt.response);
      }
      await discard(attempt.response);
    }

    if (candidates.length > 0) {
      warnMediaFailure(req, {
        collection: args.params.collection,
        filename: requested,
        substitute: null,
      });
    }

    if (first.response) return first.response;
    if (first.error) throw first.error;
  };

  return wrapped as MediaFileHandler;
}
