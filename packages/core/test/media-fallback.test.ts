import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mediaFallbackCandidates,
  withMediaFallback,
  type MediaFileHandler,
} from '../src/lib/media/serve-fallback.js';

const doc = {
  id: 'media-1',
  filename: 'photo.jpg',
  variants: {
    large: { filename: 'photo-1400x1867.jpg', width: 1400 },
    medium: { filename: 'photo-900x1200.jpg', width: 900 },
    thumbnail: { filename: 'photo-300x400.jpg', width: 300 },
  },
};

/** Production-like storage response with the CDN cache policy Payload leaves intact. */
function stored(body: string): Response {
  return new Response(body, {
    headers: { 'Cache-Control': 'max-age=14400' },
    status: 200,
  });
}

function makeArgs(
  filename: string,
  {
    includeDoc = true,
    isOriginal = false,
    prefix = 'media',
  }: { includeDoc?: boolean; isOriginal?: boolean; prefix?: string | null } = {},
): Parameters<MediaFileHandler>[1] {
  const resolvedPrefix = prefix === null ? undefined : prefix;
  return {
    doc: includeDoc ? doc : undefined,
    headers: new Headers(),
    params: {
      collection: 'media',
      filename,
      isOriginal,
      operation: 'read' as const,
      prefix: resolvedPrefix,
    },
  } as unknown as Parameters<MediaFileHandler>[1];
}

function mediaRequest(
  foundDoc: unknown = doc,
  { hasPrefixField = true }: { hasPrefixField?: boolean } = {},
) {
  const findCalls: Record<string, unknown>[] = [];
  const warnings: Array<{ data: unknown; message?: string }> = [];
  const req = {
    signal: null,
    payload: {
      config: {
        collections: [
          {
            slug: 'media',
            fields: hasPrefixField
              ? [{ name: 'prefix' }, { name: 'filename' }]
              : [{ name: 'filename' }],
            upload: {
              variants: [{ name: 'large' }, { name: 'medium' }, { name: 'thumbnail' }],
            },
          },
        ],
      },
      find: async (query: Record<string, unknown>) => {
        findCalls.push(query);
        return { docs: foundDoc ? [foundDoc] : [] };
      },
      logger: {
        warn: (data: unknown, message?: string) => warnings.push({ data, message }),
      },
    },
  } as unknown as Parameters<MediaFileHandler>[0];

  return { findCalls, req, warnings };
}

test('media fallback candidates prefer the original and then largest variants', () => {
  assert.deepEqual(mediaFallbackCandidates(doc, 'photo-1400x1867.jpg'), [
    { filename: 'photo.jpg', isOriginal: false },
    { filename: 'photo-900x1200.jpg', isOriginal: false },
    { filename: 'photo-300x400.jpg', isOriginal: false },
  ]);
  assert.deepEqual(mediaFallbackCandidates(doc, 'photo.jpg'), [
    { filename: 'photo-1400x1867.jpg', isOriginal: false },
    { filename: 'photo-900x1200.jpg', isOriginal: false },
    { filename: 'photo-300x400.jpg', isOriginal: false },
  ]);
});

test('legacy sizes documents still contribute fallback candidates', () => {
  const legacy = {
    filename: 'legacy.jpg',
    original: { filename: 'legacy.jpg' },
    sizes: {
      large: { filename: 'legacy-1400x1867.jpg', width: 1400 },
      small: { filename: 'legacy-600x800.jpg', width: 600 },
    },
    variants: null,
  };

  assert.deepEqual(mediaFallbackCandidates(legacy, 'legacy.jpg'), [
    { filename: 'legacy-1400x1867.jpg', isOriginal: false },
    { filename: 'legacy-600x800.jpg', isOriginal: false },
  ]);
});

test('a missing variant falls back to the original image without caching it', async () => {
  const calls: string[] = [];
  const handler: MediaFileHandler = async (_req, args) => {
    calls.push(args.params.filename);
    return args.params.filename === 'photo.jpg'
      ? stored('original')
      : new Response('missing', { status: 500 });
  };

  const response = await withMediaFallback(handler, { retryDelaysMs: [] })(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'original');
  assert.deepEqual(calls, ['photo-1400x1867.jpg', 'photo.jpg']);
  assert.equal(response?.headers.get('cache-control'), 'no-store, max-age=0');
  assert.equal(response?.headers.get('cdn-cache-control'), 'no-store');
  assert.doesNotMatch(String(response?.headers.get('cache-control')), /14400/);
});

test('a missing original falls through to the largest stored variant', async () => {
  const handler: MediaFileHandler = async (_req, args) =>
    args.params.filename === 'photo-900x1200.jpg'
      ? stored('medium')
      : new Response('missing', { status: 500 });

  const response = await withMediaFallback(handler, { retryDelaysMs: [] })(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'medium');
});

