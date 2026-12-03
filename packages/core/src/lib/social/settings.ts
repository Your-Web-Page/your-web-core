/** Read and write the non-secret social settings that sit behind Settings. */
import type { Payload } from 'payload';
import { SOCIAL_SETTINGS_GLOBAL } from './constants.js';
import { getSiteRuntime } from '../../payload/site-runtime.js';
import { getSocialSite } from './runtime.js';
import {
  SOCIAL_CHANNELS,
  SOCIAL_CHANNEL_BY_KEY,
  type SocialChannelKey,
  type SocialEmailSettings,
  type SocialSiteConfig,
} from './types.js';

/** The safe defaults used before an administrator saves anything. */
export function defaultEmailSettings(site?: SocialSiteConfig): SocialEmailSettings {
  return {
    fromName: site?.email?.fromName?.trim() || '',
    fromAddress: site?.email?.fromAddress?.trim() || '',
    replyTo: site?.email?.replyTo?.trim() || '',
    recipients: site?.email?.recipients?.filter(Boolean) ?? [],
    postalAddress: site?.email?.postalAddress?.trim() || '',
    brand: site?.email?.brand?.trim() || '',
  };
}

/** All channels default to off until explicitly switched on. */
export function defaultChannelSwitches(): Record<SocialChannelKey, boolean> {
  return Object.fromEntries(SOCIAL_CHANNELS.map((channel) => [channel.key, false])) as Record<
    SocialChannelKey,
    boolean
  >;
}

/** Read the stored switches and email identity. */
export async function getSocialSettings(
  payload: Payload,
  site?: SocialSiteConfig,
): Promise<{
  channels: Record<SocialChannelKey, boolean>;
  email: SocialEmailSettings;
}> {
  const [doc, siteDefaults] = await Promise.all([
    payload
      .findGlobal({ slug: SOCIAL_SETTINGS_GLOBAL, depth: 0, overrideAccess: true })
      .catch(() => null),
    Promise.resolve(defaultEmailSettings(site)),
  ]);

  const stored = (doc ?? {}) as {
    channels?: Record<string, unknown>;
    email?: Record<string, unknown>;
  };
  const channels = defaultChannelSwitches();
  for (const channel of SOCIAL_CHANNELS) {
    if (stored.channels?.[channel.key] === true) channels[channel.key] = true;
  }

  const email = stored.email ?? {};
  // A saved blank must not hide the site's configured identity: the Settings
  // form writes every field, and older saves stored empty strings.
  const text = (value: unknown, fallback: string): string =>
    typeof value === 'string' && value.trim() ? value.trim() : fallback;
  const storedRecipients = Array.isArray(email.recipients)
    ? email.recipients
        .map((value) => (typeof value === 'string' ? value.trim() : ''))
        .filter(Boolean)
    : [];
  return {
    channels,
    email: {
      fromName: text(email.fromName, siteDefaults.fromName),
      fromAddress: text(email.fromAddress, siteDefaults.fromAddress),
      replyTo: text(email.replyTo, siteDefaults.replyTo),
      recipients: storedRecipients.length ? storedRecipients : siteDefaults.recipients,
      postalAddress: text(email.postalAddress, siteDefaults.postalAddress),
      brand: text(email.brand, siteDefaults.brand),
    },
  };
}

/** A message for a channel whose switch or group opt-in is off. */
export function channelOffMessage(channel: SocialChannelKey): string {
  return `The ${SOCIAL_CHANNEL_BY_KEY[channel].label} switch is off in Settings. Turn it on, then publish this post.`;
}

/**
 * The one publishing policy: the group opted in and the Settings switch is on.
 *
 * Compose, auto-publish, queueing, the job and the test-send all ask here, so a
 * switch turned off after a post was drafted or scheduled cannot publish it.
 */
export async function socialChannelEnabled(
  payload: Payload,
  groupKey: string,
  channel: SocialChannelKey,
): Promise<boolean> {
  const group = getSiteRuntime().groups.find((entry) => entry.key === groupKey);
  if (!group || !group.social.includes(channel)) return false;
  const settings = await getSocialSettings(payload);
  return settings.channels[channel] === true;
}

/** Raised when a post is queued for a channel that is no longer enabled. */
export class SocialChannelOffError extends Error {
  readonly channel: SocialChannelKey;

  constructor(channel: SocialChannelKey) {
    super(channelOffMessage(channel));
    this.name = 'SocialChannelOffError';
    this.channel = channel;
  }
}

/** Update only the values supplied; omitted values keep their saved state. */
export async function updateSocialSettings(
  payload: Payload,
  data: {
    channels?: Partial<Record<SocialChannelKey, boolean>>;
    email?: Partial<SocialEmailSettings>;
  },
): Promise<void> {
  const current = await getSocialSettings(payload, getSocialSite());
  const channels = { ...current.channels };
  for (const channel of SOCIAL_CHANNELS) {
    if (typeof data.channels?.[channel.key] === 'boolean') {
      channels[channel.key] = data.channels[channel.key] as boolean;
    }
  }
  const email = { ...current.email, ...(data.email ?? {}) };

  await payload.updateGlobal({
    slug: SOCIAL_SETTINGS_GLOBAL,
    // A switch-only save must not snapshot the site's email defaults into the
    // stored settings; they stay defaults until an editor changes them.
    data: { channels, ...(data.email ? { email } : {}) },
    overrideAccess: true,
  });
}
