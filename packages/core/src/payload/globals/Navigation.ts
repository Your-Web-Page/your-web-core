/** Module for navigation (payload/globals/Navigation.ts). */
import type { GlobalConfig } from 'payload';
import { cmsGlobalCacheHooks } from '../../lib/cache/cms-cache.js';
import { livePreviewBreakpoints, livePreviewUrl } from '../../lib/preview/live-preview.js';
import { linkField } from '../fields/link.js';
import { macroTextareaField, macroTextField } from '../fields/macroField.js';

/** Navigation. */
export const Navigation: GlobalConfig = {
  slug: 'navigation',
  label: 'Navigation',
  access: { read: () => true, update: ({ req }) => Boolean(req.user) },
  hooks: cmsGlobalCacheHooks('navigation'),
  admin: {
    group: 'Site',
    livePreview: { url: ({ req }) => livePreviewUrl({ data: {}, globalSlug: 'navigation', payload: req.payload }), breakpoints: livePreviewBreakpoints },
  },
  versions: { drafts: { autosave: true } },
  fields: [
    {
      name: 'items',
      type: 'array',
      fields: [
        linkField({ name: 'link', label: 'Link' }),
        {
          name: 'dropdownEnabled',
          type: 'checkbox',
          label: 'Show dropdown menu',
          defaultValue: true,
          admin: {
            description:
              'Turn off to keep this as a single link. Its dropdown items and copy are kept for when you turn it back on.',
          },
        },
        {
          type: 'collapsible',
          label: 'Dropdown menu',
          admin: { initCollapsed: true },
          fields: [
            {
              name: 'children',
              type: 'array',
              label: 'Dropdown items',
              labels: { singular: 'Dropdown item', plural: 'Dropdown items' },
              fields: [linkField({ name: 'link', label: 'Link' })],
            },
            macroTextField({ name: 'dropdownEyebrow', label: 'Dropdown eyebrow' }),
            macroTextareaField({ name: 'dropdownHeading', label: 'Dropdown heading' }),
            macroTextField({ name: 'dropdownCtaLabel', label: 'Dropdown view-all label' }),
          ],
        },
      ],
    },
    linkField({
      name: 'ctaLink',
      label: 'Header button',
      optional: true,
    }),
  ],
};
