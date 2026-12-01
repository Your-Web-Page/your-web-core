/**
 * Payload CMS collection configuration for blog posts, including rich-text
 * content, categories, publish metadata, and draft/live-preview support.
 */

import type { CollectionConfig } from 'payload';
import { isAuthenticated } from '../access.js';
import { cmsCollectionCacheHooks } from '../../lib/cache/cms-cache.js';
import { livePreviewBreakpoints, livePreviewUrl } from '../../lib/preview/live-preview.js';
import { makeSlugHook, slugField } from '../fields/slug.js';
import { coreAdminComponents } from '../components/paths.js';
import { postsEditor } from './posts/editor.js';
import { stampPostAuthor, stampPublishDate } from './posts/hooks.js';
import { macroRichText } from '../fields/macroEditor.js';
import { collectionLabels } from '../../lib/site/collection-labels.js';
import { isPostsSectionEnabled } from '../../lib/site/section-flags.js';
import { publishingFields } from '../../lib/publishing/schema.js';

/** Collection of blog posts with public read access restricted to published entries. */
export const Post: CollectionConfig = {
  slug: 'posts',
  labels: collectionLabels('posts'),
  admin: {
    group: 'Posts',
    useAsTitle: 'title',
    defaultColumns: ['title', 'category', 'publishDate', 'readTime'],
    livePreview: {
      url: ({ data, req }) => livePreviewUrl({ data, collectionSlug: 'posts', payload: req.payload }),
      breakpoints: livePreviewBreakpoints,
    },
  },
  access: {
    // Public reads stay available so feeds and sitemaps can still read the
    // documents they are told to skip; the section switch removes them from
    // every public surface instead. Writes are closed while it is off.
    read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
    create: (args) => isPostsSectionEnabled() && isAuthenticated(args),
    update: (args) => isPostsSectionEnabled() && isAuthenticated(args),
    delete: (args) => isPostsSectionEnabled() && isAuthenticated(args),
  },
  hooks: {
    ...cmsCollectionCacheHooks('posts'),
    beforeValidate: [makeSlugHook('title')],
    beforeChange: [stampPublishDate, stampPostAuthor],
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
            macroRichText({ name: 'excerpt', required: true }),
            {
              name: 'content',
              type: 'richText',
              required: true,
              editor: postsEditor(),
            },
            {
              name: 'category',
              type: 'relationship',
              relationTo: 'post-categories',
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
            {
              type: 'row',
              fields: [
                {
                  name: 'publishDate',
                  type: 'text',
                  required: true,
                  admin: { width: '40%' },
                },
                {
                  name: 'isoDate',
                  type: 'text',
                  required: true,
                  admin: { width: '35%' },
                },
                {
                  name: 'readTime',
                  type: 'number',
                  required: true,
                  min: 1,
                  admin: { width: '25%' },
                },
              ],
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
                  Field: coreAdminComponents.publishingPanel,
                },
              },
            },
            publishingFields({ email: true }),
          ],
        },
      ],
    },
    slugField('title'),
    {
      name: 'author',
      type: 'relationship',
      relationTo: 'users',
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'lastSentAt',
      type: 'date',
      label: 'Last sent for email',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { hidden: true, readOnly: true },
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
  versions: {
    drafts: {
      autosave: true,
      schedulePublish: { timeFormat: 'h:mm aa', timeIntervals: 15 },
    },
  },
};