test('a transient failure recovers by retrying the same key and keeps its cache policy', async () => {
  let attempts = 0;
  const calls: string[] = [];
  const handler: MediaFileHandler = async (_req, args) => {
    calls.push(args.params.filename);
    attempts += 1;
    return attempts < 3 ? new Response('busy', { status: 500 }) : stored('real variant');
  };

  const response = await withMediaFallback(handler, { retryDelaysMs: [0, 0] })(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'real variant');
  assert.equal(attempts, 3);
  assert.deepEqual(calls, ['photo-1400x1867.jpg', 'photo-1400x1867.jpg', 'photo-1400x1867.jpg']);
  assert.equal(response?.headers.get('cache-control'), 'max-age=14400');
});

test('retries are bounded and only then fall back to a stored copy', async () => {
  const calls: string[] = [];
  const handler: MediaFileHandler = async (_req, args) => {
    calls.push(args.params.filename);
    return args.params.filename === 'photo.jpg'
      ? stored('original')
      : new Response('busy', { status: 500 });
  };

  const response = await withMediaFallback(handler, { retryDelaysMs: [0, 0] })(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'original');
  assert.deepEqual(calls, [
    'photo-1400x1867.jpg',
    'photo-1400x1867.jpg',
    'photo-1400x1867.jpg',
    'photo.jpg',
  ]);
  assert.equal(response?.headers.get('cache-control'), 'no-store, max-age=0');
});

test('a request without a document looks up the media by variant filename first', async () => {
  const calls: string[] = [];
  const handler: MediaFileHandler = async (_req, args) => {
    calls.push(args.params.filename);
    return args.params.filename === 'photo.jpg'
      ? stored('original')
      : new Response('missing', { status: 500 });
  };
  const { findCalls, req } = mediaRequest();

  const response = await withMediaFallback(handler, { retryDelaysMs: [] })(
    req,
    makeArgs('photo-1400x1867.jpg', { includeDoc: false, prefix: null }),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'original');
  assert.deepEqual(calls, ['photo-1400x1867.jpg', 'photo.jpg']);
  assert.equal(findCalls.length, 1);
  const query = findCalls[0];
  assert.equal(query?.overrideAccess, false);
  assert.equal(query?.draft, true);
  assert.equal(query?.showHiddenFields, true);
  assert.match(JSON.stringify(query?.where), /variants\.large\.filename/);
  // The actual `_next/image` shape has no prefix query, so nothing narrows the lookup.
  assert.doesNotMatch(JSON.stringify(query?.where), /"prefix"/);
});

test('a prefix query only narrows the lookup when the collection persists that field', async () => {
  const handler: MediaFileHandler = async (_req, args) =>
    args.params.filename === 'photo.jpg'
      ? stored('original')
      : new Response('missing', { status: 500 });

  const withField = mediaRequest();
  await withMediaFallback(handler, { retryDelaysMs: [] })(
    withField.req,
    makeArgs('photo-1400x1867.jpg', { includeDoc: false }),
  );
  assert.match(JSON.stringify(withField.findCalls[0]?.where), /"prefix"/);

  const withoutField = mediaRequest(doc, { hasPrefixField: false });
  await withMediaFallback(handler, { retryDelaysMs: [] })(
    withoutField.req,
    makeArgs('photo-1400x1867.jpg', { includeDoc: false }),
  );
  assert.doesNotMatch(JSON.stringify(withoutField.findCalls[0]?.where), /"prefix"/);
});

test('a document lookup without a visible media doc keeps the original failure', async () => {
  const { req } = mediaRequest(null);
  const handler: MediaFileHandler = async () => new Response('missing', { status: 500 });

  const response = await withMediaFallback(handler, { retryDelaysMs: [] })(
    req,
    makeArgs('photo-1400x1867.jpg', { includeDoc: false }),
  );

  assert.equal(response?.status, 500);
});

test('a thrown storage error still falls back to the original image', async () => {
  const handler: MediaFileHandler = async (_req, args) => {
    if (args.params.filename === 'photo.jpg') return stored('original');
    throw new Error('S3 request failed');
  };

  const response = await withMediaFallback(handler, { retryDelaysMs: [] })(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'original');
});

test('a working variant is returned without an extra request', async () => {
  let attempts = 0;
  const handler: MediaFileHandler = async () => {
    attempts += 1;
    return stored('image');
  };

  const response = await withMediaFallback(handler)({} as Parameters<MediaFileHandler>[0], makeArgs('photo-1400x1867.jpg'));

  assert.equal(attempts, 1);
  assert.equal(response?.headers.get('cache-control'), 'max-age=14400');
});

test('transform requests retry the same source but never fall back', async () => {
  const calls: string[] = [];
  let attempts = 0;
  const handler: MediaFileHandler = async (_req, args) => {
    calls.push(args.params.filename);
    attempts += 1;
    return attempts < 3 ? new Response('busy', { status: 500 }) : stored('source');
  };

  const args = makeArgs('photo-1400x1867.jpg');
  args.params.operation = 'transform' as typeof args.params.operation;
  const response = await withMediaFallback(handler, { retryDelaysMs: [0, 0] })(
    {} as Parameters<MediaFileHandler>[0],
    args,
  );

  assert.equal(response?.status, 200);
  assert.deepEqual(calls, ['photo-1400x1867.jpg', 'photo-1400x1867.jpg', 'photo-1400x1867.jpg']);
});

