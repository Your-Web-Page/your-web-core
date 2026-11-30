/**
 * Payload CMS upload collection for site images, including alt text, captions,
 * and licensing metadata.
 */

import type { CollectionConfig } from 'payload';
import { publicReadAdminWrite } from '../access.js';
import { cmsMediaCacheHooks } from '../../lib/cache/cms-cache.js';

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
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    {
      name: 'caption',
      type: 'textarea',
    },
    {
      type: 'collapsible',
      label: 'Licensing & attribution',
      admin: { initCollapsed: true },
      fields: [
        {
          name: 'creditText',
          type: 'text',
        },
        {
          name: 'creator',
          type: 'text',
        },
        {
          name: 'license',
          type: 'text',
        },
        {
          name: 'copyrightNotice',
          type: 'text',
        },
        {
          name: 'acquireLicensePage',
          type: 'text',
        },
      ],
    },
  ],
};
