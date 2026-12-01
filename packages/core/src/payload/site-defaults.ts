/**
 * The backend defaults every site inherits from `@your-web-page/yourweb-core`.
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
import type { CorePluginExtensions, SiteAdminConfig } from '../site.js';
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
import { coreAdminComponents } from './components/paths.js';
import { shadowsSiteCollection } from './site-collection-paths.js';
import { Navigation } from './globals/Navigation.js';
import { Footer } from './globals/Footer.js';
import { Settings } from './globals/Settings.js';
import { Social } from './globals/Social.js';
import { SECTION_PAGE_GLOBALS, SECTION_PAGES } from './globals/SectionPages.js';
import { migrateContentSections } from '../lib/site/section-migrations.js';
import { migrateSocialGlobalSlug } from '../lib/site/social-global-migration.js';
import { syncCollectionLabels } from '../lib/site/collection-labels.js';
import { syncSectionFlags } from '../lib/site/section-flags.js';
import { livePreviewBreakpoints, livePreviewUrl } from '../lib/preview/live-preview.js';
import {
  REDIRECT_COLLECTION_SLUGS,
  SEARCH_COLLECTION_SLUGS,
  SEO_COLLECTION_SLUGS,
} from './collection-slugs.js';

type AdminConfig = NonNullable<Config['admin']>;

/** The timezone choices available to sites; each site picks its own default. */
export const coreTimezones: AdminConfig['timezones'] = {
  defaultTimezone: 'UTC',
  supportedTimezones: [
    { label: 'Atlantic (Halifax)', value: 'America/Halifax' },
    { label: 'Newfoundland (St. John’s)', value: 'America/St_Johns' },
    { label: 'Eastern (Toronto)', value: 'America/Toronto' },
    { label: 'Central (Winnipeg)', value: 'America/Winnipeg' },
    { label: 'Mountain (Edmonton)', value: 'America/Edmonton' },
    { label: 'Pacific (Vancouver)', value: 'America/Vancouver' },
    { label: 'UTC', value: 'UTC' },
  ],
};

type AdminComponent = NonNullable<
  NonNullable<AdminConfig['components']>['beforeNavLinks']
>[number];

/** Stable identity for a Payload component path, used to avoid duplicate sidebar links. */
function componentKey(component: AdminComponent): string {
  if (!component) return 'false';
  return typeof component === 'string'
    ? component
    : `${component.path}#${component.exportName ?? 'default'}`;
}

