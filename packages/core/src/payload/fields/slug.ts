/** Module for slug (payload/fields/slug.ts). */
import { ValidationError, type CollectionBeforeValidateHook, type TextField } from 'payload';
import {
  configuredSectionSlugs,
  cleanSectionSlug,
  reservedSectionSlugs,
} from '../../lib/routing/content-routes.js';
import { coreAdminComponents } from '../components/paths.js';
import { siteCollectionPathRoots } from '../site-collection-paths.js';
import { getSiteRuntime } from '../site-runtime.js';

/** SingleTextField type. */
type SingleTextField = Extract<TextField, { hasMany?: false }>;

/** Convert any string to a URL-safe slug */
export function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Normalize each segment separately so nested page paths retain their slashes. */
export function toPageSlug(value: string): string {
  return value.trim().replace(/^\/+|\/+$/g, '').split('/').map(toSlug).join('/');
}

/**
 * validatePageSlug.
 * @param slug - The slug parameter.
 * @param sectionSlugs - The section slugs parameter.
 */
export function validatePageSlug(slug: string, sectionSlugs: string[] = []): true | string {
  if (!slug || slug.split('/').some((segment) => !segment)) {
    return 'Enter a page slug with a non-empty name between each slash, such as test/more.';
  }
  const segments = slug.split('/');
  if (segments.length > 1) {
    return 'Use one URL segment only; page paths cannot be nested.';
  }
  // /preview owns its whole subtree (draft previews mirror public paths there),
  // so no page may start with that segment.
  const configuredSlugs = new Set(
    sectionSlugs.flatMap((value) => {
      const cleaned = cleanSectionSlug(value);
      return cleaned ? [cleaned] : [];
    }),
  );
  // Section slugs and every path beneath them belong to the section landing
  // page and its detail pages, so ordinary pages cannot claim them. Check the
  // live Settings values first so a renamed group claims or frees its path.
  if (segments.length === 1) {
    if (configuredSlugs.has(segments[0])) {
      return `/${slug} is reserved for the configured section route. Choose another page slug.`;
    }
  } else if (configuredSlugs.has(segments[0])) {
    return `/${slug} is reserved for existing site content. Choose another page slug.`;
  }

  const reservedRoots = new Set([
    'preview',
    'unsubscribe',
    'admin',
    'api',
    'robotstxt',
    'sitemapxml',
    '_next',
    ...siteCollectionPathRoots(),
  ]);
  // With no Settings document yet, the declared defaults are the live routes.
  // Once Settings exists, configuredSlugs above owns this decision so a rename
  // can free the old path.
  if (!configuredSlugs.size) {
    for (const group of getSiteRuntime().groups) {
      reservedRoots.add(group.defaultSlug);
    }
  }
  if (reservedRoots.has(segments[0])) {
    return `/${slug} is reserved for an existing site route. Choose another page slug.`;
  }
  return true;
}

/**
 * A `beforeValidate` collection hook that auto-fills `slug` from `sourceField`
 * when the document is new (no existing slug) or when the slug is explicitly empty.
 *
 * Usage: add to `hooks.beforeValidate` on the collection.
 */
export function makeSlugHook(
  sourceField = 'title',
  allowNested = false,
  enforceSectionReserved = true,
): CollectionBeforeValidateHook {
  const hook: CollectionBeforeValidateHook = async ({ data, originalDoc, req }) => {
    const incomingSlug = data?.slug;
    const source = data?.[sourceField] ?? originalDoc?.[sourceField];
    const raw = typeof incomingSlug === 'string' && incomingSlug.trim()
      ? incomingSlug
      : incomingSlug === undefined && originalDoc?.slug
        ? originalDoc.slug
        : source;

    if (typeof raw !== 'string') return data;

    // A manual edit with a slash is a nested path, which the page and group
    // contracts reject. Generated values from a title still flatten.
    if (
      !allowNested &&
      typeof incomingSlug === 'string' &&
      incomingSlug.trim().includes('/')
    ) {
      throw new ValidationError({
        errors: [
          {
            path: 'slug',
            message: 'Use one URL segment only; remove the slash from this slug.',
          },
        ],
        req,
      });
    }

    const slug = allowNested ? toPageSlug(raw) : toSlug(raw);
    let configuredRoutes: unknown;
    try {
      const settings = req?.payload
        ? await req.payload.findGlobal({
            slug: 'settings',
            depth: 0,
            draft: true,
            overrideAccess: true,
          })
        : null;
      configuredRoutes = settings?.contentRoutes;
    } catch {
      // Keep the static reserved-route guard when Settings cannot be read.
    }

    const result = validatePageSlug(slug, configuredSectionSlugs(configuredRoutes));
    if (result !== true) {
      // The error names the collection through Payload's request context, not a
      // hardcoded slug: the page collection is supplied by the site.
      throw new ValidationError({
        errors: [{ path: 'slug', message: result }],
        req,
      });
    }
    // Keep the belt-and-braces reserved route guard for collections that skip
    // the full page validator.
    // Page slugs use validatePageSlug's page-specific reserved list. The
    // section list additionally reserves CMS-owned paths such as about/privacy
    // and the home page, so it applies only to group child collections.
    if (
      !allowNested &&
      enforceSectionReserved &&
      reservedSectionSlugs(configuredRoutes).has(slug)
    ) {
      throw new ValidationError({
        errors: [
          {
            path: 'slug',
            message: `/${slug} is reserved by the site or a Settings section. Choose another slug.`,
          },
        ],
        req,
      });
    }
    return { ...data, slug };
  };
  // contracts replace only their own generated hook, never a site hook.
  (hook as unknown as { __slugContract?: boolean }).__slugContract = true;
  return hook;
}

/**
 * Returns a Payload `Field` config for slug with:
 * - Custom admin UI component (lock/unlock auto-generate from `watchField`)
 * - `beforeValidate` auto-generation server-side as a fallback
 *
 * @param watchField - The field name to watch/generate from (default: 'title')
 * @param overrides  - Any Field overrides to merge in
 */
export function slugField(watchField = 'title', overrides: Partial<SingleTextField> = {}, allowNested = false): SingleTextField {
  return {
    name: 'slug',
    type: 'text',
    required: true,
    unique: true,
    index: true,
    admin: {
      position: 'sidebar',
      components: {
        Field: {
          path: coreAdminComponents.slugField,
          clientProps: {
            watchField,
            allowNested,
          },
        },
      },
    },
    ...overrides,
  };
}
