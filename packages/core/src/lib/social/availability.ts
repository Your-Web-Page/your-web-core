/**
 * Which channel tabs a group's social screen may show.
 *
 * Payload builds the admin schema once at boot, so a tab cannot ask the database
 * whether it should exist. Each generated global instead carries a hidden,
 * server-derived list of channels, and a tab shows itself only while its channel
 * is on that list. A channel is listed only when the group opted in, its Settings
 * switch is on and its account is connected: an unconnected provider cannot
 * publish, so its tab would only offer templates that cannot send.
 */
import type { Payload } from 'payload';
import { publicConnections } from './connections.js';
import { getSocialSite } from './runtime.js';
import { getSocialSettings } from './settings.js';
import {
  SOCIAL_CHANNELS,
  type SocialChannelKey,
  type SocialProvider,
} from './types.js';

/** The hidden global field that carries the derived channel list. */
export const SOCIAL_AVAILABLE_CHANNELS_FIELD = 'availableChannels';

/** A connection as far as the admin schema cares: its provider and its status. */
export interface SocialConnectionAvailability {
  provider: SocialProvider;
  status: 'connected' | 'needs-reconnect' | 'disconnected';
}

/** The channels a group may show: opted in, switched on and connected. */
export function availableSocialChannels(args: {
  channels: SocialChannelKey[];
  connections: SocialConnectionAvailability[];
  switches: Partial<Record<SocialChannelKey, boolean>>;
}): SocialChannelKey[] {
  const connected = new Set(
    args.connections
      .filter((connection) => connection.status === 'connected')
      .map((connection) => connection.provider),
  );
  return SOCIAL_CHANNELS.filter(
    (channel) =>
      args.channels.includes(channel.key) &&
      args.switches[channel.key] === true &&
      // Email leaves through the site's own adapter, so its switch is the test.
      (channel.provider === 'email' || connected.has(channel.provider)),
  ).map((channel) => channel.key);
}

/** Read the live switches and connections, then resolve one group's channels. */
export async function socialAvailableChannels(
  payload: Payload,
  channels: SocialChannelKey[],
): Promise<SocialChannelKey[]> {
  const [settings, connections] = await Promise.all([
    getSocialSettings(payload, getSocialSite()),
    publicConnections(payload),
  ]);
  return availableSocialChannels({ channels, connections, switches: settings.channels });
}

/**
 * Keep the derived list on the group's social global.
 *
 * A failed lookup returns the document untouched: the tab conditions treat a
 * missing list as "show every tab", so a database problem never leaves an
 * editor with a social screen of no tabs.
 */
export function socialAvailabilityAfterRead(channels: SocialChannelKey[]) {
  return async (args: { doc?: unknown; req: { payload: Payload } }): Promise<unknown> => {
    const doc = (args.doc ?? {}) as Record<string, unknown>;
    try {
      const available = await socialAvailableChannels(args.req.payload, channels);
      return { ...doc, [SOCIAL_AVAILABLE_CHANNELS_FIELD]: available };
    } catch {
      return doc;
    }
  };
}
