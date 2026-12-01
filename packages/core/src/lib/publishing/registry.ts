/**
 * Runtime registry for site-supplied publishing defaults.
 *
 * `createPayloadConfig` registers the policies before Payload builds its schema;
 * server routes and admin previews read the same map so a preview cannot use a
 * different default from the publish request.
 */
import type { GroupPublishingPolicy } from './policy.js';

let policies: Readonly<Record<string, GroupPublishingPolicy>> = {};

/** Replace the registered per-collection publishing defaults. */
export function registerCollectionPublishingPolicies(
  value: Record<string, GroupPublishingPolicy> | undefined,
): void {
  policies = value ? { ...value } : {};
}

/** The policy for a collection, or undefined when the site did not configure it. */
export function getCollectionPublishingPolicy(
  collection: string,
): GroupPublishingPolicy | undefined {
  return policies[collection];
}

/** Every registered collection policy, for diagnostics and tests. */
export function getCollectionPublishingPolicies(): Readonly<
  Record<string, GroupPublishingPolicy>
> {
  return policies;
}
