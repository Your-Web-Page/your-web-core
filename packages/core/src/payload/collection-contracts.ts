/** Contracts core applies to collections and landing globals a site passes. */
import type { CollectionConfig, Field, GlobalConfig } from 'payload';
import { cmsCollectionCacheHooks, cmsGlobalCacheHooks } from '../lib/cache/cms-cache.js';
import { livePreviewBreakpoints, livePreviewUrl } from '../lib/preview/live-preview.js';
import { makeSlugHook } from './fields/slug.js';
import { coreAdminComponents } from './components/paths.js';

/** Read the source field a site's existing slug control watches. */
function slugSourceField(field: any): string {
  const watched = field?.admin?.components?.Field?.clientProps?.watchField;
  return typeof watched === 'string' && watched.trim() ? watched.trim() : 'title';
}

/**
 * Apply the page/group contract to the passed schema: one required, unique,
 * indexed text slug generated from the source field, with the core admin
 * lock/unlock control and singular validation.
 */
export function withSingularSlugContract(
  collection: CollectionConfig,
  options: { enforceSectionReserved?: boolean } = {},
): CollectionConfig {
  const existing = collection.fields.find(
    (field): field is Field => 'name' in field && field.name === 'slug',
  );
  const sourceField = existing ? slugSourceField(existing) : 'title';
  const contractSlug: Field = {
    ...(existing && 'type' in existing ? existing : {}),
    name: 'slug',
    type: 'text',
    required: true,
    unique: true,
    index: true,
    admin: {
      ...(existing && 'admin' in existing ? existing.admin : {}),
      position: 'sidebar',
      components: {
        Field: {
          path: coreAdminComponents.slugField,
          clientProps: { watchField: sourceField, allowNested: false },
        },
      },
    },
  } as Field;
  const fields = existing
    ? collection.fields.map((field) => (field === existing ? contractSlug : field))
    : [...collection.fields, contractSlug];
  const hooks = collection.hooks ?? {};
  const siteHooks = (hooks.beforeValidate ?? []).filter(
    (hook) => !(hook as unknown as { __slugContract?: boolean }).__slugContract,
  );

  return {
    ...collection,
    hooks: {
      ...hooks,
      beforeValidate: [
        makeSlugHook(sourceField, false, options.enforceSectionReserved !== false),
        ...siteHooks,
      ],
    },
    fields,
    custom: {
      ...(collection.custom ?? {}),
      generatedSlugContract: true,
    },
  };
}

/** The page collection contract, including cache hooks on the public URL. */
export function pageWithSlugContract(collection: CollectionConfig): CollectionConfig {
  // Pages own CMS paths such as /about, /privacy and the / home document, so
  // only the page-specific reserved routes apply. Group children use the
  // stricter section list.
  return withCollectionCache(
    withSingularSlugContract(collection, { enforceSectionReserved: false }),
  );
}

/**
 * The child collection contract for one generated group. A root-only group
 * (FAQs, testimonials) has neither a slug field nor a title source, so the
 * uniform pair model leaves it without URLs; every other child gets the same
 * singular slug contract as the page collection.
 */
export function groupChildContract(collection: CollectionConfig): CollectionConfig {
  const hasSlug = collection.fields.some(
    (field) => 'name' in field && field.name === 'slug',
  );
  const hasTitle = collection.fields.some(
    (field) => 'name' in field && field.name === 'title',
  );
  const contracted = hasSlug || hasTitle
    ? withSingularSlugContract(collection)
    : collection;
  return withCollectionCache(contracted);
}

/**
 * Apply landing-page behavior to the global the site passes. Fields, labels,
 * access and existing hooks stay exactly as supplied.
 */
export function groupLandingContract(global: GlobalConfig): GlobalConfig {
  const hooks = global.hooks ?? {};
  const cacheHooks =
    global.custom?.cmsCacheHooks === true
      ? {}
      : cmsGlobalCacheHooks(global.slug);
  return {
    ...global,
    admin: {
      group: 'Content',
      ...global.admin,
      livePreview:
        global.admin?.livePreview ??
        ({
          url: ({ req }) =>
            livePreviewUrl({ data: {}, globalSlug: global.slug, payload: req.payload }),
          breakpoints: livePreviewBreakpoints,
          openByDefault: false,
        } as NonNullable<GlobalConfig['admin']>['livePreview']),
    },
    access: {
      read: () => true,
      update: ({ req }) => Boolean(req.user),
      ...global.access,
    },
    hooks: {
      ...cacheHooks,
      ...hooks,
      afterChange: [
        ...(cacheHooks.afterChange ?? []),
        ...(hooks.afterChange ?? []),
      ],
    },
    custom: {
      ...(global.custom ?? {}),
      generatedGroupLanding: true,
    },
  };
}

/** Apply collection cache hooks to a group child without touching its fields. */
export function withCollectionCache(collection: CollectionConfig): CollectionConfig {
  if (collection.custom?.cmsCacheHooks === true) return collection;
  const cacheHooks = cmsCollectionCacheHooks(collection.slug);
  return {
    ...collection,
    hooks: {
      ...cacheHooks,
      ...collection.hooks,
      afterChange: [
        ...(cacheHooks.afterChange ?? []),
        ...(collection.hooks?.afterChange ?? []),
      ],
      afterDelete: [
        ...(cacheHooks.afterDelete ?? []),
        ...(collection.hooks?.afterDelete ?? []),
      ],
    },
    custom: { ...(collection.custom ?? {}), cmsCacheHooks: true },
  };
}
