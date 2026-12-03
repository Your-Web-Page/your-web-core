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
import { macroValidationPlugin } from './plugins/macroValidation.js';
import { createVisualEditorPlugin } from './plugins/visualEditor.js';
import { Macros } from './collections/Macros.js';
import { Media } from './collections/Media.js';
import { FormUploads } from './collections/FormUploads.js';
import { Users } from './collections/Users.js';
import { NewsletterSubscribers } from './collections/NewsletterSubscribers.js';
import { Webhooks } from './collections/Webhooks.js';
import { WebhookDeliveries } from './collections/WebhookDeliveries.js';
import { coreAdminComponents } from './components/paths.js';
import { shadowsSiteCollection } from './site-collection-paths.js';
import { Navigation } from './globals/Navigation.js';
import { Footer } from './globals/Footer.js';
import { SiteTools } from './globals/SiteTools.js';
import { migrateContentSections } from '../lib/site/section-migrations.js';
import { migrateMacroTextFields } from './migrations/macro-text.js';
import { syncCollectionLabels } from '../lib/site/collection-labels.js';
import { syncSectionFlags } from '../lib/site/section-flags.js';
import { getSiteRuntime, relatedCollectionsFor } from './site-runtime.js';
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
  if (typeof component === 'string') return component;
  // A bare path and `{ path }` both resolve the default export, so they are
  // the same component. Without this, a site that already lists a core default
  // as a string would get the shared link twice.
  return component.exportName ? `${component.path}#${component.exportName}` : component.path;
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
 * Core fills the import-map location, brand-derived title, timezone choices
 * and live-preview wiring, and appends its shared sidebar helpers unless
 * `useCoreAdminDefaults` is false. Sites own their icons and brand components.
 * Duplicate component paths are kept once, so upgrading an older site cannot
 * render two copies of the same link.
 */
export function coreAdmin(site: {
  brand: string;
  admin?: SiteAdminConfig;
  useCoreAdminDefaults?: boolean;
}): AdminConfig {
  const { timezones, livePreview, user, ...admin } = site.admin ?? {};
  const components = admin.components ?? {};
  const defaults = site.useCoreAdminDefaults === false ? undefined : coreAdminComponentDefaults;
  // The section-visibility link needs the site's own groups. Core passes them
  // as client props so the admin component never carries a section map.
  const sectionGroups = getSiteRuntime().groups.map((group) => ({
    key: group.key,
    label: group.label,
    collectionSlug: group.collectionSlug,
    pageSlug: group.pageSlug,
    related: relatedCollectionsFor(group),
  }));
  const defaultAfterNavLinks = defaults?.afterNavLinks?.map((component) =>
    component === coreAdminComponents.sectionsNavVisibility
      ? { path: coreAdminComponents.sectionsNavVisibility, clientProps: { groups: sectionGroups } }
      : component,
  );
  return {
    ...admin,
    user: user ?? Users.slug,
    timezones: timezones ?? coreTimezones,
    livePreview: livePreview ?? coreLivePreview,
    meta: {
      titleSuffix: `- ${site.brand} CMS`,
      ...admin.meta,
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
        defaultAfterNavLinks,
        components.afterNavLinks,
      ),
    },
  };
}

/**
 * Core-owned system collections. Every content collection - pages, section
 * children and their taxonomies - is declared by the site, so an upgrade of
 * core never adds or removes an editor-facing content type.
 */
export const coreCollections: CollectionConfig[] = [
  Macros,
  Media,
  FormUploads,
  NewsletterSubscribers,
  Webhooks,
  WebhookDeliveries,
  Users,
];

/**
 * Core-owned site chrome globals; sites supply their section landing pages.
 * Settings is generated per site from its declared groups by createPayloadConfig,
 * so it must not also be appended here or Payload registers two `settings`
 * globals and fails with a duplicate discriminator.
 */
