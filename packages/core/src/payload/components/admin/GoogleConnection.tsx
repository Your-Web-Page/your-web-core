'use client';

/** Module for Google Business Profile connection panel (payload/components/admin/GoogleConnection.tsx). */

import { OAuthConnectionPanel } from './OAuthConnectionPanel.js';

/** GoogleConnection. */
export function GoogleConnection() {
  return (
    <OAuthConnectionPanel
      accountHint="The Google Business Profile location used when publishing."
      callbackHint="Add this exact URL to the authorised redirect URIs of your Google Cloud OAuth client."
      callbackPath="/api/core/socials/google/callback"
      connectPath="/api/core/socials/google/connect"
      disconnectPath="/api/core/socials/google/disconnect"
      extraClearFields={['googleProfile.refreshToken']}
      fieldPrefix="googleProfile"
      label="Google Business Profile"
      reconnectHint="Reconnect to choose a different Google account. Google asks which account to use every time."
      verifyPath="/api/core/socials/google/refresh"
      withAccounts
    />
  );
}
