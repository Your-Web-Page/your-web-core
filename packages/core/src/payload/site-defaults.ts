/**
 * The backend defaults every site inherits from `@yourweb/core`.
 *
 * A site supplies its brand, admin panel, database/email adapters and content
 * pack. This module supplies the schema, plugins, upload transforms, scheduled
 * jobs, generated-types location and startup migrations that should be identical
 * on every site.
 */
import path from 'node:path';
import { sharpTransformer } from '@payloadcms/transformer-sharp';
import { redirectsPlugin } from '@payloadcms/plugin-redirects';
import type { CollectionConfig, Config, GlobalConfig, Payload, Plugin } from 'payload';
import sharp from 'sharp';
import { createMediaStoragePlugin } from './plugins/mediaStorage.js';
import { createSearchPlugin } from './plugins/search.js';
import { createSeoPlugin } from './plugins/seo.js';
import { createFormBuilderPlugin } from './plugins/formBuilder.js';
import { createMcpPlugin } from './plugins/mcp.js';
import { Pages } from './collections/Pages.js';
import { Services } from './collections/Services.js';
import { Projects } from './collections/Projects.js';
import { Post } from './collections/Posts.js';
import { Faqs } from './collections/Faqs.js';
import { Testimonials } from './collections/Testimonials.js';
import { Macros } from './collections/Macros.js';
import { ProjectTypes } from './collections/ProjectTypes.js';
import { PostCategories } from './collections/PostCategories.js';
import { TestimonialSources } from './collections/TestimonialSources.js';
import { FaqCategories } from './collections/FaqCategories.js';
import { Media } from './collections/Media.js';
import { FormUploads } from './collections/FormUploads.js';
import { Subscribers } from './collections/Subscribers.js';
import { Users } from './collections/Users.js';
import { Navigation } from './globals/Navigation.js';
import { Footer } from './globals/Footer.js';
import { Settings } from './globals/Settings.js';
import { Social } from './globals/Social.js';
import { SECTION_PAGES } from './globals/SectionPages.js';
import { migrateContentSections } from '../lib/site/section-migrations.js';
import { migrateSocialGlobalSlug } from '../lib/site/social-global-migration.js';
import { syncCollectionLabels } from '../lib/site/collection-labels.js';
import { syncSectionFlags } from '../lib/site/section-flags.js';
import { REDIRECT_COLLECTION_SLUGS } from './collection-slugs.js';

/**
 * Build the admin config from the site's panel and brand.
 *
 * Sites still own their import map, component paths and preview URL; core
 * fills the brand-derived defaults so a new site does not repeat them.
 */
export function coreAdmin(site: {
  brand: string;
  admin: NonNullable<Config['admin']>;
}): NonNullable<Config['admin']> {
  return {
    ...site.admin,
    meta: {
      titleSuffix: `- ${site.brand} CMS`,
      ...site.admin.meta,
    },
  };
}

/** The standard content, taxonomy, media and system collections. */
export const coreCollections: CollectionConfig[] = [
  Pages,
  Services,
  Projects,
  Post,
  Faqs,
  Testimonials,
  Macros,
  ProjectTypes,
  PostCategories,
  TestimonialSources,
  FaqCategories,
  Media,
  FormUploads,
  Subscribers,
  Users,
];

/** The standard site globals, including one landing page per content section. */
export const coreGlobals: GlobalConfig[] = [
  Navigation,
  Footer,
  Settings,
  Social,
  ...SECTION_PAGES,
];

/** Site-specific MCP instructions and server label. */
export interface CoreMcpOptions {
  contentGuide?: string;
  serverName?: string;
}

/** Build the default plugin stack in the order the admin expects. */
export function corePlugins(options: {
  mcp?: CoreMcpOptions;
} = {}): Plugin[] {
  return [
    createMediaStoragePlugin(),
    redirectsPlugin({
      collections: [...REDIRECT_COLLECTION_SLUGS],
      overrides: { admin: { group: 'System' } },
    }),
    createSearchPlugin(),
    createSeoPlugin(),
    createFormBuilderPlugin(),
    createMcpPlugin(options.mcp),
  ];
}

/** Sharp variants for the media collection and form uploads. */
export function coreUpload(): NonNullable<Config['upload']> {
  return {
    transformers: [
      sharpTransformer({
        sharp,
        collections: {
          media: {
            focalPoint: true,
            variants: [
              { name: 'thumbnail', width: 300 },
              { name: 'square', width: 500, height: 500 },
              { name: 'small', width: 600 },
              { name: 'medium', width: 900 },
              { name: 'large', width: 1400 },
              { name: 'xlarge', width: 1920 },
              { name: 'og', width: 1200, height: 630, crop: 'center' },
            ],
          },
        },
      }),
    ],
  };
}

/** Scheduled publishing needs the long-running `next start` process. */
export const coreJobs: NonNullable<Config['jobs']> = {
  autoRun: [{ cron: '* * * * *', queue: 'default', limit: 10 }],
};

/** Keep Payload's generated schema in the site's ignored build cache. */
export function coreTypescript(): NonNullable<Config['typescript']> {
  return {
    outputFile: path.resolve(process.cwd(), 'node_modules/.cache/payload-types.ts'),
  };
}

/**
 * Startup migrations shared by every site.
 *
 * Each step is idempotent and safe to run on every boot. Site-specific startup
 * work can be appended through `SiteDefinition.onInit`.
 */
export async function coreOnInit(payload: Payload): Promise<void> {
  try {
    await migrateSocialGlobalSlug(payload);
  } catch (error) {
    console.error(
      '[social-migration] could not move the Social Integration global:',
      error instanceof Error ? error.message : error,
    );
  }

  await migrateContentSections(payload);

  const settings = await payload
    .findGlobal({ slug: 'settings', depth: 0, overrideAccess: true })
    .catch(() => null);
  syncCollectionLabels(settings);
  syncSectionFlags(settings);
}