export const coreGlobals: GlobalConfig[] = [
  Navigation,
  Footer,
  SiteTools,
];

/** Site-specific MCP instructions and server label. */
export interface CoreMcpOptions {
  contentGuide?: string;
  serverName?: string;
  /** Per-collection description overrides for the MCP schema summary. */
  collections?: Record<string, { description?: string }>;
  /** Per-global description overrides for the MCP schema summary. */
  globals?: Record<string, { description?: string }>;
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

  const runtime = getSiteRuntime();
  const coreSeoCollections = new Set<string>([
    ...SEO_COLLECTION_SLUGS,
    runtime.pageSlug,
    ...runtime.groups.map((group) => group.collectionSlug),
  ]);
  const coreSeoGlobals = new Set<string>([
    'settings',
    ...runtime.groups.map((group) => group.pageSlug),
  ]);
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
  const runtime = getSiteRuntime();
  const groupCollections = runtime.groups.map((group) => group.collectionSlug);
  const groupGlobals = runtime.groups.map((group) => group.pageSlug);
  const coreCollections = [runtime.pageSlug, ...groupCollections];
  return [
    createMediaStoragePlugin(),
    redirectsPlugin({
      collections: mergeCollectionSlugs(
        coreCollections,
        options.redirectCollections,
      ),
      overrides: { admin: { group: 'System' } },
    }),
    createSearchPlugin({
      collections: mergeCollectionSlugs(
        coreCollections,
        options.searchCollections,
      ),
    }),
    createSeoPlugin({
      collections: mergeCollectionSlugs(
        coreCollections,
        options.seoCollections,
      ),
      globals: mergeCollectionSlugs(
        ['settings', ...groupGlobals],
        options.seoGlobals,
      ),
      resolveURL: options.resolveSeoURL,
    }),
    createFormBuilderPlugin(options.defaultToEmail),
    createMcpPlugin(options.mcp),
    macroValidationPlugin(),
    createVisualEditorPlugin(),
  ];
}

/** Sharp variants for the media collection and form uploads. */
export function coreUpload(): NonNullable<Config['upload']> {
  return {
    // Media can hold video and public form files are scanned in memory, so one
    // request must not be able to exhaust the process.
    limits: { fileSize: 100 * 1024 * 1024 },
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


export const coreJobs: NonNullable<Config['jobs']> = {
  autoRun: [{ cron: '* * * * *', queue: 'default', limit: 10 }],
};

/**
 * Keep Payload's generated schema in the site's source tree.
 *
 * The site owns its content schema, so it owns the generated types too: the
 * file augments Payload's `GeneratedTypes` with the site's collections and is
 * committed next to the config that produced it. A site can still override
 * `typescript` in `defineSite`.
 */
export function coreTypescript(): NonNullable<Config['typescript']> {
  return {
    outputFile: path.resolve(process.cwd(), 'src/payload-types.ts'),
  };
}

/**
 * Startup migrations shared by every site.
 *
 * Each step is idempotent and safe to run on every boot. Site-specific startup
 * work can be appended through `SiteDefinition.onInit`.
 */
export async function coreOnInit(payload: Payload): Promise<void> {
  // Flatten legacy Lexical copy first: the section upgrade below writes whole
  // link arrays back to Payload, and those old rich-text labels would fail the
  // new text-field cast before the macro migration gets a chance to fix them.
  await migrateMacroTextFields(payload);
  await migrateContentSections(payload);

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
      collection: getSiteRuntime().pageSlug as any,
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    .catch(() => null);
  const shadowed = (pages?.docs ?? [])
    .map((page) => String((page as Record<string, any>).slug ?? ''))
    .filter(shadowsSiteCollection);
  if (shadowed.length) {
    console.warn(
      `[yourweb] Pages ${shadowed.join(', ')} are shadowed by site-collection routes. ` +
        'Rename these pages in the admin before relying on the public collection URLs.',
    );
  }
}
