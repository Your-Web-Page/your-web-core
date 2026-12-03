/** Runtime description of the page collection and generated content groups. */
import type { CollectionConfig, GlobalConfig } from 'payload';
import {
  enabledSocialChannels,
  socialGlobalSlug,
} from '../lib/social/channels.js';
import type { SocialChannelKey, SocialGroupChannels } from '../lib/social/types.js';

/** One landing-page global plus its child collection. */
export interface GroupCollectionDefinition {
  /** Stable Settings key. Defaults to the child collection slug. */
  key?: string;
  /** The actual landing-page global passed by the site. */
  page: GlobalConfig;
  /** The actual child collection passed by the site. */
  collection: CollectionConfig;
  /** Default public label shown in Settings. */
  label?: string;
  singularLabel?: string;
  pluralLabel?: string;
  /** Default public slug before Settings overrides it. */
  slug?: string;
  /**
   * The taxonomy collections these entries reference, in declared order.
   * Declaring them keeps taxonomy behavior independent of field order and
   * limits it to the collections the group actually owns. Singular readers
   * (search labels, post categories) use the first entry. When omitted, every
   * named relationship (other than shared collections and uploads) is treated
   * as a taxonomy; an empty list declares none.
   */
  taxonomies?: CollectionConfig[];
  /**
   * Mark the group whose entries drive the dated surfaces: the news sitemap
   * and the RSS discovery entry. Core never assumes a section name, so a site
   * opts in by setting this on exactly one group.
   */
  feed?: boolean;
  /**
   * Social channels this group publishes to. Every channel defaults to off;
   * a group with no block gets no social templates and no social action.
   */
  social?: SocialGroupChannels;
}

/** Resolved group used by routing, Settings, link fields and cache plans. */
export interface SiteGroup {
  key: string;
  collectionSlug: string;
  pageSlug: string;
  label: string;
  singularLabel: string;
  pluralLabel: string;
  defaultSlug: string;
  /** The child collection exposes one public page per entry (it has a slug). */
  detail: boolean;
  /** The group drives the news sitemap and RSS discovery entry. */
  feed: boolean;
  /** Enabled social channels, in catalogue order. Empty means no social area. */
  social: SocialChannelKey[];
  /** The generated social template global for this group, when it has any. */
  socialGlobalSlug?: string;
  /**
   * Taxonomy collection slugs declared for this group, in declared order.
   * Singular readers use the first. Undefined means the group did not declare
   * a list.
   */
  taxonomies?: string[];
  collection?: CollectionConfig;
  page?: GlobalConfig;
}

/** Process-local view of the declared site structure. */
export interface SiteRuntime {
  pageSlug: string;
  page?: CollectionConfig;
  groups: SiteGroup[];
}

