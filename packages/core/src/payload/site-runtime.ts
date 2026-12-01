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
  collection?: CollectionConfig;
  page?: GlobalConfig;
}

/** Process-local view of the declared site structure. */
export interface SiteRuntime {
  pageSlug: string;
  page?: CollectionConfig;
  groups: SiteGroup[];
}

export const DEFAULT_GROUPS: SiteGroup[] = [
  {
    key: 'projects',
    collectionSlug: 'projects',
    pageSlug: 'projects-page',
    label: 'Projects',
    singularLabel: 'Project',
    pluralLabel: 'Projects',
    defaultSlug: 'projects',
  },
  {
    key: 'posts',
    collectionSlug: 'posts',
    pageSlug: 'posts-page',
    label: 'Posts',
    singularLabel: 'Post',
    pluralLabel: 'Posts',
    defaultSlug: 'posts',
  },
  {
    key: 'services',
    collectionSlug: 'services',
    pageSlug: 'services-page',
    label: 'Services',
    singularLabel: 'Service',
    pluralLabel: 'Services',
    defaultSlug: 'services',
  },
  {
    key: 'testimonials',
    collectionSlug: 'testimonials',
    pageSlug: 'testimonials-page',
    label: 'Testimonials',
    singularLabel: 'Testimonial',
    pluralLabel: 'Testimonials',
    defaultSlug: 'testimonials',
  },
  {
    key: 'faqs',
    collectionSlug: 'faqs',
    pageSlug: 'faqs-page',
    label: 'FAQs',
    singularLabel: 'FAQ',
    pluralLabel: 'FAQs',
    defaultSlug: 'faq',
  },
];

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

/** Resolve a site definition into the runtime group. */
export function resolveGroup(definition: GroupCollectionDefinition): SiteGroup {
  const key = definition.key ?? definition.collection.slug;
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
    collectionSlug: definition.collection.slug,
    pageSlug: definition.page.slug,
    label: definition.label ?? plural,
    singularLabel: singular,
    pluralLabel: plural,
    defaultSlug: definition.slug ?? key,
    collection: definition.collection,
    page: definition.page,
  };
}

const defaultRuntime: SiteRuntime = { pageSlug: 'pages', groups: DEFAULT_GROUPS };

let runtime: SiteRuntime = defaultRuntime;

/** Install the structure for the site being built. */
export function configureSiteRuntime(options: {
  pageSlug: string;
  page?: CollectionConfig;
  groups?: GroupCollectionDefinition[];
}): SiteRuntime {
  runtime = {
    pageSlug: options.pageSlug,
    page: options.page,
    // An explicit empty declaration means the site has no sections; only an
    // omitted list falls back to the legacy default runtime.
    groups: options.groups ? options.groups.map(resolveGroup) : DEFAULT_GROUPS,
  };
  return runtime;
}

/** Read the current site structure. */
export function getSiteRuntime(): SiteRuntime {
  return runtime;
}

/** Find one group by its Settings key. */
export function getSiteGroup(key: string): SiteGroup | undefined {
  return runtime.groups.find((group) => group.key === key);
}

/** Find the group that owns a collection. */
export function getSiteGroupByCollection(slug: string): SiteGroup | undefined {
  return runtime.groups.find((group) => group.collectionSlug === slug);
}

/** Find the group that owns a landing global. */
export function getSiteGroupByPage(slug: string): SiteGroup | undefined {
  return runtime.groups.find((group) => group.pageSlug === slug);
}

/** Reset to core's default five sections, mainly for tests. */
export function resetSiteRuntime(): void {
  runtime = defaultRuntime;
}
