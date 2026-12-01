/**
 * Payload CMS collection configuration for block-based marketing and content pages.
 */

import type { CollectionConfig } from 'payload';
import { publicReadAdminWrite } from '../../src/payload/access';
import { cmsCollectionCacheHooks } from '../../src/cache/cms-cache';
import { livePreviewBreakpoints, livePreviewUrl } from '../../src/lib/preview/live-preview';
import { slugField, makeSlugHook } from '../../src/payload/fields/slug';
import { pageLayoutField } from '../../src/payload/fields/pageLayout';

/** Collection of block-based pages with draft, live-preview, and cache-invalidation support. */
export const Pages: CollectionConfig = {
  slug: 'pages',
  custom: { cmsCacheHooks: true },
  labels: { singular: 'Page', plural: 'Pages' },
  admin: {
    group: 'Content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', '_status', 'updatedAt'],
    livePreview: {
      url: ({ data, req }) => livePreviewUrl({ data, collectionSlug: 'pages', payload: req.payload }),
      breakpoints: livePreviewBreakpoints,
      openByDefault: false,
    },
  },
  access: publicReadAdminWrite,
  hooks: {
    ...cmsCollectionCacheHooks('pages'),
    beforeOperation: [
      async ({ operation, req }) => {
        // Payload v4 + MongoDB driver 7 can send the first transaction command
        // more than once when field validation runs concurrently, which makes
        // macro relationships fail with a false validation error. One
        // unpaginated read establishes the transaction before validation.
        if (operation !== 'create' || !req.transactionID) return;
        await req.payload.find({
          collection: 'pages',
          limit: 1,
          pagination: false,
          depth: 0,
          overrideAccess: true,
          req,
        });
      },
    ],
    beforeValidate: [makeSlugHook('title', false)],
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    slugField('title'),
    pageLayoutField,
  ],
  versions: { drafts: { autosave: true } },
};

