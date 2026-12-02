/** Module for footer (payload/globals/Footer.ts). */
import type { GlobalConfig } from 'payload';
import { cmsGlobalCacheHooks } from '../../lib/cache/cms-cache.js';
import { livePreviewBreakpoints, livePreviewUrl } from '../../lib/preview/live-preview.js';
import { coerceLexical } from '../../lib/lexical/text.js';
import { linkField } from '../fields/link.js';
import { macroEditor } from '../fields/macroEditor.js';
import { macroField } from '../fields/macroField.js';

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
    // Contact details are links as well as copy (mailto/tel), so this field
    // keeps the rich macro editor. Plain strings from an earlier rollout are
    // coerced on read and write.
    macroField({
      name: 'contact',
      type: 'richText',
      label: 'Contact details',
      editor: macroEditor(),
      hooks: {
        afterRead: [({ value }: { value?: unknown }) => coerceLexical(value)],
        beforeChange: [({ value }: { value?: unknown }) => coerceLexical(value)],
      },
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
