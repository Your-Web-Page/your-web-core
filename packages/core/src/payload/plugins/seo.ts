/** Module for seo (payload/plugins/seo.ts). */
import { seoPlugin } from '@payloadcms/plugin-seo';
import type { PayloadRequest } from 'payload';
import { getServerSideURL } from '../../lib/http/get-url.js';
import { lexicalToPlainText } from '../../lib/lexical/text.js';
import {
  normalizeMacroKey,
  resolveMacrosInValue,
  type MacroMap,
} from '../../lib/macros/macros.js';
import { buildSeoTitle } from '../../lib/seo/seo.js';
import {
  contentRoutesWithDefaults,
  publicPagePath,
  sectionPath,
  type ContentSectionKey,
} from '../../lib/routing/content-routes.js';
import { getSiteRuntime } from '../site-runtime.js';
import { SEO_COLLECTION_SLUGS } from '../collection-slugs.js';

/** Inputs a site can use to build a canonical URL for its own content. */
export interface SeoUrlResolverArgs {
  collectionSlug?: string;
  globalSlug?: string;
  doc?: any;
  origin: string;
  req: PayloadRequest;
}

/** Resolve a canonical SEO URL for a site-defined collection or global. */
export type SeoUrlResolver = (args: SeoUrlResolverArgs) => null | string | undefined;

/** Arguments for the shared canonical URL builder, exported for focused tests. */
export interface GenerateSeoUrlArgs extends SeoUrlResolverArgs {
  resolveURL?: SeoUrlResolver;
}

/**
 * Build the canonical URL for an SEO-enabled document or global.
 *
 * A site resolver runs first so a custom collection never falls back to the
 * site root. Core routes are used only when no site resolver handled the doc.
 */
export async function generateSeoURL({
  collectionSlug,
  globalSlug,
  doc,
  origin,
  req,
  resolveURL,
}: GenerateSeoUrlArgs): Promise<string> {
  const resolved = resolveURL?.({ collectionSlug, globalSlug, doc, origin, req });
  if (resolved) return resolved;

  const settings = await getSettingsForGeneration(req);
  const routes = contentRoutesWithDefaults(settings);

  if (globalSlug) {
    const section = sectionForGlobal(globalSlug);
    return section ? `${origin}${sectionPath(section, routes)}` : origin;
  }

  const runtime = getSiteRuntime();
  if (collectionSlug === runtime.pageSlug) {
    return `${origin}${publicPagePath(doc?.slug)}`;
  }

  const group = runtime.groups.find((candidate) => candidate.collectionSlug === collectionSlug);
  if (group) {
    // Testimonials and FAQs render on their section landing page rather than at
    // a detail URL, so their canonical address is the section root. Other
    // groups use the document slug when it exists.
    const rootOnly = group.key === 'testimonials' || group.key === 'faqs';
    return `${origin}${sectionPath(
      group.key,
      routes,
      rootOnly || !doc?.slug ? '' : String(doc.slug),
    )}`;
  }

  return origin;
}

/** Find the section whose landing-page global is being edited. */
function sectionForGlobal(globalSlug?: string): ContentSectionKey | null {
  return (
    getSiteRuntime().groups.find((group) => group.pageSlug === globalSlug)?.key ??
    null
  );
}

/**
 * Read Settings with the current draft, resolving any macro tokens so a
 * generated title or description never stores `{{macros-...}}` literally.
 */
async function getSettingsForGeneration(req: PayloadRequest): Promise<any> {
  const settings = await req.payload
    .findGlobal({
      slug: 'settings',
      depth: 1,
      draft: true,
      overrideAccess: true,
    })
    .catch(() => null);
  if (!settings) return null;

  const macros = await req.payload
    .find({
      collection: 'macros' as any,
      limit: 200,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    })
    .then((result) => result.docs)
    .catch(() => []);
  const map: MacroMap = {};
  for (const doc of macros as Array<Record<string, unknown>>) {
    const key = normalizeMacroKey(doc.key);
    const value = typeof doc.value === 'string' ? doc.value.trim() : '';
    if (key && value) map[key] = { key, value };
  }

  return resolveMacrosInValue(settings, map);
}

/** The business name used in generated titles, with macros resolved. */
async function getBrandName(req: PayloadRequest): Promise<string> {
  const settings = (await getSettingsForGeneration(req)) as
    | { brand?: null | string; seoName?: null | string }
    | null;
  return String(settings?.seoName || settings?.brand || '').trim();
}

/** createSeoPlugin. */
export function createSeoPlugin(
  options: {
    collections?: readonly string[];
    globals?: readonly string[];
    resolveURL?: SeoUrlResolver;
  } = {},
) {
  return seoPlugin({
    collections: [...(options.collections ?? SEO_COLLECTION_SLUGS)],
    globals: [
      ...(options.globals ?? [
        'settings',
        ...getSiteRuntime().groups.map((group) => group.pageSlug),
      ]),
    ],
    uploadsCollection: 'media',
    tabbedUI: true,
    generateTitle: async ({ doc, globalSlug, req }) => {
      const section = sectionForGlobal(globalSlug);
      if (section) {
        const settings = await getSettingsForGeneration(req);
        const routes = contentRoutesWithDefaults(settings);
        return buildSeoTitle(routes[section].label, await getBrandName(req));
      }
      return buildSeoTitle(
        String(doc?.title || doc?.name || doc?.authorName || ''),
        await getBrandName(req),
      );
    },
    generateDescription: async ({ doc, globalSlug, req }) => {
      const section = sectionForGlobal(globalSlug);
      if (section) {
        // Core does not know the site's page layout, so a section landing page
        // falls back to the site-wide description instead of guessing a block.
        const settings = await getSettingsForGeneration(req);
        return lexicalToPlainText(settings?.meta?.description) || '';
      }
      return String(
        lexicalToPlainText(doc?.excerpt) ||
          lexicalToPlainText(doc?.summary) ||
          lexicalToPlainText(doc?.short) ||
          lexicalToPlainText(doc?.description) ||
          lexicalToPlainText(doc?.quote) ||
          '',
      );
    },
    generateImage: async ({ req }) => {
      // Section landing pages use the site-wide SEO image as their social card.
      const settings = await getSettingsForGeneration(req);
      const image = settings?.meta?.image;
      if (image && typeof image === 'object' && 'id' in image) {
        return { id: image.id };
      }
      return typeof image === 'string' || typeof image === 'number' ? image : '';
    },
    generateURL: async ({ collectionSlug, globalSlug, doc, req }) =>
      generateSeoURL({
        collectionSlug,
        globalSlug,
        doc,
        origin: getServerSideURL(),
        req,
        resolveURL: options.resolveURL,
      }),
  });
}
