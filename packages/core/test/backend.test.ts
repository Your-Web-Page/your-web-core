import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { GET as coreApiGet, POST as coreApiPost } from '../src/lib/http/api.js';
import { getPayloadConfig, registerPayloadConfig } from '../src/payload/config-registry.js';
import { resolveImageUrl, resolveMediaForDisplay } from '../src/lib/media/media.js';
import {
  filterPublicSearchDocuments,
  GET as searchGet,
  resolveSearchDocument,
  type PublicSearchDocument,
} from '../src/lib/http/routes/search.js';
import { GET as adminSessionGet } from '../src/lib/http/routes/admin-session.js';
import { POST as subscribePost } from '../src/lib/http/routes/posts-subscribe.js';
import { GET as instagramImageGet } from '../src/lib/http/routes/socials-instagram-image.js';

test('core exports the Next route handlers the site mounts', () => {
  for (const handler of [searchGet, adminSessionGet, subscribePost, instagramImageGet]) {
    assert.equal(typeof handler, 'function');
  }
});

test('the universal custom API returns 404 for unknown paths', async () => {
  const response = await coreApiGet(
    new NextRequest('https://example.com/api/core/not-a-route'),
    { params: Promise.resolve({ slug: ['not-a-route'] }) },
  );
  assert.equal(response.status, 404);
});

test('the custom API registry returns 405 with the allowed method', async () => {
  const response = await coreApiPost(
    new NextRequest('https://example.com/api/core/search', { method: 'POST' }),
    { params: Promise.resolve({ slug: ['search'] }) },
  );
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('Allow'), 'GET');
});

test('one Payload catch-all exposes REST and GraphQL methods', async () => {
  const { createPayloadApiHandlers } = await import('../src/payload/api.js');
  const routes = createPayloadApiHandlers(Promise.resolve({ collections: [], globals: [] } as never));
  for (const method of ['GET', 'POST', 'DELETE', 'PATCH', 'PUT', 'OPTIONS']) {
    assert.equal(typeof routes[method as keyof typeof routes], 'function');
  }
});

test('the active Payload config can be registered and resolved once', async () => {
  const config = { collections: [], globals: [] };
  registerPayloadConfig(config as never);
  assert.equal(await getPayloadConfig(), config);
});

test('search resolves a legacy FAQ index row into a linkable result', async () => {
  const categoryId = '507f1f77bcf86cd799439011';
  const payload = {
    findByID: async ({ collection, id }: { collection: string; id: string }) => {
      if (collection === 'faq-categories') {
        assert.equal(id, categoryId);
        return { id, title: 'Embroidery' };
      }

      assert.equal(collection, 'faqs');
      assert.equal(id, 'faq-1');
      return {
        id,
        _status: 'published',
        question: 'Do you ship outside Canada?',
        keyId: 'shipping',
        category: categoryId,
        createdBy: 'internal-user',
        answer: {
          root: {
            children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Yes.' }] }],
          },
        },
      };
    },
  };

  const result = await resolveSearchDocument(
    { id: 'search-1', doc: { relationTo: 'faqs', value: 'faq-1' } },
    payload as never,
  );

  assert.equal(result?.title, 'Do you ship outside Canada?');
  assert.equal(result?.slug, 'shipping');
  assert.equal(result?.excerpt, 'Yes.');
  assert.equal(result?.category, 'Embroidery');
  assert.deepEqual(Object.keys(result ?? {}).sort(), [
    'category',
    'excerpt',
    'id',
    'publishDate',
    'readTime',
    'sections',
    'slug',
    'tags',
    'title',
  ]);
});

test('search maps a project type and tag rows into the public shape', async () => {
  const projectTypeId = '507f1f77bcf86cd799439012';
  const payload = {
    findByID: async ({ collection, id }: { collection: string; id: string }) => {
      if (collection === 'project-types') {
        assert.equal(id, projectTypeId);
        return { id, title: 'Embroidery' };
      }

      assert.equal(collection, 'projects');
      assert.equal(id, 'project-1');
      return {
        id,
        _status: 'published',
        title: 'Little Lady',
        slug: 'little-lady',
        type: projectTypeId,
        tags: [{ tag: 'baby' }, { tag: 'embroidery' }],
        summary: { root: { children: [{ type: 'text', text: 'A onesie.' }] } },
      };
    },
  };

  const result = await resolveSearchDocument(
    { id: 'search-2', doc: { relationTo: 'projects', value: 'project-1' } },
    payload as never,
  );

  assert.equal(result?.title, 'Little Lady');
  assert.equal(result?.category, 'Embroidery');
  assert.deepEqual(result?.tags, ['baby', 'embroidery']);
  assert.equal(Object.hasOwn(result ?? {}, '_status'), false);
});

test('search filters stale non-post rows by query and normalized category', () => {
  const result = (overrides: Partial<PublicSearchDocument>): PublicSearchDocument => ({
    id: '1',
    title: 'What items can you embroider?',
    slug: 'what-can-be-embroidered',
    category: 'Embroidery',
    excerpt: 'Caps, hats and beanies.',
    tags: ['Caps'],
    publishDate: '',
    readTime: 5,
    sections: [],
    ...overrides,
  });
  const docs = [
    result({}),
    result({
      id: '2',
      title: 'Little Lady',
      slug: 'little-lady',
      category: 'Embroidery',
      tags: ['Baby'],
    }),
    result({ id: '3', title: 'Tailoring', slug: 'tailoring', category: 'Tailoring' }),
  ];

  assert.equal(filterPublicSearchDocuments(docs, 'what', 'all').length, 1);
  assert.equal(filterPublicSearchDocuments(docs, 'LITTLE', '').length, 1);
  assert.equal(filterPublicSearchDocuments(docs, '', 'embroidery').length, 2);
  assert.equal(filterPublicSearchDocuments(docs, 'missing', '').length, 0);
});

test('search omits drafts and rows with no usable title or slug', async () => {
  const payload = {
    findByID: async () => ({ id: 'draft-1', _status: 'draft', title: 'Draft', slug: 'draft' }),
  };

  assert.equal(
    await resolveSearchDocument(
      { id: 'search-1', doc: { relationTo: 'projects', value: 'draft-1' } },
      payload as never,
    ),
    null,
  );
  assert.equal(await resolveSearchDocument({ id: 'search-2' }, payload as never), null);
});

test('media resolution prefers Payload 4 variants over the original', () => {
  const media = {
    url: '/api/media/file/photo.jpg?prefix=media',
    width: 4000,
    height: 3000,
    variants: {
      medium: { url: '/api/media/file/photo-900x675.jpg', width: 900, height: 675 },
    },
  };

  assert.equal(resolveImageUrl(media, 'medium'), '/api/media/file/photo-900x675.jpg');
  assert.equal(resolveMediaForDisplay(media, 'card').src, '/api/media/file/photo-900x675.jpg');
});

test('media resolution falls back to legacy sizes and then the original', () => {
  const legacy = {
    url: '/api/media/file/legacy.jpg',
    sizes: { medium: { url: '/api/media/file/legacy-900x600.jpg', width: 900, height: 600 } },
  };
  assert.equal(resolveMediaForDisplay(legacy, 'card').src, '/api/media/file/legacy-900x600.jpg');

  const unsized = { url: '/api/media/file/unsized.jpg', width: 1200, height: 800 };
  assert.equal(resolveMediaForDisplay(unsized, 'card').src, '/api/media/file/unsized.jpg');
});
