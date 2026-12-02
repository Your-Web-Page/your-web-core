/** Runtime description of the page collection and generated content groups. */
import type { CollectionConfig, GlobalConfig } from 'payload';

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
   * Mark the group whose entries drive the dated surfaces: the news sitemap
   * and the RSS discovery entry. Core never assumes a section name, so a site
   * opts in by setting this on exactly one group.
   */
  feed?: boolean;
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

/**
 * Collection slugs a group's entries reference, such as their taxonomies.
 * Derived from the passed schema, so core never keeps a taxonomy map of its
 * own. Site-level collections (pages, the groups themselves, media, users) are
 * excluded: they are shared targets, not part of this section.
 */
export function relatedCollectionsFor(group: SiteGroup): string[] {
  if (!group.collection) return [];
  const runtime = getSiteRuntime();
  const excluded = new Set<string>([
    group.collectionSlug,
    'media',
    'users',
    'form-uploads',
    ...runtime.groups.map((candidate) => candidate.collectionSlug),
    runtime.pageSlug,
  ]);
  const found = new Set<string>();

  const walk = (fields: unknown[], depth = 0): void => {
    if (depth > 4) return;
    for (const field of fields) {
      if (!field || typeof field !== 'object') continue;
      const value = field as {
        type?: unknown;
        relationTo?: unknown;
        fields?: unknown[];
        tabs?: Array<{ fields?: unknown[] }>;
        blocks?: Array<{ fields?: unknown[] }>;
      };
      if (RELATION_TYPES.has(String(value.type))) {
        const targets = Array.isArray(value.relationTo)
          ? value.relationTo
          : [value.relationTo];
        for (const target of targets) {
          if (typeof target === 'string') found.add(target);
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
  return [...found].filter((slug) => !excluded.has(slug));
}

/** Reset to an unconfigured runtime, mainly for tests. */
export function resetSiteRuntime(): void {
  runtimeStore.__yourwebSiteRuntime = emptyRuntime;
}
