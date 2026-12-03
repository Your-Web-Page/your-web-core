/**
 * The site definition a project hands to `createPayloadConfig`.
 *
 * Core exports the full backend tree. A site supplies its brand, admin panel,
 * adapters, environment and any deliberate overrides to this definition.
 */
import type { Block, CollectionConfig, Config, GlobalConfig, Plugin } from 'payload';
import type { SeedPack } from './payload/seed/index.js';
import type { SeoUrlResolver } from './payload/plugins/seo.js';
import type { SocialSiteConfig } from './lib/social/types.js';
import { configureSocialSite } from './lib/social/runtime.js';
import type { SiteCollectionDefinition } from './payload/site-collections.js';
import {
  configureSiteRuntime,
  type GroupCollectionDefinition,
} from './payload/site-runtime.js';

/** Admin settings where core can supply the auth collection default. */
export type SiteAdminConfig = Omit<NonNullable<Config['admin']>, 'user'> & {
  user?: string;
};

/** Extra schema coverage a site can add to the core plugins. */
export interface CorePluginExtensions {
  /** Additional collection slugs with public detail URLs and redirects. */
  redirectCollections?: string[];
  /** Additional collection slugs indexed by search. */
  searchCollections?: string[];
  /** Additional collection slugs with SEO fields. */
  seoCollections?: string[];
  /** Additional global slugs with SEO fields. */
  seoGlobals?: string[];
  /**
   * Extra site-owned globals that should emit `global.updated` webhooks.
   * Settings, group landing pages, Navigation and Footer are included already.
   */
  webhookGlobals?: string[];
  /** Resolve canonical URLs for site-defined SEO collections/globals. */
  resolveSeoURL?: SeoUrlResolver;
}

/** Everything the core needs to build one site's Payload config. */
export interface SiteDefinition extends CorePluginExtensions {
  /** Brand name, used for admin defaults and future log labels. */
  brand: string;
  /** The site's page collection. Core applies the singular-slug contract. */
  page: CollectionConfig;
  /** Landing-page global plus child collection for each generated group. */
  groupCollection: GroupCollectionDefinition[];
  /**
   * Admin panel configuration. Core supplies the auth collection, shared
   * sidebar helpers, timezone choices, live preview and the import-map
   * location, so a site only passes what it genuinely customizes.
   */
  admin?: SiteAdminConfig;
  /**
   * Append core's shared sidebar helpers (View site, cache-clear and
   * section-visibility links). Defaults to true. Set false when a site supplies
   * its own complete navigation or deliberately omits those controls.
   */
  useCoreAdminDefaults?: boolean;
  /**
   * Site-owned public collections generated from core's shared definition.
   * Use this for new content groups (galleries, locations, press, team...) so
   * access, admin labels, slugs, SEO and redirects stay consistent.
   */
  siteCollections?: SiteCollectionDefinition[];
  /** Extra collections appended to core's standard schema after siteCollections. */
  collections?: CollectionConfig[];
  /** Extra globals appended to core's standard globals. */
  globals?: GlobalConfig[];
  /**
   * Schema plugins that run before core's plugin stack. Use this when a plugin
   * adds a collection/global that should be registered for search, SEO or
   * redirects; the core plugins need to see that schema first.
   */
  schemaPlugins?: Plugin[];
  /** Extra plugins appended after core's standard plugin stack. */
  plugins?: Plugin[];
  /** Extra blocks appended to the shared page and section landing-page layout. */
  blocks?: Block[];
  /**
   * Top-level Payload options such as localization, i18n or defaultDepth.
   * Explicit SiteDefinition fields win over overlapping keys here.
   */
  payloadConfig?: Partial<Config>;
  /** Add fields or collections after core and site collections are combined. */
  extendCollections?: (collections: CollectionConfig[]) => CollectionConfig[];
  /** Add fields or globals after core and site globals are combined. */
  extendGlobals?: (globals: GlobalConfig[]) => GlobalConfig[];
  /** Site content pack used by the built-in seed endpoints. */
  seedPack?: SeedPack;
  /** Instructions and server label for the site's MCP endpoint. */
  mcp?: {
    contentGuide?: string;
    serverName?: string;
    /** Per-collection description overrides for the MCP schema summary. */
    collections?: Record<string, { description?: string }>;
    /** Per-global description overrides for the MCP schema summary. */
    globals?: Record<string, { description?: string }>;
  };
  db: Config['db'];
  /** Defaults to core's SMTP/Nodemailer adapter when omitted. */
  email?: Config['email'];
  /** Default recipient for newly created form notification emails. */
  defaultToEmail?: string;
  /**
   * Social publishing defaults. Core supplies a plain email shell; a site can
   * pass its branded document wrapper, sender identity and default recipients.
   */
  social?: SocialSiteConfig;
  /** IANA timezone for post dates, feeds, structured data and email dates. */
  timeZone?: string;
  /** Cross-origin origins allowed to call the API. */
  cors?: string[];
  /** Origins allowed to submit authenticated requests. */
  csrf?: string[];
  editor?: Config['editor'];
  endpoints?: Config['endpoints'];
  /** Runs after core's own startup migrations. */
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
  configureSocialSite(site.social);
  configureSiteRuntime({
    pageSlug: String(site.page.slug),
    page: site.page,
    groups: site.groupCollection,
  });
  return site;
}
