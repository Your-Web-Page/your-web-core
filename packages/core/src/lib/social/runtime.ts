/** Process-local site social defaults, shared the same way as the site runtime. */
import type { SocialSiteConfig } from './types.js';

const store = globalThis as typeof globalThis & {
  __yourwebSocialSite?: SocialSiteConfig;
};

/** Install the site's social defaults during config assembly. */
export function configureSocialSite(site: SocialSiteConfig | undefined): void {
  store.__yourwebSocialSite = site;
}

/** Read the site's social defaults; safe to call before a site is configured. */
export function getSocialSite(): SocialSiteConfig | undefined {
  return store.__yourwebSocialSite;
}
