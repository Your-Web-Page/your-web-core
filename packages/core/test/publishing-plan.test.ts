import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { DEFAULT_CONTENT_ROUTES } from '../src/routing/content-routes.js';
import { configurePostEmailRenderer } from '../src/lib/email/renderer.js';
import {
  buildPublishingPreview,
  defaultPlacementForChannel,
} from '../src/lib/publishing/plan.js';
import {
  getCollectionPublishingPolicies,
  registerCollectionPublishingPolicies,
} from '../src/lib/publishing/registry.js';
import { registerSiteCollectionDefinitions } from '../src/payload/site-collection-registry.js';
import { createSiteCollection } from '../src/payload/site-collections.js';

configurePostEmailRenderer(async () => () => '<p>Hello</p>');

const settings = {
  contentRoutes: DEFAULT_CONTENT_ROUTES,
  meta: { image: { url: '/settings.jpg' } },
};

const post = {
  _status: 'published',
  excerpt: {
    root: {
      children: [
        {
          children: [{ text: 'A short excerpt.', type: 'text' }],
          type: 'paragraph',
        },
      ],
      type: 'root',
    },
  },
  id: 'post-1',
  image: { id: 'media-1', url: '/post.jpg' },
  meta: { image: { url: '/seo.jpg' } },
  publishDate: '2026-01-01T09:00:00.000Z',
  publishingOverrides: { placements: [] },
  slug: 'hello',
  title: 'Hello',
};

function fakePayload(overrides: Record<string, unknown> = {}) {
  return {
    find: async () => ({ docs: [] }),
    findByID: async () => ({ ...post, ...overrides }),
    findGlobal: async ({ slug }: { slug: string }) =>
      slug === 'settings'
        ? settings
        : slug === 'social-integration'
          ? {
              email: {
                enabled: true,
                fromEmail: 'hello@example.com',
                fromName: 'Example',
                template: '<p>{{title}}</p>',
                title: '{{title}} announcement',
              },
            }
          : null,
    logger: { error: () => undefined },
  } as never;
}

test('collection publishing policies are registered for server previews', () => {
  registerCollectionPublishingPolicies({
    posts: { placements: { 'facebook-feed': { enabled: true } } },
  });
  assert.equal(
    getCollectionPublishingPolicies().posts?.placements?.['facebook-feed']?.enabled,
    true,
  );

  registerCollectionPublishingPolicies(undefined);
  assert.deepEqual(getCollectionPublishingPolicies(), {});
});

test('a preview uses the same placement text and image as the policy', async () => {
  const preview = await buildPublishingPreview({
    base: 'https://example.com',
    collection: 'posts',
    id: 'post-1',
    payload: fakePayload(),
    policy: {
      placements: {
        'email-feed': { enabled: true },
        'facebook-feed': { enabled: true, text: 'Read {{title}} at {{url}}' },
      },
    },
  });

  const facebook = preview.placements.find(
    (placement) => placement.placement === 'facebook-feed',
  );
  assert.equal(preview.policyEnforced, true);
  assert.equal(facebook?.enabled, true);
  assert.equal(facebook?.text, 'Read Hello at https://example.com/posts/hello');
  assert.equal(facebook?.imageId, 'media-1');
  assert.equal(facebook?.imageUrl, 'https://example.com/post.jpg');
  assert.equal(preview.fields.find((field) => field.key === 'url')?.value, 'https://example.com/posts/hello');
  assert.equal(preview.email?.subject, 'Hello announcement');
  assert.equal(preview.email?.from, 'Example <hello@example.com>');
  assert.equal(preview.email?.html, '<p>Hello</p>');
});

test('a site without a configured policy keeps the legacy channels', async () => {
  const preview = await buildPublishingPreview({
    base: 'https://example.com',
    collection: 'posts',
    id: 'post-1',
    payload: fakePayload(),
  });

  assert.equal(preview.policyEnforced, false);
  assert.equal(
    preview.placements.find((placement) => placement.placement === 'facebook-feed')
      ?.enabled,
    true,
  );
  assert.equal(
    preview.placements.find((placement) => placement.placement === 'email-feed')?.enabled,
    true,
  );
});

