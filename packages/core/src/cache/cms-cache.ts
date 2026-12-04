/**
 * Next.js cache invalidation helpers and Payload CMS collection/global hooks.
 * Ensures public pages, sitemaps, and metadata routes stay fresh after CMS edits.
 */
import { revalidatePath, revalidateTag } from 'next/cache';
import { request as httpRequest } from 'node:http';
import type { CollectionConfig, GlobalConfig, Payload, PayloadRequest } from 'payload';
import {
  contentRoutesWithDefaults,
  newsSitemapPath,
  publicPagePath,
  sectionPath,
  sectionSitemapPath,
  type ContentRoutes,
} from '../routing/content-routes.js';
import { getSiteRuntime, relatedCollectionsFor } from '../payload/site-runtime.js';

let cacheRefresh: Promise<void> | null = null;
let cacheRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let cacheRefreshResolve: (() => void) | null = null;
// Payload's afterChange hooks run before the transaction commits. Keep one
// quick pass for the normal case and a second one for a slow commit; a new
// save replaces both timers so unrelated edits do not pile up invalidations.
const REFRESH_DELAYS = [1000, 5000] as const;
let macroRefreshTimers: Array<ReturnType<typeof setTimeout>> = [];
let globalRefreshTimers: Array<ReturnType<typeof setTimeout>> = [];
const pendingGlobalRefresh = new Set<string>();
let cacheInvalidationSuppressionDepth = 0;

const PRODUCTION_BUILD_PHASE = 'phase-production-build';

/**
 * Cache writes are meaningless while `next build` prerenders and Payload runs
 * its startup migrations: there is no running server to refresh, and the
 * generated route cache is already built from the migrated data. Those hooks
 * otherwise print a warning per tag/path and then fail to connect to port 3001.
 */
export function isCmsCacheInvalidationSuppressed(): boolean {
  return (
    cacheInvalidationSuppressionDepth > 0 ||
    process.env.NEXT_PHASE === PRODUCTION_BUILD_PHASE
  );
}

/**
 * Run startup migrations without clearing the cache that the build just made.
 * The build runs the same idempotent migrations before prerendering, so a
 * container boot must not invalidate the generated pages.
 */
export async function withCmsCacheInvalidationSuppressed<T>(
  run: () => Promise<T>,
): Promise<T> {
  cacheInvalidationSuppressionDepth += 1;
  try {
    return await run();
  } finally {
    cacheInvalidationSuppressionDepth -= 1;
  }
}

const EXPECTED_OUTSIDE_REQUEST = [
  "can't be called during render",
  'static generation store missing',
  'revalidate-in-use-cache',
];

/**
 * Next's revalidation APIs require an active request. Payload jobs run without
 * one, so ask the running server to perform the same cache clear over HTTP.
 * The endpoint authenticates with the existing server-only Payload secret.
 */
