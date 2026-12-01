/** Module for projects (payload/collections/Projects.ts). */
import type { CollectionConfig } from 'payload';
import { isAuthenticated } from '../../src/payload/access';
import { cmsCollectionCacheHooks } from '../../src/cache/cms-cache';
import { livePreviewBreakpoints, livePreviewUrl } from '../../src/lib/preview/live-preview';
import { slugField, makeSlugHook } from '../../src/payload/fields/slug';
import { macroEditor, macroRichText } from '../../src/payload/fields/macroEditor';
import { collectionLabels } from '../../src/lib/site/collection-labels';
import { isSectionEnabled } from '../../src/lib/site/section-flags';

/** Projects. */
export const Projects: CollectionConfig = {
  slug: 'projects',
  custom: { cmsCacheHooks: true },
  labels: collectionLabels('projects'),
  admin: {
    group: 'Projects',
    useAsTitle: 'title',
    defaultColumns: ['title', 'type', 'sortOrder'],
    livePreview: {
      url: ({ data, req }) => livePreviewUrl({ data, collectionSlug: 'projects', payload: req.payload }),
      breakpoints: livePreviewBreakpoints,
    },
  },
  access: {
    // Public reads stay available so sitemaps and previews can still resolve
    // documents while the section is off; the switch removes them from every
    // public surface and closes writes.
    read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
    create: (args) => isSectionEnabled('projects') && isAuthenticated(args),
    update: (args) => isSectionEnabled('projects') && isAuthenticated(args),
    delete: (args) => isSectionEnabled('projects') && isAuthenticated(args),
  },
  hooks: {
    ...cmsCollectionCacheHooks('projects'),
    beforeValidate: [makeSlugHook('title')],
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Content',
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
            {
              name: 'type',
              type: 'relationship',
              relationTo: 'project-types',
              required: true,
              admin: {
                allowCreate: true,
                allowEdit: true,
              },
            },
            {
              name: 'tags',
              type: 'array',
              required: true,
              fields: [
                {
                  name: 'tag',
                  type: 'text',
                  required: true,
                },
              ],
            },
            macroRichText({ name: 'role', required: true }),
            {
              name: 'summary',
              type: 'richText',
              editor: macroEditor(),
              required: true,
            },
            {
              name: 'challenge',
              type: 'richText',
              editor: macroEditor(),
              required: true,
            },
            {
              name: 'approach',
              type: 'richText',
              editor: macroEditor(),
              required: true,
            },
            {
              name: 'outcomes',
              type: 'array',
              required: true,
              fields: [macroRichText({ name: 'text', required: true })],
            },
          ],
        },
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
