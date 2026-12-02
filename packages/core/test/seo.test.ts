import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPageMetadata,
  isImageSeoMedia,
  resolveOgImageUrl,
  resolveStructuredImageUrls,
} from '../src/lib/seo/seo.js';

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

const video = {
  url: 'https://cdn.example.test/clip.mp4',
  mimeType: 'video/mp4',
  alt: 'A clip',
};

const siteImage = {
  url: 'https://cdn.example.test/site.jpg',
  mimeType: 'image/jpeg',
  alt: 'Site card',
  sizes: { og: { url: '/api/media/file/site-1200x630.jpg', width: 1200, height: 630 } },
};

const pageImage = {
  url: 'https://cdn.example.test/page.jpg',
  mimeType: 'image/jpeg',
  alt: 'Page card',
  sizes: { og: { url: '/api/media/file/page-1200x630.jpg', width: 1200, height: 630 } },
};

test('isImageSeoMedia treats only non-image MIME types as unusable', () => {
  assert.equal(isImageSeoMedia(video), false);
  assert.equal(isImageSeoMedia({ url: 'https://cdn.example.test/audio.mp3', mimeType: 'audio/mpeg' }), false);
  assert.equal(isImageSeoMedia(pageImage), true);
  // Documents from before Payload wrote `mimeType` are images.
  assert.equal(isImageSeoMedia({ url: '/legacy.jpg' }), true);
  assert.equal(isImageSeoMedia(null), false);
});

test('video media yields no OG or structured image URLs', () => {
  withSiteUrl('https://example.test', () => {
    assert.equal(resolveOgImageUrl(video), undefined);
    assert.deepEqual(resolveStructuredImageUrls(video), []);
  });
});

test('a video page image falls back to the site image for social cards', () => {
  withSiteUrl('https://example.test', () => {
    const metadata = buildPageMetadata({
      title: 'A piece',
      description: 'Description',
      path: '/from-the-shop/a-piece',
      image: video,
      fallbackImage: siteImage,
    });

    assert.match(JSON.stringify(metadata.openGraph?.images), /site-1200x630\.jpg/);
    assert.doesNotMatch(JSON.stringify(metadata.openGraph?.images), /clip\.mp4/);
    assert.match(JSON.stringify(metadata.twitter?.images), /site-1200x630\.jpg/);
  });
});

test('a video page image without a fallback uses the branded default', () => {
  withSiteUrl('https://example.test', () => {
    const metadata = buildPageMetadata({
      title: 'A piece',
      description: 'Description',
      path: '/from-the-shop/a-piece',
      image: video,
    });

    assert.match(JSON.stringify(metadata.openGraph?.images), /https:\/\/example\.test\/og-default\.jpg/);
  });
});

test('an image page image still wins over the fallback', () => {
  withSiteUrl('https://example.test', () => {
    const metadata = buildPageMetadata({
      title: 'A piece',
      description: 'Description',
      path: '/from-the-shop/a-piece',
      image: pageImage,
      fallbackImage: siteImage,
    });

    assert.match(JSON.stringify(metadata.openGraph?.images), /page-1200x630\.jpg/);
    assert.doesNotMatch(JSON.stringify(metadata.openGraph?.images), /site-1200x630\.jpg/);
  });
});