/** Read a Payload label as a string. */
function labelValue(value: unknown, fallback: string): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'function') {
    try {
      const resolved = value();
      return typeof resolved === 'string' ? resolved : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

/** Whether a passed collection renders one public page per entry. */
function hasDetailPages(collection: CollectionConfig): boolean {
  // Collections are passed by the site, so a partial fixture (or a schema
  // still being built) may have no fields yet. Never throw here: an empty
  // collection is simply a group without per-entry pages.
  const fields = Array.isArray(collection?.fields) ? collection.fields : [];
  // Mirror `groupChildContract`: a child with a title gains the required
  // slug, and a collection that ships its own slug renders pages too. A
  // root-only child has neither and renders only on its landing page.
  return fields.some(
    (field) =>
      Boolean(field) &&
      typeof field === 'object' &&
      'name' in field &&
      (field.name === 'slug' || field.name === 'title'),
  );
}

/** Resolve a site definition into the runtime group. */
export function resolveGroup(definition: GroupCollectionDefinition): SiteGroup {
  // A partial collection (a fixture, or a config still being assembled) may
  // not carry a slug or labels yet; fall back to the declared key so resolving
  // a group never throws on missing metadata.
  const key = definition.key ?? definition.collection.slug ?? 'section';
  const collectionSlug = definition.collection.slug ?? key;
  const collectionLabels = definition.collection.labels;
  const plural =
    definition.pluralLabel ??
    labelValue(
      collectionLabels && typeof collectionLabels === 'object' ? collectionLabels.plural : undefined,
      definition.label ?? key,
    );
  const singular =
    definition.singularLabel ??
    labelValue(
      collectionLabels && typeof collectionLabels === 'object'
        ? collectionLabels.singular
        : undefined,
      plural.replace(/s$/, ''),
    );
  const taxonomies = definition.taxonomies
    ? [
        ...new Set(
          definition.taxonomies
            .map((taxonomy) => taxonomy?.slug)
            .filter((slug): slug is string => typeof slug === 'string' && slug.length > 0),
        ),
      ]
    : undefined;
  return {
    key,
    collectionSlug,
    pageSlug: String(definition.page?.slug ?? ''),
    label: definition.label ?? plural,
    singularLabel: singular,
    pluralLabel: plural,
    defaultSlug: definition.slug ?? key,
    detail: hasDetailPages(definition.collection),
    feed: definition.feed === true,
    social: enabledSocialChannels(definition.social),
    ...(enabledSocialChannels(definition.social).length
      ? { socialGlobalSlug: socialGlobalSlug(key) }
      : {}),
    taxonomies,
    collection: definition.collection,
    page: definition.page,
  };
}

/**
 * The runtime starts empty: core ships no content sections of its own. A site
 * fills it by passing its page collection and group pairs to `defineSite`.
 */
const emptyRuntime: SiteRuntime = { pageSlug: '', groups: [] };

/**
 * The runtime lives on globalThis, not in a module binding. Next bundles the
 * Payload config and a route as separate module layers, so a module-local
 * value written by `defineSite` is invisible to the route that reads it during
 * prerendering. The Payload client is shared the same way (see lib/cms/client).
 */
const runtimeStore = globalThis as typeof globalThis & {
  __yourwebSiteRuntime?: SiteRuntime;
};

/** Install the structure for the site being built. */
export function configureSiteRuntime(options: {
  pageSlug: string;
  page?: CollectionConfig;
  groups?: GroupCollectionDefinition[];
}): SiteRuntime {
  const groups = (options.groups ?? []).map(resolveGroup);
  const feeds = groups.filter((group) => group.feed);
  if (feeds.length > 1) {
    throw new Error(
      `[yourweb] Only one group may set \`feed: true\`; ${feeds
        .map((group) => group.key)
        .join(', ')} did.`,
    );
  }
  runtimeStore.__yourwebSiteRuntime = {
    pageSlug: options.pageSlug,
    page: options.page,
    groups,
  };
  return runtimeStore.__yourwebSiteRuntime;
}

/** Read the current site structure. */
export function getSiteRuntime(): SiteRuntime {
  return runtimeStore.__yourwebSiteRuntime ?? emptyRuntime;
}

/** Find one group by its Settings key. */
export function getSiteGroup(key: string): SiteGroup | undefined {
  return getSiteRuntime().groups.find((group) => group.key === key);
}

/** Find the group that owns a collection. */
export function getSiteGroupByCollection(slug: string): SiteGroup | undefined {
  return getSiteRuntime().groups.find((group) => group.collectionSlug === slug);
}

/** Find the group that owns a landing global. */
export function getSiteGroupByPage(slug: string): SiteGroup | undefined {
  return getSiteRuntime().groups.find((group) => group.pageSlug === slug);
}

/** The group whose entries drive the news sitemap and RSS discovery entry. */
export function getSiteFeedGroup(): SiteGroup | undefined {
  return getSiteRuntime().groups.find((group) => group.feed);
}

/** Field types that point at another collection. */
const RELATION_TYPES = new Set(['relationship', 'upload']);

/** Collections every site shares; they are never a section's taxonomy. */
const SHARED_RELATION_TARGETS = ['media', 'users', 'form-uploads'];

/** One named relationship from a group's entries to another collection. */
export interface TaxonomyRelation {
  /** The field on the group collection that stores the relationship. */
  field: string;
  /** The collection the field points at. */
  collection: string;
}

/**
 * Relationships a group's entries store, excluding shared content and the
 * site's own page/group collections. Derived from the passed schema, so core
 * keeps no taxonomy map of its own.
 */
function relationTargetsFor(
  group: SiteGroup,
  allowed: ReadonlySet<string> = RELATION_TYPES,
): TaxonomyRelation[] {
  if (!group.collection) return [];
  const runtime = getSiteRuntime();
  const excluded = new Set<string>([
    group.collectionSlug,
    ...SHARED_RELATION_TARGETS,
    ...runtime.groups.map((candidate) => candidate.collectionSlug),
    runtime.pageSlug,
  ]);
  const found = new Map<string, TaxonomyRelation>();

  const walk = (fields: unknown[], depth = 0): void => {
    if (depth > 4) return;
    for (const field of fields) {
      if (!field || typeof field !== 'object') continue;
      const value = field as {
        type?: unknown;
        name?: unknown;
        relationTo?: unknown;
        fields?: unknown[];
        tabs?: Array<{ fields?: unknown[] }>;
        blocks?: Array<{ fields?: unknown[] }>;
      };
      if (allowed.has(String(value.type))) {
        const targets = Array.isArray(value.relationTo)
          ? value.relationTo
          : [value.relationTo];
        const name = typeof value.name === 'string' ? value.name : '';
        for (const target of targets) {
          if (typeof target !== 'string' || excluded.has(target)) continue;
          found.set(`${name}:${target}`, { field: name, collection: target });
        }
      }
      if (Array.isArray(value.fields)) walk(value.fields, depth + 1);
      if (Array.isArray(value.tabs)) {
        walk(value.tabs.flatMap((tab) => tab.fields ?? []), depth + 1);
      }
      if (Array.isArray(value.blocks)) {
        walk(value.blocks.flatMap((block) => block.fields ?? []), depth + 1);
      }
    }
  };

  // A partial or still-building collection config may have no fields yet.
  walk(Array.isArray(group.collection.fields) ? group.collection.fields : []);
  return [...found.values()];
}

/**
 * Collection slugs a group owns or references: its declared taxonomies plus
 * the relationships its entries store. Site-level collections (pages, the
 * groups themselves, media, users) are excluded: they are shared targets, not
 * part of this section. Cache tags and link exclusion follow this set.
 */
export function relatedCollectionsFor(group: SiteGroup): string[] {
  // Declared taxonomies count even when the relationship walk misses them
  // (for example a deeply nested field), so cache tags and link exclusion
  // follow the site's declaration rather than field shape alone.
  return [
    ...new Set([
      ...(group.taxonomies ?? []),
      ...relationTargetsFor(group).map((relation) => relation.collection),
    ]),
  ];
}

/** Named relationship fields on a group collection, i.e. its taxonomies. */
export function taxonomyRelationsFor(collectionSlug: string): TaxonomyRelation[] {
  const group = getSiteGroupByCollection(collectionSlug);
  if (!group) return [];
  // Only named `relationship` fields are taxonomy links. An `upload` points
  // at an asset collection, not at editor vocabulary.
  const relations = relationTargetsFor(group, new Set(['relationship'])).filter(
    (relation) => relation.field,
  );
  // A declared collection list wins over field order, so adding another
  // relationship earlier in the collection cannot silently change the
  // taxonomy. Keep the site's order: the first declared collection is the
  // one singular readers (search labels, post categories) use.
  if (!group.taxonomies) return relations;
  return group.taxonomies.flatMap((collection) =>
    relations.filter((relation) => relation.collection === collection),
  );
}

/** The first taxonomy relationship a group collection stores, if any. */
export function taxonomyRelationFor(collectionSlug: string): TaxonomyRelation | undefined {
  return taxonomyRelationsFor(collectionSlug)[0];
}

/** Every taxonomy collection the declared groups own or reference. */
export function declaredTaxonomyCollections(): string[] {
  return [
    ...new Set(
      getSiteRuntime().groups.flatMap(
        (group) =>
          group.taxonomies ??
          taxonomyRelationsFor(group.collectionSlug).map((relation) => relation.collection),
      ),
    ),
  ];
}

/** Reset to an unconfigured runtime, mainly for tests. */
export function resetSiteRuntime(): void {
  runtimeStore.__yourwebSiteRuntime = emptyRuntime;
}
