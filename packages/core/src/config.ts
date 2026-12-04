/**
 * The Payload config factory shared by every site.
 *
 * Core owns the standard schema, plugins, upload pipeline, scheduled jobs,
 * generated-types location and startup migrations. A site supplies only its
 * brand, admin panel, database adapter and the pieces that are genuinely
 * site-specific: its content pack, MCP copy and any deliberate additions.
 */
import { buildConfig } from 'payload';
import type { Block, CollectionConfig, Config, GlobalConfig, Plugin } from 'payload';
import type { SiteDefinition } from './site.js';
import { requireEnv } from './env.js';
import { registerPayloadConfig } from './payload/config-registry.js';
import { withCmsCacheInvalidationSuppressed } from './cache/cms-cache.js';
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
import { reservedSectionSlugs } from './routing/content-routes.js';
import { withAdminImportMap } from './payload/import-map.js';
import { configureSiteRuntime, declaredTaxonomyCollections } from './payload/site-runtime.js';
import {
  groupChildContract,
  groupLandingContract,
  pageWithSlugContract,
} from './payload/collection-contracts.js';
import { createSettings } from './payload/globals/Settings.js';
import { createEmailAdapter } from './payload/plugins/email.js';
import { registerSiteCollectionDefinitions } from './payload/site-collection-registry.js';
import { configureSiteTimeZone } from './lib/site/site-timezone.js';
import { configureSocialSite } from './lib/social/runtime.js';
import { reconcileSocialPosts } from './lib/social/jobs.js';
import { removeLegacyMockConnections } from './lib/social/cleanup.js';
import { loadSocialSecrets } from './lib/social/secrets.js';
import {
  refreshSocialGlobals,
  socialCollections,
  socialGlobals,
  withSocialCollectionHooks,
  withSocialJobs,
} from './payload/social/config.js';
import { seedEndpoints } from './payload/endpoints/seed.js';
import {
  withWebhookGlobalHooks,
  withWebhookHooks,
  withWebhookJobs,
} from './lib/webhooks/index.js';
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

    const custom = field.custom ?? {};
    return {
      ...field,
      fields: nested.map((child: any) => {
        if (child?.name === 'internal' && child.type === 'relationship') {
          // A site that passed its own `collections` keeps that restriction;
          // only core's import-time defaults follow the declaration.
          if (custom.explicitLinkCollections === true) return child;
          return { ...child, relationTo: collections };
        }
        if (child?.name === 'section' && child.type === 'select') {
          if (custom.explicitLinkSections === true) return child;
          return { ...child, options: sections };
        }
        return child;
      }),
    };
  });
}

/**
 * Drop a missing collection from any relationship field's target list.
 *
 * Plugins built their relationship options from the site declaration before a
 * later schema plugin or `extendCollections` dropped a collection; Payload
 * rejects the config if any target is missing, so filter those out.
 */
