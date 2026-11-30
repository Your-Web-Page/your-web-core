/**
 * The site definition a project hands to `createPayloadConfig`.
 *
 * Core exports the full backend tree. A site supplies its brand, admin panel,
 * adapters, environment and any deliberate overrides to this definition.
 */
import type { CollectionConfig, Config, GlobalConfig, Plugin } from 'payload';

/** Everything the core needs to build one site's Payload config. */
export interface SiteDefinition {
  /** Brand name, used for admin defaults and future log labels. */
  brand: string;
  /** Admin panel configuration, including the site's import map and components. */
  admin: NonNullable<Config['admin']>;
  collections: CollectionConfig[];
  globals: GlobalConfig[];
  plugins: Plugin[];
  db: Config['db'];
  email: Config['email'];
  /** Cross-origin origins allowed to call the API. */
  cors?: string[];
  /** Origins allowed to submit authenticated requests. */
  csrf?: string[];
  editor?: Config['editor'];
  endpoints?: Config['endpoints'];
  onInit?: Config['onInit'];
  /** Defaults to `PAYLOAD_SECRET`. */
  secret?: string;
  /** Defaults to `NEXT_PUBLIC_SERVER_URL`. */
  serverURL?: string;
  typescript?: Config['typescript'];
  upload?: Config['upload'];
  jobs?: Config['jobs'];
}

/**
 * Declare a site's backend definition.
 *
 * Kept as an identity function so sites get type checking and autocomplete
 * without any runtime wrapper.
 */
export function defineSite<T extends SiteDefinition>(site: T): T {
  return site;
}
