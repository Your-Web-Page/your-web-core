/** Channel catalogue helpers shared by config, routes, jobs and the admin. */
import {
  SOCIAL_CHANNELS,
  SOCIAL_CHANNEL_BY_KEY,
  type SocialChannelKey,
  type SocialGroupChannels,
} from './types.js';

/** True for a fixed channel key. */
export function isSocialChannelKey(value: unknown): value is SocialChannelKey {
  return typeof value === 'string' && Object.hasOwn(SOCIAL_CHANNEL_BY_KEY, value);
}

/** The enabled channels for a group, in catalogue order. */
export function enabledSocialChannels(
  social: SocialGroupChannels | undefined,
): SocialChannelKey[] {
  if (!social) return [];
  return SOCIAL_CHANNELS.filter((channel) => social[channel.key] === true).map(
    (channel) => channel.key,
  );
}

/** A stable, Payload-safe global slug for one group's templates. */
export function socialGlobalSlug(key: string): string {
  const safe = String(key)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${safe || 'group'}-social`;
}

/** The relationship field name holding the preview item on a channel tab. */
export const SOCIAL_PREVIEW_FIELD = 'previewItem';

/** Read the template document for one channel, with safe defaults. */
export function channelTemplate(
  global: Record<string, unknown> | null | undefined,
  channel: SocialChannelKey,
): Record<string, unknown> {
  const value = global?.[channel];
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
