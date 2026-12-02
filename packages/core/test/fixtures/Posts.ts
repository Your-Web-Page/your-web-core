/**
 * Payload CMS collection configuration for blog posts, including rich-text
 * content, categories, publish metadata, and draft/live-preview support.
 */

import type { CollectionConfig } from 'payload';
import { isAuthenticated } from '../../src/payload/access';
import { cmsCollectionCacheHooks } from '../../src/cache/cms-cache';
import { livePreviewBreakpoints, livePreviewUrl } from '../../src/lib/preview/live-preview';
import { makeSlugHook, slugField } from '../../src/payload/fields/slug';
import { postsEditor } from './posts/editor.js';
import { stampPostAuthor, stampPublishDate } from './posts/hooks.js';
import { macroRichText } from '../../src/payload/fields/macroEditor';
import { collectionLabels } from '../../src/lib/site/collection-labels';
import { isSectionEnabled } from '../../src/lib/site/section-flags';

/** Collection of blog posts with public read access restricted to published entries. */
export const Post: CollectionConfig = {
  slug: 'posts',
  custom: { cmsCacheHooks: true },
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
    create: (args) => isSectionEnabled('posts') && isAuthenticated(args),
    update: (args) => isSectionEnabled('posts') && isAuthenticated(args),
    delete: (args) => isSectionEnabled('posts') && isAuthenticated(args),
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
  ],
  versions: {
    drafts: {
      autosave: true,
      schedulePublish: { timeFormat: 'h:mm aa', timeIntervals: 15 },
    },
  },
};
