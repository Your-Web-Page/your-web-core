/**
 * Payload CMS collection configuration for frequently asked questions.
 */

import type { CollectionConfig } from 'payload';
import { isAuthenticated } from '../access.js';
import { cmsCollectionCacheHooks } from '../../lib/cache/cms-cache.js';
import { livePreviewBreakpoints, livePreviewUrl } from '../../lib/preview/live-preview.js';
import { macroEditor } from '../fields/macroEditor.js';
import { collectionLabels } from '../../lib/site/collection-labels.js';
import { isSectionEnabled } from '../../lib/site/section-flags.js';

/** Collection of FAQ entries grouped by category with draft and live-preview support. */
export const Faqs: CollectionConfig = {
  slug: 'faqs',
  custom: { cmsCacheHooks: true },
  labels: collectionLabels('faqs'),
  admin: {
    group: 'FAQs',
    useAsTitle: 'question',
    defaultColumns: ['question', 'category', 'featuredOnHome', 'sortOrder'],
    livePreview: {
      url: ({ req }) => livePreviewUrl({ data: {}, collectionSlug: 'faqs', payload: req.payload }),
      breakpoints: livePreviewBreakpoints,
    },
  },
  access: {
    // Public reads stay available so caches and previews can still resolve
    // questions while the section is off; the switch removes them from every
    // public surface and closes writes.
    read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
    create: (args) => isSectionEnabled('faqs') && isAuthenticated(args),
    update: (args) => isSectionEnabled('faqs') && isAuthenticated(args),
    delete: (args) => isSectionEnabled('faqs') && isAuthenticated(args),
  },
  hooks: {
    ...cmsCollectionCacheHooks('faqs'),
  },
  fields: [
    {
      name: 'category',
      type: 'relationship',
      relationTo: 'faq-categories',
      required: true,
      index: true,
    },
    {
      // Kept only so the startup migration can read groups from older sites.
      name: 'groupTitle',
      type: 'select',
      options: ['General', 'Tailoring', 'Embroidery'],
      admin: { hidden: true },
    },
    {
      name: 'question',
      type: 'text',
      required: true,
    },
    {
      name: 'answer',
      type: 'richText',
      editor: macroEditor(),
      required: true,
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
    {
      name: 'featuredOnHome',
      type: 'checkbox',
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'sortOrder',
      type: 'number',
      admin: {
        position: 'sidebar',
      },
    },
  ],
  versions: { drafts: { autosave: true } },
};
