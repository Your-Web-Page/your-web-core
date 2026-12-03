/** Assembly helpers that add social publishing to a site's Payload config. */
import type { CollectionConfig, Config, GlobalConfig } from 'payload';
import type { SiteGroup } from '../site-runtime.js';
import type { SocialSiteConfig } from '../../lib/social/types.js';
import { socialAutoPublishHook } from '../../lib/social/auto.js';
import { socialPublishTask } from '../../lib/social/jobs.js';
import { coreAdminComponents } from '../components/paths.js';
import { coreJobs } from '../site-defaults.js';
import {
  SocialConnections,
  SocialEmailSuppressions,
  SocialOAuthStates,
  SocialPosts,
  SocialSettings,
} from './collections.js';
import { createSocialGlobal } from './schema.js';

/** Private state and the readable post log. */
export const socialCollections: CollectionConfig[] = [
  SocialConnections,
  SocialPosts,
  SocialOAuthStates,
  SocialEmailSuppressions,
];

/** The hidden non-secret settings global, plus one template global per group. */
export function socialGlobals(groups: SiteGroup[], site?: SocialSiteConfig): GlobalConfig[] {
  return [
    SocialSettings,
    ...groups
      .map((group) => createSocialGlobal(group, site))
      .filter((global): global is GlobalConfig => Boolean(global)),
  ];
}

/** Add the document action and auto-publish hook to each social group collection. */
export function withSocialCollectionHooks(
  collections: CollectionConfig[],
  groups: SiteGroup[],
): CollectionConfig[] {
  const bySlug = new Map(
    groups.filter((group) => group.social.length).map((group) => [group.collectionSlug, group]),
  );
  return collections.map((collection) => {
    const group = bySlug.get(collection.slug);
    if (!group) return collection;
    const edit = collection.admin?.components?.edit;
    const existingActions = edit?.beforeDocumentControls ?? [];
    const afterChange = collection.hooks?.afterChange ?? [];
    return {
      ...collection,
      admin: {
        ...(collection.admin ?? {}),
        components: {
          ...(collection.admin?.components ?? {}),
          edit: {
            ...(edit ?? {}),
            beforeDocumentControls: [
              ...existingActions,
              {
                path: coreAdminComponents.socialDocumentAction,
                clientProps: {
                  groupKey: group.key,
                  globalSlug: group.socialGlobalSlug,
                },
              },
            ],
          },
        },
      },
      hooks: {
        ...(collection.hooks ?? {}),
        afterChange: [...afterChange, socialAutoPublishHook(group)],
      },
    };
  });
}

/**
 * Regenerate the per-group social globals from the fully built schema.
 *
 * Core's plugins add fields (SEO's `meta.image`, for example) after the base
 * config is assembled. Running this last keeps the image-source picker and the
 * default templates aware of those fields without core naming any of them.
 */
export function refreshSocialGlobals(
  config: Config,
  groups: SiteGroup[],
  site?: SocialSiteConfig,
): Config {
  const bySlug = new Map(
    groups
      .filter((group) => group.social.length && group.collection)
      .map((group) => [group.socialGlobalSlug, group]),
  );
  const globals = (config.globals ?? []).map((global) => {
    const group = bySlug.get(global.slug);
    if (!group) return global;
    const built = (config.collections ?? []).find(
      (collection) => collection.slug === group.collectionSlug,
    );
    const refreshed = createSocialGlobal({ ...group, collection: built ?? group.collection }, site);
    return refreshed ?? global;
  });
  return { ...config, globals };
}

/** Merge the social publish task and core autorun into a site's jobs config. */
export function withSocialJobs(jobs: Config['jobs']): Config['jobs'] {
  const current = jobs ?? coreJobs;
  const tasks = [
    ...(current.tasks ?? []).filter((task) => task?.slug !== 'social-publish'),
    socialPublishTask,
  ];
  return {
    ...current,
    tasks,
    autoRun: current.autoRun ?? coreJobs.autoRun,
  };
}
