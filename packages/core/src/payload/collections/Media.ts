/**
 * Payload CMS upload collection for site images and video, including alt text,
 * captions, and licensing metadata.
 */

import type { CollectionConfig } from 'payload';
import { publicReadAdminWrite } from '../access.js';
import { cmsMediaCacheHooks } from '../../cache/cms-cache.js';
import { macroTextareaField, macroTextField } from '../fields/macroField.js';
import { urlField } from '../fields/urlField.js';

/** Collection storing uploaded images/videos and URL-pasted image assets. */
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
    // A video has no generated `thumbnail` variant, so Payload resolves this to
    // no thumbnail and the admin falls back to its file/video preview.
    adminThumbnail: 'thumbnail',
    // Photography and video live in the same library. The Sharp transformer
    // only builds variants for image MIME types, so a video is stored as the
    // original file.
    mimeTypes: ['image/*', 'video/*', 'video/quicktime'],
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
