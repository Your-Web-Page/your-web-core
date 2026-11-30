'use client';

/** Module for social connection (payload/components/admin/SocialConnection.tsx). */

import { OAuthConnectionPanel } from './OAuthConnectionPanel.js';

/** Platform type. */
type Platform = 'facebook' | 'instagram';

const LABEL: Record<Platform, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
};

/** ConnectionPanel. */
function ConnectionPanel({ platform }: { platform: Platform }) {
  const label = LABEL[platform];

  return (
    <OAuthConnectionPanel
      accountHint={`The ${label} account used when publishing.`}
      callbackHint="Add this exact URL to the Meta app's valid OAuth redirect URIs."
      callbackPath={`/api/core/socials/meta/${platform}/callback`}
      connectPath={`/api/core/socials/meta/${platform}/connect`}
      disconnectPath={`/api/core/socials/meta/${platform}/disconnect`}
      fieldPrefix={`meta.${platform}`}
      label={label}
      verifyPath={`/api/core/socials/meta/${platform}/refresh`}
      withAccounts
    />
  );
}

/** FacebookConnection. */
export function FacebookConnection() {
  return <ConnectionPanel platform="facebook" />;
}

/** InstagramConnection. */
export function InstagramConnection() {
  return <ConnectionPanel platform="instagram" />;
}
