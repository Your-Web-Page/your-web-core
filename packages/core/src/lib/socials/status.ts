/** Shared social channel status mapping for the API and MCP resource. */

/** Credentials and connection state stored on a social channel. */
export type SocialChannelCredentials = {
  accessToken?: string | null;
  accountId?: string | null;
  accountName?: string | null;
  enabled?: boolean | null;
};

/** Public connection state for one channel. */
export type SocialChannelStatus = {
  accountName: string;
  connected: boolean;
  enabled: boolean;
};

/** The subset of Social Integration needed to report connection state. */
export type SocialIntegrationState = {
  email?: { enabled?: boolean | null } | null;
  meta?: {
    facebook?: SocialChannelCredentials | null;
    instagram?: SocialChannelCredentials | null;
  } | null;
  linkedin?: SocialChannelCredentials | null;
  googleProfile?:
    | (SocialChannelCredentials & {
        refreshToken?: string | null;
      })
    | null;
} | null;

/** Public connection state for every publishing channel. */
export type SocialStatus = {
  email: { configured: boolean; enabled: boolean };
  facebook: SocialChannelStatus;
  instagram: SocialChannelStatus;
  linkedin: SocialChannelStatus;
  googleProfile: SocialChannelStatus;
};

/** Map one channel's stored credentials to its public connection state. */
export function toSocialChannelStatus(
  channel: SocialChannelCredentials | null | undefined,
): SocialChannelStatus {
  const enabled = channel?.enabled === true;

  return {
    accountName: typeof channel?.accountName === 'string' ? channel.accountName : '',
    connected: Boolean(enabled && channel?.accessToken && channel?.accountId),
    enabled,
  };
}

/**
 * Build the status payload shared by `GET /api/core/socials/status` and the MCP
 * `socialStatus` resource. Google can publish with a refresh token after its
 * one-hour access token expires, so either token counts as connected.
 */
export function buildSocialStatus(
  social: SocialIntegrationState,
  emailConfigured: boolean,
): SocialStatus {
  const googleProfile = social?.googleProfile;

  return {
    email: {
      configured: emailConfigured,
      enabled: social?.email?.enabled !== false,
    },
    facebook: toSocialChannelStatus(social?.meta?.facebook),
    instagram: toSocialChannelStatus(social?.meta?.instagram),
    linkedin: toSocialChannelStatus(social?.linkedin),
    googleProfile: toSocialChannelStatus({
      accessToken: googleProfile?.accessToken || googleProfile?.refreshToken,
      accountId: googleProfile?.accountId,
      accountName: googleProfile?.accountName,
      enabled: googleProfile?.enabled,
    }),
  };
}
