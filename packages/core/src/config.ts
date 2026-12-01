/**
 * The Payload config factory shared by every site.
 *
 * Core owns the standard schema, plugins, upload pipeline, scheduled jobs,
 * generated-types location and startup migrations. A site supplies only its
 * brand, admin panel, database adapter and the pieces that are genuinely
 * site-specific: its content pack, MCP copy and any deliberate additions.
 */
import { buildConfig } from 'payload';
import type { Block, CollectionConfig, GlobalConfig, Plugin } from 'payload';
import type { SiteDefinition } from './site.js';
import { requireEnv } from './env.js';
import { registerPayloadConfig } from './payload/config-registry.js';
import { withCmsCacheInvalidationSuppressed } from './lib/cache/cms-cache.js';
import { getAllowedOrigins, getServerSideURL } from './lib/http/get-url.js';
import { macroEditor } from './payload/fields/macroEditor.js';
import {
  assertValidSiteCollections,
  createSiteCollection,
  siteCollectionSeoUrl,
  siteCollectionUsesRedirects,
  siteCollectionUsesSeo,
} from './payload/site-collections.js';
import { registerSiteCollectionPaths } from './payload/site-collection-paths.js';
import { DEFAULT_CONTENT_ROUTES, reservedSectionSlugs } from './routing/content-routes.js';
import {
  configureSiteRuntime,
  DEFAULT_GROUPS,
  type GroupCollectionDefinition,
} from './payload/site-runtime.js';
import {
  groupChildContract,
  groupLandingContract,
  pageWithSlugContract,
} from './payload/collection-contracts.js';
import { createSettings } from './payload/globals/Settings.js';
import { createEmailAdapter } from './payload/plugins/email.js';
import { registerSiteCollectionDefinitions } from './payload/site-collection-registry.js';
import { configureSiteTimeZone } from './lib/site/site-timezone.js';
import { seedEndpoints } from './payload/endpoints/seed.js';
import {
  assertExtensionSlugs,
  coreAdmin,
  coreCollections,
  coreGlobals,
  coreJobs,
  coreOnInit,
  corePlugins,
  coreTypescript,
  coreUpload,
} from './payload/site-defaults.js';

/** Core's five current groups, kept available as the migration preset. */
function defaultGroupDefinitions(): GroupCollectionDefinition[] {
  return DEFAULT_GROUPS.map((group) => {
    const collection = coreCollections.find(
      (candidate) => candidate.slug === group.collectionSlug,
    );
    const page = coreGlobals.find((candidate) => candidate.slug === group.pageSlug);
    if (!collection || !page) {
      throw new Error(`Core is missing the default ${group.key} group schema.`);
    }
    return {
      key: group.key,
      collection,
      page,
      label: group.label,
      singularLabel: group.singularLabel,
      pluralLabel: group.pluralLabel,
      slug:
        DEFAULT_CONTENT_ROUTES[group.key]?.slug ??
        group.defaultSlug,
    };
  });
}

/** Whether a group field has the shared link shape (type, internal, section). */
function isLinkGroup(field: any): boolean {
  if (field?.type !== 'group' || !Array.isArray(field.fields)) return false;
  const names = new Set(field.fields.map((child: any) => child?.name));
  return names.has('type') && names.has('internal') && names.has('section');
}

/**
 * Rewrite every shared link field to the site's declared page and groups.
 * Core globals and presets are built at import time, before the site runtime is
 * configured; this step makes their relationship and section options follow
 * the passed schema without the site editing a list.
 */