function sendCacheRefresh(secret: string): Promise<void> {
  const port = process.env.PORT?.trim();
  const base = `http://127.0.0.1:${port && port !== '0' ? port : 3001}`;

  return new Promise<void>((resolve, reject) => {
    const request = httpRequest(
      `${base}/api/core/revalidate-all`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}` },
      },
      (response) => {
        response.resume();
        response.on('end', () => {
          if (response.statusCode && response.statusCode >= 200 && response.statusCode < 300) {
            resolve();
            return;
          }
          reject(new Error(`status ${response.statusCode ?? 'unknown'}`));
        });
      },
    );

    request.setTimeout(10_000, () => request.destroy(new Error('timed out')));
    request.on('error', reject);
    request.end();
  });
}

/** Debounce and trigger an HTTP cache-refresh request to the running server. */
function requestCacheRefresh(): Promise<void> {
  if (isCmsCacheInvalidationSuppressed()) return Promise.resolve();
  if (cacheRefresh) return cacheRefresh;

  const secret = process.env.PAYLOAD_SECRET;
  if (!secret) {
    console.warn('[cms-cache] PAYLOAD_SECRET is missing; scheduled changes cannot clear the cache');
    return Promise.resolve();
  }

  // A publish can fire several revalidation hooks at once. Debounce the burst
  // into one server request, but never skip a later edit: the previous fixed
  // cooldown could swallow a second save made seconds after the first.
  cacheRefresh = new Promise<void>((resolve) => {
    cacheRefreshResolve = resolve;
  });

  cacheRefreshTimer = setTimeout(() => {
    cacheRefreshTimer = null;
    void sendCacheRefresh(secret)
      .catch((error) => {
        console.error('[cms-cache] remote cache refresh failed:', error);
      })
      .finally(() => {
        cacheRefresh = null;
        cacheRefreshResolve?.();
        cacheRefreshResolve = null;
      });
  }, 250);

  return cacheRefresh;
}

/**
 * Payload jobs (scheduled publish, cron tasks) run outside a Next.js request,
 * where revalidateTag/revalidatePath are not allowed. Content caches have no
 * time-based TTL, so those jobs ask the running server to perform an
 * authenticated cache clear over HTTP.
 */
function safelyRevalidate(run: () => void): void {
  if (isCmsCacheInvalidationSuppressed()) return;

  try {
    run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (EXPECTED_OUTSIDE_REQUEST.some((fragment) => message.includes(fragment))) {
      console.warn('[cms-cache] revalidation skipped outside a request; requesting a server cache refresh');
      void requestCacheRefresh();
      return;
    }
    console.error('[cms-cache] revalidation failed:', message);
  }
}

/** Content endpoints assembled from several CMS collections or settings. */
export const CMS_METADATA_REVALIDATE_PATHS = [
  '/sitemap',
  '/sitemap.xml',
  '/feed.xml',
  '/llms.txt',
  '/robots.txt',
] as const;

/**
 * Return every public path for a single document.
 *
 * @param slug - The collection slug.
 * @param doc - The document object.
 * @param routes - The resolved content route configuration.
 */
function documentPaths(
  slug: string,
  doc: unknown,
  routes: ContentRoutes,
): string[] {
  if (typeof doc !== 'object' || doc === null) return [];
  const value = (doc as { slug?: unknown }).slug;
  if (typeof value !== 'string' || !value) return [];
  const runtime = getSiteRuntime();
  if (slug === runtime.pageSlug) return [publicPagePath(value)];
  const group = runtime.groups.find((candidate) => candidate.collectionSlug === slug);
  if (!group) return [];
  // A root-only group renders its entries on the landing page, not at a
  // per-item URL.
  if (!group.detail) return [];
  return [sectionPath(group.key, routes, value)];
}

/** Exact cache tags and paths one CMS change must invalidate. */
export interface CmsRevalidationPlan {
  tags: string[];
  paths: string[];
  layout: boolean;
}

/** Build a deduplicated cache plan. */
function buildPlan(
  tags: readonly string[],
  paths: readonly string[],
  layout = false,
): CmsRevalidationPlan {
  return {
    tags: [...new Set(tags)],
    paths: [...new Set(paths)],
    layout,
  };
}

/**
 * Cache plan for one collection write. `extraPagePaths` carries the public
 * pages found by `pagesUsingCollection`, which needs a database query.
 */
export function cmsCollectionRevalidationPlan(
  slug: string,
  doc: unknown,
  routes: ContentRoutes,
  previousDoc?: unknown,
  extraPagePaths: readonly string[] = [],
): CmsRevalidationPlan {
  const tags = [`collection-${slug}`];

  // Populated relationships live inside the parent cache entry: a collection
  // a group's entries reference (its taxonomies) must refresh that group.
  for (const group of getSiteRuntime().groups) {
    if (relatedCollectionsFor(group).includes(slug)) {
      tags.push(`collection-${group.collectionSlug}`);
    }
  }
  tags.push('site-sitemap');

  const paths = new Set<string>();
  const runtime = getSiteRuntime();
  for (const group of runtime.groups) {
    if (
      slug === group.collectionSlug ||
      slug.startsWith(`${group.collectionSlug}-`) ||
      relatedCollectionsFor(group).includes(slug)
    ) {
      paths.add(sectionPath(group.key, routes));
    }
  }

  // Section sitemaps and rewrites are named after the current Settings slugs.
  for (const group of runtime.groups) {
    paths.add(sectionSitemapPath(group.key, routes));
  }
  const newsSitemap = newsSitemapPath(routes);
  if (newsSitemap) paths.add(newsSitemap);

  for (const path of documentPaths(slug, doc, routes)) paths.add(path);

  // A renamed document leaves its previous URL cached; refresh that too.
  for (const path of documentPaths(slug, previousDoc, routes)) paths.add(path);

  for (const path of extraPagePaths) paths.add(path);
  for (const path of CMS_METADATA_REVALIDATE_PATHS) paths.add(path);

  return buildPlan(tags, [...paths]);
}

/**
 * Every published page that may render a document from this collection.
 *
 * Core does not know a site's page blocks, so it cannot tell which page
 * embeds which collection. A content change therefore refreshes every public
 * page: correct for any layout, including one the site adds later. Non-content
 * collections (media, users, macros) leave pages to their own tag.
 *
 * @param payload - The Payload instance.
 * @param req - Optional Payload request context.
 * @param slug - The collection slug.
 */
async function pagesUsingCollection(
  payload: Payload,
  req: PayloadRequest | undefined,
  slug: string,
): Promise<string[]> {
  const runtime = getSiteRuntime();
  const isContent =
    slug === runtime.pageSlug ||
    runtime.groups.some(
      (group) =>
        group.collectionSlug === slug || relatedCollectionsFor(group).includes(slug),
    );
  if (!isContent) return [];

  try {
    const result = await payload.find({
      collection: runtime.pageSlug as any,
      where: { _status: { equals: 'published' } },
      limit: 500,
      pagination: false,
      depth: 0,
      draft: false,
      overrideAccess: true,
      select: { slug: true },
      ...(req ? { req } : {}),
    });

    return result.docs.flatMap((doc) => {
      const pageSlug = String((doc as { slug?: unknown }).slug ?? '').trim();
      return pageSlug ? [publicPagePath(pageSlug)] : [];
    });
  } catch (error) {
    console.error(`[cms-cache] could not list pages using ${slug}:`, error);
    return [];
  }
}

/**
 * Refreshes the cache for one collection change: its cache tag, the listing
 * page, the changed document's page, and every other page whose layout shows
 * that collection.
 *
 * @param payload - The Payload instance.
 * @param slug - The collection slug.
 * @param doc - The changed document, if available.
 * @param req - Optional Payload request context.
 * @param previousDoc - The document before the change, used to invalidate old slugs.
 */
export async function revalidateCmsCollection(
  payload: Payload,
  slug: string,
  doc?: unknown,
  req?: PayloadRequest,
  previousDoc?: unknown,
): Promise<void> {
  const settings = await payload
    .findGlobal({ slug: 'settings', depth: 0, overrideAccess: true })
    .catch(() => null);
  const routes = contentRoutesWithDefaults(settings);
  const extraPagePaths = await pagesUsingCollection(payload, req, slug);

  applyCmsRevalidationPlan(
    cmsCollectionRevalidationPlan(slug, doc, routes, previousDoc, extraPagePaths),
  );
}

/** Tags whose cached values can contain a resolved macro or a macro link. */
function macroDependentTags(): string[] {
  const runtime = getSiteRuntime();
  // The content collections are the declared groups and the taxonomies their
  // entries populate, so a custom group is cleared even though core cannot
  // name it. A declared group references its taxonomy, so it is derived here.
  const contentTags = runtime.groups.flatMap((group) => [
    `collection-${group.collectionSlug}`,
    ...relatedCollectionsFor(group).map((slug) => `collection-${slug}`),
  ]);
  return [
    'collection-macros',
    ...(runtime.pageSlug ? [`collection-${runtime.pageSlug}`] : []),
    ...contentTags,
    'global-settings',
    'global-navigation',
    'global-footer',
    'site-sitemap',
    ...runtime.groups.map((group) => `global-${group.pageSlug}`),
  ];
}

/**
 * Macro edits change text embedded in every content cache and the chrome.
 * Settings edits can change the section URLs baked into cached macro links,
 * so the same complete set is cleared for both.
 */
export function cmsMacroRevalidationPlan(): CmsRevalidationPlan {
  // Read the site runtime when the plan is built, not when this module loads.
  // `defineSite` installs custom group landing pages after module evaluation.
  return buildPlan(macroDependentTags(), CMS_METADATA_REVALIDATE_PATHS, true);
}

/** Cache plan for one global write. Settings also invalidates macro links and
 * every section-page global because configured routes affect all of them. */
export function cmsGlobalRevalidationPlan(slug: string): CmsRevalidationPlan {
  if (slug === 'settings') return cmsMacroRevalidationPlan();
  return buildPlan([`global-${slug}`], CMS_METADATA_REVALIDATE_PATHS, true);
}

/** Apply a cache plan to Next.js. `layout` clears every prerendered route. */
function applyCmsRevalidationPlan(plan: CmsRevalidationPlan): void {
  // `{ expire: 0 }` instead of the stale-while-revalidate 'max' profile: the
  // next visitor gets freshly rendered HTML while the page stays prerendered.
  for (const tag of plan.tags) {
    safelyRevalidate(() => revalidateTag(tag, { expire: 0 }));
  }
  for (const path of plan.paths) {
    safelyRevalidate(() => revalidatePath(path));
  }
  if (plan.layout) safelyRevalidate(() => revalidatePath('/', 'layout'));
}

/** Invalidate caches for a global document and its dependent site chrome/metadata. */
export function revalidateCmsGlobal(slug: string): void {
  applyCmsRevalidationPlan(cmsGlobalRevalidationPlan(slug));
}

/**
 * Clear every Next.js cache tag and layout path used by the CMS.
 * Shared by `/api/core/revalidate-all` and the `/api/seed` endpoint.
 */
export function revalidateAllCmsCaches(payload: Payload): {
  collections: string[];
  globals: string[];
} {
  const collections = payload.config.collections.map((collection) => collection.slug);
  for (const slug of collections) {
    safelyRevalidate(() => revalidateTag(`collection-${slug}`, { expire: 0 }));
  }

  const globals = payload.config.globals.map((globalConfig) => globalConfig.slug);
  for (const slug of globals) {
    safelyRevalidate(() => revalidateTag(`global-${slug}`, { expire: 0 }));
  }

  safelyRevalidate(() => revalidateTag('site-sitemap', { expire: 0 }));
  safelyRevalidate(() => revalidateTag('redirects', { expire: 0 }));
  safelyRevalidate(() => revalidatePath('/', 'layout'));

  for (const path of CMS_METADATA_REVALIDATE_PATHS) {
    safelyRevalidate(() => revalidatePath(path));
  }

  return { collections, globals };
}

/** Build cache hooks plus the transaction primer every macro-bearing write needs. */
export function cmsCollectionCacheHooks(
  slug: string,
): NonNullable<CollectionConfig['hooks']> {
  return {
    // Payload v4 + MongoDB driver 7 can send the first transaction command more
    // than once when field validation runs concurrently. Macro relationships
    // then fail with a false validation error while saving. One cheap read
    // establishes the transaction before field validation starts on both
    // creates and updates.
    beforeOperation: [
      async ({ operation, req }) => {
        if ((operation !== 'create' && operation !== 'update') || !req.transactionID) return;
        await req.payload.find({
          collection: slug as any,
          limit: 1,
          pagination: false,
          depth: 0,
          overrideAccess: true,
          req,
        });
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        await revalidateCmsCollection(req.payload, slug, doc, req, previousDoc);
        return doc;
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        await revalidateCmsCollection(req.payload, slug, doc, req);
        // Deleting must never leave a cached copy of the document behind. The
        // targeted paths above cover the known slug, but a delete can also be
        // reached under a previous slug, a page slug stored with a prefix, or
        // a document whose slug is missing from the hook payload. Purging the
        // root layout clears every prerendered route at once, so no deleted
        // page, listing entry, feed entry or sitemap entry survives. Deletes are
        // rare, so the full re-render cost is acceptable.
        safelyRevalidate(() => revalidatePath('/', 'layout'));
        return doc;
      },
    ],
  };
}

/** Build cache-invalidation hooks for media uploads, crops, and deletions. */
export function cmsMediaCacheHooks(): NonNullable<CollectionConfig['hooks']> {
  return {
    afterChange: [
      async ({ doc, req, operation }) => {
        await revalidateCmsCollection(req.payload, 'media', doc, req);
        for (const group of getSiteRuntime().groups) {
          await revalidateCmsCollection(req.payload, group.collectionSlug, undefined, req);
        }
        // Replacing or re-cropping an image changes the URLs already embedded
        // in cached pages; page blocks can use media too, so clear them all.
        if (operation === 'update') {
          safelyRevalidate(() => revalidatePath('/', 'layout'));
        }
        return doc;
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        await revalidateCmsCollection(req.payload, 'media', doc, req);
        for (const group of getSiteRuntime().groups) {
          await revalidateCmsCollection(req.payload, group.collectionSlug, undefined, req);
        }
        // A deleted image can leave a broken or cached figure on any page.
        safelyRevalidate(() => revalidatePath('/', 'layout'));
        return doc;
      },
    ],
  };
}

/**
 * Macro values are resolved into cached pages, FAQs, services, projects,
 * posts and the chrome. A macro edit invalidates every one of those
 * cached readers plus the metadata routes that quote contact details.
 */
export function revalidateCmsMacros(): void {
  applyCmsRevalidationPlan(cmsMacroRevalidationPlan());
}

/**
 * Clear macro-dependent caches now and once more after the database commit.
 *
 * Payload runs `afterChange`/`afterDelete` before the surrounding transaction
 * commits. If a request repopulates a cache in that small window it can cache
 * the previous macro value indefinitely. The second pass lands after the
 * commit, so every reader sees the saved value.
 */
export function revalidateCmsMacrosAfterCommit(): void {
  revalidateCmsMacros();
  if (isCmsCacheInvalidationSuppressed()) return;

  for (const timer of macroRefreshTimers) clearTimeout(timer);
  macroRefreshTimers = REFRESH_DELAYS.map((delay) => {
    const timer = setTimeout(() => revalidateCmsMacros(), delay);
    timer.unref?.();
    return timer;
  });
}

/**
 * Clear one global's caches now and once more after the database commit.
 *
 * Settings in particular feeds the footer, header, metadata and structured
 * data. Revalidating only inside `afterChange` can let a concurrent reader
 * refill a page with the previous values before the transaction commits.
 */
export function revalidateCmsGlobalAfterCommit(slug: string): void {
  revalidateCmsGlobal(slug);
  if (isCmsCacheInvalidationSuppressed()) return;

  pendingGlobalRefresh.add(slug);
  for (const timer of globalRefreshTimers) clearTimeout(timer);
  globalRefreshTimers = REFRESH_DELAYS.map((delay, index) => {
    const timer = setTimeout(() => {
      const pending = [...pendingGlobalRefresh];
      for (const pendingSlug of pending) revalidateCmsGlobal(pendingSlug);
      if (index === REFRESH_DELAYS.length - 1) pendingGlobalRefresh.clear();
    }, delay);
    timer.unref?.();
    return timer;
  });
}

/** Build an `afterChange` cache-invalidation hook for a Payload global. */
export function cmsGlobalCacheHooks(
  slug: string,
): NonNullable<GlobalConfig['hooks']> {
  return {
    afterChange: [
      ({ doc }) => {
        revalidateCmsGlobalAfterCommit(slug);
        return doc;
      },
    ],
  };
}
