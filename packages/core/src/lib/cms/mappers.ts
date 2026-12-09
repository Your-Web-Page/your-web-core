/**
 * Mapper functions that transform raw Payload CMS documents into frontend domain types.
 */

import { lexicalToPlainText, lexicalValue } from '../lexical/text.js';
import { type MediaAsset, type PostEntry, type Project, type Service } from './types.js';

/** Extract an array of non-empty plain-text strings from Lexical text rows. */
function textRows(rows: unknown): string[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row) =>
      typeof row === 'object' && row !== null && 'text' in row
        ? lexicalToPlainText((row as { text: unknown }).text)
        : '',
    )
    .filter(Boolean);
}

/** tagRows. */
function tagRows(rows: unknown): string[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row) =>
      typeof row === 'object' && row !== null && 'tag' in row
        ? String((row as { tag: unknown }).tag)
        : '',
    )
    .filter(Boolean);
}

/** metaFields. */
function metaFields(
  value: unknown,
): { title?: string | null; description?: string | null; image?: MediaAsset | null } | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const meta = value as Record<string, unknown>;
  const image = mediaAsset(meta.image);
  return {
    title: typeof meta.title === 'string' ? meta.title : undefined,
    description: typeof meta.description === 'string' ? meta.description : undefined,
    ...(image ? { image } : {}),
  };
}

/** Generated sizes this site displays, in the order Payload declares them. */
const MEDIA_SIZES = ['thumbnail', 'square', 'small', 'medium', 'large', 'xlarge', 'og'] as const;

/** mediaAsset. */
function mediaAsset(value: unknown): MediaAsset | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const media = value as Record<string, unknown>;
  if (typeof media.url !== 'string' || !media.url) return null;
  // Payload 4 renamed generated sizes to `variants`; older documents still use
  // `sizes`. Without either, every image is served at its full upload size.
  const sizeRecords = isRecord(media.variants) ? media.variants : isRecord(media.sizes) ? media.sizes : null;
  const sizes: NonNullable<MediaAsset['sizes']> = {};

  if (sizeRecords) {
    for (const size of MEDIA_SIZES) {
      const variant = sizeRecords[size];
      if (typeof variant !== 'object' || variant === null || Array.isArray(variant)) continue;
      const fields = variant as Record<string, unknown>;
      if (typeof fields.url !== 'string' || !fields.url) continue;
      sizes[size] = {
        url: fields.url,
        ...(typeof fields.width === 'number' ? { width: fields.width } : {}),
        ...(typeof fields.height === 'number' ? { height: fields.height } : {}),
      };
    }
  }

  const number = (value: unknown) => (typeof value === 'number' ? value : null);

  return {
    url: media.url,
    alt: typeof media.alt === 'string' ? media.alt : '',
    ...(typeof media.mimeType === 'string' ? { mimeType: media.mimeType } : {}),
    width: number(media.width),
    height: number(media.height),
    focalX: number(media.focalX),
    focalY: number(media.focalY),
    ...(typeof media.updatedAt === 'string' ? { updatedAt: media.updatedAt } : {}),
    ...(Object.keys(sizes).length ? { sizes } : {}),
  };
}

/** Narrow a value to a plain object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Map a Payload `services` document into the frontend `Service` shape. */
export function toService(value: unknown): Service {
  const doc = value as Record<string, unknown>;
  return {
    id: String(doc.id),
    slug: String(doc.slug),
    title: String(doc.title),
    image: mediaAsset(doc.image),
    short: lexicalToPlainText(doc.short),
    intro: lexicalToPlainText(doc.intro),
    introContent: lexicalValue(doc.intro),
    overview: textRows(doc.overview),
    included: textRows(doc.included),
    forWho: textRows(doc.forWho),
    steps: Array.isArray(doc.steps)
      ? doc.steps.map((row) => {
          const step = row as { title?: unknown; description?: unknown };
          return {
            title: lexicalToPlainText(step.title),
            description: lexicalToPlainText(step.description),
          };
        })
      : [],
    content: doc.content ?? null,
    meta: metaFields(doc.meta),
    updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : undefined,
  };
}

/** Map a Payload `projects` document into the frontend `Project` shape. */
export function toProject(value: unknown): Project {
  const doc = value as Record<string, unknown>;
  return {
    id: String(doc.id),
    slug: String(doc.slug),
    title: String(doc.title),
    type: categoryTitle(doc.type),
    tags: tagRows(doc.tags),
    image: mediaAsset(doc.image),
    video: mediaAsset(doc.video),
    role: lexicalToPlainText(doc.role),
    summary: lexicalToPlainText(doc.summary),
    summaryContent: lexicalValue(doc.summary),
    challenge: lexicalToPlainText(doc.challenge),
    challengeContent: lexicalValue(doc.challenge),
    approach: lexicalToPlainText(doc.approach),
    approachContent: lexicalValue(doc.approach),
    outcomes: textRows(doc.outcomes),
    meta: metaFields(doc.meta),
    updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : undefined,
  };
}

/**
 * Category is a relationship: read its populated label. Taxonomies use
 * `title` or, where they have no slug, `name`.
 */
export function categoryTitle(value: unknown): string {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const record = value as { title?: unknown; name?: unknown };
    if (typeof record.title === 'string') return record.title;
    if (typeof record.name === 'string') return record.name;
  }
  return '';
}

/** Map a Payload `posts` document into the frontend `PostEntry` shape. */
export function toPost(value: unknown): PostEntry {
  const doc = value as Record<string, unknown>;
  const author =
    typeof doc.author === 'object' && doc.author !== null && !Array.isArray(doc.author)
      ? (doc.author as Record<string, unknown>)
      : undefined;
  const authorName = typeof author?.name === 'string' ? author.name.trim() : '';

  return {
    id: String(doc.id),
    slug: String(doc.slug),
    title: String(doc.title),
    ...(authorName ? { author: { name: authorName } } : {}),
    image: mediaAsset(doc.image),
    excerpt: lexicalToPlainText(doc.excerpt),
    category: categoryTitle(doc.category),
    tags: tagRows(doc.tags),
    publishDate: String(doc.publishDate),
    isoDate: String(doc.isoDate),
    readTime: Number(doc.readTime),
    content: doc.content,
    meta: metaFields(doc.meta),
    updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : undefined,
  };
}
