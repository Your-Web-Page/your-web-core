/** Shared check for the Posts `email-feed` placement. */
import type { Post } from '../../payload-types.js';
import {
  resolvePublishingPolicy,
  type EntryPublishingPolicy,
  type GroupPublishingPolicy,
} from './policy.js';
import { defaultGroupPolicy } from './defaults.js';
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
  groupPolicy?: GroupPublishingPolicy,
): boolean {
  const policy =
    groupPolicy ??
    defaultGroupPolicy('posts', getCollectionPublishingPolicy('posts'));

  // The CMS group switch is authoritative. A per-entry or per-send override
  // may opt out, but must not bypass an explicitly disabled group.
  if (groupPolicy?.email?.enabled === false) return false;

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
