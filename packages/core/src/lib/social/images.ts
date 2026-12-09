/**
 * Image selection for social posts.
 *
 * A channel makes one simple choice: automatic (the item's first image, then
 * its SEO image, the section page image and the site SEO image), one media
 * library image, or no image. Templates saved by older releases still carry a
 * primary source and fallback list; those keep resolving through the legacy
 * reader so no saved template loses its picture.
 */
import type { Payload } from 'payload';
import type { SiteGroup } from '../../payload/site-runtime.js';
import {
  SOCIAL_CHANNEL_BY_KEY,
  type SocialChannelKey,
  type SocialImage,
  type SocialImageSetting,
  type SocialImageSource,
} from './types.js';
import { signedMediaFileQuery, signedMediaQuery } from './crypto.js';
import { absoluteSocialUrl, tokensFromFields, valuesAtPath } from './tokens.js';

/** The result of choosing an image for one channel. */
export interface ResolvedImages {
  images: SocialImage[];
  source?: string;
  warnings: string[];
}

type UploadLike = {
  id?: string | number;
  url?: string;
  alt?: string;
  width?: number;
  height?: number;
  mimeType?: string;
  filename?: string;
};

/** The canonical public origin for generated media links. */
export function socialOrigin(requestOrigin?: string): string {
  return (
    process.env.NEXT_PUBLIC_SERVER_URL?.trim().replace(/\/+$/, '') ||
    requestOrigin?.replace(/\/+$/, '') ||
    ''
  );
}

/** A signed JPEG rendition URL for one media document. */
export function socialMediaRenditionUrl(args: {
  id: string | number;
  width: number;
  height: number;
  fit: 'cover' | 'inside';
  origin: string;
}): string {
  const query = signedMediaQuery({
    id: String(args.id),
    width: args.width,
    height: args.height,
    fit: args.fit,
  });
  return `${args.origin.replace(/\/+$/, '')}/api/core/social/media${query}`;
}

/** The file extension of an upload, used in a signed video link. */
function uploadExtension(upload: UploadLike): string {
  const fromFilename = upload.filename?.split('.').pop();
  const fromUrl = upload.url?.split('?')[0]?.split('.').pop();
  return (fromFilename || fromUrl || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
}

/** A signed link to one original video file. */
export function socialMediaFileUrl(args: {
  id: string | number;
  extension: string;
  origin: string;
}): string {
  const query = signedMediaFileQuery({ id: String(args.id), extension: args.extension });
  return `${args.origin.replace(/\/+$/, '')}/api/core/social/media-file${query}`;
}

/** Public HTTPS is what the live providers require. */
export function isPublicImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return false;
    const host = url.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Turn one upload into a provider image. */
function imageFromUpload(
  upload: UploadLike,
  args: {
    channel: SocialChannelKey;
    origin: string;
    source: string;
    sourcePath?: string;
    altOverride?: string;
  },
): SocialImage | null {
  const isVideo = Boolean(upload.mimeType?.startsWith('video/'));
  if (upload.mimeType && !upload.mimeType.startsWith('image/') && !isVideo) return null;
  const direct = absoluteSocialUrl(upload, args.origin);
  if (!direct) return null;

  // A video keeps its original file. The JPEG rendition route only handles
  // images, so the provider gets a signed link to the video itself.
  if (isVideo) {
    const videoUrl =
      upload.id !== undefined && upload.id !== null
        ? socialMediaFileUrl({
            id: upload.id,
            extension: uploadExtension(upload),
            origin: args.origin,
          })
        : undefined;
    return {
      url: videoUrl ?? direct,
      ...(videoUrl ? { videoUrl } : {}),
      kind: 'video',
      alt: args.altOverride?.trim() || upload.alt?.trim() || '',
      width: upload.width,
      height: upload.height,
      mimeType: upload.mimeType,
      source: args.source,
      ...(args.sourcePath ? { sourcePath: args.sourcePath } : {}),
    };
  }

  const definition = SOCIAL_CHANNEL_BY_KEY[args.channel];
  const dimensions = definition.image;
  const id = upload.id;
  const providerUrl =
    id !== undefined && id !== null
      ? socialMediaRenditionUrl({
          id,
          width: dimensions.width,
          height: dimensions.height,
          fit: dimensions.fit,
          origin: args.origin,
        })
      : upload.mimeType === 'image/jpeg'
        ? direct
        : undefined;

  return {
    url: direct,
    ...(providerUrl ? { providerUrl } : {}),
    alt: args.altOverride?.trim() || upload.alt?.trim() || '',
    width: upload.width,
    height: upload.height,
    mimeType: upload.mimeType,
    source: args.source,
    ...(args.sourcePath ? { sourcePath: args.sourcePath } : {}),
  };
}

/** Flatten an upload value (object, array, or id) into upload-like objects. */
function uploadValues(value: unknown): UploadLike[] {
  const values = Array.isArray(value) ? value.flat(Infinity) : [value];
  return values.filter(
    (entry): entry is UploadLike =>
      Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry),
  );
}

