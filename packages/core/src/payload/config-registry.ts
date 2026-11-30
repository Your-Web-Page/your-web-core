import type { SanitizedConfig } from 'payload';

type ConfigInput = SanitizedConfig | Promise<SanitizedConfig>;

let registered: Promise<SanitizedConfig> | undefined;

/** Register the site's Payload config while it is being built. */
export function registerPayloadConfig(config: ConfigInput): void {
  registered = Promise.resolve(config);
}

/**
 * Resolve the active Payload config.
 *
 * A site config registers itself when it calls `createPayloadConfig`. If a
 * helper runs first, fall back to the site's `@payload-config` alias, which
 * Next and the site's tsconfig already provide.
 */
export async function getPayloadConfig(): Promise<SanitizedConfig> {
  if (!registered) {
    const siteConfig = await import('@payload-config');
    registered = Promise.resolve(siteConfig.default as ConfigInput);
  }

  return registered;
}
