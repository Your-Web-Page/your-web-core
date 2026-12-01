import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { isPostEmailPlacementEnabled } from '../src/lib/publishing/post-email-policy.js';
import { defaultGroupPolicy, loadGroupPublishingPolicy } from '../src/lib/publishing/defaults.js';
import type { GroupPublishingPolicy } from '../src/lib/publishing/policy.js';
import { registerCollectionPublishingPolicies } from '../src/lib/publishing/registry.js';
import { getSiteCollectionDefinition } from '../src/payload/site-collection-registry.js';
import { registerSiteCollectionDefinitions } from '../src/payload/site-collection-registry.js';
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
  assert.equal(
    isPostEmailPlacementEnabled({
      publishingOverrides: {
        placements: [{ enabled: false, placement: 'email-feed' }],
      },
      title: 'Hello',
    }),
    false,
  );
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

test('a disabled group email switch cannot be re-enabled by an entry override', () => {
  registerCollectionPublishingPolicies({ posts: { placements: { 'email-feed': { enabled: true } } } });
  const group: GroupPublishingPolicy = {
    email: { enabled: false },
    enabled: true,
    placements: { 'email-feed': { enabled: false } },
  };

  assert.equal(
    isPostEmailPlacementEnabled(
      {
        publishingOverrides: {
          placements: [{ enabled: true, placement: 'email-feed' }],
        },
        title: 'Hello',
      },
      group,
    ),
    false,
  );
});

test('a generated group falls back to its definition policy before any defaults page exists', async () => {
  registerCollectionPublishingPolicies(undefined);
  registerSiteCollectionDefinitions([
    {
      label: 'Press',
      path: '/press',
      publishing: {
        enabled: true,
        placements: { 'facebook-feed': { enabled: true } },
      },
      slug: 'press',
    },
  ]);

  const fallback = defaultGroupPolicy(
    'press',
    getSiteCollectionDefinition('press')?.publishing,
  );
  const policy = await loadGroupPublishingPolicy(
    { findGlobal: async () => ({}) } as never,
    'press',
    fallback,
  );

  assert.equal(policy?.enabled, true);
  assert.equal(policy?.placements?.['facebook-feed']?.enabled, true);
  registerSiteCollectionDefinitions(undefined);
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

test('a placement cannot be published through another channel', async () => {
  registerCollectionPublishingPolicies({
    posts: { placements: { 'google-updates': { enabled: true } } },
  });

  await assert.rejects(
    publishSocialEntry({
      base: 'https://example.com',
      channel: 'facebook',
      entry,
      payload: fakePayload(),
      placement: 'google-updates',
    }),
    /does not belong to facebook/,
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
