import assert from 'node:assert/strict';
import test from 'node:test';
import { toProject } from '../src/lib/cms/mappers.js';

const projectBase = {
  id: 'project-1',
  slug: 'a-piece',
  title: 'A piece',
};

test('flattened video media keeps its MIME type and save time', () => {
  const project = toProject({
    ...projectBase,
    image: {
      url: '/api/media/file/clip.mp4?prefix=media',
      alt: 'A clip',
      mimeType: 'video/mp4',
      updatedAt: '2026-12-02T21:00:00.000Z',
      variants: { thumbnail: { url: null }, large: { url: null } },
    },
  });

  assert.equal(project.image?.mimeType, 'video/mp4');
  assert.equal(project.image?.updatedAt, '2026-12-02T21:00:00.000Z');
  // Empty video variant placeholders must not look like real image sizes.
  assert.equal(project.image?.sizes, undefined);
});

test('flattened image media keeps its generated sizes and save time', () => {
  const project = toProject({
    ...projectBase,
    image: {
      url: '/api/media/file/photo.jpg?prefix=media',
      alt: 'A photo',
      mimeType: 'image/jpeg',
      updatedAt: '2026-12-02T20:00:00.000Z',
      variants: {
        thumbnail: { url: '/api/media/file/photo-300x200.jpg', width: 300, height: 200 },
        medium: { url: '/api/media/file/photo-900x600.jpg', width: 900, height: 600 },
      },
    },
  });

  assert.equal(project.image?.updatedAt, '2026-12-02T20:00:00.000Z');
  assert.equal(project.image?.sizes?.medium?.url, '/api/media/file/photo-900x600.jpg');
  assert.equal(project.image?.sizes?.thumbnail?.width, 300);
});

test('media without a save time omits updatedAt', () => {
  const project = toProject({
    ...projectBase,
    image: { url: '/api/media/file/legacy.jpg', alt: 'Legacy' },
  });

  assert.equal(project.image?.updatedAt, undefined);
  assert.equal(project.image?.mimeType, undefined);
});
