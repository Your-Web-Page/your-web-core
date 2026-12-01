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

test('Projects route Google updates and Google photos to different provider endpoints', async () => {
  registerCollectionPublishingPolicies({
    projects: {
      enabled: true,
      placements: {
        'google-photos': { enabled: true },
        'google-updates': { enabled: true },
      },
    },
  });

  const project = {
    collection: 'projects',
    excerpt: 'A tailored coat.',
    id: 'project-1',
    image: {
      alt: 'Tailored coat',
      height: 800,
      mimeType: 'image/jpeg',
      url: 'https://example.com/project.jpg',
      width: 1200,
    },
    imageLabel: 'project image',
    metaImage: null,
    noun: 'project',
    path: '/projects/tailored-coat',
    title: 'Tailored coat',
  };
  const calls: string[] = [];
  const updates: Array<{ data: Record<string, unknown> }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    calls.push(`${path} ${init?.method ?? 'GET'}`);
    if (path.endsWith('/localPosts')) {
      return Response.json({ name: 'accounts/1/locations/2/localPosts/update-1', state: 'LIVE' });
    }
    if (path.endsWith('/media')) {
      return Response.json({ name: 'accounts/1/locations/2/media/photo-1' });
    }
    throw new Error(`Unexpected Google endpoint: ${path}`);
  }) as typeof fetch;

  const payload = {
    findGlobal: async ({ slug }: { slug: string }) =>
      slug === 'social-integration'
        ? {
            googleProfile: {
              accessToken: 'google-token',
              accountId: 'locations/2',
              enabled: true,
            },
          }
        : slug === 'settings'
          ? { contentRoutes: { projects: { label: 'Projects', slug: 'projects' } }, meta: {} }
          : {},
    logger: { error: () => undefined },
    update: async (args: { data: Record<string, unknown> }) => {
      updates.push(args);
      return {};
    },
  } as never;

  try {
    await publishSocialEntry({
      base: 'https://example.com',
      channel: 'googleProfile',
      entry: project as never,
      payload,
      placement: 'google-updates',
    });
    await publishSocialEntry({
      base: 'https://example.com',
      channel: 'googleProfile',
      entry: project as never,
      payload,
      placement: 'google-photos',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.deepEqual(calls, [
    '/v4/locations/2/localPosts POST',
    '/v4/locations/2/media POST',
  ]);
  const updateStatus = updates.find((entry) => 'googleUpdatesPostId' in entry.data);
  const photoStatus = updates.find((entry) => 'googlePhotosPostId' in entry.data);
  assert.equal(
    updateStatus?.data.googleUpdatesPostId,
    'accounts/1/locations/2/localPosts/update-1',
  );
  assert.equal(
    photoStatus?.data.googlePhotosPostId,
    'accounts/1/locations/2/media/photo-1',
  );
  assert.equal(typeof updateStatus?.data.googleUpdatesPublishedAt, 'string');
  assert.equal(typeof photoStatus?.data.googlePhotosPublishedAt, 'string');
  registerCollectionPublishingPolicies(undefined);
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

test('Google publishing requires an explicit update or photo placement', async () => {
  await assert.rejects(
    publishSocialEntry({
      base: 'https://example.com',
      channel: 'googleProfile',
      entry,
      payload: fakePayload(),
    }),
    (error: Error & { status?: number }) =>
      /requires placement/.test(error.message) && error.status === 400,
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
