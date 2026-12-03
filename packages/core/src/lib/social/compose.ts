/** Turn one group document into draft (or failed) social post records. */
import type { Payload } from 'payload';
import type { SiteGroup } from '../../payload/site-runtime.js';
import { channelTemplate } from './channels.js';
import { renderSocialPost } from './render.js';
import { manualIdempotencyKey } from './idempotency.js';
import {
  createSocialPostRecord,
  documentIsDraft,
  documentTitle,
  type SocialPostRecord,
} from './posts.js';
import { SOCIAL_CHANNEL_BY_KEY, type SocialChannelKey, type SocialSiteConfig } from './types.js';
import { getSocialSettings } from './settings.js';
import { getSocialSite } from './runtime.js';

/** Read one group's template global. */
export async function loadSocialGlobal(
  payload: Payload,
  group: SiteGroup,
): Promise<Record<string, unknown> | null> {
  if (!group.socialGlobalSlug) return null;
  return payload
    .findGlobal({ slug: group.socialGlobalSlug as never, depth: 0, overrideAccess: true })
    .then((doc) => (doc ?? {}) as Record<string, unknown>)
    .catch(() => null);
}

/** One composed post and whether its row was newly created. */
export interface ComposedPost {
  post: SocialPostRecord;
  created: boolean;
  errors: string[];
  warnings: string[];
}

/** Compose one channel for one document. */
export async function composeSocialPost(args: {
  payload: Payload;
  group: SiteGroup;
  document: Record<string, unknown>;
  channel: SocialChannelKey;
  template: Record<string, unknown>;
  origin: string;
  auto?: boolean;
  site?: SocialSiteConfig;
  createdBy?: string | number;
  idempotencyKey?: string;
}): Promise<ComposedPost> {
  const { payload, group, document, channel, template, origin, auto = false } = args;
  const rendered = await renderSocialPost({
    payload,
    group,
    document,
    channel,
    template,
    origin,
    site: args.site,
  });
  const key =
    args.idempotencyKey ??
    manualIdempotencyKey({
      groupKey: group.key,
      documentId: String(document.id ?? ''),
      channel,
      template,
      documentUpdatedAt:
        typeof document.updatedAt === 'string' ? document.updatedAt : undefined,
    });
  // Errors are stored on the row; the post stays a draft so it can still be
  // corrected and published once the template is fixed.
  const status = 'draft' as const;
  const { post, created } = await createSocialPostRecord(payload, {
    title: `${documentTitle(document)} · ${SOCIAL_CHANNEL_BY_KEY[channel].label}`,
    idempotencyKey: key,
    groupKey: group.key,
    groupLabel: group.label,
    documentCollection: group.collectionSlug,
    documentId: String(document.id ?? ''),
    documentTitle: documentTitle(document),
    channel,
    provider: SOCIAL_CHANNEL_BY_KEY[channel].provider,
    status,
    rendered: rendered.rendered,
    images: rendered.images,
    ...(rendered.imageSource ? { imageSource: rendered.imageSource } : {}),
    warnings: rendered.warnings,
    error: rendered.errors.length ? rendered.errors.join('\n') : null,
    attempts: 0,
    auto,
    ...(args.createdBy !== undefined ? { createdBy: args.createdBy } : {}),
  });
  return { post, created, errors: rendered.errors, warnings: rendered.warnings };
}

/** Compose every enabled channel for a document, optionally a subset. */
export async function composeSocialPostsForDocument(args: {
  payload: Payload;
  group: SiteGroup;
  document: Record<string, unknown>;
  channels?: SocialChannelKey[];
  origin: string;
  auto?: boolean;
  site?: SocialSiteConfig;
  createdBy?: string | number;
}): Promise<{ posts: ComposedPost[]; skipped: string[] }> {
  const { payload, group, document, origin } = args;
  if (documentIsDraft(payload, group, document)) {
    throw new Error('Publish this document before creating social posts from it.');
  }
  const global = await loadSocialGlobal(payload, group);
  if (!global) {
    throw new Error('This group has no social templates yet.');
  }

  const requested = args.channels?.length
    ? group.social.filter((channel) => args.channels?.includes(channel))
    : group.social;
  const settings = await getSocialSettings(payload, args.site ?? getSocialSite());
  const wanted = requested.filter((channel) => settings.channels[channel]);
  const posts: ComposedPost[] = [];
  const skipped: string[] = requested
    .filter((channel) => !settings.channels[channel])
    .map((channel) => `${SOCIAL_CHANNEL_BY_KEY[channel].label}: the channel switch is off.`);

  for (const channel of wanted) {
    const template = channelTemplate(global, channel);
    if (!Object.keys(template).length) {
      skipped.push(`${SOCIAL_CHANNEL_BY_KEY[channel].label}: no template saved.`);
      continue;
    }
    posts.push(
      await composeSocialPost({
        payload,
        group,
        document,
        channel,
        template,
        origin,
        auto: args.auto,
        site: args.site,
        createdBy: args.createdBy,
      }),
    );
  }

  return { posts, skipped };
}
