/** One admin-only page for the operations features that used to add sidebar links. */
import type { GlobalConfig } from 'payload';
import { adminOnly } from '../access.js';
import { coreAdminComponents } from '../components/paths.js';

/**
 * A deliberately UI-only global.
 *
 * The feature collections keep their normal Payload routes, but are hidden from
 * the sidebar. This global is the single entry point editors see, which keeps
 * existing admin navigation stable and avoids custom sidebar components.
 */
export const SITE_TOOLS_SLUG = 'site-tools';

export const SiteTools: GlobalConfig = {
  slug: SITE_TOOLS_SLUG,
  label: 'Site tools',
  admin: {
    group: 'Site',
    description:
      'Audience, inbox, webhooks, announcement settings and health in one place. This page stores no content.',
  },
  access: adminOnly,
  versions: false,
  fields: [
    {
      type: 'ui',
      name: 'tools',
      admin: {
        components: {
          Field: coreAdminComponents.siteTools,
        },
      },
    },
  ],
};