/** Merge component groups in order, keeping the first occurrence of each path. */
function mergeComponents(
  ...groups: Array<readonly AdminComponent[] | undefined>
): AdminComponent[] {
  const seen = new Set<string>();
  return groups.flatMap((group) => group ?? []).filter((component) => {
    const key = componentKey(component);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Admin chrome every site gets unless `useCoreAdminDefaults` is false. */
export const coreAdminComponentDefaults = {
  beforeNavLinks: [coreAdminComponents.viewSiteLink],
  afterNavLinks: [
    coreAdminComponents.clearAdminBarCache,
    coreAdminComponents.sectionsNavVisibility,
  ],
} as const;

/** The shared same-origin live-preview URL builder. */
export const coreLivePreview: AdminConfig['livePreview'] = {
  url: ({ data, collectionConfig, globalConfig, req }) =>
    livePreviewUrl({ data, collectionConfig, globalConfig, payload: req.payload }),
  breakpoints: livePreviewBreakpoints,
  openByDefault: true,
};

/**
 * Build the admin config from the site's panel and brand.
 *
 * Sites own their import map, icons and brand components. Core fills the
 * brand-derived title, timezone choices and live-preview wiring, and appends
 * its shared sidebar helpers unless `useCoreAdminDefaults` is false. Duplicate
 * component paths are kept once, so upgrading an older site cannot render two
 * copies of the same link.
 */
export function coreAdmin(site: {
  brand: string;
  admin: SiteAdminConfig;
  useCoreAdminDefaults?: boolean;
}): AdminConfig {
  const { timezones, livePreview, user, ...admin } = site.admin;
  const components = admin.components ?? {};
  const defaults = site.useCoreAdminDefaults === false ? undefined : coreAdminComponentDefaults;
  return {
    ...admin,
    user: user ?? Users.slug,
    timezones: timezones ?? coreTimezones,
    livePreview: livePreview ?? coreLivePreview,
    meta: {
      titleSuffix: `- ${site.brand} CMS`,
      ...site.admin.meta,
    },
    components: {
      ...components,
      // Site nav additions stay first so a brand wordmark remains above the
      // shared "View site" link. The other shared links come before site extras.
      beforeNavLinks: mergeComponents(
        components.beforeNavLinks,
        defaults?.beforeNavLinks,
      ),
      afterNavLinks: mergeComponents(
        defaults?.afterNavLinks,
        components.afterNavLinks,
      ),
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

/** Merge a core list with site additions without duplicates. */
export function mergeCollectionSlugs(
  defaults: readonly string[],
  additions: readonly string[] = [],
): string[] {
  return [...new Set([...defaults, ...additions])];
}

/**
 * Reject extension slugs that do not exist in the final core/site schema.
 * Catching this at boot is safer than silently indexing nothing forever.
 */
export function assertExtensionSlugs(
  options: CorePluginExtensions,
  collections: readonly CollectionConfig[],
  globals: readonly GlobalConfig[],
): void {
  const checks = [
    {
      label: 'redirectCollections',
      slugs: options.redirectCollections,
      available: new Set(collections.map((collection) => collection.slug)),
      kind: 'collection',
    },
    {
      label: 'searchCollections',
      slugs: options.searchCollections,
      available: new Set(collections.map((collection) => collection.slug)),
      kind: 'collection',
    },
    {
      label: 'seoCollections',
      slugs: options.seoCollections,
      available: new Set(collections.map((collection) => collection.slug)),
      kind: 'collection',
    },
    {
      label: 'seoGlobals',
      slugs: options.seoGlobals,
      available: new Set(globals.map((global) => global.slug)),
      kind: 'global',
    },
  ];

  for (const check of checks) {
    for (const slug of check.slugs ?? []) {
      if (!check.available.has(slug)) {
        throw new Error(
          `[yourweb] ${check.label} references unknown ${check.kind} "${slug}". ` +
            'Add it to the site schema before registering it.',
        );
      }
    }
  }

  const coreSeoCollections = new Set<string>(SEO_COLLECTION_SLUGS);
  const coreSeoGlobals = new Set<string>(['settings', ...Object.values(SECTION_PAGE_GLOBALS)]);
  const customSeo = [
    ...(options.seoCollections ?? []).filter((slug) => !coreSeoCollections.has(slug)),
    ...(options.seoGlobals ?? []).filter((slug) => !coreSeoGlobals.has(slug)),
  ];
  if (customSeo.length && !options.resolveSeoURL) {
    throw new Error(
      `[yourweb] ${customSeo.join(', ')} uses custom SEO but no resolveSeoURL. ` +
        'Provide a canonical URL resolver for site-defined SEO content.',
    );
  }
}

/** Build the default plugin stack in the order the admin expects. */
export function corePlugins(
  options: { mcp?: CoreMcpOptions; defaultToEmail?: string } & CorePluginExtensions = {},
): Plugin[] {
  return [
    createMediaStoragePlugin(),
    redirectsPlugin({
      collections: mergeCollectionSlugs(
        REDIRECT_COLLECTION_SLUGS,
        options.redirectCollections,
      ),
      overrides: { admin: { group: 'System' } },
    }),
    createSearchPlugin({
      collections: mergeCollectionSlugs(
        SEARCH_COLLECTION_SLUGS,
        options.searchCollections,
      ),
    }),
    createSeoPlugin({
      collections: mergeCollectionSlugs(SEO_COLLECTION_SLUGS, options.seoCollections),
      globals: mergeCollectionSlugs(
        ['settings', ...Object.values(SECTION_PAGE_GLOBALS)],
        options.seoGlobals,
      ),
      resolveURL: options.resolveSeoURL,
    }),
    createFormBuilderPlugin(options.defaultToEmail),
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
 * Move the old Social Integration email copy onto the Posts publishing page.
 *
 * The copy is now edited with the other Posts defaults. The old hidden fields
 * are only a compatibility source; this runs once and never overwrites a
 * defaults page that has saved any email value, including a deliberate
 * disable or an intentionally cleared HTML body.
 */
export async function migratePublishingEmailDefaults(payload: Payload): Promise<void> {
  const social = await payload
    .findGlobal({
      slug: 'social-integration',
      depth: 0,
      overrideAccess: true,
      showHiddenFields: true,
    })
    .catch(() => null);
  const legacy = (social as { email?: Record<string, unknown> } | null)?.email;
  const template =
    typeof legacy?.template === 'string' ? legacy.template.trim() : '';
  if (!template) return;
  const source = legacy ?? {};

  const current = await payload
    .findGlobal({
      // Generated by the core config; not part of the generated GlobalSlug union.
      slug: 'publishing-posts' as never,
      depth: 0,
      overrideAccess: true,
    })
    .catch(() => null);
  const currentEmail = (current as { email?: Record<string, unknown> } | null)?.email;
  // Any saved email field means the editor has owned this page since the
  // migration. Re-copying on restart could undo a disabled switch, a custom
  // sender or an intentionally empty HTML body, so leave it alone.
  if (
    currentEmail &&
    Object.keys(currentEmail).some(
      (key) => currentEmail[key] !== undefined && currentEmail[key] !== null,
    )
  ) {
    return;
  }

  await payload
    .updateGlobal({
      slug: 'publishing-posts' as never,
      data: {
        email: {
          enabled: source.enabled !== false,
          ...(typeof source.title === 'string' && source.title.trim()
            ? { subject: source.title }
            : {}),
          ...(typeof source.fromName === 'string' && source.fromName.trim()
            ? { fromName: source.fromName }
            : {}),
          ...(typeof source.fromEmail === 'string' && source.fromEmail.trim()
            ? { fromEmail: source.fromEmail }
            : {}),
          template,
        },
      } as never,
      overrideAccess: true,
    })
    .catch((error) => {
      console.error(
        '[publishing-migration] could not copy the old email copy:',
        error instanceof Error ? error.message : error,
      );
    });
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
  await migratePublishingEmailDefaults(payload);

  const settings = await payload
    .findGlobal({ slug: 'settings', depth: 0, overrideAccess: true })
    .catch(() => null);
  syncCollectionLabels(settings);
  syncSectionFlags(settings);

  // New saves are rejected by the Pages slug hook, but a page saved before a
  // site collection was added would still be silently shadowed. Surface it
  // once at boot instead of leaving the editor to discover a 404.
  const pages = await payload
    .find({
      collection: 'pages',
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    .catch(() => null);
  const shadowed = (pages?.docs ?? [])
    .map((page) => String(page.slug ?? ''))
    .filter(shadowsSiteCollection);
  if (shadowed.length) {
    console.warn(
      `[yourweb] Pages ${shadowed.join(', ')} are shadowed by site-collection routes. ` +
        'Rename these pages in the admin before relying on the public collection URLs.',
    );
  }
}
