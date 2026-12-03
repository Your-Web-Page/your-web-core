/** Payload hooks that turn content changes into signed outbound deliveries. */
import { randomUUID } from 'node:crypto';
import type { CollectionConfig, GlobalConfig, Payload } from 'payload';
import {
  WEBHOOK_DELIVERIES_COLLECTION,
  WEBHOOK_TASK,
  WEBHOOKS_COLLECTION,
  type WebhookEvent,
} from './constants.js';
import {
  buildWebhookPayload,
  webhookEventForChange,
  webhookEventForDelete,
  webhookSubscribes,
  type WebhookDocument,
} from './events.js';
import { webhookSecret } from './signature.js';
import { isSafeWebhookUrl } from './url.js';

/** Avoid a warning on every write when the deployment has no secret. */
let warnedMissingSecret = false;

function logError(payload: Payload | null | undefined, message: string, error?: unknown): void {
  const detail = error instanceof Error ? error.message : error ? String(error) : '';
  payload?.logger?.error?.(`[webhooks] ${message}${detail ? `: ${detail}` : ''}`);
}

function logWarning(payload: Payload | null | undefined, message: string): void {
  payload?.logger?.warn?.(`[webhooks] ${message}`);
}

/** JSON-safe copy of a document for the customer-facing envelope. */
function safeDocument(doc: WebhookDocument): WebhookDocument {
  try {
    return JSON.parse(JSON.stringify(doc)) as WebhookDocument;
  } catch {
    return { id: doc?.id ?? null };
  }
}

/** Create a delivery row and queue its job without ever failing the save. */
async function dispatch(
  payload: Payload,
  event: WebhookEvent,
  args: {
    collection?: string;
    globalSlug?: string;
    documentId: string;
    data: WebhookDocument;
  },
): Promise<void> {
  const secret = webhookSecret();
  if (!secret) {
    if (!warnedMissingSecret) {
      warnedMissingSecret = true;
      logWarning(
        payload,
        'WEBHOOK_SECRET is not set. Content saves are continuing; no webhooks will be sent.',
      );
    }
    return;
  }

  let webhooks: WebhookDocument[];
  try {
    const result = await payload.find({
      collection: WEBHOOKS_COLLECTION as any,
      depth: 0,
      limit: 200,
      pagination: false,
      overrideAccess: true,
    });
    webhooks = (result?.docs ?? []) as WebhookDocument[];
  } catch (error) {
    logError(payload, 'could not read webhook destinations', error);
    return;
  }

  for (const webhook of webhooks) {
    if (!webhookSubscribes(webhook, event)) continue;
    if (!isSafeWebhookUrl(webhook.url)) {
      logError(payload, `skipped unsafe webhook destination ${String(webhook.name ?? webhook.id)}`);
      continue;
    }

    const envelope = buildWebhookPayload({
      id: randomUUID(),
      event,
      ...(args.collection ? { collection: args.collection } : {}),
      ...(args.globalSlug ? { global: args.globalSlug } : {}),
      documentId: args.documentId,
      data: safeDocument(args.data),
    });

    let delivery: { id?: string | number } | null = null;
    try {
      delivery = (await payload.create({
        collection: WEBHOOK_DELIVERIES_COLLECTION as any,
        data: {
          webhook: webhook.id,
          event,
          ...(args.collection ? { collectionSlug: args.collection } : {}),
          ...(args.globalSlug ? { globalSlug: args.globalSlug } : {}),
          documentId: args.documentId,
          status: 'queued',
          attempts: 0,
          payload: envelope,
        },
        overrideAccess: true,
      })) as { id?: string | number };
    } catch (error) {
      logError(payload, 'could not record a delivery', error);
      continue;
    }

    if (delivery?.id === undefined) {
      logError(payload, 'a delivery row was created without an id');
      continue;
    }

    try {
      await payload.jobs.queue({
        task: WEBHOOK_TASK,
        input: { deliveryId: String(delivery.id) },
        queue: 'default',
        overrideAccess: true,
      });
    } catch (error) {
      logError(payload, 'could not queue a delivery', error);
      if (delivery?.id !== undefined) {
        await payload
          .update({
            collection: WEBHOOK_DELIVERIES_COLLECTION as any,
            id: delivery.id,
            data: {
              status: 'failed',
              error: 'Could not queue the webhook delivery.',
            },
            overrideAccess: true,
          })
          .catch(() => undefined);
      }
    }
  }
}

/** Attach webhook hooks to content collections only. */
export function withWebhookHooks(
  collections: CollectionConfig[],
  contentSlugs: readonly string[],
): CollectionConfig[] {
  const slugs = new Set(contentSlugs);
  return collections.map((collection) => {
    if (!slugs.has(collection.slug)) return collection;
    const afterChange = collection.hooks?.afterChange ?? [];
    const afterDelete = collection.hooks?.afterDelete ?? [];
    return {
      ...collection,
      hooks: {
        ...(collection.hooks ?? {}),
        afterChange: [
          ...afterChange,
          async (args: any) => {
            try {
              const event = webhookEventForChange({
                operation: args.operation,
                doc: args.doc,
                previousDoc: args.previousDoc,
              });
              if (event) {
                await dispatch(args.req.payload, event, {
                  collection: collection.slug,
                  documentId: String(args.doc?.id ?? ''),
                  data: args.doc,
                });
              }
            } catch (error) {
              logError(args.req?.payload, 'change hook failed', error);
            }
            return args.doc;
          },
        ],
        afterDelete: [
          ...afterDelete,
          async (args: any) => {
            try {
              await dispatch(args.req.payload, webhookEventForDelete(), {
                collection: collection.slug,
                documentId: String(args.doc?.id ?? ''),
                data: args.doc,
              });
            } catch (error) {
              logError(args.req?.payload, 'delete hook failed', error);
            }
            return args.doc;
          },
        ],
      },
    };
  });
}

/** Attach the global.updated event to the supplied site globals. */
export function withWebhookGlobalHooks(
  globals: GlobalConfig[],
  globalSlugs: readonly string[],
): GlobalConfig[] {
  const slugs = new Set(globalSlugs);
  return globals.map((global) => {
    if (!slugs.has(global.slug)) return global;
    const afterChange = global.hooks?.afterChange ?? [];
    return {
      ...global,
      hooks: {
        ...(global.hooks ?? {}),
        afterChange: [
          ...afterChange,
          async (args: any) => {
            try {
              // Draft autosaves are editorial work, not a publish event.
              if (args.doc?._status !== 'draft') {
                await dispatch(args.req.payload, 'global.updated', {
                  globalSlug: global.slug,
                  documentId: global.slug,
                  data: args.doc,
                });
              }
            } catch (error) {
              logError(args.req?.payload, 'global hook failed', error);
            }
            return args.doc;
          },
        ],
      },
    };
  });
}

/** Kept for callers that need the same warning state in tests. */
export function resetWebhookWarnings(): void {
  warnedMissingSecret = false;
}