function pruneMissingRelationships(field: any, builtCollections: Set<string>): any {
  if (field?.type === 'tabs' && Array.isArray(field.tabs)) {
    return {
      ...field,
      tabs: field.tabs.map((tab: any) => ({
        ...tab,
        fields: (tab.fields ?? [])
          .map((child: any) => pruneMissingRelationships(child, builtCollections))
          .filter(Boolean),
      })),
    };
  }
  if (field?.type === 'blocks' && Array.isArray(field.blocks)) {
    return {
      ...field,
      blocks: field.blocks.map((block: any) => ({
        ...block,
        fields: (block.fields ?? [])
          .map((child: any) => pruneMissingRelationships(child, builtCollections))
          .filter(Boolean),
      })),
    };
  }

  const pruned =
    field?.type === 'relationship' && Array.isArray(field.relationTo)
      ? (() => {
          const relationTo = field.relationTo.filter((slug: unknown) =>
            builtCollections.has(String(slug)),
          );
          // A relationship with no valid target left would fail validation;
          // remove the field instead of leaving it empty.
          return relationTo.length ? { ...field, relationTo } : undefined;
        })()
      : field;
  if (!pruned || !Array.isArray(pruned?.fields)) return pruned;
  return {
    ...pruned,
    fields: pruned.fields
      .map((child: any) => pruneMissingRelationships(child, builtCollections))
      .filter(Boolean),
  };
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
  // The site owns the clock used for published dates and the branded email shell.
  configureSiteTimeZone(site.timeZone);
  configureSocialSite(site.social);
  const serverURL = site.serverURL ?? configuredServerURL();
  const origins = site.cors ?? getAllowedOrigins();
  const endpoints = [
    ...(site.seedPack ? seedEndpoints(site.seedPack) : []),
    ...(site.endpoints ?? []),
  ];
  const siteOnInit = site.onInit;

  // Site-owned schema: the page collection and each group pair are actual
  // Payload configs. Core applies its contracts and generates the wiring.
  const page = pageWithSlugContract(site.page);
  const declaredGroups = site.groupCollection.map((group) => ({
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
  const systemCollections = coreCollections;
  const systemGlobals = coreGlobals;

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
    ...socialCollections,
    ...siteCollectionConfigs,
    ...(site.collections ?? []),
  ];
  const baseGlobals = [
    createSettings(groups),
    ...groups.flatMap((group) => (group.page ? [group.page] : [])),
    ...systemGlobals,
    ...socialGlobals(groups, site.social),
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
  const unknownWebhookGlobals = (site.webhookGlobals ?? []).filter(
    (slug) => !assembledGlobals.some((global) => global.slug === slug),
  );
  if (unknownWebhookGlobals.length) {
    throw new Error(
      `[yourweb] webhookGlobals references unknown globals: ${unknownWebhookGlobals.join(
        ', ',
      )}. Add them to \`globals\` or remove them from webhookGlobals.`,
    );
  }
  // A social group's collection gains its document action and the auto-publish
  // hook after site extensions, so neither core nor the site loses the other's
  // hooks when both customize a collection.
  const socialCollectionsWithHooks = withSocialCollectionHooks(
    assembledCollections,
    groups,
  );
  const webhookContentSlugs = [
    runtime.pageSlug,
    ...groups.map((group) => group.collectionSlug),
    ...siteCollectionDefinitions.map((definition) => String(definition.slug)),
    ...(site.collections ?? []).map((collection) => String(collection.slug)),
  ];
  const collectionsWithWebhooks = withWebhookHooks(
    socialCollectionsWithHooks,
    [...new Set(webhookContentSlugs)],
  );
  const globalsWithWebhooks = withWebhookGlobalHooks(assembledGlobals, [
    'settings',
    'navigation',
    'footer',
    ...groups.map((group) => group.pageSlug),
    ...(site.webhookGlobals ?? []),
  ]);
  /**
   * Trim core's shared fields to the collections this build actually has.
   *
   * Runs as the last plugin so a site's schema plugins can add collections
   * first; the inputs are then the assembled collections, not the site's
   * declaration, and an `extendCollections` drop is honoured too.
   */
  const rebaseDeclaredSchemas = (assembled: Config): Config => {
    const builtCollections = new Set(
      (assembled.collections ?? []).map((collection) => String(collection.slug)),
    );
    // Only the content collections the site declared are link or card-grid
    // targets; system and plugin collections (media, users, redirects, the
    // payload-* tables) must not become editor options.
    // Taxonomies are editor vocabulary, not link or card-grid targets: the
    // site declares them alongside its content, but only pages and groups
    // belong in the shared link and layout pickers.
    // A declared taxonomy must exist in the assembled schema. Without this,
    // a typo or a missing site collection only surfaces later as a seed-status
    // query against a collection Payload does not have.
    const missingTaxonomies = runtime.groups.flatMap((group) =>
      (group.taxonomies ?? [])
        .filter((slug) => !builtCollections.has(slug))
        .map((slug) => `${group.key} -> ${slug}`),
    );
    if (missingTaxonomies.length > 0) {
      throw new Error(
        `[yourweb] Declared taxonomy collections are not registered: ${missingTaxonomies.join(
          ', ',
        )}. Add them to \`collections\` or remove them from the group's \`taxonomies\` list.`,
      );
    }

    const taxonomySlugs = new Set(declaredTaxonomyCollections());
    const declaredCollections = [
      runtime.pageSlug,
      ...groups.map((group) => group.collectionSlug),
      ...siteCollectionDefinitions.map((definition) => String(definition.slug)),
      ...(site.collections ?? []).map((collection) => String(collection.slug)),
    ].filter((slug) => builtCollections.has(slug) && !taxonomySlugs.has(slug));
    const linkSections = groups.map((group) => ({
      label: group.label,
      value: group.key,
    }));
    const rebaseFields = (fields: any[] = []) =>
      rebaseLinkFields(fields, declaredCollections, linkSections)
        .map((field) => pruneMissingRelationships(field, builtCollections))
        .filter(Boolean);

    return {
      ...assembled,
      collections: (assembled.collections ?? []).map((collection) => ({
        ...collection,
        fields: rebaseFields(collection.fields),
      })),
      globals: (assembled.globals ?? []).map((global) => ({
        ...global,
        fields: rebaseFields(global.fields),
      })),
    };
  };

  const validateExtensions: Plugin = (assembled) => {
    const config = rebaseDeclaredSchemas(assembled);
    assertExtensionSlugs(site, config.collections ?? [], config.globals ?? []);
    return config;
  };
  // Payload sorts plugins by `order`; this pass needs every site plugin,
  // including a schema plugin with a high order, to have run first.
  validateExtensions.order = Number.MAX_SAFE_INTEGER;

  const config = buildConfig({
    ...(site.payloadConfig ?? {}),
    admin: coreAdmin({
      brand: site.brand,
      admin: withAdminImportMap(site.admin),
      useCoreAdminDefaults: site.useCoreAdminDefaults,
    }),
    serverURL,
    cors: origins,
    csrf: site.csrf ?? origins,
    secret: site.secret ?? requireEnv('PAYLOAD_SECRET'),
    db: site.db,
    email: site.email ?? createEmailAdapter(),
    collections: collectionsWithWebhooks,
    globals: globalsWithWebhooks,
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
      // Regenerate template globals after every plugin has shaped the group
      // collections, so plugin-added image fields appear in the source picker.
      (config) => refreshSocialGlobals(config, groups, site.social),
      validateExtensions,
    ],
    jobs: withWebhookJobs(withSocialJobs(site.jobs)),
    editor: site.editor ?? macroEditor(),
    endpoints,
    upload: site.upload ?? coreUpload(),
    typescript: site.typescript ?? coreTypescript(),
    onInit: async (payload) => {
      // The build runs these migrations before it prerenders. A container boot
      // must keep that prerendered cache instead of clearing it on every start.
      await withCmsCacheInvalidationSuppressed(async () => {
        await coreOnInit(payload);
        // Credentials entered in Social publishing are sealed in the CMS; load
        // them before any provider or token code reads the effective values.
        await loadSocialSecrets(payload);
        // Mock mode is gone; its fake connections must not linger as real ones.
        await removeLegacyMockConnections(payload);
        // A build must not queue jobs while it prerenders. A boot must recover
        // rows whose publish job died with the previous process.
        if (
          process.env.NEXT_PHASE !== 'phase-production-build' &&
          groups.some((group) => group.social.length)
        ) {
          await reconcileSocialPosts(payload).catch((error) => {
            payload.logger.error(
              `[social] could not reconcile pending posts: ${
                error instanceof Error ? error.message : 'unknown error'
              }`,
            );
          });
        }
        if (siteOnInit) await siteOnInit(payload);
      });
    },
  });

  registerPayloadConfig(config);
  return config;
}
