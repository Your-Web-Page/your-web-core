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
import { createEmailAdapter } from './payload/plugins/email.js';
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
  const serverURL = site.serverURL ?? configuredServerURL();
  const origins = site.cors ?? getAllowedOrigins();
  const endpoints = [
    ...(site.seedPack ? seedEndpoints(site.seedPack) : []),
    ...(site.endpoints ?? []),
  ];
  const siteOnInit = site.onInit;
  const baseCollections = [...coreCollections, ...(site.collections ?? [])];
  const baseGlobals = [...coreGlobals, ...(site.globals ?? [])];
  const siteBlocks = site.blocks ?? [];
  const collections = (site.extendCollections ? site.extendCollections(baseCollections) : baseCollections).map(
    (collection) =>
      siteBlocks.length
        ? { ...collection, fields: addSiteBlocks(collection.fields, siteBlocks) }
        : collection,
  );
  const globals = (site.extendGlobals ? site.extendGlobals(baseGlobals) : baseGlobals).map(
    (global: GlobalConfig) =>
      siteBlocks.length ? { ...global, fields: addSiteBlocks(global.fields, siteBlocks) } : global,
  );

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
        redirectCollections: site.redirectCollections,
        searchCollections: site.searchCollections,
        seoCollections: site.seoCollections,
        seoGlobals: site.seoGlobals,
        resolveSeoURL: site.resolveSeoURL,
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
