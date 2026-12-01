/** Module for settings (payload/globals/Settings.ts). */
import type { GlobalConfig } from 'payload';
import { cmsGlobalCacheHooks } from '../../lib/cache/cms-cache.js';
import { macroTextField } from '../fields/macroField.js';
import { clearPreviewRouteCache, livePreviewBreakpoints, livePreviewUrl } from '../../lib/preview/live-preview.js';
import {
  contentRoutesWithDefaults,
  validateSectionSlug,
  type ContentSectionKey,
} from '../../lib/routing/content-routes.js';
import { getSiteRuntime, type SiteGroup } from '../site-runtime.js';
import { syncCollectionLabels } from '../../lib/site/collection-labels.js';
import { syncSectionFlags } from '../../lib/site/section-flags.js';
import { urlField } from '../fields/urlField.js';
import { coreAdminComponents } from '../components/paths.js';

/** SectionKey type. */
type SectionKey = ContentSectionKey;

const settingsCacheHooks = cmsGlobalCacheHooks('settings');

/** Show the route fields only while the section switch is on. */
function enabledSectionField(_: unknown, siblingData: any): boolean {
  return siblingData?.enabled !== false;
}

/** Keep every route populated even when a section is switched off. */
function withSectionDefaults(data: Record<string, any>): Record<string, any> {
  return { ...data, contentRoutes: contentRoutesWithDefaults(data) };
}

/** Validate one group against the static routes and the other Settings routes. */
function routeSlugValidator(section: SectionKey, allowed: string[]) {
  return (value: unknown, options: any): true | string => {
    const configured = options?.data?.contentRoutes;
    // Validate against the OTHER groups. The field's current value must not be
    // whitelisted: it may be an old invalid or reserved path. Removing this
    // group means an unchanged custom slug still passes (it is not reserved by
    // any other group), while admin/api and duplicate paths always fail.
    const others =
      configured && typeof configured === 'object'
        ? Object.fromEntries(
            Object.entries(configured).filter(([key]) => key !== section),
          )
        : configured;
    return validateSectionSlug(value, allowed, others);
  };
}

/** One section's visibility, public labels and URL slug. */
function sectionRouteFields(group: SiteGroup) {
  return {
    name: group.key,
    type: 'group' as const,
    label: `${group.label} section`,
    fields: [
      {
        name: 'enabled',
        type: 'checkbox' as const,
        label: 'Show this section',
        defaultValue: true,
        admin: {
          description:
            'Turn off to remove this section from the site, navigation, footer, search, feeds and sitemaps. Its content and settings are kept.',
        },
      },
      {
        name: 'label',
        type: 'text' as const,
        label: 'Public label (alias)',
        required: true,
        defaultValue: group.label,
        admin: { condition: enabledSectionField },
      },
      {
        name: 'singularLabel',
        type: 'text' as const,
        label: 'Singular label',
        required: true,
        defaultValue: group.singularLabel,
        admin: { condition: enabledSectionField },
      },
      {
        name: 'pluralLabel',
        type: 'text' as const,
        label: 'Plural label',
        required: true,
        defaultValue: group.pluralLabel,
        admin: { condition: enabledSectionField },
      },
      {
        name: 'slug',
        type: 'text' as const,
        label: 'Slug',
        required: true,
        defaultValue: group.defaultSlug,
        admin: { condition: enabledSectionField },
        // A group may always keep its own natural slug, even when that slug is
        // a reserved legacy route such as the FAQs default /faq.
        validate: routeSlugValidator(group.key, [group.key, group.defaultSlug]),
      },
    ],
  };
}

