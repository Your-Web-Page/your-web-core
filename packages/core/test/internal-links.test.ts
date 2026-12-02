import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeCmsLinks } from '../src/payload/seed/lib/internal-links.js';
import { configureFixtureSite } from './fixtures/site.js';

// Link normalization follows the declared site runtime and no block names.
configureFixtureSite();

test('normalizeCmsLinks upgrades links in any page field, not just layout', async () => {
  const updates: any[] = [];
  const payload: any = {
    find: async ({ collection }: { collection: string }) => {
      if (collection === 'pages') {
        return {
          docs: [
            {
              id: 'page-home',
              title: 'Home',
              featured: [
                {
                  type: 'external',
                  url: '/services/tailoring',
                  label: 'Tailoring',
                },
              ],
            },
          ],
        };
      }
      if (collection === 'services') {
        return { docs: [{ id: 'service-tailoring', slug: 'tailoring' }] };
      }
      return { docs: [] };
    },
    findGlobal: async () => null,
    update: async (args: any) => {
      updates.push(args);
      return args.data;
    },
  };

  const report = await normalizeCmsLinks(payload, { apply: true });

  assert.deepEqual(report.changes, [
    {
      collection: 'pages',
      where: 'Home · featured[0]',
      from: '/services/tailoring',
      to: '/services/tailoring',
      relationTo: 'services',
      id: 'service-tailoring',
    },
  ]);

  const update = updates.find((item) => item.collection === 'pages');
  assert.equal(update.id, 'page-home');
  assert.equal(update.data._status, 'published');
  assert.equal(update.data.featured[0].type, 'internal');
  assert.deepEqual(update.data.featured[0].internal, {
    relationTo: 'services',
    value: 'service-tailoring',
  });
  assert.equal('layout' in update.data, false);
});

test('normalizeCmsLinks leaves page system fields untouched', async () => {
  const payload: any = {
    find: async ({ collection }: { collection: string }) => ({
      docs:
        collection === 'pages'
          ? [
              {
                id: 'page-home',
                title: 'Home',
                createdAt: '/services/tailoring',
                updatedAt: '/services/tailoring',
                _status: 'published',
              },
            ]
          : collection === 'services'
            ? [{ id: 'service-tailoring', slug: 'tailoring' }]
            : [],
    }),
    findGlobal: async () => null,
    update: async () => {
      throw new Error('system fields must not be rewritten');
    },
  };

  const report = await normalizeCmsLinks(payload, { apply: true });
  assert.deepEqual(report.changes, []);
});
