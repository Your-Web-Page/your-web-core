/**
 * Media utilities - image size selection & cache-busting.
 *
 * Payload generates these named sizes on upload (see payload.config.ts):
 *   thumbnail  300w
 *   square     500x500
 *   small      600w
 *   medium     900w
 *   large      1400w
 *   xlarge     1920w
 *   og         1200x630 (crop center)
 *
 * Payload 4 stores them under `variants`; only documents uploaded before that
 * rename still carry `sizes`. Reading just one of the two fields silently falls
 * back to the full-size original for every image, which is far slower to serve.
 */

import { getServerSideURL } from '../http/get-url.js';

/** PayloadImageSize type. */
export type PayloadImageSize = 'thumbnail' | 'square' | 'small' | 'medium' | 'large' | 'xlarge' | 'og';

/** PayloadMediaObject interface. */
export interface PayloadMediaObject {
  url?: string | null;
  alt?: string | null;
  width?: number | null;
  height?: number | null;
  /** Payload focal point percentages, used for `object-position` on crops. */
  focalX?: number | null;
  focalY?: number | null;
  updatedAt?: string | null;
  /** Generated derivatives, the Payload 4 field name. */
  variants?: PayloadImageSizeMap | null;
  /** The pre-Payload-4 field name for the same derivatives. */
  sizes?: PayloadImageSizeMap | null;
}

/** One generated size as Payload stores it. */
interface PayloadImageSizeData {
  url?: string | null;
  width?: number | null;
  height?: number | null;
}

/** The generated sizes keyed by their configured name. */
type PayloadImageSizeMap = Partial<Record<PayloadImageSize, PayloadImageSizeData | null>>;

/** Read one generated size, preferring Payload 4's `variants` field. */
export function mediaSize(
  media: PayloadMediaObject | null | undefined,
  size: PayloadImageSize,
): PayloadImageSizeData | null {
  if (!media) return null;
  return media.variants?.[size] ?? media.sizes?.[size] ?? null;
}

/** Resolve the best URL for a given logical size, falling back to the original URL. */
export function resolveImageUrl(
  media: PayloadMediaObject | null | undefined,
  size: PayloadImageSize,
): string | null {
  if (!media) return null;
  const base = getServerSideURL();
  const sizeUrl = mediaSize(media, size)?.url;
  const raw = sizeUrl ?? media.url;
  if (!raw) return null;

  // Keep app-hosted media same-origin. Media uploaded in development is stored
  // with an absolute localhost URL, and a different base origin in production
  // would otherwise leak that loopback host into the page. Anything served by
  // this app's media route is normalized to a path regardless of its host.
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    try {
      const parsed = new URL(raw);
      const baseUrl = base ? new URL(base) : null;
      const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
      if (
        parsed.pathname.startsWith('/api/media/file/') ||
        (baseUrl && parsed.origin === baseUrl.origin) ||
        isLoopback
      ) {
        return `${parsed.pathname}${parsed.search}`;
      }
    } catch {
      // Fall through and keep the original URL if it cannot be parsed.
    }
    return raw;
  }
  if (raw.startsWith('/')) return raw;
  return base ? `${base}${raw}` : raw;
}

/**
 * Append an updatedAt cache-clearer query param.
 * Uses the full ISO timestamp so the browser re-fetches after every save.
 */
export function withCacheBuster(url: string | null | undefined, updatedAt?: string | null): string | null {
  if (!url) return null;
  if (!updatedAt) return url;
  // Media URLs already carry a query string (`?prefix=media`). Appending a
  // second `?` corrupts the prefix and the storage adapter rejects the request,
  // so merge the version into the existing parameters instead.
  const [path, query = ''] = url.split('?');
  const params = new URLSearchParams(query);
  params.set('v', updatedAt);
  return `${path}?${params.toString()}`;
}

/**
 * Returns the best src + dimensions for a given display context.
 *
 * aspect: 'wide'  → use `large` (1400w) or fall back to `medium`
 * aspect: 'card'  → use `medium` (900w) or fall back to `small`
 * aspect: 'thumb' → use `thumbnail` (300w)
 * aspect: 'og'    → use `og` (1200x630)
 */
export function resolveMediaForDisplay(
  media: PayloadMediaObject | null | undefined,
  aspect: 'wide' | 'card' | 'thumb' | 'og' = 'card',
): { src: string | null; width?: number; height?: number; alt: string } {
  if (!media) return { src: null, alt: '' };

  const sizeMap: Record<typeof aspect, PayloadImageSize[]> = {
    wide:  ['large', 'medium', 'small'],
    card:  ['medium', 'small', 'thumbnail'],
    thumb: ['thumbnail', 'small'],
    og:    ['og', 'large', 'medium'],
  };

  const candidates = sizeMap[aspect];
  let url: string | null = null;
  let width: number | undefined;
  let height: number | undefined;

  for (const size of candidates) {
    const sizeData = mediaSize(media, size);
    if (sizeData?.url) {
      url = resolveImageUrl(media, size);
      width = sizeData.width ?? undefined;
      height = sizeData.height ?? undefined;
      break;
    }
  }

  if (!url) {
    url = resolveImageUrl(media, candidates[0]);
    width = media.width ?? undefined;
    height = media.height ?? undefined;
  }

  return {
    src: withCacheBuster(url, media.updatedAt),
    width,
    height,
    alt: media.alt ?? '',
  };
}
