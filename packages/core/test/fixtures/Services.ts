/** Module for services (payload/collections/Services.ts). */
﻿import type { CollectionConfig } from 'payload';
import { isAuthenticated } from '../../src/payload/access';
import { cmsCollectionCacheHooks } from '../../src/cache/cms-cache';
import { livePreviewBreakpoints, livePreviewUrl } from '../../src/lib/preview/live-preview';
import { slugField, makeSlugHook } from '../../src/payload/fields/slug';
import { macroEditor, macroRichText } from '../../src/payload/fields/macroEditor';
import { collectionLabels } from '../../src/lib/site/collection-labels';
import { isSectionEnabled } from '../../src/lib/site/section-flags';

/** Services. */
export const Services: CollectionConfig = {
  slug: 'services',
  custom: { cmsCacheHooks: true },
  labels: collectionLabels('services'),
  admin: {
    group: 'Services',
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'sortOrder'],
    livePreview: {
      url: ({ data, req }) => livePreviewUrl({ data, collectionSlug: 'services', payload: req.payload }),
      breakpoints: livePreviewBreakpoints,
    },
  },
  access: {
    // Public reads stay available so sitemaps and previews can still resolve
    // documents while the section is off; the switch removes them from every
    // public surface and closes writes.
    read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
    create: (args) => isSectionEnabled('services') && isAuthenticated(args),
    update: (args) => isSectionEnabled('services') && isAuthenticated(args),
    delete: (args) => isSectionEnabled('services') && isAuthenticated(args),
  },
  hooks: {
    ...cmsCollectionCacheHooks('services'),
    beforeValidate: [makeSlugHook('title')],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    {
      name: 'image',
      type: 'upload',
      relationTo: 'media',
    },
    macroRichText({
      name: 'short',
      required: true,
    }),
    {
      name: 'intro',
      type: 'richText',
      editor: macroEditor(),
      required: true,
    },
    {
      name: 'content',
      type: 'richText',
      editor: macroEditor(),
    },
    {
      name: 'overview',
      type: 'array',
      required: true,
      fields: [macroRichText({ name: 'text', required: true })],
    },
    {
      name: 'included',
      type: 'array',
      required: true,
      fields: [macroRichText({ name: 'text', required: true })],
    },
    {
      name: 'forWho',
      type: 'array',
      required: true,
      fields: [macroRichText({ name: 'text', required: true })],
    },
    {
      name: 'steps',
      type: 'array',
      required: true,
      fields: [
        macroRichText({ name: 'title', required: true }),
        macroRichText({ name: 'description', required: true }),
      ],
    },
    slugField('title'),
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

