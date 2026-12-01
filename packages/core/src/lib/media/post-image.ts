/** Module for post image (lib/media/post-image.ts). */
import type { Post, Setting } from '../../payload-types.js';

/** SocialImage type. */
export type SocialImage = {
  alt?: string | null;
  filesize?: number | null;
  height?: number | null;
  id?: number | string | null;
  mimeType?: string | null;
  url: string;
  width?: number | null;
};

/** The Post email uses the same image rules as other entries. */
export type PostImage = SocialImage;

/**
 * absoluteUrl.
 * @param raw - The raw parameter.
 * @param base - The base parameter.
 */
function absoluteUrl(raw: string, base: string): string {
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${base.replace(/\/+$/, '')}/${raw.replace(/^\/+/, '')}`;
}

/** mediaImage. */
function mediaImage(value: unknown): SocialImage | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const media = value as Record<string, unknown>;
  const url = typeof media.url === 'string' ? media.url : '';
  if (!url) return null;

  return {
    alt: typeof media.alt === 'string' ? media.alt : null,
    filesize: typeof media.filesize === 'number' ? media.filesize : null,
    height: typeof media.height === 'number' ? media.height : null,
    ...(typeof media.id === 'string' || typeof media.id === 'number'
      ? { id: media.id }
      : {}),
    mimeType: typeof media.mimeType === 'string' ? media.mimeType : null,
    url,
    width: typeof media.width === 'number' ? media.width : null,
  };
}

/**
 * The image used for emails and social posts. A placement-specific image is
 * optional; otherwise use the entry image, its SEO image, the group default,
 * the Settings image, and finally the site-wide OG image.
 */
export function resolveEntryImage({
  accept,
  base,
  defaultImage,
  image,
  metaImage,
  selectedImage,
  settings,
}: {
  accept?: (image: SocialImage) => boolean;
  base: string;
  defaultImage?: unknown;
  image: unknown;
  metaImage: unknown;
  selectedImage?: unknown;
  settings: Setting;
}): SocialImage {
  const candidates = [
    mediaImage(selectedImage),
    mediaImage(image),
    mediaImage(metaImage),
    mediaImage(defaultImage),
    mediaImage(settings.meta?.image),
  ]
    .filter((candidate): candidate is SocialImage => Boolean(candidate?.url))
    .map((candidate) => ({ ...candidate, url: absoluteUrl(candidate.url, base) }));
  const selected = accept
    ? candidates.find((candidate) => accept(candidate))
    : candidates[0];

  if (selected) return selected;

  const fallback: SocialImage = {
    alt: null,
    filesize: null,
    height: 630,
    mimeType: 'image/jpeg',
    url: absoluteUrl('/og-default.jpg', base),
    width: 1200,
  };

  // A provider predicate is a hard constraint, not a preference. Returning
  // the OG default after every candidate was rejected would hand Instagram or
  // a story placement an image it just said it cannot accept.
  if (accept && !accept(fallback)) {
    throw new Error('No acceptable image is available for this placement.');
  }

  return fallback;
}

/** Post email and Post social posts use the same numbered fallback. */
export function resolvePostImage({
  accept,
  base,
  posts,
  settings,
}: {
  accept?: (image: SocialImage) => boolean;
  base: string;
  posts: Post;
  settings: Setting;
}): SocialImage {
  return resolveEntryImage({
    accept,
    base,
    image: posts.image,
    metaImage: posts.meta?.image,
    settings,
  });
}
