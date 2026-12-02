/**
 * Cache identity for the post-category reader.
 *
 * The reader follows the feed group's taxonomy collection, which is only known
 * once the site runtime is installed. Keeping the key and tag here makes that
 * identity explicit and testable, and lets a category rename start from a new
 * cache entry while writes invalidate `collection-<slug>`.
 */

/** Key parts and tags for one taxonomy collection's category list. */
export interface PostCategoryCacheIdentity {
  keyParts: string[];
  tags: string[];
}

/** Build the cache identity for the given taxonomy collection. */
export function postCategoryCache(collection: string): PostCategoryCacheIdentity {
  return {
    keyParts: ['cms-post-categories', collection],
    tags: [`collection-${collection}`],
  };
}
