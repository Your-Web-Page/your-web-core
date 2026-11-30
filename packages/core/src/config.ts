/**
 * The Payload config factory shared by every site.
 *
 * Core owns the backend implementation and exports the schema, plugins and
 * helpers. The site binds its admin panel, adapters, environment and overrides.
 */
import { buildConfig } from 'payload';
import type { SiteDefinition } from './site.js';
import { requireEnv } from './env.js';
import { registerPayloadConfig } from './payload/config-registry.js';

/** Read the optional public site URL, trimming an empty value to undefined. */
function configuredServerURL(): string | undefined {
  const value = process.env.NEXT_PUBLIC_SERVER_URL?.trim();
  return value || undefined;
}

/** Build one site's Payload configuration. */
export function createPayloadConfig(site: SiteDefinition): ReturnType<typeof buildConfig> {
  const serverURL = site.serverURL ?? configuredServerURL();
  const origins = serverURL ? [serverURL] : [];

  const config = buildConfig({
    admin: site.admin,
    serverURL,
    cors: site.cors ?? origins,
    csrf: site.csrf ?? origins,
    secret: site.secret ?? requireEnv('PAYLOAD_SECRET'),
    db: site.db,
    email: site.email,
    collections: site.collections,
    globals: site.globals,
    plugins: site.plugins,
    jobs: site.jobs,
    editor: site.editor,
    upload: site.upload,
    endpoints: site.endpoints,
    onInit: site.onInit,
    typescript: site.typescript,
  });

  registerPayloadConfig(config);
  return config;
}
