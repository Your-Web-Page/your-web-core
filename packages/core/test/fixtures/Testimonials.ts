/** Module for testimonials (payload/collections/Testimonials.ts). */
import type { CollectionConfig } from 'payload';
import { isAuthenticated } from '../../src/payload/access';
import { cmsCollectionCacheHooks } from '../../src/cache/cms-cache';
import { livePreviewBreakpoints, livePreviewUrl } from '../../src/lib/preview/live-preview';
import { macroRichText } from '../../src/payload/fields/macroEditor';
import { collectionLabels } from '../../src/lib/site/collection-labels';
import { isSectionEnabled } from '../../src/lib/site/section-flags';

/** Testimonials. */
export const Testimonials: CollectionConfig = {
  slug: 'testimonials',
  custom: { cmsCacheHooks: true },
  labels: collectionLabels('testimonials'),
  admin: {
    group: 'Testimonials',
    useAsTitle: 'authorName',
    defaultColumns: ['authorName', 'source', 'location', 'approved'],
    livePreview: {
      url: ({ req }) => livePreviewUrl({ data: {}, collectionSlug: 'testimonials', payload: req.payload }),
      breakpoints: livePreviewBreakpoints,
    },
  },
  access: {
    // Public reads stay available so caches and previews can still resolve
    // quotes while the section is off; the switch removes them from every
    // public surface and closes writes.
    read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
    create: (args) => isSectionEnabled('testimonials') && isAuthenticated(args),
    update: (args) => isSectionEnabled('testimonials') && isAuthenticated(args),
    delete: (args) => isSectionEnabled('testimonials') && isAuthenticated(args),
  },
  hooks: {
    ...cmsCollectionCacheHooks('testimonials'),
  },
  fields: [
    {
      name: 'authorName',
      type: 'text',
      required: true,
    },
    {
      name: 'location',
      type: 'text',
      required: true,
    },
    macroRichText({ name: 'quote', required: true }),
    {
      name: 'approved',
      type: 'checkbox',
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'source',
      type: 'relationship',
      relationTo: 'testimonial-sources',
      index: true,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'keyId',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: {
        position: 'sidebar',
      },
    },
  ],
  versions: { drafts: { autosave: true } },
};
