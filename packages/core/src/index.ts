/** Public entry point for @your-web-page/yourweb-core. */
export { createPayloadConfig } from './config.js';
export {
  defineSite,
  type CorePluginExtensions,
  type SiteAdminConfig,
  type SiteDefinition,
} from './site.js';
export {
  coreAdmin,
  coreAdminComponentDefaults,
  coreCollections,
  coreGlobals,
  mergeCollectionSlugs,
} from './payload/site-defaults.js';
export { coreAdminComponents } from './payload/components/paths.js';
export { generateSeoURL } from './payload/plugins/seo.js';
export type {
  GenerateSeoUrlArgs,
  SeoUrlResolver,
  SeoUrlResolverArgs,
} from './payload/plugins/seo.js';
