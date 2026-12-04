/** Module for settings (payload/globals/Settings.ts). */
import type { GlobalConfig } from 'payload';
import { cmsGlobalCacheHooks } from '../../lib/cache/cms-cache.js';
import { macroTextareaField, macroTextField } from '../fields/macroField.js';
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
import { linkField } from '../fields/link.js';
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
      macroTextField({
        name: 'label',
        label: 'Public label (alias)',
        required: true,
        defaultValue: group.label,
        admin: { condition: enabledSectionField },
      }),
      macroTextField({
        name: 'singularLabel',
        label: 'Singular label',
        required: true,
        defaultValue: group.singularLabel,
        admin: { condition: enabledSectionField },
      }),
      macroTextField({
        name: 'pluralLabel',
        label: 'Plural label',
        required: true,
        defaultValue: group.pluralLabel,
        admin: { condition: enabledSectionField },
      }),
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
                macroTextField({
                  name: 'brand',
                  label: 'Site name',
                  required: true,
                  admin: {
                    description:
                      'The full name used across the site, including page copy, the header, the footer and emails. The script logo artwork is separate.',
                  },
                }),
                macroTextField({
                  name: 'seoName',
                  label: 'SEO name',
                  admin: {
                    description:
                      'Optional name for meta titles, social cards and structured data. Leave empty to use the site name above.',
                  },
                }),
                // The domain is a machine-readable address used to build canonical
                // URLs, so it stays a plain value like a section slug.
                { name: 'domain', type: 'text', required: true },
                macroTextField({ name: 'priceRange' }),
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
                    macroTextField({ name: 'streetNumber' }),
                    macroTextField({ name: 'streetAddress' }),
                    macroTextField({ name: 'city', required: true }),
                    macroTextField({ name: 'province', required: true }),
                    macroTextField({ name: 'provinceCode', required: true }),
                    macroTextField({ name: 'country', required: true }),
                    macroTextField({ name: 'countryCode', required: true }),
                    macroTextField({ name: 'postalCode' }),
                    macroTextareaField({ name: 'summary', required: true }),
                  ],
                },
              ],
            },
            {
              type: 'collapsible',
              label: 'Announcement bar',
              admin: { initCollapsed: true },
              fields: [
                {
                  name: 'announcement',
                  type: 'group',
                  label: 'Announcement bar',
                  fields: [
                    {
                      name: 'enabled',
                      type: 'checkbox',
                      label: 'Show the announcement bar',
                      defaultValue: false,
                      admin: {
                        description:
                          'Turn this on to show a short message above the page. Turn it off to hide the bar without deleting its text.',
                      },
                    },
                    macroTextareaField({
                      name: 'message',
                      label: 'Message',
                      admin: {
                        description:
                          'Keep it short: one or two sentences. The bar is shown above the page content and wraps on small screens.',
                      },
                      validate: (value: unknown, options: any) =>
                        options?.siblingData?.enabled && !String(value ?? '').trim()
                          ? 'Add a message for the announcement bar or turn it off.'
                          : true,
                    }),
                    {
                      name: 'tone',
                      type: 'select',
                      label: 'Style',
                      defaultValue: 'info',
                      options: [
                        { label: 'Information', value: 'info' },
                        { label: 'Success', value: 'success' },
                        { label: 'Attention', value: 'warning' },
                      ],
                    },
                    {
                      name: 'startAt',
                      type: 'date',
                      label: 'Show from',
                      admin: {
                        date: { pickerAppearance: 'dayAndTime' },
                        description:
                          'Optional. Leave empty to show as soon as the bar is enabled. Uses the site timezone.',
                      },
                    },
                    {
                      name: 'endAt',
                      type: 'date',
                      label: 'Show until',
                      admin: {
                        date: { pickerAppearance: 'dayAndTime' },
                        description:
                          'Optional. The bar hides automatically after this time. Uses the site timezone.',
                      },
                      validate: (value: unknown, options: any) => {
                        if (!value) return true;
                        const start = options?.siblingData?.startAt;
                        if (!start) return true;
                        const startTime = Date.parse(String(start));
                        const endTime = Date.parse(String(value));
                        if (Number.isNaN(startTime) || Number.isNaN(endTime)) return true;
                        return endTime > startTime
                          ? true
                          : 'The end time must be after the start time.';
                      },
                    },
                    {
                      name: 'dismissible',
                      type: 'checkbox',
                      label: 'Let visitors dismiss the bar',
                      defaultValue: true,
                      admin: {
                        description:
                          'A dismissible bar remembers the choice in the visitor’s browser until the message or start time changes.',
                      },
                    },
                    linkField({
                      name: 'link',
                      label: 'Link (optional)',
                      requiredType: false,
                      withLabel: true,
                      description:
                        'Optional action shown with the message. Pick a page, a section or a custom URL. Leave the link type empty when there is no link.',
                    }),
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
                  fields: [macroTextField({ name: 'label', required: true })],
                },
                {
                  name: 'keywords',
                  type: 'array',
                  label: 'Site keywords',
                  fields: [macroTextField({ name: 'keyword', required: true })],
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
                    macroTextField({
                      name: 'entity',
                      label: 'Legal name',
                      required: true,
                      admin: {
                        description:
                          'The registered or legal name used in the footer copyright, the Terms of Service and the Privacy Policy.',
                      },
                    }),
                    macroTextareaField({
                      name: 'tradeNameStatement',
                      label: 'Trade name statement',
                      required: true,
                      admin: {
                        description:
                          'Shown in the footer and structured data. It can explain how the site name relates to the legal name.',
                      },
                    }),
                    macroTextField({
                      name: 'copyrightHolder',
                      label: 'Copyright holder',
                      required: true,
                      admin: {
                        description:
                          'Shown in the footer copyright. This is usually the legal name.',
                      },
                    }),
                  ],
                },
                {
                  name: 'credit',
                  type: 'group',
                  label: 'Website credit',
                  fields: [
                    macroTextField({ name: 'label' }),
                    macroTextField({ name: 'name' }),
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
        {
          label: 'Social publishing',
          fields: [
            {
              name: 'socialPublishing',
              type: 'ui',
              admin: {
                components: {
                  Field: coreAdminComponents.socialSettings,
                },
              },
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
