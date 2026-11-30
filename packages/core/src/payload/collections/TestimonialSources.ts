/** Module for testimonial sources (payload/collections/TestimonialSources.ts). */
import type { CollectionConfig } from 'payload';
import { isAuthenticated } from '../access.js';
import { cmsCollectionCacheHooks } from '../../lib/cache/cms-cache.js';
import { isSectionEnabled } from '../../lib/site/section-flags.js';
import { sectionTaxonomyLabels } from '../../lib/site/collection-labels.js';

/**
 * Where a client review was published. Keeping this separate from the quote
 * lets the public testimonial tabs group and label reviews without repeating
 * free-text source labels on every entry.
 */
export const TestimonialSources: CollectionConfig = {
  slug: 'testimonial-sources',
  labels: sectionTaxonomyLabels('testimonials', { singular: 'Source', plural: 'Sources' }),
  admin: {
    group: 'Testimonials',
    useAsTitle: 'name',
    defaultColumns: ['name', 'sortOrder', 'updatedAt'],
  },
  access: {
    read: (): boolean => true,
    create: (args) => isSectionEnabled('testimonials') && isAuthenticated(args),
    update: (args) => isSectionEnabled('testimonials') && isAuthenticated(args),
    delete: (args) => isSectionEnabled('testimonials') && isAuthenticated(args),
  },
  hooks: cmsCollectionCacheHooks('testimonial-sources'),
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
      unique: true,
      index: true,
    },
    {
      name: 'sortOrder',
      type: 'number',
    },
  ],
  timestamps: true,
};
