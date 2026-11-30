/**
 * Payload CMS taxonomy collection for categorizing blog posts.
 */

import type { CollectionConfig } from 'payload';
import { publicReadAdminWrite } from '../access.js';
import { cmsCollectionCacheHooks } from '../../lib/cache/cms-cache.js';
import { makeSlugHook, slugField } from '../fields/slug.js';
import { sectionTaxonomyLabels } from '../../lib/site/collection-labels.js';

/** Collection of blog post categories with auto-generated slugs. */
export const PostCategories: CollectionConfig = {
  slug: 'post-categories',
  labels: sectionTaxonomyLabels('posts', { singular: 'Category', plural: 'Categories' }),
  admin: {
    group: 'Posts',
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'sortOrder'],
  },
  access: publicReadAdminWrite,
  hooks: {
    ...cmsCollectionCacheHooks('post-categories'),
    beforeValidate: [makeSlugHook('title')],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      unique: true,
    },
    slugField('title'),
    {
      name: 'sortOrder',
      type: 'number',
      admin: { position: 'sidebar' },
    },
  ],
};
