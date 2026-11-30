/** Module for FAQ categories (payload/collections/FaqCategories.ts). */
import type { CollectionConfig } from 'payload';
import { isAuthenticated } from '../access.js';
import { cmsCollectionCacheHooks } from '../../lib/cache/cms-cache.js';
import { isSectionEnabled } from '../../lib/site/section-flags.js';
import { makeSlugHook, slugField } from '../fields/slug.js';
import { sectionTaxonomyLabels } from '../../lib/site/collection-labels.js';

/**
 * Groups FAQ entries into topics. The FAQ page renders one accordion per
 * category, in sort order, so the category name is the visible section heading.
 */
export const FaqCategories: CollectionConfig = {
  slug: 'faq-categories',
  labels: sectionTaxonomyLabels('faqs', { singular: 'Category', plural: 'Categories' }),
  admin: {
    group: 'FAQs',
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'sortOrder'],
  },
  access: {
    read: (): boolean => true,
    create: (args) => isSectionEnabled('faqs') && isAuthenticated(args),
    update: (args) => isSectionEnabled('faqs') && isAuthenticated(args),
    delete: (args) => isSectionEnabled('faqs') && isAuthenticated(args),
  },
  hooks: {
    ...cmsCollectionCacheHooks('faq-categories'),
    beforeValidate: [makeSlugHook('title')],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      unique: true,
      index: true,
    },
    slugField('title'),
    {
      name: 'sortOrder',
      type: 'number',
      admin: { position: 'sidebar' },
    },
  ],
  timestamps: true,
};
