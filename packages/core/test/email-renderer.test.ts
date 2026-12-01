import assert from 'node:assert/strict';
import test from 'node:test';
import {
  configurePostEmailRenderer,
  getPostEmailRenderer,
} from '../src/lib/email/renderer.js';

test('core refuses to send post email without a site renderer', () => {
  configurePostEmailRenderer();
  assert.throws(() => getPostEmailRenderer(), /No post email renderer/);
});

test('core uses the complete renderer supplied by the site', async () => {
  configurePostEmailRenderer(async ({ post }) => (unsubscribeUrl) =>
    `<p>${post.title}</p><a href="${unsubscribeUrl}">Unsubscribe</a>`,
  );

  const renderer = getPostEmailRenderer();
  const render = await renderer({
    base: 'https://example.com',
    macros: {},
    payload: {} as never,
    post: { title: 'Site-owned' } as never,
    settings: {} as never,
    template: '',
  });

  assert.equal(
    render('https://example.com/unsubscribe'),
    '<p>Site-owned</p><a href="https://example.com/unsubscribe">Unsubscribe</a>',
  );
  configurePostEmailRenderer();
});