test('a failing transform request never substitutes another image', async () => {
  const calls: string[] = [];
  const handler: MediaFileHandler = async (_req, args) => {
    calls.push(args.params.filename);
    return new Response('missing', { status: 500 });
  };

  const args = makeArgs('photo-1400x1867.jpg');
  args.params.operation = 'transform' as typeof args.params.operation;
  const response = await withMediaFallback(handler, { retryDelaysMs: [0, 0] })(
    {} as Parameters<MediaFileHandler>[0],
    args,
  );

  assert.equal(response?.status, 500);
  assert.deepEqual(calls, [
    'photo-1400x1867.jpg',
    'photo-1400x1867.jpg',
    'photo-1400x1867.jpg',
  ]);
});

test('an explicit original request never falls back', async () => {
  const calls: string[] = [];
  const handler: MediaFileHandler = async (_req, args) => {
    calls.push(args.params.filename);
    return new Response('missing', { status: 500 });
  };

  const response = await withMediaFallback(handler, { retryDelaysMs: [] })(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo.jpg', { isOriginal: true }),
  );

  assert.equal(response?.status, 500);
  assert.deepEqual(calls, ['photo.jpg']);
});

test('a deterministic error is not retried but can still fall back', async () => {
  const calls: string[] = [];
  const handler: MediaFileHandler = async (_req, args) => {
    calls.push(args.params.filename);
    if (args.params.filename === 'photo.jpg') return stored('original');
    throw new Error('unexpected code path');
  };

  const response = await withMediaFallback(handler, { retryDelaysMs: [0, 0] })(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'original');
  assert.deepEqual(calls, ['photo-1400x1867.jpg', 'photo.jpg']);
});

test('a transient thrown error is retried on the same key', async () => {
  const calls: string[] = [];
  const handler: MediaFileHandler = async (_req, args) => {
    calls.push(args.params.filename);
    if (calls.length < 3) {
      throw Object.assign(new Error('upstream busy'), {
        $metadata: { httpStatusCode: 503 },
        name: 'InternalError',
      });
    }
    return stored('image');
  };

  const response = await withMediaFallback(handler, { retryDelaysMs: [0, 0] })(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'image');
  assert.equal(calls.length, 3);
  assert.deepEqual(new Set(calls), new Set(['photo-1400x1867.jpg']));
});

test('the failure path is bounded to retries plus one attempt per candidate', async () => {
  let calls = 0;
  const handler: MediaFileHandler = async () => {
    calls += 1;
    return new Response('busy', { status: 500 });
  };

  const response = await withMediaFallback(handler, { retryDelaysMs: [0, 0] })(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(response?.status, 500);
  // Initial attempt plus two retries, then the original and two other variants.
  assert.equal(calls, 6);
});

test('a substitute warning does not hide a later total failure for the same file', async () => {
  let failAll = false;
  const handler: MediaFileHandler = async (_req, args) => {
    if (failAll) return new Response('busy', { status: 500 });
    return args.params.filename === 'photo.jpg'
      ? stored('original')
      : new Response('missing', { status: 500 });
  };
  const { req, warnings } = mediaRequest();
  const wrapped = withMediaFallback(handler, { retryDelaysMs: [] });

  await wrapped(req, makeArgs('photo-300x400.jpg', { includeDoc: false, prefix: null }));
  failAll = true;
  await wrapped(req, makeArgs('photo-300x400.jpg', { includeDoc: false, prefix: null }));

  assert.equal(warnings.length, 2);
  assert.match(JSON.stringify(warnings[0]?.data), /photo\.jpg/);
  assert.match(JSON.stringify(warnings[1]?.data), /"substitute":null/);
});

test('an aborted request is not retried', async () => {
  let calls = 0;
  const handler: MediaFileHandler = async () => {
    calls += 1;
    return new Response('busy', { status: 500 });
  };
  const controller = new AbortController();
  const req = {
    payload: {},
    signal: controller.signal,
  } as unknown as Parameters<MediaFileHandler>[0];
  const wrapped = withMediaFallback(handler, { retryDelaysMs: [30, 30] });

  const pending = wrapped(req, makeArgs('photo-1400x1867.jpg'));
  setTimeout(() => controller.abort(), 5);
  const response = await pending;

  assert.equal(response?.status, 500);
  assert.equal(calls, 1);
});

test('a substituted response warns once per file across requests', async () => {
  const handler: MediaFileHandler = async (_req, args) =>
    args.params.filename === 'photo.jpg'
      ? stored('original')
      : new Response('missing', { status: 500 });
  const { req, warnings } = mediaRequest();
  const wrapped = withMediaFallback(handler, { retryDelaysMs: [] });

  await wrapped(req, makeArgs('photo-600x800.jpg', { includeDoc: false, prefix: null }));
  await wrapped(req, makeArgs('photo-600x800.jpg', { includeDoc: false, prefix: null }));

  assert.equal(warnings.length, 1);
  assert.equal(warnings[0]?.message, 'media read failed');
  assert.match(JSON.stringify(warnings[0]?.data), /photo\.jpg/);
  assert.equal((warnings[0]?.data as { collection?: string }).collection, 'media');
});