function rebaseLinkFields(
  fields: any[],
  collections: string[],
  sections: Array<{ label: string; value: string }>,
): any[] {
  return fields.map((field) => {
    if (field?.type === 'tabs' && Array.isArray(field.tabs)) {
      return {
        ...field,
        tabs: field.tabs.map((tab: any) => ({
          ...tab,
          fields: rebaseLinkFields(tab.fields ?? [], collections, sections),
        })),
      };
    }
    if (field?.type === 'blocks' && Array.isArray(field.blocks)) {
      return {
        ...field,
        blocks: field.blocks.map((block: any) => ({
          ...block,
          fields: rebaseLinkFields(block.fields ?? [], collections, sections),
        })),
      };
    }
    if (!Array.isArray(field?.fields)) return field;

    const nested = rebaseLinkFields(field.fields, collections, sections);
    if (!isLinkGroup(field)) return { ...field, fields: nested };

    return {
      ...field,
      fields: nested.map((child: any) => {
        if (child?.name === 'internal' && child.type === 'relationship') {
          return { ...child, relationTo: collections };
        }
        if (child?.name === 'section' && child.type === 'select') {
          return { ...child, options: sections };
        }
        return child;
      }),
    };
  });
}

/** Read the optional public site URL, trimming an empty value to undefined. */
function configuredServerURL(): string | undefined {
  const value = getServerSideURL();
  return value || undefined;
}

/** Append site blocks to a field named `layout` without mutating core configs. */
function addSiteBlocks(
  fields: CollectionConfig['fields'],
  blocks: Block[],
): CollectionConfig['fields'] {
  if (!blocks.length) return fields;
  return fields.map((field) =>
    field.type === 'blocks' && field.name === 'layout'
      ? { ...field, blocks: [...(field.blocks ?? []), ...blocks] }
      : field,
  );
}