/** Read uploads at a path, resolving bare relationship ids when needed. */
async function uploadsAtPath(
  payload: Payload,
  document: Record<string, unknown>,
  path: string,
  limit = Number.POSITIVE_INFINITY,
): Promise<UploadLike[]> {
  const uploads: UploadLike[] = [];
  for (const value of valuesAtPath(document, path)) {
    const direct = uploadValues(value)[0];
    if (direct) {
      uploads.push(direct);
    } else {
      const fetched = await mediaById(payload, value);
      if (fetched) uploads.push(fetched);
    }
    if (uploads.length >= limit) break;
  }
  return uploads;
}

/** Read one image field from a document, honouring a legacy first/position/all. */
async function imagesFromDocumentField(
  payload: Payload,
  document: Record<string, unknown>,
  source: SocialImageSource,
  channel: SocialChannelKey,
  origin: string,
): Promise<SocialImage[]> {
  if (!source.field) return [];
  const uploads = await uploadsAtPath(payload, document, source.field);
  if (!uploads.length) return [];

  const mode = source.mode ?? 'first';
  const selected =
    mode === 'all'
      ? uploads
      : mode === 'position'
        ? uploads.slice(Math.max(0, (source.position ?? 1) - 1), Math.max(1, source.position ?? 1))
        : uploads.slice(0, 1);

  const multiple = source.field.includes('[]');
  return selected
    .map((upload) =>
      imageFromUpload(upload, {
        channel,
        origin,
        source: source.field || 'Item image',
        sourcePath: source.field,
        altOverride: source.altOverride,
      }),
    )
    .filter((image): image is SocialImage => Boolean(image))
    .slice(0, multiple ? SOCIAL_CHANNEL_BY_KEY[channel].maxImages : 1);
}

/** Fetch a media document by id when a source points at the library. */
async function mediaById(payload: Payload, value: unknown): Promise<UploadLike | null> {
  if (value && typeof value === 'object') {
    const record = value as UploadLike;
    if (record.url) return record;
    if (record.id !== undefined) value = record.id;
  }
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  try {
    const doc = await payload.findByID({
      collection: 'media',
      id: value,
      depth: 1,
      overrideAccess: true,
    });
    return doc as UploadLike;
  } catch {
    return null;
  }
}

/** Resolve one legacy source; an empty array means the chain moves on. */
async function resolveLegacySource(args: {
  payload: Payload;
  group: SiteGroup;
  document: Record<string, unknown>;
  source: SocialImageSource | undefined;
  channel: SocialChannelKey;
  origin: string;
}): Promise<SocialImage[]> {
  const { source, payload, group, document, channel, origin } = args;
  if (!source) return [];

  if (source.type === 'document') {
    return imagesFromDocumentField(payload, document, source, channel, origin);
  }

  if (source.type === 'media') {
    const upload = await mediaById(payload, source.media);
    if (!upload) return [];
    const image = imageFromUpload(upload, {
      channel,
      origin,
      source: 'Media library',
      altOverride: source.altOverride,
    });
    return image ? [image] : [];
  }

  if (source.type === 'documentSeo') {
    const uploads = await uploadsAtPath(payload, document, 'meta.image', 1);
    return uploads
      .slice(0, 1)
      .map((upload) =>
        imageFromUpload(upload, {
          channel,
          origin,
          source: 'SEO image',
          sourcePath: 'meta.image',
          altOverride: source.altOverride,
        }),
      )
      .filter((image): image is SocialImage => Boolean(image));
  }

  if (source.type === 'pageSeo') {
    if (!group.pageSlug) return [];
    const page = await payload
      .findGlobal({ slug: group.pageSlug as never, depth: 1, overrideAccess: true })
      .catch(() => null);
    const uploads = await uploadsAtPath(
      payload,
      (page ?? {}) as Record<string, unknown>,
      'meta.image',
      1,
    );
    return uploads
      .slice(0, 1)
      .map((upload) =>
        imageFromUpload(upload, {
          channel,
          origin,
          source: `${group.label} page SEO image`,
          sourcePath: 'meta.image',
          altOverride: source.altOverride,
        }),
      )
      .filter((image): image is SocialImage => Boolean(image));
  }

  if (source.type === 'settingsSeo') {
    const settings = await payload
      .findGlobal({ slug: 'settings', depth: 1, overrideAccess: true })
      .catch(() => null);
    const uploads = await uploadsAtPath(
      payload,
      (settings ?? {}) as Record<string, unknown>,
      'meta.image',
      1,
    );
    return uploads
      .slice(0, 1)
      .map((upload) =>
        imageFromUpload(upload, {
          channel,
          origin,
          source: 'Site SEO image',
          sourcePath: 'meta.image',
          altOverride: source.altOverride,
        }),
      )
      .filter((image): image is SocialImage => Boolean(image));
  }

  return [];
}

