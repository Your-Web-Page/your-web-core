/**
 * Reusable schema primitives for site-owned public collections.
 *
 * Core's five content sections have fixed routes and globals. A site can add
 * any number of other collections through `SiteDefinition.siteCollections`;
 * each definition gets the shared title/slug/entry fields, public-read access,
 * its own admin group, and optional public-path SEO and redirect registration.
 */
import type { CollectionConfig, Field } from 'payload';
import {
  assertValidGroupPublishingPolicy,
  type GroupPublishingPolicy,
} from '../lib/publishing/policy.js';
import {
  publishingFields,
  publishingStatusFields,
} from '../lib/publishing/schema.js';
import { coreAdminComponents } from './components/paths.js';
import { publicReadAdminWrite } from './access.js';
import { macroRichText } from './fields/macroEditor.js';
import { makeSlugHook, slugField } from './fields/slug.js';

/** The built-in field set a site collection can start from. */
export type SiteCollectionDefaults = 'entry' | 'minimal';

/**
 * One site-owned collection.
 *
 * `entry` (the default) provides title, summary, image, body, slug and sort
 * order. `minimal` provides only title and slug. Add `fields` for anything
 * domain-specific; a field with the same name replaces the default one.
 */
export interface SiteCollectionDefinition {
  slug: string;
  label: string;
  singularLabel?: string;
  /** Admin sidebar group. Defaults to the plural label. */
  group?: string;
  /**
   * Public index path, such as `/locations`. Supplying it opts the collection
   * into SEO fields, redirect tracking and a canonical `/{path}/{slug}` URL.
   */
  path?: string;
  defaults?: SiteCollectionDefaults;
  /** Domain fields inserted before the standard slug field. */
  fields?: Field[];
  /** Source field for automatic slugs. Defaults to `title`. */
  slugSource?: string;
  access?: CollectionConfig['access'];
  admin?: CollectionConfig['admin'];
  hooks?: CollectionConfig['hooks'];
  versions?: CollectionConfig['versions'];
  timestamps?: boolean;
  /** Set false to keep a public-path collection out of the SEO plugin. */
  seo?: boolean;
  /** Set false to keep a public-path collection out of redirect tracking. */
  redirects?: boolean;
  /**
   * Publishing defaults for this group. Entry-level overrides are generated as
   * a `publishingOverrides` field; omitting a placement leaves it off.
   */
  publishing?: GroupPublishingPolicy;
}

/** Default fields for an entry collection. */
function entryFields(): Field[] {
  return [
    { name: 'title', type: 'text', required: true },
    {
      name: 'summary',
      type: 'textarea',
      admin: { description: 'A short introduction used on the collection index.' },
    },
    { name: 'image', type: 'upload', relationTo: 'media' },
    macroRichText({ name: 'body' }),
    {
      name: 'sortOrder',
      type: 'number',
      admin: { position: 'sidebar' },
    },
  ];
}

/** Default fields for a minimal collection. */
function minimalFields(): Field[] {
  return [{ name: 'title', type: 'text', required: true }];
}

/** The field name, when a top-level field has one. */
function fieldName(field: Field): string | undefined {
  return 'name' in field && typeof field.name === 'string' ? field.name : undefined;
}

/** Skip defaults the site supplied itself, preserving the site's version. */
function withoutSuppliedDefaults(defaults: Field[], supplied: Field[]): Field[] {
  const names = new Set(supplied.map(fieldName).filter(Boolean));
  return defaults.filter((field) => {
    const name = fieldName(field);
    return !name || !names.has(name);
  });
}

/**
 * Build a Payload collection from a site collection definition.
 *
 * The result is a normal CollectionConfig: a site can still wrap it in
 * `extendCollections` or pass extra hooks, fields or access rules.
 */