/** Build one site's Payload configuration. */
export function createPayloadConfig(site: SiteDefinition): ReturnType<typeof buildConfig> {
  // The site owns the clock used for published dates.
  configureSiteTimeZone(site.timeZone);
  const serverURL = site.serverURL ?? configuredServerURL();
  const origins = site.cors ?? getAllowedOrigins();
  const endpoints = [
    ...(site.seedPack ? seedEndpoints(site.seedPack) : []),
    ...(site.endpoints ?? []),
  ];
  const siteOnInit = site.onInit;

  // Site-owned schema: the page collection and each group pair are actual
  // Payload configs. Core applies its contracts and generates the wiring.
  const page = pageWithSlugContract(
    site.page ??
      (coreCollections.find((collection) => collection.slug === 'pages') as CollectionConfig),
  );
  const declaredGroups = (
    site.groupCollection?.length
      ? site.groupCollection
      : defaultGroupDefinitions()
  ).map((group) => ({
    ...group,
    page: groupLandingContract(group.page),
    collection: groupChildContract(group.collection),
  }));
  const runtime = configureSiteRuntime({
    pageSlug: String(page.slug),
    page,
    groups: declaredGroups,
  });
  const groups = runtime.groups;
  const managedCollectionSlugs = new Set([
    'pages',
    ...DEFAULT_GROUPS.map((group) => group.collectionSlug),
    String(page.slug),
    ...groups.map((group) => group.collectionSlug),
  ]);
  const managedGlobalSlugs = new Set([
    'settings',
    ...DEFAULT_GROUPS.map((group) => group.pageSlug),
    ...groups.map((group) => group.pageSlug),
  ]);
  const systemCollections = coreCollections.filter(
    (collection) => !managedCollectionSlugs.has(String(collection.slug)),
  );
  const systemGlobals = coreGlobals.filter(
    (global) => !managedGlobalSlugs.has(String(global.slug)),
  );

  const siteCollectionDefinitions = site.siteCollections ?? [];
  assertValidSiteCollections(
    siteCollectionDefinitions,
    [
      ...coreCollections.map((collection) => String(collection.slug)),
      ...(site.collections ?? []).map((collection) => String(collection.slug)),
    ],
    [...reservedSectionSlugs()],
  );
  registerSiteCollectionDefinitions(siteCollectionDefinitions);
  const siteCollectionConfigs = siteCollectionDefinitions.map(createSiteCollection);
  registerSiteCollectionPaths(
    siteCollectionDefinitions.flatMap((definition) =>
      definition.path ? [definition.path] : [],
    ),
  );
  const seoCollections = siteCollectionDefinitions
    .filter(siteCollectionUsesSeo)
    .map((definition) => definition.slug);
  const redirectCollections = siteCollectionDefinitions
    .filter(siteCollectionUsesRedirects)
    .map((definition) => definition.slug);
  const siteSeoResolver = site.resolveSeoURL;
  const resolveSeoURL = seoCollections.length
    ? (args: Parameters<NonNullable<typeof siteSeoResolver>>[0]) => {
        const siteResolved = siteSeoResolver?.(args);
        if (siteResolved) return siteResolved;
        const definition = siteCollectionDefinitions.find(
          (candidate) => candidate.slug === args.collectionSlug,
        );
        return definition
          ? siteCollectionSeoUrl(definition, args.origin, args.doc)
          : undefined;
      }
    : siteSeoResolver;
  const baseCollections = [
    page,
    ...groups.flatMap((group) => (group.collection ? [group.collection] : [])),
    ...systemCollections,
    ...siteCollectionConfigs,
    ...(site.collections ?? []),
  ];
  const baseGlobals = [
    createSettings(groups),
    ...groups.flatMap((group) => (group.page ? [group.page] : [])),
    ...systemGlobals,
    ...(site.globals ?? []),
  ];
  const siteBlocks = site.blocks ?? [];
  const assembledCollections = (
    site.extendCollections ? site.extendCollections(baseCollections) : baseCollections
  ).map((collection) =>
    siteBlocks.length
      ? { ...collection, fields: addSiteBlocks(collection.fields, siteBlocks) }
      : collection,
  );
  const assembledGlobals = (
    site.extendGlobals ? site.extendGlobals(baseGlobals) : baseGlobals
  ).map((global: GlobalConfig) =>
    siteBlocks.length ? { ...global, fields: addSiteBlocks(global.fields, siteBlocks) } : global,
  );
  const linkCollections = [
    runtime.pageSlug,
    ...groups.map((group) => group.collectionSlug),
  ];
  const linkSections = groups.map((group) => ({
    label: group.label,
    value: group.key,
  }));
  const collections = assembledCollections.map((collection) => ({
    ...collection,
    fields: rebaseLinkFields(collection.fields, linkCollections, linkSections),
  }));
  const globals = assembledGlobals.map((global) => ({
    ...global,
    fields: rebaseLinkFields(global.fields, linkCollections, linkSections),
  }));

  const validateExtensions: Plugin = (assembled) => {
    assertExtensionSlugs(
      site,
      assembled.collections ?? [],
      assembled.globals ?? [],
    );
    return assembled;
  };

  const config = buildConfig({
    ...(site.payloadConfig ?? {}),
    admin: coreAdmin({
      brand: site.brand,
      admin: site.admin,
      useCoreAdminDefaults: site.useCoreAdminDefaults,
    }),
    serverURL,
    cors: origins,
    csrf: site.csrf ?? origins,
    secret: site.secret ?? requireEnv('PAYLOAD_SECRET'),
    db: site.db,
    email: site.email ?? createEmailAdapter(),
    collections,
    globals,
    plugins: [
      ...(site.schemaPlugins ?? []),
      ...corePlugins({
        mcp: site.mcp,
        defaultToEmail: site.defaultToEmail,
        redirectCollections: [...(site.redirectCollections ?? []), ...redirectCollections],
        searchCollections: site.searchCollections,
        seoCollections: [...(site.seoCollections ?? []), ...seoCollections],
        seoGlobals: site.seoGlobals,
        resolveSeoURL,
      }),
      ...(site.plugins ?? []),
      validateExtensions,
    ],
    jobs: site.jobs ?? coreJobs,
    editor: site.editor ?? macroEditor(),
    endpoints,
    upload: site.upload ?? coreUpload(),
    typescript: site.typescript ?? coreTypescript(),
    onInit: async (payload) => {
      // The build runs these migrations before it prerenders. A container boot
      // must keep that prerendered cache instead of clearing it on every start.
      await withCmsCacheInvalidationSuppressed(async () => {
        await coreOnInit(payload);
        if (siteOnInit) await siteOnInit(payload);
      });
    },
  });

  registerPayloadConfig(config);
  return config;
}
