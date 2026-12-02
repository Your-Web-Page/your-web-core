import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mediaKind,
  mediaSize,
  resolveImageUrl,
  resolveMediaForDisplay,
  withCacheBuster,
} from '../src/lib/media/media.js';
import { FormUploads } from '../src/payload/collections/FormUploads.js';
import { Media } from '../src/payload/collections/Media.js';

const media = {
  url: '/api/media/file/photo.jpg?prefix=media',
  alt: 'A photo',
  width: 4000,
  height: 3000,
  updatedAt: '2026-11-30T12:00:00.000Z',
  variants: {
    thumbnail: { url: '/api/media/file/photo-300x225.jpg', width: 300, height: 225 },
    medium: { url: '/api/media/file/photo-900x675.jpg', width: 900, height: 675 },
    large: { url: '/api/media/file/photo-1400x1050.jpg', width: 1400, height: 1050 },
    og: { url: '/api/media/file/photo-1200x630.jpg', width: 1200, height: 630 },
  },
};

/** Run a test body with NEXT_PUBLIC_SERVER_URL set, restoring it afterwards. */
function withSiteUrl<T>(value: string | undefined, run: () => T): T {
  const previous = process.env.NEXT_PUBLIC_SERVER_URL;
  try {
    if (value === undefined) delete process.env.NEXT_PUBLIC_SERVER_URL;
    else process.env.NEXT_PUBLIC_SERVER_URL = value;
    return run();
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SERVER_URL;
    else process.env.NEXT_PUBLIC_SERVER_URL = previous;
  }
}

test('mediaSize prefers Payload 4 variants and falls back to legacy sizes', () => {
  assert.deepEqual(mediaSize(media, 'medium'), media.variants.medium);
  assert.equal(mediaSize({ sizes: { medium: { url: '/legacy.jpg', width: 900 } } }, 'medium')?.url, '/legacy.jpg');
  assert.equal(mediaSize({ variants: {}, sizes: { medium: { url: '/legacy.jpg' } } }, 'medium')?.url, '/legacy.jpg');
  assert.equal(mediaSize(media, 'small'), null);
  assert.equal(mediaSize(null, 'medium'), null);
});

test('resolveImageUrl reads the requested size and falls back to the original', () => {
  assert.equal(resolveImageUrl(media, 'medium'), '/api/media/file/photo-900x675.jpg');
  assert.equal(resolveImageUrl(media, 'small'), '/api/media/file/photo.jpg?prefix=media');
  assert.equal(resolveImageUrl({ url: '/api/media/file/only.jpg' }, 'medium'), '/api/media/file/only.jpg');
  assert.equal(resolveImageUrl(null, 'medium'), null);
  assert.equal(resolveImageUrl({}, 'medium'), null);
});

test('resolveImageUrl keeps app-hosted media same-origin', () =>
  withSiteUrl('https://yourseamstress.ca/', () => {
    assert.equal(
      resolveImageUrl({ url: 'http://localhost:3001/api/media/file/image.jpeg?prefix=media' }, 'medium'),
      '/api/media/file/image.jpeg?prefix=media',
    );
    assert.equal(
      resolveImageUrl({ url: 'https://yourseamstress.ca/api/media/file/image.jpg?prefix=media' }, 'medium'),
      '/api/media/file/image.jpg?prefix=media',
    );
    assert.equal(
      resolveImageUrl({ url: 'http://localhost:9999/api/media/file/photo.jpg?prefix=media' }, 'medium'),
      '/api/media/file/photo.jpg?prefix=media',
    );
  }));

test('resolveImageUrl preserves absolute URLs for external storage', () => {
  assert.equal(
    resolveImageUrl({ url: 'https://cdn.example.com/image.jpeg' }, 'medium'),
    'https://cdn.example.com/image.jpeg',
  );
});

test('resolveImageUrl keeps site paths relative when no site URL is configured', () =>
  withSiteUrl(undefined, () => {
    assert.equal(resolveImageUrl(media, 'medium'), '/api/media/file/photo-900x675.jpg');
    assert.equal(resolveImageUrl({ url: 'photo.jpg' }, 'medium'), 'photo.jpg');
  }));

test('withCacheBuster merges the version into an existing query string', () => {
  const url = withCacheBuster('/api/media/file/photo.jpg?prefix=media', '2026-11-23T12:00:00.000Z');
  assert.ok(url);
  const parsed = new URL(url, 'http://localhost');
  assert.equal(parsed.pathname, '/api/media/file/photo.jpg');
  assert.equal(parsed.searchParams.get('prefix'), 'media');
  assert.equal(parsed.searchParams.get('v'), '2026-11-23T12:00:00.000Z');
  assert.ok(!url.includes('?v='), 'must not append a second question mark');
});

test('withCacheBuster adds the version when there is no query string', () => {
  assert.equal(
    withCacheBuster('/api/media/file/photo.jpg', '2026-11-23'),
    '/api/media/file/photo.jpg?v=2026-11-23',
  );
});

