import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findSeedCountMismatches,
  verifyPayloadSeed,
  verifySeedPack,
} from '../src/payload/seed/lib/status.js';
import type { SeedTotals } from '../src/payload/seed/pack.js';
import { configureFixtureSite } from './fixtures/site.js';

// Seed verification counts the site's declared groups.
configureFixtureSite();

const totals: SeedTotals = {
  services: 3,
  projectTypes: 2,
  projects: 7,
  postCategories: 4,
  posts: 9,
  faqCategories: 3,
  faqs: 16,
  testimonials: 19,
  macros: 9,
  pages: 9,
  forms: 1,
};

test('seed count mismatches report every missing or extra count', () => {
  assert.deepEqual(findSeedCountMismatches(totals, totals), []);

  const mismatches = findSeedCountMismatches(
    { ...totals, posts: 8, testimonials: 20 },
    totals,
  );
  assert.deepEqual(mismatches, [
    'posts expected 9, got 8',
    'testimonials expected 19, got 20',
  ]);
});

test('verifyPayloadSeed checks both the search index and section layouts', async () => {
  const byCollection: Record<string, number> = {
    services: 3,
    'project-types': 2,
    projects: 7,
    'post-categories': 4,
    posts: 9,
    'faq-categories': 3,
    faqs: 16,
    testimonials: 19,
    macros: 9,
    pages: 9,
    forms: 1,
  };
  const payload: any = {
    count: async ({ collection }: { collection: string }) => ({
      totalDocs:
        collection === 'search'
          ? totals.pages +
            totals.services +
            totals.projects +
            totals.posts +
            totals.faqs +
            totals.testimonials
          : byCollection[collection],
    }),
    findGlobal: async () => ({ layout: [{ blockType: 'hero' }] }),
  };

  const exact = await verifyPayloadSeed(payload, totals);
  assert.deepEqual(exact.mismatches, []);
  assert.deepEqual(exact.status.counts, totals);

  const broken: any = {
    ...payload,
    count: async ({ collection }: { collection: string }) => ({
      totalDocs: collection === 'search' ? 1 : byCollection[collection],
    }),
    findGlobal: async () => ({ layout: [] }),
  };
  const result = await verifyPayloadSeed(broken, totals);
  assert.ok(result.mismatches.some((message) => message.startsWith('search expected')));
  assert.ok(
    result.mismatches.every((message) =>
      message.endsWith('has no seeded layout') ||
      message.startsWith('search expected'),
    ),
  );
});

test('verifySeedPack includes site-owned exactness failures', async () => {
  const payload: any = {
    count: async ({ collection }: { collection: string }) => ({
      totalDocs:
        collection === 'search'
          ? totals.pages +
            totals.services +
            totals.projects +
            totals.posts +
            totals.faqs +
            totals.testimonials
          : 0,
    }),
    findGlobal: async () => ({ layout: [] }),
  };
  const pack: any = {
    totals,
    verify: async () => ['site check failed'],
  };

  const result = await verifySeedPack(payload, pack);
  assert.ok(result.mismatches.includes('site check failed'));
  assert.ok(result.mismatches.some((message) => message.startsWith('services expected')));
});
