/** Shared check for the Posts `email-feed` placement. */
import type { Post } from '../../payload-types.js';
import {
  resolvePublishingPolicy,
  type EntryPublishingPolicy,
} from './policy.js';
import { getCollectionPublishingPolicy } from './registry.js';

/**
 * Whether the current site policy allows email for this Post.
 *
 * Sites that have not configured `collectionPublishing.posts` keep the legacy
 * behaviour (email is allowed). Once a policy exists, an omitted or disabled
 * `email-feed` placement blocks every caller, including MCP.
 */
export function isPostEmailPlacementEnabled(
  posts: Pick<Post, 'title'> & {
    publishingOverrides?: EntryPublishingPolicy | null;
  },
): boolean {
  const policy = getCollectionPublishingPolicy('posts');
  if (!policy) return true;

  const plan = resolvePublishingPolicy({
    content: { title: posts.title },
    entry: posts.publishingOverrides ?? null,
    group: policy,
  });

  return Boolean(
    plan.placements.find((placement) => placement.placement === 'email-feed')
      ?.enabled,
  );
}
