import assert from 'node:assert/strict';
import test from 'node:test';
import type { CollectionConfig, GlobalConfig } from 'payload';
import {
  configureSiteRuntime,
  resetSiteRuntime,
  resolveGroup,
} from '../src/payload/site-runtime.js';
import {
  contentRoutesWithDefaults,
  contentSectionKeys,
  feedGroup,
  feedRoute,
  newsSitemapPath,
  sectionSitemapPath,
} from '../src/routing/content-routes.js';
import { configureFixtureSite } from './fixtures/site.js';

configureFixtureSite();

const collection = (slug: string): CollectionConfig =>
  ({ slug, fields: [{ name: 'slug', type: 'text' }] }) as CollectionConfig;

const landing = (slug: string): GlobalConfig => ({ slug, fields: [] }) as GlobalConfig;

test('the declared groups drive the section keys and the feed route', () => {
  assert.deepEqual(contentSectionKeys(), [
    'projects',
    'posts',
    'services',
    'testimonials',
    'faqs',
  ]);
  assert.equal(feedGroup()?.key, 'posts');

  const routes = contentRoutesWithDefaults(null);
  assert.equal(feedRoute(routes)?.slug, 'posts');
  assert.equal(newsSitemapPath(routes), '/posts-news-sitemap.xml');
});

test('an empty runtime has no sections, routes or news sitemap', () => {
  resetSiteRuntime();
  try {
    assert.deepEqual(contentSectionKeys(), []);
    assert.deepEqual(contentRoutesWithDefaults(null), {});
    assert.equal(feedGroup(), undefined);
    assert.equal(newsSitemapPath({}), undefined);
  } finally {
    configureFixtureSite();
  }
});

test('a custom feed group names the news sitemap after its own slug', () => {
  configureSiteRuntime({
    pageSlug: 'pages',
    page: collection('pages'),
    groups: [
      {
        key: 'press',
        label: 'Press',
        singularLabel: 'Press item',
        pluralLabel: 'Press',
        slug: 'newsroom',
        feed: true,
        page: landing('press-page'),
        collection: collection('press'),
      },
    ],
  });

  try {
    const routes = contentRoutesWithDefaults(null);
    assert.equal(feedGroup()?.key, 'press');
    assert.equal(feedRoute(routes)?.label, 'Press');
    assert.equal(newsSitemapPath(routes), '/newsroom-news-sitemap.xml');
    assert.equal(sectionSitemapPath('press', routes), '/newsroom-sitemap.xml');
  } finally {
    configureFixtureSite();
  }
});

test('only one group may drive the dated surfaces', () => {
  assert.throws(
    () =>
      configureSiteRuntime({
        pageSlug: 'pages',
        groups: [
          {
            key: 'posts',
            feed: true,
            page: landing('posts-page'),
            collection: collection('posts'),
          },
          {
            key: 'press',
            feed: true,
            page: landing('press-page'),
            collection: collection('press'),
          },
        ],
      }),
    /Only one group may set `feed: true`/,
  );
  configureFixtureSite();
});

test('per-entry pages are inferred from a slug or title field', () => {
  const detail = (fields: unknown[]) =>
    resolveGroup({
      page: landing('custom-page'),
      collection: { slug: 'custom', fields } as never,
    }).detail;

  assert.equal(detail([{ name: 'slug', type: 'text' }]), true);
  assert.equal(detail([{ name: 'title', type: 'text' }]), true);
  assert.equal(detail([{ name: 'keyId', type: 'text' }]), false);
  assert.equal(detail([]), false);

  // A partial collection config must not throw while it is being assembled.
  assert.equal(
    resolveGroup({ page: landing('custom-page'), collection: {} as never }).detail,
    false,
  );
});
