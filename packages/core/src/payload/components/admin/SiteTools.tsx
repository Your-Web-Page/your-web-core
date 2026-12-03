'use client';

/**
 * Central admin entry point for the audience, inbox, webhook and health tools.
 *
 * These features deliberately do not add links or groups to the sidebar: one
 * global holds every entry point, so a site's existing navigation stays stable.
 */

import { useConfig } from '@payloadcms/ui';
import { SiteToolsView, siteToolLinks } from './SiteToolsView.js';

/** The UI field rendered inside the Site tools global. */
export function SiteTools() {
  const { config } = useConfig();
  const links = siteToolLinks({
    admin: config.routes.admin,
    api: config.routes.api,
  });

  return <SiteToolsView links={links} />;
}

export default SiteTools;
