import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { isPostEmailPlacementEnabled } from '../src/lib/publishing/post-email-policy.js';
import { registerCollectionPublishingPolicies } from '../src/lib/publishing/registry.js';
import { publishSocialEntry } from '../src/lib/socials/publish-request.js';

const entry = {
  collection: 'posts',
  excerpt: 'Excerpt',
  id: 'post-1',
  image: { id: 'media-1', url: '/post.jpg' },
  imageLabel: 'Post image',
  metaImage: null,
  noun: 'post',
  path: '/posts/hello',
  publishingOverrides: null,
  title: 'Hello',
};

function fakePayload() {
  return {
    findGlobal: async () => ({}),
    logger: { error: () => undefined },
  } as never;
}

after(() => {
  registerCollectionPublishingPolicies(undefined);
});

test('email stays available when the site has no publishing policy', () => {
  registerCollectionPublishingPolicies(undefined);
  assert.equal(isPostEmailPlacementEnabled({ title: 'Hello' }), true);
});

test('the email placement blocks when the group or entry disables it', () => {
  registerCollectionPublishingPolicies({
    posts: { placements: { 'email-feed': { enabled: false } } },
  });
  assert.equal(isPostEmailPlacementEnabled({ title: 'Hello' }), false);
  assert.equal(
    isPostEmailPlacementEnabled({
      publishingOverrides: { placements: [{ enabled: true, placement: 'email-feed' }] },
      title: 'Hello',
    }),
    true,
  );

  registerCollectionPublishingPolicies({
    posts: { placements: { 'email-feed': { enabled: true } } },
  });
  assert.equal(
    isPostEmailPlacementEnabled({
      publishingOverrides: { placements: [{ enabled: false, placement: 'email-feed' }] },
      title: 'Hello',
    }),
    false,
  );
});

test('social publishing refuses a disabled placement before calling a provider', async () => {
  registerCollectionPublishingPolicies({
    posts: { placements: { 'facebook-feed': { enabled: false } } },
  });

  await assert.rejects(
    publishSocialEntry({
      base: 'https://example.com',
      channel: 'facebook',
      entry,
      payload: fakePayload(),
    }),
    (error: Error & { status?: number }) =>
      /not enabled/.test(error.message) && error.status === 409,
  );
});

test('social publishing refuses copy over the placement limit', async () => {
  registerCollectionPublishingPolicies({
    posts: { placements: { 'instagram-feed': { enabled: true } } },
  });

  await assert.rejects(
    publishSocialEntry({
      base: 'https://example.com',
      caption: 'x'.repeat(2201),
      channel: 'instagram',
      entry,
      payload: fakePayload(),
    }),
    (error: Error & { status?: number }) =>
      /limit is 2200/.test(error.message) && error.status === 400,
  );
});
