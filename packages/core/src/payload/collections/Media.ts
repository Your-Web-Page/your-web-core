/**
 * Payload CMS upload collection for site images, including alt text, captions,
 * and licensing metadata.
 */

import type { CollectionConfig } from 'payload';
import { publicReadAdminWrite } from '../access.js';
import { cmsMediaCacheHooks } from '../../lib/cache/cms-cache.js';
import { macroTextareaField, macroTextField } from '../fields/macroField.js';
import { urlField } from '../fields/urlField.js';

/** Collection storing uploaded and URL-pasted image assets. */
export const Media: CollectionConfig = {
  slug: 'media',
  admin: {
    group: 'Content',
    useAsTitle: 'alt',
    defaultColumns: ['alt', 'filename', 'mimeType', 'updatedAt'],
  },
  access: publicReadAdminWrite,
  hooks: cmsMediaCacheHooks(),
  upload: {
    adminThumbnail: 'thumbnail',
    mimeTypes: ['image/*'],
    // Lets an editor pick the part of the photo that stays visible when a card
    // crops it; the transformers below use the same point for cropped variants.
    focalPoint: true,
  },
  fields: [
    macroTextField({ name: 'alt', required: true }),
    macroTextareaField({ name: 'caption' }),
    {
      type: 'collapsible',
      label: 'Licensing & attribution',
      admin: { initCollapsed: true },
      fields: [
        macroTextField({ name: 'creditText' }),
        macroTextField({ name: 'creator' }),
        macroTextField({ name: 'license' }),
        macroTextField({ name: 'copyrightNotice' }),
        // A licence page is an address, not copy, so it stays a plain URL.
        urlField({ name: 'acquireLicensePage', label: 'Licence page URL' }),
      ],
    },
  ],
};
