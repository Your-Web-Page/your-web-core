/** Choose the provider adapter for a channel. */
import { SOCIAL_CHANNEL_BY_KEY, type SocialChannelKey, type SocialPublishResult } from '../types.js';
import type { SocialProviderContext } from './types.js';
import { publishMeta } from './meta.js';
import { publishGoogle } from './google.js';
import { publishLinkedIn } from './linkedin.js';
import { publishEmail } from './email.js';

/** Publish through the channel's provider. */
export async function publishSocial(
  context: SocialProviderContext,
): Promise<SocialPublishResult> {
  const provider = SOCIAL_CHANNEL_BY_KEY[context.channel].provider;
  switch (provider) {
    case 'meta':
      return publishMeta(context);
    case 'google':
      return publishGoogle(context);
    case 'linkedin':
      return publishLinkedIn(context);
    case 'email':
      return publishEmail(context);
    default: {
      const exhaustive: never = provider;
      throw new Error(`Unknown social provider: ${String(exhaustive)}`);
    }
  }
}

/** Re-export the context type for jobs and routes. */
export type { SocialProviderContext };

/** The provider label for a channel, used in errors. */
export function providerForChannel(channel: SocialChannelKey): string {
  return SOCIAL_CHANNEL_BY_KEY[channel].provider;
}
