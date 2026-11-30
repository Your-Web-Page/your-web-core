/**
 * Import-map specifiers for the admin components core owns.
 *
 * Payload resolves these package paths when it generates a site's import map.
 * Keeping the specifiers in one module means a collection, global or field and
 * the site's propagated defaults cannot drift apart.
 */
export const coreAdminComponents = {
  /** Slug field with auto-generation controls, used by every core slug field. */
  slugField: '@abdulmalik813/yourweb-core/payload/components/SlugField#SlugField',

  /** Publishing panel for posts and projects. */
  publishingPanel:
    '@abdulmalik813/yourweb-core/payload/components/admin/PublishingPanel#PublishingPanel',
  projectPublishingPanel:
    '@abdulmalik813/yourweb-core/payload/components/admin/PublishingPanel#ProjectPublishingPanel',

  /** HTML preview for email templates and form confirmation messages. */
  htmlRenderer:
    '@abdulmalik813/yourweb-core/payload/components/admin/HtmlRenderer#HtmlRenderer',
  emailTemplateRenderer:
    '@abdulmalik813/yourweb-core/payload/components/admin/HtmlRenderer#EmailTemplateRenderer',

  /** Social integration panels and notices. */
  socialOAuthNotice:
    '@abdulmalik813/yourweb-core/payload/components/admin/SocialOAuthNotice#SocialOAuthNotice',
  socialMetaGuard:
    '@abdulmalik813/yourweb-core/payload/components/admin/SocialMetaGuard#SocialMetaGuard',
  facebookConnection:
    '@abdulmalik813/yourweb-core/payload/components/admin/SocialConnection#FacebookConnection',
  instagramConnection:
    '@abdulmalik813/yourweb-core/payload/components/admin/SocialConnection#InstagramConnection',
  linkedInConnection:
    '@abdulmalik813/yourweb-core/payload/components/admin/LinkedInConnection#LinkedInConnection',
  googleConnection:
    '@abdulmalik813/yourweb-core/payload/components/admin/GoogleConnection#GoogleConnection',

  /** Admin sidebar helpers every site gets by default. */
  viewSiteLink:
    '@abdulmalik813/yourweb-core/payload/components/admin/ViewSiteLink#ViewSiteLink',
  clearAdminBarCache:
    '@abdulmalik813/yourweb-core/payload/components/admin/ClearAdminBarCache#ClearAdminBarCache',
  sectionsNavVisibility:
    '@abdulmalik813/yourweb-core/payload/components/admin/SectionsNavVisibility#SectionsNavVisibility',

  /** Settings tools for seeding content and clearing the public cache. */
  seedBanner: '@abdulmalik813/yourweb-core/payload/components/admin/SeedBanner#SeedBanner',
} as const;
