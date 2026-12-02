import assert from 'node:assert/strict';
import test from 'node:test';
import { postCategoryCache } from '../src/lib/cms/postCategoriesCache.js';

test('the post-category cache is keyed and tagged by its taxonomy collection', () => {
  assert.deepEqual(postCategoryCache('post-categories'), {
    keyParts: ['cms-post-categories', 'post-categories'],
    tags: ['collection-post-categories'],
  });

  // A site that renames or replaces categories starts from a different key and
  // tags the writes of the new collection.
  assert.deepEqual(postCategoryCache('topics'), {
    keyParts: ['cms-post-categories', 'topics'],
    tags: ['collection-topics'],
  });
});