export function createSiteCollection(
  definition: SiteCollectionDefinition,
): CollectionConfig {
  const {
    slug,
    label,
    singularLabel = label,
    group = label,
    defaults = 'entry',
    fields: suppliedFields = [],
    slugSource = 'title',
    access,
    admin,
    hooks,
    versions,
    timestamps = true,
  } = definition;

  const base = defaults === 'entry' ? entryFields() : minimalFields();
  const fields = withoutSuppliedDefaults(base, suppliedFields);
  const hasSlug = suppliedFields.some((field) => fieldName(field) === 'slug');
  const hasPublishing = suppliedFields.some(
    (field) => fieldName(field) === 'publishingOverrides',
  );
  const hasPanel = suppliedFields.some((field) => fieldName(field) === 'publishing');
  const suppliedNames = new Set(suppliedFields.map(fieldName).filter(Boolean));
  const statusFields = publishingStatusFields().filter((field) => {
    const name = fieldName(field);
    return !name || !suppliedNames.has(name);
  });

  return {
    slug,
    labels: { singular: singularLabel, plural: label },
    admin: {
      group,
      useAsTitle: 'title',
      defaultColumns: ['title', 'slug', 'updatedAt'],
      ...admin,
    },
    access: access ?? publicReadAdminWrite,
    hooks: {
      ...hooks,
      beforeValidate: [
        ...(hasSlug ? [] : [makeSlugHook(slugSource)]),
        ...(hooks?.beforeValidate ?? []),
      ],
    },
    fields: [
      ...fields,
      ...suppliedFields,
      ...(hasPanel
        ? []
        : [
            {
              name: 'publishing',
              type: 'ui' as const,
              admin: {
                components: {
                  Field: coreAdminComponents.groupPublishingPanel,
                },
              },
            },
          ]),
      ...(hasPublishing ? [] : [publishingFields({ email: false })]),
      ...statusFields,
      ...(hasSlug ? [] : [slugField(slugSource)]),
    ],
    timestamps,
    ...(versions ? { versions } : {}),
  };
}

/** Normalize a public path for duplicate checks. */
function publicPathKey(path: string): string {
  const normalized = path.trim().replace(/\/+$/, '');
  return normalized.startsWith('/') ? normalized : `/${normalized}`;
}

/**
 * Reject ambiguous site collections before Payload builds the schema.
 *
 * Slugs must not collide with existing collections, and public paths must be
 * unique at their first segment: two collections cannot share `/press` or own
 * `/press` and `/press/archive` while a `/{path}/{slug}` route is in use.
 */
export function assertValidSiteCollections(
  definitions: readonly SiteCollectionDefinition[],
  existingSlugs: readonly string[] = [],
  reservedRoots: readonly string[] = [],
): void {
  const slugs = new Set(existingSlugs);
  const paths = new Map<string, string>();
  const reserved = new Set(reservedRoots);

  for (const definition of definitions) {
    if (!definition.slug.trim()) {
      throw new Error('[yourweb] Every site collection needs a non-empty slug.');
    }
    if (slugs.has(definition.slug)) {
      throw new Error(
        `[yourweb] Site collection "${definition.slug}" collides with an existing collection slug.`,
      );
    }
    slugs.add(definition.slug);
    assertValidGroupPublishingPolicy(definition.publishing, definition.slug);

    if (!definition.path) continue;
    const key = publicPathKey(definition.path);
    const root = key.split('/').filter(Boolean)[0];
    if (!root) {
      throw new Error(
        `[yourweb] Site collection "${definition.slug}" has an empty public path.`,
      );
    }
    if (reserved.has(root)) {
      throw new Error(
        `[yourweb] Site collection "${definition.slug}" uses /${root}, which is reserved by a core route.`,
      );
    }
    const owner = paths.get(root);
    if (owner) {
      throw new Error(
        `[yourweb] Site collections "${owner}" and "${definition.slug}" both own /${root}. ` +
          'Give each public collection a distinct top-level path.',
      );
    }
    paths.set(root, definition.slug);
  }
}

/** Whether a site collection opted into SEO and has a URL to generate. */
export function siteCollectionUsesSeo(definition: SiteCollectionDefinition): boolean {
  return Boolean(definition.path) && definition.seo !== false;
}

/** Whether a site collection opted into redirects and has a public path. */
export function siteCollectionUsesRedirects(
  definition: SiteCollectionDefinition,
): boolean {
  return Boolean(definition.path) && definition.redirects !== false;
}

/** The canonical SEO URL for a document in a site collection. */
export function siteCollectionSeoUrl(
  definition: SiteCollectionDefinition,
  origin: string,
  doc: { slug?: unknown } | null | undefined,
): string | undefined {
  if (!definition.path || typeof doc?.slug !== 'string' || !doc.slug.trim()) {
    return undefined;
  }
  const path = definition.path.startsWith('/')
    ? definition.path
    : `/${definition.path}`;
  return `${origin}${path.replace(/\/$/, '')}/${doc.slug.trim()}`;
}
