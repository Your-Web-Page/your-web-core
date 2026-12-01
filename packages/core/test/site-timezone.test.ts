import assert from 'node:assert/strict';
import test from 'node:test';
import { getPostPublishedDate } from '../src/lib/seo/news-feed';
import { configureSiteTimeZone } from '../src/lib/site/site-timezone';

test('post dates default to 9am UTC when the site has no timezone', () => {
  configureSiteTimeZone();
  assert.equal(
    getPostPublishedDate('2026-01-02')?.toISOString(),
    '2026-01-02T09:00:00.000Z',
  );
});

test('post dates use the site timezone, including its winter offset', () => {
  configureSiteTimeZone('America/Halifax');
  try {
    assert.equal(
      getPostPublishedDate('2026-01-02')?.toISOString(),
      '2026-01-02T13:00:00.000Z',
    );
  } finally {
    configureSiteTimeZone();
  }
});

test('invalid post dates stay undefined', () => {
  configureSiteTimeZone();
  assert.equal(getPostPublishedDate('not-a-date'), undefined);
});
