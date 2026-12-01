import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { isPostEmailPlacementEnabled } from '../src/lib/publishing/post-email-policy.js';
import { defaultGroupPolicy, loadGroupPublishingPolicy } from '../src/lib/publishing/defaults.js';
import type { GroupPublishingPolicy } from '../src/lib/publishing/policy.js';
import { registerCollectionPublishingPolicies } from '../src/lib/publishing/registry.js';
import { getSiteCollectionDefinition } from '../src/payload/site-collection-registry.js';
import { registerSiteCollectionDefinitions } from '../src/payload/site-collection-registry.js';
import { publishSocialEntry } from '../src/lib/socials/publish-request.js';
import {
  publishFacebookPhotoStory,
  publishInstagramStory,
} from '../src/lib/socials/meta-publish.js';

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

test('story adapters use the Facebook and Instagram story endpoints', async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    requests.push(`${url.pathname}${url.search}`);
    if (url.pathname.endsWith('/photo_stories')) {
      return Response.json({ post_id: 'facebook-story-1' });
    }
    if (url.pathname.endsWith('/photos')) {
      return Response.json({ id: 'facebook-photo-1' });
    }
    if (url.pathname.endsWith('/media_publish')) {
      return Response.json({ id: 'instagram-story-1' });
    }
    if (url.pathname.endsWith('/media')) {
      return Response.json({ id: 'instagram-container-1' });
    }
    if (url.pathname.endsWith('container-1')) {
      return Response.json({ status_code: 'FINISHED' });
    }
    throw new Error(`Unexpected story endpoint: ${url.pathname}`);
  }) as typeof fetch;

  try {
    const facebook = await publishFacebookPhotoStory({
      accessToken: 'facebook-token',
      bytes: new Uint8Array([1, 2, 3]),
      contentType: 'image/png',
      filename: 'story.png',
      pageId: 'page-1',
    });
    const instagram = await publishInstagramStory({
      accessToken: 'instagram-token',
      imageUrl: 'https://example.com/story.jpg',
      instagramUserId: 'instagram-1',
    });

    assert.equal(facebook, 'facebook-story-1');
    assert.equal(instagram, 'instagram-story-1');
    assert.ok(requests.some((request) => request.includes('/page-1/photos')));
    assert.ok(requests.some((request) => request.includes('/page-1/photo_stories')));
    const instagramContainer = requests.find((request) =>
      request.includes('/instagram-1/media?'),
    );
    assert.match(instagramContainer ?? '', /media_type=STORIES/);
    } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a Facebook story records its own status instead of the feed status', async () => {
  registerCollectionPublishingPolicies({
    posts: { placements: { 'facebook-story': { enabled: true } } },
  });

  const updates: Array<{ data: Record<string, unknown> }> = [];
  const payload = {
    findGlobal: async ({ slug }: { slug: string }) => {
      if (slug === 'social-integration') {
        return {
          meta: {
            enabled: true,
            facebook: { accessToken: 'facebook-token', accountId: 'page-1', enabled: true },
          },
        };
      }
      return {};
    },
    find: async () => {
      throw new Error('No macros in this test.');
    },
    logger: { error: () => undefined },
    update: async (args: { data: Record<string, unknown> }) => {
      updates.push(args);
      return {};
    },
  } as never;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === '/story.png') {
      return new Response(new Uint8Array([1, 2, 3]), {
        headers: { 'content-type': 'image/png' },
      });
    }
    if (url.pathname.endsWith('/photo_stories')) {
      return Response.json({ post_id: 'facebook-story-1' });
    }
    if (url.pathname.endsWith('/photos')) {
      return Response.json({ id: 'facebook-photo-1' });
    }
    throw new Error(`Unexpected Facebook story endpoint: ${url.pathname}`);
  }) as typeof fetch;

  try {
    await publishSocialEntry({
      base: 'https://example.com',
      channel: 'facebook',
      entry: {
        ...entry,
        image: { id: 'media-1', url: 'https://example.com/story.png' },
      },
      payload,
      placement: 'facebook-story',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  const storyUpdate = updates.find((item) => 'facebookStoryPostId' in item.data);
  assert.equal(storyUpdate?.data.facebookStoryPostId, 'facebook-story-1');
  assert.equal('facebookPostId' in (storyUpdate?.data ?? {}), false);
  registerCollectionPublishingPolicies(undefined);
});

test('an Instagram story records its own status instead of the feed status', async () => {
  registerCollectionPublishingPolicies({
    posts: { placements: { 'instagram-story': { enabled: true } } },
  });

  const updates: Array<{ data: Record<string, unknown> }> = [];
  const payload = {
    findGlobal: async ({ slug }: { slug: string }) => {
      if (slug === 'social-integration') {
        return {
          meta: {
            enabled: true,
            instagram: { accessToken: 'instagram-token', accountId: 'instagram-1', enabled: true },
          },
        };
      }
      return {};
    },
    find: async () => {
      throw new Error('No macros in this test.');
    },
    logger: { error: () => undefined },
    update: async (args: { data: Record<string, unknown> }) => {
      updates.push(args);
      return {};
    },
  } as never;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/media_publish')) {
      return Response.json({ id: 'instagram-story-1' });
    }
    if (url.pathname.endsWith('/media')) {
      return Response.json({ id: 'instagram-container-1' });
    }
    if (url.pathname.endsWith('container-1')) {
      return Response.json({ status_code: 'FINISHED' });
    }
    throw new Error(`Unexpected Instagram story endpoint: ${url.pathname}`);
  }) as typeof fetch;

  try {
    await publishSocialEntry({
      base: 'https://example.com',
      channel: 'instagram',
      entry: {
        ...entry,
        image: { id: 'media-1', url: 'https://example.com/story.png' },
      },
      payload,
      placement: 'instagram-story',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  const storyUpdate = updates.find((item) => 'instagramStoryPostId' in item.data);
  assert.equal(storyUpdate?.data.instagramStoryPostId, 'instagram-story-1');
  assert.equal('instagramPostId' in (storyUpdate?.data ?? {}), false);
  registerCollectionPublishingPolicies(undefined);
});


