import assert from 'node:assert/strict';
import test from 'node:test';
import { createPayloadConfig } from '../src/config.js';
import { coreAdmin, coreCollections } from '../src/payload/site-defaults.js';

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

  const overridden = coreAdmin({
    brand: 'Example',
    admin: { ...admin, meta: { titleSuffix: '- Custom CMS' } },
  });
  assert.equal(overridden.meta?.titleSuffix, '- Custom CMS');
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
