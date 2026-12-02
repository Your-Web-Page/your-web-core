/** Module for footer (payload/globals/Footer.ts). */
import type { GlobalConfig } from 'payload';
import { cmsGlobalCacheHooks } from '../../lib/cache/cms-cache.js';
import { livePreviewBreakpoints, livePreviewUrl } from '../../lib/preview/live-preview.js';
import { linkField } from '../fields/link.js';
import { macroTextareaField } from '../fields/macroField.js';

/** Footer. */
export const Footer: GlobalConfig = {
  slug: 'footer',
  label: 'Footer',
  access: { read: () => true, update: ({ req }) => Boolean(req.user) },
  hooks: cmsGlobalCacheHooks('footer'),
  admin: {
    group: 'Site',
    livePreview: { url: ({ req }) => livePreviewUrl({ data: {}, globalSlug: 'footer', payload: req.payload }), breakpoints: livePreviewBreakpoints },
  },
  versions: { drafts: { autosave: true } },
  fields: [
    { name: 'tagline', type: 'textarea', required: true },
    macroTextareaField({
      name: 'contact',
      label: 'Contact details',
      admin: { description: 'One item per line. Insert macros for the phone, email or address.' },
    }),
    {
      name: 'columns',
      type: 'array',
      fields: [
        { name: 'label', type: 'text', required: true },
        {
          name: 'items',
          type: 'array',
          fields: [linkField({ name: 'link', label: 'Link' })],
        },
      ],
    },
    {
      name: 'bottomLinks',
      type: 'array',
      label: 'Bottom links',
      fields: [linkField({ name: 'link', label: 'Link' })],
    },
  ],
};
