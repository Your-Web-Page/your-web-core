/** Module for project types (payload/collections/ProjectTypes.ts). */
import type { CollectionConfig } from 'payload';
import { publicReadAdminWrite } from '../access.js';
import { cmsCollectionCacheHooks } from '../../lib/cache/cms-cache.js';
import { makeSlugHook, slugField } from '../fields/slug.js';
import { sectionTaxonomyLabels } from '../../lib/site/collection-labels.js';

/** ProjectTypes. */
export const ProjectTypes: CollectionConfig = {
  slug: 'project-types',
  labels: sectionTaxonomyLabels('projects', { singular: 'Type', plural: 'Types' }),
  admin: {
    group: 'Projects',
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'sortOrder'],
  },
  access: publicReadAdminWrite,
  hooks: {
    ...cmsCollectionCacheHooks('project-types'),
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