test('withCacheBuster leaves a URL untouched without updatedAt', () => {
  assert.equal(withCacheBuster('/api/media/file/photo.jpg?prefix=media', null), '/api/media/file/photo.jpg?prefix=media');
  assert.equal(withCacheBuster('/api/media/file/photo.jpg', undefined), '/api/media/file/photo.jpg');
  assert.equal(withCacheBuster(null, '2026-11-23'), null);
  assert.equal(withCacheBuster('', '2026-11-23'), null);
});

test('resolveMediaForDisplay selects the size that matches each aspect', () => {
  assert.deepEqual(resolveMediaForDisplay(media, 'wide'), {
    src: '/api/media/file/photo-1400x1050.jpg?v=2026-11-30T12%3A00%3A00.000Z',
    width: 1400,
    height: 1050,
    alt: 'A photo',
    kind: 'image',
  });
  assert.equal(resolveMediaForDisplay(media, 'card').width, 900);
  assert.equal(resolveMediaForDisplay(media, 'thumb').width, 300);
  assert.equal(resolveMediaForDisplay(media, 'og').width, 1200);
});

test('resolveMediaForDisplay walks the fallback chain and then the original', () => {
  const onlyLarge = {
    url: '/api/media/file/only-large.jpg',
    width: 2000,
    height: 1000,
    variants: { large: { url: '/api/media/file/only-large-1400x700.jpg', width: 1400, height: 700 } },
  };
  const wide = resolveMediaForDisplay(onlyLarge, 'wide');
  assert.equal(wide.src, '/api/media/file/only-large-1400x700.jpg');
  assert.equal(wide.width, 1400);

  // A card only accepts medium/small/thumbnail, so a large-only document keeps
  // the full-size original instead of scaling the wrong aspect down.
  const card = resolveMediaForDisplay(onlyLarge, 'card');
  assert.equal(card.src, '/api/media/file/only-large.jpg');
  assert.equal(card.width, 2000);
  assert.equal(card.height, 1000);

  const unsized = { url: '/api/media/file/unsized.jpg', width: 1200, height: 800 };
  const original = resolveMediaForDisplay(unsized, 'card');
  assert.equal(original.src, '/api/media/file/unsized.jpg');
  assert.equal(original.width, 1200);
  assert.equal(original.height, 800);
});

test('resolveMediaForDisplay busts the cache with updatedAt and defaults to card', () => {
  assert.equal(
    resolveMediaForDisplay(media).src,
    '/api/media/file/photo-900x675.jpg?v=2026-11-30T12%3A00%3A00.000Z',
  );
  assert.equal(
    resolveMediaForDisplay({ url: '/api/media/file/plain.jpg' }, 'card').src,
    '/api/media/file/plain.jpg',
  );
});

test('resolveMediaForDisplay returns an empty result for missing media', () => {
  assert.deepEqual(resolveMediaForDisplay(null), { src: null, alt: '', kind: 'image' });
  const noUrl = resolveMediaForDisplay({ alt: 'No url' });
  assert.equal(noUrl.src, null);
  assert.equal(noUrl.alt, 'No url');
  assert.equal(noUrl.width, undefined);
});

test('video media keeps its original file instead of an image variant', () => {
  const video = {
    url: '/api/media/file/clip.mp4?prefix=media',
    alt: 'A clip',
    mimeType: 'video/mp4',
    updatedAt: '2026-11-30T12:00:00.000Z',
    variants: {
      thumbnail: { url: '/api/media/file/clip-300x300.jpg', width: 300, height: 300 },
    },
  };

  assert.deepEqual(resolveMediaForDisplay(video, 'wide'), {
    src: '/api/media/file/clip.mp4?prefix=media&v=2026-11-30T12%3A00%3A00.000Z',
    alt: 'A clip',
    kind: 'video',
    mimeType: 'video/mp4',
  });
});

test('mediaKind classifies uploads by MIME type', () => {
  assert.equal(mediaKind({ url: '/photo.jpg', mimeType: 'image/jpeg' }), 'image');
  assert.equal(mediaKind({ url: '/clip.mp4', mimeType: 'video/mp4' }), 'video');
  assert.equal(mediaKind({ url: '/file.pdf', mimeType: 'application/pdf' }), 'file');
  // Documents from before Payload recorded `mimeType` have always been images.
  assert.equal(mediaKind({ url: '/legacy.jpg' }), 'image');
  assert.equal(mediaKind(null), 'image');
});

test('the media library accepts video and form uploads accept any file', () => {
  const mediaUpload = Media.upload as { mimeTypes?: string[] } | undefined;
  assert.deepEqual(mediaUpload?.mimeTypes, ['image/*', 'video/*']);

  // Form uploads stay unrestricted so editors can accept formats we never
  // anticipated, video included.
  const formUpload = FormUploads.upload as { mimeTypes?: string[] } | undefined;
  assert.equal(formUpload?.mimeTypes, undefined);
});
