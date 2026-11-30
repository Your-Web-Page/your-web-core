/**
 * The Payload config factory shared by every site.
 *
 * Core owns the standard schema, plugins, upload pipeline, scheduled jobs,
 * generated-types location and startup migrations. A site supplies only its
 * brand, admin panel, database adapter and the pieces that are genuinely
 * site-specific: its content pack, MCP copy and any deliberate additions.
 */
import { buildConfig } from 'payload';
import type { SiteDefinition } from './site.js';
import { requireEnv } from './env.js';
import { registerPayloadConfig } from './payload/config-registry.js';
import { getAllowedOrigins, getServerSideURL } from './lib/http/get-url.js';
import { macroEditor } from './payload/fields/macroEditor.js';
import { createEmailAdapter } from './payload/plugins/email.js';
import { seedEndpoints } from './payload/endpoints/seed.js';
import {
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

/** Build one site's Payload configuration. */
export function createPayloadConfig(site: SiteDefinition): ReturnType<typeof buildConfig> {
  const serverURL = site.serverURL ?? configuredServerURL();
  const origins = site.cors ?? getAllowedOrigins();
  const endpoints = [
    ...(site.seedPack ? seedEndpoints(site.seedPack) : []),
    ...(site.endpoints ?? []),
  ];
  const siteOnInit = site.onInit;

  const config = buildConfig({
    admin: coreAdmin(site),
    serverURL,
    cors: origins,
    csrf: site.csrf ?? origins,
    secret: site.secret ?? requireEnv('PAYLOAD_SECRET'),
    db: site.db,
    email: site.email ?? createEmailAdapter(),
    collections: [...coreCollections, ...(site.collections ?? [])],
    globals: [...coreGlobals, ...(site.globals ?? [])],
    plugins: [
      ...corePlugins({
        mcp: site.mcp,
        redirectCollections: site.redirectCollections,
        searchCollections: site.searchCollections,
        seoCollections: site.seoCollections,
        seoGlobals: site.seoGlobals,
      }),
      ...(site.plugins ?? []),
    ],
    jobs: site.jobs ?? coreJobs,
    editor: site.editor ?? macroEditor(),
    endpoints,
    upload: site.upload ?? coreUpload(),
    typescript: site.typescript ?? coreTypescript(),
    onInit: siteOnInit
      ? async (payload) => {
          await coreOnInit(payload);
          await siteOnInit(payload);
        }
      : coreOnInit,
  });

  registerPayloadConfig(config);
  return config;
}
