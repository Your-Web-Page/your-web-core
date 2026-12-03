/**
 * Auto-publish a group document when it first becomes published.
 *
 * The hook never runs for drafts, autosaves, seed data or a re-save of an
 * already-published document. Auto keys are permanent per document/channel,
 * so unpublishing and republishing cannot create a duplicate post.
 */
import type { Payload, PayloadRequest } from 'payload';
import type { SiteGroup } from '../../payload/site-runtime.js';
import { channelTemplate } from './channels.js';
import { composeSocialPost, loadSocialGlobal } from './compose.js';
import { autoIdempotencyKey } from './idempotency.js';
import { queueSocialPost } from './jobs.js';
import { getSocialSettings } from './settings.js';
import { getSocialSite } from './runtime.js';


let suppressionDepth = 0;

/** Suppress auto-publishing while seed or migration code writes content. */
export async function withSocialAutomationSuppressed<T>(work: () => Promise<T>): Promise<T> {
  suppressionDepth += 1;
  try {
    return await work();
  } finally {
    suppressionDepth = Math.max(0, suppressionDepth - 1);
  }
}

/** True while seed or a migration is writing. */
export function socialAutomationSuppressed(): boolean {
  return suppressionDepth > 0;
}

/** Run the auto-publish check for one document hook. */
export async function autoPublishDocument(args: {
  payload: Payload;
  group: SiteGroup;
  doc: Record<string, unknown>;
  previousDoc?: Record<string, unknown>;
  operation: 'create' | 'update';
  req: PayloadRequest;
  origin: string;
}): Promise<void> {
  const { payload, group, doc, previousDoc, operation, req, origin } = args;
  if (socialAutomationSuppressed()) return;
  if ((req.context as Record<string, unknown> | undefined)?.skipSocialAutoPublish) return;
  if ((req.context as Record<string, unknown> | undefined)?.seed) return;

  const hasDrafts = Boolean(
    payload.collections[group.collectionSlug]?.config.versions &&
      (payload.collections[group.collectionSlug]?.config.versions as any).drafts,
  );
  if (doc._status === 'draft') return;
  if (hasDrafts && doc._status !== 'published') return;

  const wasPublished = previousDoc?._status === 'published';
  if (operation === 'update' && (wasPublished || !hasDrafts)) return;
  if (operation === 'create' && wasPublished) return;

  const global = await loadSocialGlobal(payload, group);
  if (!global) return;
  const settings = await getSocialSettings(payload, getSocialSite());

  const enabled = group.social.filter((channel) => {
    const template = channelTemplate(global, channel);
    return settings.channels[channel] === true && template.autoPublish === true;
  });
  if (!enabled.length) return;

  for (const channel of enabled) {
    try {
      const template = channelTemplate(global, channel);
      const composed = await composeSocialPost({
        payload,
        group,
        document: doc,
        channel,
        template,
        origin,
        auto: true,
        idempotencyKey: autoIdempotencyKey({
          groupKey: group.key,
          documentId: String(doc.id ?? ''),
          channel,
        }),
      });
      if (composed.created && composed.errors.length === 0) {
        await queueSocialPost(payload, composed.post.id);
      }
    } catch (error) {
      payload.logger.error(
        `[social] auto-publish failed for ${group.key}/${String(doc.id)} ${channel}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }
}

/** Build an afterChange hook for one group. */
export function socialAutoPublishHook(group: SiteGroup) {
  return async ({
    doc,
    previousDoc,
    operation,
    req,
  }: {
    doc: Record<string, unknown>;
    previousDoc?: Record<string, unknown>;
    operation: 'create' | 'update';
    req: PayloadRequest;
  }): Promise<void> => {
    const origin =
      process.env.NEXT_PUBLIC_SERVER_URL?.trim().replace(/\/+$/, '') ||
      'http://localhost:3001';
    try {
      await autoPublishDocument({
        payload: req.payload,
        group,
        doc,
        previousDoc,
        operation,
        req,
        origin,
      });
    } catch (error) {
      req.payload.logger.error(
        `[social] auto-publish hook failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  };
}
