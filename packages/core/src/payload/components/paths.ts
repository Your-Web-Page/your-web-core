/**
 * Import-map specifiers for the admin components core owns.
 *
 * Payload resolves these package paths when it generates a site's import map.
 * Keeping the specifiers in one module means a collection, global or field and
 * the site's propagated defaults cannot drift apart.
 */
export const coreAdminComponents = {
  /** Slug field with auto-generation controls, used by every core slug field. */
  slugField: '@your-web-page/yourweb-core/payload/components/SlugField#SlugField',

  /** Text/textarea field with the macro slash picker and hover previews. */
  macroTextField:
    '@your-web-page/yourweb-core/payload/components/admin/MacroTextField#MacroTextField',

  /** HTML preview for email templates and form confirmation messages. */
  htmlRenderer:
    '@your-web-page/yourweb-core/payload/components/admin/HtmlRenderer#HtmlRenderer',
  emailTemplateRenderer:
    '@your-web-page/yourweb-core/payload/components/admin/HtmlRenderer#EmailTemplateRenderer',

  /** Admin sidebar helpers every site gets by default. */
  viewSiteLink:
    '@your-web-page/yourweb-core/payload/components/admin/ViewSiteLink#ViewSiteLink',
  clearAdminBarCache:
    '@your-web-page/yourweb-core/payload/components/admin/ClearAdminBarCache#ClearAdminBarCache',
  sectionsNavVisibility:
    '@your-web-page/yourweb-core/payload/components/admin/SectionsNavVisibility#SectionsNavVisibility',

  /** Settings tools for seeding content and clearing the public cache. */
  seedBanner: '@your-web-page/yourweb-core/payload/components/admin/SeedBanner#SeedBanner',
} as const;
