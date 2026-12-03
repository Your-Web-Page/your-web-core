/** Collection and global slugs owned by social publishing. */
export const SOCIAL_CONNECTIONS_COLLECTION = 'social-connections';
export const SOCIAL_POSTS_COLLECTION = 'social-posts';
export const SOCIAL_OAUTH_STATES_COLLECTION = 'social-oauth-states';
export const SOCIAL_EMAIL_SUPPRESSIONS_COLLECTION = 'social-email-suppressions';
export const SOCIAL_SETTINGS_GLOBAL = 'social-settings';

/** Reserved slugs that a site must not declare as a content collection. */
export const SOCIAL_RESERVED_SLUGS = [
  SOCIAL_CONNECTIONS_COLLECTION,
  SOCIAL_POSTS_COLLECTION,
  SOCIAL_OAUTH_STATES_COLLECTION,
  SOCIAL_EMAIL_SUPPRESSIONS_COLLECTION,
] as const;
