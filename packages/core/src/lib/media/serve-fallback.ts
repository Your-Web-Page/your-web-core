/**
 * Serve a stored image when the requested generated variant is missing.
 *
 * Payload's S3 adapter answers a missing object with a 500 (S3 returns 403 for
 * a missing key when the credentials cannot list the bucket). Older uploads can
 * therefore list a variant that was never written, and the browser gets a
 * broken image. The media route keeps the requested variant first, then serves
 * the original or another generated size that actually exists.
 */
import type { UploadConfig } from 'payload';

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

/** Run one handler call and normalize a void result to null. */
async function callHandler(
  handler: MediaFileHandler,
  req: Parameters<MediaFileHandler>[0],
  args: Parameters<MediaFileHandler>[1],
): Promise<Response | null> {
  const result = await handler(req, args);
  return result instanceof Response ? result : null;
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
 * Wrap the storage adapter's file handler with a variant fallback.
 * Transform requests must keep their exact source and are never redirected.
 */
export function withMediaFallback(handler: MediaFileHandler): MediaFileHandler {
  const wrapped = async (
    req: Parameters<MediaFileHandler>[0],
    args: Parameters<MediaFileHandler>[1],
  ): Promise<Response | void> => {
    const requested = args.params.filename;
    const first = await callHandler(handler, req, args);
    if (!first) return;
    if (isUsable(first) || args.params.operation === 'transform' || args.params.isOriginal) {
      return first;
    }

    // Three attempts recover the common cases (missing variant, older upload
    // with only one stored size) without multiplying an S3 outage into a burst.
    const candidates = mediaFallbackCandidates(args.doc as MediaDocument, requested).slice(0, 3);
    for (const candidate of candidates) {
      const fallback = await callHandler(handler, req, {
        ...args,
        headers: new Headers(args.headers),
        params: {
          ...args.params,
          filename: candidate.filename,
          isOriginal: candidate.isOriginal,
        },
      });
      if (fallback && isUsable(fallback)) {
        await discard(first);
        return fallback;
      }
      await discard(fallback);
    }

    return first;
  };

  return wrapped as MediaFileHandler;
}
