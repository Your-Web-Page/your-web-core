import assert from 'node:assert/strict';
import test from 'node:test';
import { createPayloadConfig } from '../src/config.js';
import {
  coreAdmin,
  coreCollections,
  coreGlobals,
  mergeCollectionSlugs,
} from '../src/payload/site-defaults.js';

process.env.PAYLOAD_SECRET = 'test-secret';
process.env.EMAIL_FROM = 'test@example.com';
process.env.EMAIL_FROM_NAME = 'Test Site';
process.env.S3_BUCKET = 'test-bucket';
process.env.S3_ACCESS_KEY_ID = 'test-access-key';
process.env.S3_SECRET_ACCESS_KEY = 'test-secret-key';
process.env.S3_ENDPOINT = 'http://127.0.0.1:9000';
process.env.S3_REGION = 'us-east-1';
process.env.SMTP_HOST = '127.0.0.1';
process.env.SMTP_PORT = '1025';

const admin = {
  user: 'users',
  importMap: { baseDir: process.cwd() },
} as const;

test('coreAdmin derives the title suffix from the site brand and keeps overrides', () => {
  const derived = coreAdmin({ brand: 'Example', admin });
  assert.equal(derived.meta?.titleSuffix, '- Example CMS');
  assert.equal(
    coreAdmin({ brand: 'Example', admin: { importMap: { baseDir: process.cwd() } } }).user,
    'users',
  );

  const overridden = coreAdmin({
    brand: 'Example',
    admin: { ...admin, meta: { titleSuffix: '- Custom CMS' } },
  });
  assert.equal(overridden.meta?.titleSuffix, '- Custom CMS');
  assert.equal(derived.timezones?.defaultTimezone, 'America/Halifax');
  assert.equal(derived.livePreview?.openByDefault, true);
  assert.equal(typeof derived.livePreview?.url, 'function');

  const customPreview = { url: () => '/preview', openByDefault: false };
  const withOverrides = coreAdmin({
    brand: 'Example',
    admin: {
      ...admin,
      timezones: { defaultTimezone: 'UTC', supportedTimezones: [{ label: 'UTC', value: 'UTC' }] },
      livePreview: customPreview,
    },
  });
  assert.equal(withOverrides.timezones?.defaultTimezone, 'UTC');
  assert.equal(withOverrides.livePreview, customPreview);
});

test('mergeCollectionSlugs appends site additions once, in core-first order', () => {
  assert.deepEqual(mergeCollectionSlugs(['pages', 'posts'], ['press', 'pages']), [
    'pages',
    'posts',
    'press',
  ]);
});

test('createPayloadConfig assembles the standard backend without site schema boilerplate', async () => {
  const config = await createPayloadConfig({
    brand: 'Example',
    admin,
    db: {} as never,
  });

  const slugs = config.collections.map((collection) => String(collection.slug));
  for (const collection of coreCollections) {
    assert.ok(slugs.includes(collection.slug), `missing core collection ${collection.slug}`);
  }
  // Plugins append their own collections after the site's schema.
  assert.ok(slugs.length > coreCollections.length);
  assert.ok(config.globals.some((global) => global.slug === 'settings'));
  assert.ok((config.plugins?.length ?? 0) >= 6);
});

test('createPayloadConfig accepts site collections, globals and plugin coverage', async () => {
  const sitePlugin = (incoming: any) => incoming;
  const config = await createPayloadConfig({
    brand: 'Example',
    admin,
    db: {} as never,
    collections: [
      {
        slug: 'press',
        fields: [{ name: 'title', type: 'text' }],
      },
    ] as never,
    globals: [
      {
        slug: 'announcements',
        fields: [{ name: 'message', type: 'text' }],
      },
    ] as never,
    plugins: [sitePlugin as never],
    redirectCollections: ['press'],
    searchCollections: ['press'],
    seoCollections: ['press'],
    seoGlobals: ['announcements'],
  });

  const collectionSlugs = config.collections.map((collection) => String(collection.slug));
  const globalSlugs = config.globals.map((global) => String(global.slug));
  assert.ok(collectionSlugs.includes('press'));
  assert.ok(globalSlugs.includes('announcements'));
  for (const collection of coreCollections) {
    assert.ok(collectionSlugs.includes(collection.slug));
  }
  for (const global of coreGlobals) {
    assert.ok(globalSlugs.includes(String(global.slug)));
  }
  assert.ok((config.plugins?.length ?? 0) >= 7);
});