/** Build Settings for the declared page and groups. */
function settingsConfig(groups: SiteGroup[]): GlobalConfig {
  return {
  slug: 'settings',
  label: 'Settings',
  access: { read: () => true, update: ({ req }) => Boolean(req.user) },
  hooks: {
    ...settingsCacheHooks,
    beforeValidate: [
      ({ data }) => withSectionDefaults((data ?? {}) as Record<string, any>),
    ],
    afterChange: [
      ...(settingsCacheHooks.afterChange ?? []),
      ({ doc }) => {
        syncCollectionLabels(doc);
        syncSectionFlags(doc);
        clearPreviewRouteCache();
        return doc;
      },
    ],
  },
  admin: {
    group: 'Site',
    livePreview: { url: ({ req }) => livePreviewUrl({ data: {}, globalSlug: 'settings', payload: req.payload }), breakpoints: livePreviewBreakpoints },
  },
  versions: { drafts: { autosave: true } },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: 'General',
          fields: [
            {
              type: 'collapsible',
              label: 'Business details',
              admin: { initCollapsed: true },
              fields: [
                macroTextField({ name: 'brand', required: true }),
                {
                  name: 'seoName',
                  type: 'text',
                  admin: {
                    description:
                      'Business name used in meta titles, social cards and structured data. Leave empty to use the brand above.',
                  },
                },
                { name: 'domain', type: 'text', required: true },
                { name: 'priceRange', type: 'text' },
              ],
            },
            {
              type: 'collapsible',
              label: 'Location',
              admin: { initCollapsed: true },
              fields: [
                {
                  name: 'location',
                  type: 'group',
                  label: 'Address',
                  fields: [
                    { name: 'streetNumber', type: 'text' },
                    { name: 'streetAddress', type: 'text' },
                    { name: 'city', type: 'text', required: true },
                    { name: 'province', type: 'text', required: true },
                    { name: 'provinceCode', type: 'text', required: true },
                    { name: 'country', type: 'text', required: true },
                    { name: 'countryCode', type: 'text', required: true },
                    { name: 'postalCode', type: 'text' },
                    { name: 'summary', type: 'textarea', required: true },
                  ],
                },
              ],
            },
            {
              type: 'collapsible',
              label: 'Social links',
              admin: { initCollapsed: true },
              fields: [
                {
                  name: 'social',
                  type: 'group',
                  label: 'Profiles',
                  fields: [
                    urlField({ name: 'facebook', label: 'Facebook URL' }),
                    urlField({ name: 'instagram', label: 'Instagram URL' }),
                    urlField({
                      name: 'googleBusiness',
                      label: 'Google Business Profile URL',
                    }),
                    urlField({ name: 'yelp', label: 'Yelp URL' }),
                    urlField({ name: 'linkedin', label: 'LinkedIn URL' }),
                    urlField({ name: 'github', label: 'GitHub URL' }),
                    urlField({ name: 'x', label: 'X URL' }),
                  ],
                },
              ],
            },
            {
              type: 'collapsible',
              label: 'Site coverage',
              admin: { initCollapsed: true },
              fields: [
                {
                  name: 'areaServed',
                  type: 'array',
                  label: 'Areas served',
                  fields: [{ name: 'label', type: 'text', required: true }],
                },
                {
                  name: 'keywords',
                  type: 'array',
                  label: 'Site keywords',
                  fields: [{ name: 'keyword', type: 'text', required: true }],
                },
              ],
            },
            {
              type: 'collapsible',
              label: 'Legal and credit',
              admin: { initCollapsed: true },
              fields: [
                {
                  name: 'legal',
                  type: 'group',
                  label: 'Legal',
                  fields: [
                    { name: 'entity', type: 'text', required: true },
                    { name: 'tradeNameStatement', type: 'textarea', required: true },
                    { name: 'copyrightHolder', type: 'text', required: true },
                  ],
                },
                {
                  name: 'credit',
                  type: 'group',
                  label: 'Website credit',
                  fields: [
                    { name: 'label', type: 'text' },
                    { name: 'name', type: 'text' },
                    urlField({ name: 'url' }),
                  ],
                },
              ],
            },
            {
              name: 'seedTool',
              type: 'ui',
              admin: {
                components: {
                  Field: coreAdminComponents.seedBanner,
                },
              },
            },
          ],
        },
        {
          label: 'Section configuration',
          fields: [
            {
              name: 'contentRoutes',
              type: 'group',
              label: 'Sections',
              fields: groups.map((group) => sectionRouteFields(group)),
            },
          ],
        },
      ],
    },
  ],
  };
}

/** Settings for the current runtime (the site structure configured in defineSite). */
export function createSettings(groups: SiteGroup[] = getSiteRuntime().groups): GlobalConfig {
  return settingsConfig(groups);
}

/** Default Settings export kept for existing imports and tests. */
export const Settings: GlobalConfig = createSettings();
