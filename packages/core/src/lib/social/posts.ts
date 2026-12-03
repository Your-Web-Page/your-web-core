/** Storage helpers for the Social posts log. */
import type { Payload } from 'payload';
import type { SiteGroup } from '../../payload/site-runtime.js';
import { SOCIAL_POSTS_COLLECTION } from './constants.js';
import type {
  SocialChannelKey,
  SocialImage,
  SocialPostStatus,
  SocialRenderedContent,
} from './types.js';

/** The stored shape the routes and jobs need. */
export interface SocialPostRecord {
  id: string | number;
  title?: string | null;
  idempotencyKey: string;
  groupKey: string;
  groupLabel?: string | null;
  documentCollection: string;
  documentId: string;
  documentTitle?: string | null;
  channel: SocialChannelKey;
  provider: string;
  status: SocialPostStatus;
  rendered: SocialRenderedContent;
  images?: SocialImage[] | null;
  imageSource?: string | null;
  warnings?: string[] | null;
  error?: string | null;
  attempts?: number | null;
  scheduledAt?: string | null;
  publishedAt?: string | null;
  remoteId?: string | null;
  remoteUrl?: string | null;
  providerResponse?: Record<string, unknown> | null;
  auto?: boolean | null;
  createdBy?: string | number | null;
  jobId?: string | null;
  lockedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Field names that usually hold a public title. */
const TITLE_KEYS = ['title', 'question', 'name', 'label', 'heading', 'authorName'];

/**
 * Readable title for a group document, without assuming a field name.
 *
 * Site collections commonly keep the title inside a named tab (`content`), so
 * checking only the root would label every post "Untitled". Look a couple of
 * levels into plain objects, but never into SEO metadata or upload sizes.
 */
export function documentTitle(
  document: Record<string, unknown>,
  fallback = 'Untitled',
): string {
  const visit = (value: unknown, depth: number): string => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 2) return '';
    const record = value as Record<string, unknown>;
    for (const key of TITLE_KEYS) {
      const entry = record[key];
      if (typeof entry === 'string' && entry.trim()) return entry.trim().slice(0, 160);
    }
    // Named content tabs are the usual home of the real title. Visit them
    // before relationships and other nested objects whose `name`/`title` may
    // belong to a taxonomy or author rather than the document.
    const preferred = ['content', 'details', 'main', 'body', 'hero'];
    const keys = [
      ...preferred.filter((key) => key in record),
      ...Object.keys(record).filter(
        (key) =>
          !preferred.includes(key) &&
          !['id', 'meta', 'sizes', 'createdAt', 'updatedAt'].includes(key),
      ),
    ];
    for (const key of keys) {
      const found = visit(record[key], depth + 1);
      if (found) return found;
    }
    return '';
  };
  return visit(document, 0) || fallback;
}

/** True when a group collection uses drafts and this document is still one. */
export function documentIsDraft(
  payload: Payload,
  group: SiteGroup,
  document: Record<string, unknown>,
): boolean {
  const collection = payload.collections[group.collectionSlug]?.config;
  const hasDrafts = Boolean(collection?.versions && (collection.versions as any).drafts);
  return hasDrafts && document._status === 'draft';
}

/** Find one post by id. */
export async function findSocialPost(
  payload: Payload,
  id: string | number,
): Promise<SocialPostRecord | null> {
  try {
    return (await payload.findByID({
      collection: SOCIAL_POSTS_COLLECTION as any,
      id,
      depth: 0,
      overrideAccess: true,
    })) as SocialPostRecord;
  } catch {
    return null;
  }
}

/** Find a post by its deterministic key. */
export async function findPostByKey(
  payload: Payload,
  idempotencyKey: string,
): Promise<SocialPostRecord | null> {
  const result = await payload.find({
    collection: SOCIAL_POSTS_COLLECTION as any,
    where: { idempotencyKey: { equals: idempotencyKey } },
    limit: 1,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  return (result.docs[0] as SocialPostRecord | undefined) ?? null;
}

/** Create one post, returning an existing row for the same key. */
export async function createSocialPostRecord(
  payload: Payload,
  data: Omit<SocialPostRecord, 'id'>,
): Promise<{ post: SocialPostRecord; created: boolean }> {
  const existing = await findPostByKey(payload, data.idempotencyKey);
  if (existing) return { post: existing, created: false };

  try {
    const created = (await payload.create({
      collection: SOCIAL_POSTS_COLLECTION as any,
      data,
      depth: 0,
      overrideAccess: true,
    })) as SocialPostRecord;
    return { post: created, created: true };
  } catch (error) {
    // The unique key can lose a race between the browser and the auto hook.
    // Returning the winner keeps the operation idempotent.
    const raced = await findPostByKey(payload, data.idempotencyKey);
    if (raced) return { post: raced, created: false };
    throw error;
  }
}

/** Update a post without exposing tokens or unrelated fields. */
export async function updateSocialPost(
  payload: Payload,
  id: string | number,
  data: Partial<SocialPostRecord>,
): Promise<SocialPostRecord> {
  return (await payload.update({
    collection: SOCIAL_POSTS_COLLECTION as any,
    id,
    data,
    depth: 0,
    overrideAccess: true,
  })) as SocialPostRecord;
}

/** List recent posts for the admin/log endpoint. */
export async function listSocialPosts(
  payload: Payload,
  args: {
    groupKey?: string;
    documentId?: string;
    status?: string;
    channel?: string;
    limit?: number;
  } = {},
): Promise<SocialPostRecord[]> {
  const where: Record<string, unknown>[] = [];
  if (args.groupKey) where.push({ groupKey: { equals: args.groupKey } });
  if (args.documentId) where.push({ documentId: { equals: args.documentId } });
  if (args.status) where.push({ status: { equals: args.status } });
  if (args.channel) where.push({ channel: { equals: args.channel } });

  const result = await payload.find({
    collection: SOCIAL_POSTS_COLLECTION as any,
    ...(where.length ? { where: { and: where as any } } : {}),
    limit: Math.min(Math.max(args.limit ?? 50, 1), 100),
    sort: '-createdAt',
    depth: 0,
    overrideAccess: true,
  });
  return result.docs as SocialPostRecord[];
}

