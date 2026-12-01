/**
 * Runtime registry of site-owned collection definitions.
 *
 * The generated Payload schema and the publishing routes must agree on which
 * collections exist, their public path and their labels. `createPayloadConfig`
 * registers the validated definitions before Payload builds the schema.
 */
import type { SiteCollectionDefinition } from './site-collections.js';

let definitions = new Map<string, SiteCollectionDefinition>();

/** Register the site's collections, replacing any previous set. */
export function registerSiteCollectionDefinitions(
  value: readonly SiteCollectionDefinition[] | undefined,
): void {
  definitions = new Map((value ?? []).map((definition) => [definition.slug, definition]));
}

/** One registered site collection, or undefined for a core collection. */
export function getSiteCollectionDefinition(
  slug: string,
): SiteCollectionDefinition | undefined {
  return definitions.get(slug);
}

/** Every registered site collection, for generated admin navigation. */
export function getSiteCollectionDefinitions(): readonly SiteCollectionDefinition[] {
  return [...definitions.values()];
}
