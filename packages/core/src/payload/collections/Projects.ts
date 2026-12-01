/** Module for projects (payload/collections/Projects.ts). */
import type { CollectionConfig } from 'payload';
import { isAuthenticated } from '../access.js';
import { cmsCollectionCacheHooks } from '../../lib/cache/cms-cache.js';
import { livePreviewBreakpoints, livePreviewUrl } from '../../lib/preview/live-preview.js';
import { slugField, makeSlugHook } from '../fields/slug.js';
import { coreAdminComponents } from '../components/paths.js';
import { macroEditor, macroRichText } from '../fields/macroEditor.js';
import { collectionLabels } from '../../lib/site/collection-labels.js';
import { isSectionEnabled } from '../../lib/site/section-flags.js';
import { publishingFields } from '../../lib/publishing/schema.js';

/** Projects. */
export const Projects: CollectionConfig = {
  slug: 'projects',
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
        {
          label: 'Publishing',
          fields: [
            {
              name: 'publishing',
              type: 'ui',
              admin: {
                components: {
                  Field:
                    coreAdminComponents.projectPublishingPanel,
                },
              },
            },
            publishingFields({ email: false }),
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
    {
      name: 'facebookPostId',
      type: 'text',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'facebookPublishedAt',
      type: 'date',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'facebookStoryPostId',
      type: 'text',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'facebookStoryPublishedAt',
      type: 'date',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'instagramPostId',
      type: 'text',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'instagramPublishedAt',
      type: 'date',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'instagramStoryPostId',
      type: 'text',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'instagramStoryPublishedAt',
      type: 'date',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'googleProfilePostId',
      type: 'text',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'googleProfilePublishedAt',
      type: 'date',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'googleUpdatesPostId',
      type: 'text',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'googleUpdatesPublishedAt',
      type: 'date',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'googlePhotosPostId',
      type: 'text',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'googlePhotosPublishedAt',
      type: 'date',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'linkedinPostId',
      type: 'text',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'linkedinPublishedAt',
      type: 'date',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
    },
  ],
  versions: { drafts: { autosave: true } },
};
