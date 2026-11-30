/**
 * Serve a stored image when the requested generated variant is missing.
 *
 * Payload's S3 adapter answers a missing object with a 500 (S3 returns 403 for
 * a missing key when the credentials cannot list the bucket). Older uploads can
 * therefore list a variant that was never written, and the browser gets a
 * broken image. The media route keeps the requested variant first, then serves
 * the original or another generated size that actually exists.
 */
import type { UploadConfig, Where } from 'payload';

/** One handler from Payload's upload collection configuration. */
export type MediaFileHandler = NonNullable<UploadConfig['handlers']>[number];

type MediaVariant = {
  filename?: unknown;
  width?: unknown;
} | null;

type MediaDocument = {
  filename?: unknown;
  original?: { filename?: unknown } | null;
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

/** Run one handler call without letting a thrown storage error stop the fallback. */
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

/** Variant entries ordered from largest to smallest. */
function variantFilenames(doc: MediaDocument): string[] {
  const entries = { ...(doc?.sizes ?? {}), ...(doc?.variants ?? {}) };
  return Object.values(entries)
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

  add(filenameOf(doc?.original), true);
  add(typeof doc?.filename === 'string' ? doc.filename : null, false);
  for (const filename of variantFilenames(doc)) add(filename, false);

  return candidates;
}

/**
 * Find the upload document for a file request.
 *
 * Payload only attaches `doc` when the file route has an access constraint or
 * a prefix query. Browser image requests use neither, so the fallback has to
 * look the document up by the primary, original or variant filename. Access is
 * still evaluated for the current request; the lookup never widens visibility.
 */
async function resolveMediaDocument(
  req: Parameters<MediaFileHandler>[0],
  args: Parameters<MediaFileHandler>[1],
): Promise<MediaDocument> {
  if (args.doc && typeof args.doc === 'object') return args.doc as MediaDocument;

  const { collection: slug, filename, prefix } = args.params;
  if (!slug || !filename) return null;

  const payload = req.payload as unknown as {
    collections?: Record<
      string,
      { config?: { upload?: { variants?: Array<{ name?: string }> | null } } }
    >;
    find?: (query: Record<string, unknown>) => Promise<{ docs?: unknown[] }>;
  };
  const variants = payload.collections?.[slug]?.config?.upload?.variants ?? [];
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

  const constraints: Where[] = [{ or: filenameConditions }];
  if (typeof prefix === 'string' && prefix) {
    constraints.push({ prefix: { equals: prefix } });
  }

  const result = await payload.find?.({
    collection: slug,
    depth: 0,
    limit: 1,
    overrideAccess: false,
    pagination: false,
    req,
    where: constraints.length > 1 ? { and: constraints } : constraints[0],
  });
  const found = result?.docs?.[0];
  return found && typeof found === 'object' ? (found as MediaDocument) : null;
}

/**
 * Wrap the storage adapter's file handler with a variant fallback.
 * Transform requests must keep their exact source and are never redirected.
 */
export function withMediaFallback(handler: MediaFileHandler): MediaFileHandler {
  const wrapped = async (
    req: Parameters<MediaFileHandler>[0],
    args: Parameters<MediaFileHandler>[1],
  ): Promise<Response | void> => {
    const requested = args.params.filename;
    const firstAttempt = await callHandler(handler, req, args);
    const first = firstAttempt.response;
    if (first && isUsable(first)) return first;
    if (args.params.operation === 'transform' || args.params.isOriginal) {
      if (first) return first;
      if (firstAttempt.error) throw firstAttempt.error;
      return;
    }

    let doc: MediaDocument = null;
    try {
      doc = await resolveMediaDocument(req, args);
    } catch {
      // A failed lookup must not turn a successful fallback into a new error.
    }

    // Three attempts recover the common cases (missing variant, older upload
    // with only one stored size) without multiplying an S3 outage into a burst.
    const candidates = mediaFallbackCandidates(doc, requested).slice(0, 3);
    for (const candidate of candidates) {
      const fallbackAttempt = await callHandler(handler, req, {
        ...args,
        headers: new Headers(args.headers),
        params: {
          ...args.params,
          filename: candidate.filename,
          isOriginal: candidate.isOriginal,
        },
      });
      if (fallbackAttempt.response && isUsable(fallbackAttempt.response)) {
        await discard(first);
        return fallbackAttempt.response;
      }
      await discard(fallbackAttempt.response);
    }

    if (first) return first;
    if (firstAttempt.error) throw firstAttempt.error;
  };

  return wrapped as MediaFileHandler;
}
