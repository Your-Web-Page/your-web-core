import assert from 'node:assert/strict';
import test from 'node:test';
import { defineSite, type SiteDefinition } from '../src/site.js';
import { resetSiteRuntime } from '../src/payload/site-runtime.js';
import {
  DEFAULT_CONTENT_ROUTES,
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
  const routes = DEFAULT_CONTENT_ROUTES;
  assert.equal(sectionPath('projects', routes), '/projects');
  assert.equal(sectionPath('posts', routes, 'a-post'), '/posts/a-post');
  assert.equal(sectionSitemapPath('projects', routes), '/projects-sitemap.xml');
  assert.equal(validateSectionSlug('portfolio'), true);
  assert.match(String(validateSectionSlug('services')), /already used/);
});