/**
 * The automatic image: the item's first image in schema order, then its SEO
 * image, then the section landing page image, then the site SEO image.
 */
async function automaticImage(args: {
  payload: Payload;
  group: SiteGroup;
  document: Record<string, unknown>;
  channel: SocialChannelKey;
  origin: string;
  alt?: string;
}): Promise<SocialImage | null> {
  const { payload, group, document, channel, origin, alt } = args;
  const collection = payload.collections[group.collectionSlug]?.config;
  const fields = (collection?.fields ?? group.collection?.fields ?? []) as unknown[];
  const imageFields = tokensFromFields(fields).imageFields;

  for (const field of imageFields) {
    // The SEO image is the automatic fallback below, not a regular item image.
    if (field.path === 'meta.image') continue;
    for (const value of valuesAtPath(document, field.path)) {
      // A gallery can contain a PDF before a usable photo; skip those and stop
      // at the first real picture. A video is published as video.
      const upload = uploadValues(value)[0] ?? (await mediaById(payload, value));
      if (!upload) continue;
      const image = imageFromUpload(upload, {
        channel,
        origin,
        source: field.label || 'Item image',
        sourcePath: field.path,
        altOverride: alt,
      });
      if (image) return image;
    }
  }

  for (const source of [
    { type: 'documentSeo' as const, altOverride: alt },
    { type: 'pageSeo' as const, altOverride: alt },
    { type: 'settingsSeo' as const, altOverride: alt },
  ]) {
    const images = await resolveLegacySource({ ...args, source });
    if (images[0]) return images[0];
  }
  return null;
}

/** Choose the image for one channel. */
export async function resolveImages(args: {
  payload: Payload;
  group: SiteGroup;
  document: Record<string, unknown>;
  setting: SocialImageSetting | undefined;
  channel: SocialChannelKey;
  origin: string;
}): Promise<ResolvedImages> {
  const { setting, channel } = args;
  if (!setting) return { images: [], warnings: [] };

  if (setting.source === 'none') return { images: [], warnings: [] };

  if (setting.source === 'media') {
    const upload = await mediaById(args.payload, setting.media);
    if (!upload) {
      return {
        images: [],
        warnings: ['Choose a media library image for this channel.'],
      };
    }
    const image = imageFromUpload(upload, {
      channel,
      origin: args.origin,
      source: 'Media library',
      altOverride: setting.alt,
    });
    return image
      ? { images: [image], source: image.source, warnings: [] }
      : { images: [], warnings: ['That media item has no usable image or video URL.'] };
  }

  if (setting.source === 'auto') {
    const image = await automaticImage({ ...args, alt: setting.alt });
    return image
      ? { images: [image], source: image.source, warnings: [] }
      : {
          images: [],
          warnings: ['No image was found on this item or in its SEO images.'],
        };
  }

  // Legacy: the primary source and ordered fallbacks saved before 0.30.
  const fallbacks = Array.isArray(setting.fallbacks) ? setting.fallbacks : [];
  const chain = [setting.primary, ...fallbacks].filter(
    (source): source is SocialImageSource =>
      Boolean(source) && typeof source === 'object',
  );
  // A partially saved or brand-new setting has no source yet. Automatic is
  // the documented default, so an empty setting still produces an image.
  if (!chain.length) {
    const image = await automaticImage({ ...args, alt: setting.alt });
    return image
      ? { images: [image], source: image.source, warnings: [] }
      : {
          images: [],
          warnings: ['No image was found on this item or in its SEO images.'],
        };
  }

  for (const source of chain) {
    const images = await resolveLegacySource({ ...args, source });
    if (images.length) {
      return {
        images: images.slice(0, SOCIAL_CHANNEL_BY_KEY[channel].maxImages),
        source: images[0]?.source,
        warnings: [],
      };
    }
  }

  return {
    images: [],
    warnings: [
      `No usable image was found in the ${chain.length} saved image source${chain.length === 1 ? '' : 's'}.`,
    ],
  };
}
