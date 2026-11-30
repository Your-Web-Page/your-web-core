'use client';

/** Module for LinkedIn connection panel (payload/components/admin/LinkedInConnection.tsx). */

import { OAuthConnectionPanel } from './OAuthConnectionPanel.js';

/** LinkedInConnection. */
export function LinkedInConnection() {
  return (
    <OAuthConnectionPanel
      accountHint="The LinkedIn company page used when publishing."
      callbackHint="Add this exact URL to your LinkedIn app's Authorized Redirect URLs."
      callbackPath="/api/core/socials/linkedin/callback"
      connectPath="/api/core/socials/linkedin/connect"
      disconnectPath="/api/core/socials/linkedin/disconnect"
      fieldPrefix="linkedin"
      label="LinkedIn"
      verifyPath="/api/core/socials/linkedin/refresh"
      withAccounts
    />
  );
}
