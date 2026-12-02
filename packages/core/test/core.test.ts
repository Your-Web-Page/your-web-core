import assert from 'node:assert/strict';
import test from 'node:test';
import { defineSite, type SiteDefinition } from '../src/site.js';
import { configureSiteRuntime, resetSiteRuntime } from '../src/payload/site-runtime.js';
import {
  contentRoutesWithDefaults,
  sectionPath,
  sectionSitemapPath,
  validateSectionSlug,
} from '../src/routing/content-routes.js';

test('defineSite returns the site definition unchanged', () => {
  const site = {
    brand: 'Example',
    page: { slug: 'pages', fields: [] },
    groupCollection: [],
  } as unknown as SiteDefinition;
  assert.equal(defineSite(site), site);
  // defineSite installs a process-wide runtime; do not leak an empty one into
  // the route-model test that follows.
  resetSiteRuntime();
});

test('the section route model is owned by core', () => {
  configureSiteRuntime({
    pageSlug: 'pages',
    page: { slug: 'pages', fields: [] } as never,
    groups: [
      {
        key: 'projects',
        page: { slug: 'projects-page' } as never,
        collection: {
          slug: 'projects',
          fields: [{ name: 'slug', type: 'text' }],
        } as never,
      },
      {
        key: 'posts',
        page: { slug: 'posts-page' } as never,
        collection: {
          slug: 'posts',
          fields: [{ name: 'slug', type: 'text' }],
        } as never,
      },
      {
        key: 'services',
        page: { slug: 'services-page' } as never,
        collection: {
          slug: 'services',
          fields: [{ name: 'slug', type: 'text' }],
        } as never,
      },
    ],
  });
  const routes = contentRoutesWithDefaults(null);
  assert.equal(sectionPath('projects', routes), '/projects');
  assert.equal(sectionPath('posts', routes, 'a-post'), '/posts/a-post');
  assert.equal(sectionSitemapPath('projects', routes), '/projects-sitemap.xml');
  assert.equal(validateSectionSlug('portfolio'), true);
  assert.match(String(validateSectionSlug('services')), /already used/);
  resetSiteRuntime();
});
