import assert from 'node:assert/strict';
import test from 'node:test';
import {
  configureSiteRuntime,
  declaredTaxonomyCollections,
  getSiteRuntime,
  relatedCollectionsFor,
  taxonomyRelationFor,
  taxonomyRelationsFor,
} from '../src/payload/site-runtime.js';
import { cmsCollectionRevalidationPlan } from '../src/lib/cache/cms-cache.js';
import { contentRoutesWithDefaults } from '../src/lib/routing/content-routes.js';
import { wipeSeedCollections } from '../src/payload/seed/lib/wipe.js';
import type { SeedTotals } from '../src/payload/seed/pack.js';
import { configureFixtureSite } from './fixtures/site.js';

configureFixtureSite();

/** The fixture pack's declared totals, keyed by group and taxonomy slug. */
const totals: SeedTotals = {
  services: 1,
  'project-types': 1,
  projects: 1,
  'post-categories': 1,
  posts: 1,
  'faq-categories': 1,
  faqs: 1,
  'testimonial-sources': 1,
  testimonials: 1,
  macros: 1,
  pages: 1,
  forms: 1,
};

test('taxonomy relationships are derived from the declared group collections', () => {
  assert.deepEqual(taxonomyRelationFor('projects'), {
    field: 'relation1',
    collection: 'project-types',
  });
  assert.deepEqual(taxonomyRelationFor('posts'), {
    field: 'relation1',
    collection: 'post-categories',
  });
  assert.deepEqual(taxonomyRelationFor('testimonials'), {
    field: 'relation1',
    collection: 'testimonial-sources',
  });
  assert.deepEqual(taxonomyRelationFor('faqs'), {
    field: 'relation1',
    collection: 'faq-categories',
  });

  // A group without a relationship has no taxonomy, and core does not invent
  // one from a built-in section list.
  assert.deepEqual(taxonomyRelationsFor('services'), []);
  assert.equal(taxonomyRelationFor('pages'), undefined);

  assert.deepEqual(declaredTaxonomyCollections(), [
    'project-types',
    'post-categories',
    'testimonial-sources',
    'faq-categories',
  ]);
});

test('the seed wipe covers declared taxonomies without a core collection list', async () => {
  const visited: string[] = [];
  const payload = {
    find: async ({ collection }: { collection: string }) => {
      visited.push(collection);
      return { docs: [] };
    },
  };

  await wipeSeedCollections(payload as never, totals);

  assert.deepEqual(visited, [
    'form-submissions',
    'macros',
    'forms',
    'project-types',
    'post-categories',
    'testimonial-sources',
    'faq-categories',
    'pages',
    'projects',
    'posts',
    'services',
    'testimonials',
    'faqs',
  ]);
});

test('an upload relation is an asset, not a taxonomy', () => {
  configureSiteRuntime({
    pageSlug: 'pages',
    groups: [
      {
        key: 'projects',
        page: { slug: 'projects-page', fields: [] } as never,
        collection: {
          slug: 'projects',
          fields: [
            { name: 'logo', type: 'upload', relationTo: 'brand-assets' },
            { name: 'type', type: 'relationship', relationTo: 'project-types' },
          ],
        } as never,
      },
    ],
  });

  assert.deepEqual(taxonomyRelationsFor('projects'), [
    { field: 'type', collection: 'project-types' },
  ]);
  assert.deepEqual(declaredTaxonomyCollections(), ['project-types']);

  configureFixtureSite();
});

test('declared taxonomy collections filter relationships and keep their order', () => {
  configureSiteRuntime({
    pageSlug: 'pages',
    groups: [
      {
        key: 'projects',
        page: { slug: 'projects-page', fields: [] } as never,
        taxonomies: [
          { slug: 'project-types' } as never,
          { slug: 'project-tags' } as never,
        ],
        collection: {
          slug: 'projects',
          fields: [
            { name: 'client', type: 'relationship', relationTo: 'clients' },
            { name: 'tag', type: 'relationship', relationTo: 'project-tags' },
            { name: 'type', type: 'relationship', relationTo: 'project-types' },
          ],
        } as never,
      },
    ],
  });

  // The site's list, not the collection's field order, decides which
  // relationships are taxonomies and which one singular readers use first.
  assert.deepEqual(getSiteRuntime().groups[0].taxonomies, ['project-types', 'project-tags']);
  assert.deepEqual(taxonomyRelationsFor('projects'), [
    { field: 'type', collection: 'project-types' },
    { field: 'tag', collection: 'project-tags' },
  ]);
  assert.deepEqual(taxonomyRelationFor('projects'), {
    field: 'type',
    collection: 'project-types',
  });
  assert.deepEqual(declaredTaxonomyCollections(), ['project-types', 'project-tags']);

  configureFixtureSite();
});

test('a declared taxonomy counts even without a detected relationship', () => {
  configureSiteRuntime({
    pageSlug: 'pages',
    groups: [
      {
        key: 'projects',
        page: { slug: 'projects-page', fields: [] } as never,
        taxonomies: [{ slug: 'project-types' } as never],
        collection: { slug: 'projects', fields: [] } as never,
      },
    ],
  });

  // No field means no singular label source, but the declaration still owns
  // the collection for cache tags, link exclusion and seed reporting.
  assert.deepEqual(taxonomyRelationsFor('projects'), []);
  assert.deepEqual(declaredTaxonomyCollections(), ['project-types']);
  assert.deepEqual(relatedCollectionsFor(getSiteRuntime().groups[0]), ['project-types']);

  // Cache invalidation follows the declaration too: a taxonomy write clears
  // the group that owns it even without a detected field.
  const plan = cmsCollectionRevalidationPlan(
    'project-types',
    {},
    contentRoutesWithDefaults(null),
  );
  assert.ok(plan.tags.includes('collection-projects'));

  configureFixtureSite();
});

test('an explicit empty taxonomy list declares no taxonomy', () => {
  configureSiteRuntime({
    pageSlug: 'pages',
    groups: [
      {
        key: 'projects',
        page: { slug: 'projects-page', fields: [] } as never,
        taxonomies: [],
        collection: {
          slug: 'projects',
          fields: [{ name: 'type', type: 'relationship', relationTo: 'project-types' }],
        } as never,
      },
    ],
  });

  assert.deepEqual(taxonomyRelationsFor('projects'), []);
  assert.deepEqual(declaredTaxonomyCollections(), []);

  configureFixtureSite();
});

test('the seed wipe leaves a non-seeded related collection alone', async () => {
  configureSiteRuntime({
    pageSlug: 'pages',
    groups: [
      {
        key: 'projects',
        page: { slug: 'projects-page', fields: [] } as never,
        collection: {
          slug: 'projects',
          fields: [
            { name: 'logo', type: 'upload', relationTo: 'brand-assets' },
            { name: 'type', type: 'relationship', relationTo: 'project-types' },
          ],
        } as never,
      },
    ],
  });

  const visited: string[] = [];
  const payload = {
    find: async ({ collection }: { collection: string }) => {
      visited.push(collection);
      return { docs: [] };
    },
  };
  await wipeSeedCollections(payload as never, {
    pages: 1,
    projects: 1,
    'project-types': 1,
    macros: 1,
    forms: 1,
  });

  assert.ok(!visited.includes('brand-assets'));
  assert.ok(!visited.includes('testimonial-sources'));
  assert.ok(visited.includes('project-types'));

  configureFixtureSite();
});
