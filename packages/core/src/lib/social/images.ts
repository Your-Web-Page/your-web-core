/**
 * Image selection for social posts.
 *
 * A channel stores a primary source and an ordered fallback list. The first
 * source that yields a usable image wins. Image fields are discovered from the
 * collection schema, so a new upload field needs no code change.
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
import { signedMediaQuery } from './crypto.js';
import { absoluteSocialUrl, valuesAtPath } from './tokens.js';

/** The result of walking an image source chain. */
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
  const direct = absoluteSocialUrl(upload, args.origin);
  if (!direct) return null;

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

/** Read one image field from a document, honouring first/position/all. */
function imagesFromDocumentField(
  document: Record<string, unknown>,
  source: SocialImageSource,
  channel: SocialChannelKey,
  origin: string,
): SocialImage[] {
  if (!source.field) return [];
  const uploads = uploadValues(valuesAtPath(document, source.field));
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
        source: source.field || 'Document image',
        sourcePath: source.field,
        altOverride: source.altOverride,
      }),
    )
    .filter((image): image is SocialImage => Boolean(image))
    .slice(0, multiple ? SOCIAL_CHANNEL_BY_KEY[channel].maxImages : 1);
}

/** Fetch a media document by id when a source points at the library. */
async function mediaById(
  payload: Payload,
  value: unknown,
): Promise<UploadLike | null> {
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

/** Resolve one source; an empty array means the chain moves to the fallback. */
async function resolveSource(args: {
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
    return imagesFromDocumentField(document, source, channel, origin);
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
    const uploads = uploadValues(valuesAtPath(document, 'meta.image'));
    return uploads
      .slice(0, 1)
      .map((upload) =>
        imageFromUpload(upload, {
          channel,
          origin,
          source: 'Document SEO image',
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
    const uploads = uploadValues(valuesAtPath(page as Record<string, unknown>, 'meta.image'));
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
    const uploads = uploadValues(valuesAtPath(settings as Record<string, unknown>, 'meta.image'));
    return uploads
      .slice(0, 1)
      .map((upload) =>
        imageFromUpload(upload, {
          channel,
          origin,
          source: 'Settings SEO image',
          sourcePath: 'meta.image',
          altOverride: source.altOverride,
        }),
      )
      .filter((image): image is SocialImage => Boolean(image));
  }

  return [];
}

/** Walk the primary source and fallbacks in order. */
export async function resolveImages(args: {
  payload: Payload;
  group: SiteGroup;
  document: Record<string, unknown>;
  setting: SocialImageSetting | undefined;
  channel: SocialChannelKey;
  origin: string;
}): Promise<ResolvedImages> {
  const { setting, channel } = args;
  const warnings: string[] = [];
  if (!setting) return { images: [], warnings };

  // An older form state or a partially saved group can hold a non-array
  // fallback value. Treat it as empty rather than failing the preview.
  const fallbacks = Array.isArray(setting.fallbacks) ? setting.fallbacks : [];
  const chain = [setting.primary, ...fallbacks].filter(
    (source): source is SocialImageSource =>
      Boolean(source) && typeof source === 'object',
  );
  if (!chain.length) return { images: [], warnings };

  for (const source of chain) {
    const images = await resolveSource({ ...args, source });
    if (images.length) {
      return {
        images: images.slice(0, SOCIAL_CHANNEL_BY_KEY[channel].maxImages),
        source: images[0]?.source,
        warnings,
      };
    }
  }

  warnings.push(
    `No usable image was found in the ${chain.length} configured source${chain.length === 1 ? '' : 's'}.`,
  );
  return { images: [], warnings };
}
