import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertValidSiteCollections,
  createSiteCollection,
  siteCollectionSeoUrl,
  siteCollectionUsesRedirects,
  siteCollectionUsesSeo,
} from '../src/payload/site-collections.js';
import {
  registerSiteCollectionPaths,
  siteCollectionPathRoots,
  siteCollectionRoot,
} from '../src/payload/site-collection-paths.js';
import { validatePageSlug } from '../src/payload/fields/slug.js';
import { validateSectionSlug } from '../src/routing/content-routes.js';

test('a site collection gets the shared entry schema and admin group', () => {
  const collection = createSiteCollection({
    slug: 'press',
    label: 'Press',
  });

  assert.equal(collection.slug, 'press');
  assert.deepEqual(collection.labels, { singular: 'Press', plural: 'Press' });
  assert.equal(collection.admin?.group, 'Press');
  assert.equal(collection.admin?.useAsTitle, 'title');
  assert.equal(collection.access?.read?.({} as never), true);
  assert.equal(typeof collection.access?.create, 'function');

  const fields = collection.fields as Array<{ name?: string; type?: string }>;
  assert.deepEqual(
    fields.flatMap((field) => (field.name ? [field.name] : [])),
    [
      'title',
      'summary',
      'image',
      'body',
      'sortOrder',
      'publishing',
      'publishingOverrides',
      'lastSentAt',
      'facebookPostId',
      'facebookPublishedAt',
      'facebookStoryPostId',
      'facebookStoryPublishedAt',
      'instagramPostId',
      'instagramPublishedAt',
      'instagramStoryPostId',
      'instagramStoryPublishedAt',
      'googleProfilePostId',
      'googleProfilePublishedAt',
      'googleUpdatesPostId',
      'googleUpdatesPublishedAt',
      'googlePhotosPostId',
      'googlePhotosPublishedAt',
      'linkedinPostId',
      'linkedinPublishedAt',
      'slug',
    ],
  );
  assert.equal(collection.hooks?.beforeValidate?.length, 1);

  const publishing = fields.find((field) => field.name === 'publishingOverrides') as any;
  assert.equal(publishing.fields[0].name, 'enabled');
  assert.equal(
    publishing.fields.some((field: any) => field.name === 'email'),
    false,
  );
  const placementOverrides = publishing.fields.find(
    (field: any) => field.name === 'placements',
  );
  assert.deepEqual(
    placementOverrides.fields[0].options.map((option: any) => option.value),
    [
      'facebook-feed',
      'facebook-story',
      'instagram-feed',
      'instagram-story',
      'google-updates',
      'google-photos',
      'linkedin-feed',
      'email-feed',
    ],
  );
});

test('a site field replaces the matching default without duplicating it', () => {
  const collection = createSiteCollection({
    slug: 'galleries',
    label: 'Galleries',
    singularLabel: 'Gallery',
    defaults: 'minimal',
    fields: [
      { name: 'title', type: 'text', required: true },
      { name: 'cover', type: 'upload', relationTo: 'media' },
    ],
  });

  assert.deepEqual(collection.labels, { singular: 'Gallery', plural: 'Galleries' });
  const fields = collection.fields as Array<{ name?: string }>;
  assert.deepEqual(
    fields.flatMap((field) => (field.name ? [field.name] : [])),
    [
      'title',
      'cover',
      'publishing',
      'publishingOverrides',
      'lastSentAt',
      'facebookPostId',
      'facebookPublishedAt',
      'facebookStoryPostId',
      'facebookStoryPublishedAt',
      'instagramPostId',
      'instagramPublishedAt',
      'instagramStoryPostId',
      'instagramStoryPublishedAt',
      'googleProfilePostId',
      'googleProfilePublishedAt',
      'googleUpdatesPostId',
      'googleUpdatesPublishedAt',
      'googlePhotosPostId',
      'googlePhotosPublishedAt',
      'linkedinPostId',
      'linkedinPublishedAt',
      'slug',
    ],
  );
});

test('a site can replace the generated publishing field', () => {
  const collection = createSiteCollection({
    slug: 'press',
    label: 'Press',
    defaults: 'minimal',
    fields: [{ name: 'publishingOverrides', type: 'json' }],
  });
  const fields = collection.fields as Array<{ name?: string; type?: string }>;
  assert.deepEqual(
    fields.filter((field) => field.name === 'publishingOverrides').map((field) => field.type),
    ['json'],
  );
});

test('a site collection can keep its own access and versions', () => {
  const collection = createSiteCollection({
    slug: 'private-notes',
    label: 'Notes',
    defaults: 'minimal',
    access: { read: () => false },
    versions: { drafts: true },
    timestamps: false,
  });

  assert.equal(collection.access?.read?.({} as never), false);
  assert.deepEqual(collection.versions, { drafts: true });
  assert.equal(collection.timestamps, false);
});

test('duplicate slugs and public paths fail before the schema is built', () => {
  assert.doesNotThrow(() =>
    assertValidSiteCollections([
      { slug: 'press', label: 'Press', path: '/press' },
      { slug: 'galleries', label: 'Galleries', path: '/galleries' },
    ]),
  );
  assert.throws(
    () => assertValidSiteCollections([{ slug: 'pages', label: 'Pages' }], ['pages']),
    /collides with an existing collection/,
  );
  assert.throws(
    () =>
      assertValidSiteCollections([
        { slug: 'press', label: 'Press', path: '/press' },
        { slug: 'news', label: 'News', path: '/press/archive' },
      ]),
    /both own \/press/,
  );
  assert.throws(
    () =>
      assertValidSiteCollections(
        [{ slug: 'offers', label: 'Offers', path: '/services' }],
        [],
        ['services'],
      ),
    /reserved by a core route/,
  );
  assert.throws(
    () =>
      assertValidSiteCollections([
        {
          slug: 'offers',
          label: 'Offers',
          publishing: { placements: { 'pinterest-feed': { enabled: true } } as never },
        },
      ]),
    /unknown publishing placement/,
  );
});

test('public paths opt into SEO and redirects and generate detail URLs', () => {
  const definition = {
    slug: 'press',
    label: 'Press',
    path: '/press',
  };
  assert.equal(siteCollectionUsesSeo(definition), true);
  assert.equal(siteCollectionUsesRedirects(definition), true);
  assert.equal(
    siteCollectionSeoUrl(definition, 'https://example.com', { slug: 'launch' }),
    'https://example.com/press/launch',
  );
  assert.equal(siteCollectionUsesSeo({ ...definition, seo: false }), false);
  assert.equal(siteCollectionUsesRedirects({ ...definition, redirects: false }), false);
  assert.equal(siteCollectionSeoUrl(definition, 'https://example.com', {}), undefined);
});

test('site collection paths are reserved from the Pages slug space', () => {
  registerSiteCollectionPaths(['/locations', '/learn/galleries']);
  assert.deepEqual(siteCollectionPathRoots().sort(), ['learn', 'locations']);
  assert.equal(siteCollectionRoot('/locations/charlottetown'), 'locations');
  assert.match(String(validatePageSlug('locations')), /reserved/);
  assert.match(String(validatePageSlug('learn/galleries')), /reserved/);
  assert.match(String(validateSectionSlug('locations')), /site collection/);
  assert.equal(validatePageSlug('about'), true);
  registerSiteCollectionPaths([]);
});
