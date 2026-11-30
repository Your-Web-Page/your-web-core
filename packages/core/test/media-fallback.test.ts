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
  sizes: null,
};

function makeArgs(
  filename: string,
  isOriginal = false,
  includeDoc = true,
): Parameters<MediaFileHandler>[1] {
  return {
    doc: includeDoc ? doc : undefined,
    headers: new Headers(),
    params: {
      collection: 'media',
      filename,
      isOriginal,
      operation: 'read' as const,
      prefix: 'media',
    },
  } as unknown as Parameters<MediaFileHandler>[1];
}

function mediaRequest(foundDoc: unknown = doc) {
  const findCalls: Record<string, unknown>[] = [];
  const req = {
    payload: {
      collections: {
        media: {
          config: {
            upload: {
              variants: [{ name: 'large' }, { name: 'medium' }, { name: 'thumbnail' }],
            },
          },
        },
      },
      find: async (query: Record<string, unknown>) => {
        findCalls.push(query);
        return { docs: foundDoc ? [foundDoc] : [] };
      },
    },
  } as unknown as Parameters<MediaFileHandler>[0];

  return { findCalls, req };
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

test('a missing variant falls back to the original image', async () => {
  const calls: string[] = [];
  const handler: MediaFileHandler = async (_req, args) => {
    calls.push(args.params.filename);
    return args.params.filename === 'photo.jpg'
      ? new Response('original', { status: 200 })
      : new Response('missing', { status: 500 });
  };

  const response = await withMediaFallback(handler)(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'original');
  assert.deepEqual(calls, ['photo-1400x1867.jpg', 'photo.jpg']);
});

test('a missing original falls through to the largest stored variant', async () => {
  const handler: MediaFileHandler = async (_req, args) =>
    args.params.filename === 'photo-900x1200.jpg'
      ? new Response('medium', { status: 200 })
      : new Response('missing', { status: 500 });

  const response = await withMediaFallback(handler)(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'medium');
});

test('a transient S3 failure recovers through the original image', async () => {
  let attempts = 0;
  const handler: MediaFileHandler = async (_req, args) => {
    attempts += 1;
    return args.params.filename === 'photo.jpg'
      ? new Response('image', { status: 200 })
      : new Response('rate limited', { status: 500 });
  };

  const response = await withMediaFallback(handler)(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'image');
  assert.equal(attempts, 2);
});

test('a request without a document looks up the media by variant filename first', async () => {
  const calls: string[] = [];
  const handler: MediaFileHandler = async (_req, args) => {
    calls.push(args.params.filename);
    return args.params.filename === 'photo.jpg'
      ? new Response('original', { status: 200 })
      : new Response('missing', { status: 500 });
  };
  const { findCalls, req } = mediaRequest();

  const response = await withMediaFallback(handler)(
    req,
    makeArgs('photo-1400x1867.jpg', false, false),
  );

  assert.equal(response?.status, 200);
  assert.equal(await response?.text(), 'original');
  assert.deepEqual(calls, ['photo-1400x1867.jpg', 'photo.jpg']);
  assert.equal(findCalls.length, 1);
  assert.equal(findCalls[0]?.overrideAccess, false);
  assert.match(JSON.stringify(findCalls[0]?.where), /variants\.large\.filename/);
});

test('a document lookup without a visible media doc keeps the original failure', async () => {
  const { req } = mediaRequest(null);
  const handler: MediaFileHandler = async () => new Response('missing', { status: 500 });

  const response = await withMediaFallback(handler)(
    req,
    makeArgs('photo-1400x1867.jpg', false, false),
  );

  assert.equal(response?.status, 500);
});

test('a thrown storage error still falls back to the original image', async () => {
  const handler: MediaFileHandler = async (_req, args) => {
    if (args.params.filename === 'photo.jpg') return new Response('original', { status: 200 });
    throw new Error('S3 request failed');
  };

  const response = await withMediaFallback(handler)(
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
    return new Response('image', { status: 200 });
  };

  await withMediaFallback(handler)(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo-1400x1867.jpg'),
  );

  assert.equal(attempts, 1);
});

test('transform and explicit original requests never fall back', async () => {
  let attempts = 0;
  const handler: MediaFileHandler = async () => {
    attempts += 1;
    return new Response('missing', { status: 500 });
  };

  const transformArgs = makeArgs('photo-1400x1867.jpg');
  transformArgs.params.operation = 'transform' as typeof transformArgs.params.operation;
  await withMediaFallback(handler)(
    {} as Parameters<MediaFileHandler>[0],
    transformArgs,
  );
  await withMediaFallback(handler)(
    {} as Parameters<MediaFileHandler>[0],
    makeArgs('photo.jpg', true),
  );

  assert.equal(attempts, 2);
});