test('a preview never offers a placement whose group policy is off', async () => {
  const preview = await buildPublishingPreview({
    base: 'https://example.com',
    collection: 'posts',
    id: 'post-1',
    payload: fakePayload(),
    policy: { enabled: false, placements: { 'linkedin-feed': { enabled: true } } },
  });

  assert.equal(
    preview.placements.find((placement) => placement.placement === 'linkedin-feed')
      ?.enabled,
    false,
  );
  assert.equal(preview.email, undefined);
});

test('a malformed sender is surfaced in the preview instead of looking ready', async () => {
  const payload = fakePayload();
  const realFindGlobal = (payload as any).findGlobal;
  (payload as any).findGlobal = async (args: { slug: string }) =>
    args.slug === 'social-integration'
      ? {
          email: {
            enabled: true,
            fromEmail: 'not-an-address',
            template: '<p>{{title}}</p>',
          },
        }
      : realFindGlobal(args);

  const preview = await buildPublishingPreview({
    base: 'https://example.com',
    collection: 'posts',
    id: 'post-1',
    payload,
    policy: { placements: { 'email-feed': { enabled: true } } },
  });

  assert.equal(preview.email?.enabled, true);
  assert.match(preview.email?.error ?? '', /From email address is not valid/);
});

test('an unpublished entry is rejected before a preview is rendered', async () => {
  await assert.rejects(
    buildPublishingPreview({
      base: 'https://example.com',
      collection: 'posts',
      id: 'post-1',
      payload: fakePayload({ _status: 'draft' }),
      policy: { placements: {} },
    }),
    /Publish the post/,
  );
});

test('a generated group collection gets a preview and a public entry URL', async () => {
  registerSiteCollectionDefinitions([
    {
      label: 'Press',
      path: '/press',
      publishing: { placements: { 'facebook-feed': { enabled: true } } },
      singularLabel: 'Press mention',
      slug: 'press',
    },
  ]);

  const preview = await buildPublishingPreview({
    base: 'https://example.com',
    collection: 'press',
    id: 'press-1',
    payload: fakePayload({
      _status: undefined,
      summary: 'A press mention.',
      title: 'Studio feature',
    }),
  });

  assert.equal(preview.policyEnforced, true);
  assert.equal(preview.noun, 'press mention');
  assert.equal(
    preview.fields.find((field) => field.key === 'url')?.value,
    'https://example.com/press/hello',
  );
  assert.equal(
    preview.placements.find((placement) => placement.placement === 'facebook-feed')
      ?.text,
    'Studio feature\n\nA press mention.\n\nhttps://example.com/press/hello',
  );
  assert.equal(preview.email, undefined);
});

test('a generated group collection receives the publishing panel and status fields', () => {
  const collection = createSiteCollection({
    label: 'Press',
    path: '/press',
    slug: 'press',
  });
  const names = collection.fields.flatMap((field) =>
    'name' in field && typeof field.name === 'string' ? [field.name] : [],
  );

  assert.ok(names.includes('publishing'));
  assert.ok(names.includes('publishingOverrides'));
  assert.ok(names.includes('facebookPublishedAt'));
  assert.ok(names.includes('linkedinPostId'));
});

test('legacy channels map to the matching default placement', () => {
  assert.equal(defaultPlacementForChannel('facebook', 'posts'), 'facebook-feed');
  assert.equal(defaultPlacementForChannel('instagram', 'posts'), 'instagram-feed');
  assert.equal(defaultPlacementForChannel('linkedin', 'projects'), 'linkedin-feed');
  assert.equal(defaultPlacementForChannel('googleProfile', 'posts'), 'google-updates');
  assert.equal(defaultPlacementForChannel('googleProfile', 'projects'), 'google-photos');
});

after(() => {
  configurePostEmailRenderer(undefined);
});
