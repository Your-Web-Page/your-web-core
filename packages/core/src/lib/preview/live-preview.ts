/** Module for live preview (lib/preview/live-preview.ts). */
import { createHmac } from 'node:crypto';
import type { Payload } from 'payload';
import {
  DEFAULT_CONTENT_ROUTES,
  contentRoutesWithDefaults,
  sectionPath,
  type ContentRoutes,
} from '../routing/content-routes.js';
import { toPreviewPath } from './preview-paths.js';
import { canonicalPagePath } from '../routing/links.js';

/** Derive the deterministic HMAC secret used to sign and verify live-preview enable requests. */
export function getPreviewSecret(): string {
  const payloadSecret = process.env.PAYLOAD_SECRET?.trim() || 'default-secret-fallback';
  return createHmac('sha256', payloadSecret).update('payload-live-preview').digest('hex');
}

/** LivePreviewUrlArgs interface. */
export interface LivePreviewUrlArgs {
  data?: Record<string, any> | null;
  collectionSlug?: string;
  globalSlug?: string;
  collectionConfig?: { slug?: string };
  globalConfig?: { slug?: string };
  /** Payload instance used to read the section routes from Settings. */
  payload?: Payload;
  /** Explicit routes, mainly for tests; Settings wins in the admin. */
  routes?: ContentRoutes;
}

const ROUTES_CACHE_MS = 10_000;
let cachedRoutes: { routes: ContentRoutes; expiresAt: number } | null = null;

/** Drop the cached Settings routes after the Settings global is saved. */
export function clearPreviewRouteCache(): void {
  cachedRoutes = null;
}

/** sectionRoutes. */
async function sectionRoutes(payload?: Payload): Promise<ContentRoutes> {
  if (!payload) return DEFAULT_CONTENT_ROUTES;

  const now = Date.now();
  if (cachedRoutes && cachedRoutes.expiresAt > now) return cachedRoutes.routes;

  const settings = await payload
    .findGlobal({ slug: 'settings', depth: 0, overrideAccess: true })
    .catch(() => null);
  const routes = contentRoutesWithDefaults(settings);
  cachedRoutes = { routes, expiresAt: now + ROUTES_CACHE_MS };
  return routes;
}

/** Build the admin live-preview URL for a Payload collection document or global. */
export const livePreviewUrl = async (args: LivePreviewUrlArgs = {}): Promise<string> => {
  const { data, collectionSlug, globalSlug, collectionConfig, globalConfig, payload } = args;
  const colSlug = collectionSlug || collectionConfig?.slug;
  const globSlug = globalSlug || globalConfig?.slug;

  const rawSlug = typeof data?.slug === 'string' ? data.slug.trim().replace(/^\/+/, '') : '';
  // Section URLs come from Settings → Sections, so previews follow the same
  // URLs the public site uses instead of hard-coded section slugs.
  const routes = args.routes ?? (await sectionRoutes(payload));

  let route = '/';

  if (colSlug) {
    switch (colSlug) {
      case 'pages':
        route = !rawSlug || rawSlug === 'home' ? '/' : canonicalPagePath(rawSlug);
        break;
      case 'services':
        route = sectionPath('services', routes, rawSlug);
        break;
      case 'projects':
        route = sectionPath('projects', routes, rawSlug);
        break;
      case 'posts':
        route = sectionPath('posts', routes, rawSlug);
        break;
      case 'faqs':
        route = sectionPath('faqs', routes);
        break;
      case 'testimonials':
        route = sectionPath('testimonials', routes);
        break;
      case 'media':
      case 'users':
      default:
        route = '/';
        break;
    }
  } else if (globSlug) {
    switch (globSlug) {
      case 'projects-page':
        route = sectionPath('projects', routes);
        break;
      case 'posts-page':
        route = sectionPath('posts', routes);
        break;
      case 'services-page':
        route = sectionPath('services', routes);
        break;
      case 'testimonials-page':
        route = sectionPath('testimonials', routes);
        break;
      case 'faqs-page':
        route = sectionPath('faqs', routes);
        break;
      case 'footer':
      case 'navigation':
      case 'settings':
      default:
        route = '/';
        break;
    }
  }

  const cleanPath = route.startsWith('/') ? route : `/${route}`;
  const safePath = cleanPath.replace(/^\/{2,}/, '/');
  // Public routes are static, so drafts are rendered by the dedicated
  // dynamic preview route that mirrors the public path.
  const previewPath = toPreviewPath(safePath);

  const params = new URLSearchParams({
    path: previewPath,
    previewSecret: getPreviewSecret(),
  });

  // Relative to the admin origin, so preview opens with the same session.
  return `/api/core/draft/enable?${params.toString()}`;
};

/** Responsive viewport breakpoints shown in Payload's live-preview toolbar. */
export const livePreviewBreakpoints = [
  { label: 'Mobile', name: 'mobile', width: 375, height: 667 },
  { label: 'Tablet', name: 'tablet', width: 768, height: 1024 },
  { label: 'Desktop', name: 'desktop', width: 1440, height: 900 },
];
