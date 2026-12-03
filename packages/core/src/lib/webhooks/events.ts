/** Event mapping and payload construction for content webhooks. */
import type { WebhookEvent } from './constants.js';

/** A content document as Payload passes it to a hook. */
export type WebhookDocument = Record<string, any>;

/** The event for a create or update, or null when nothing should be sent. */
export function webhookEventForChange(args: {
  operation: 'create' | 'update';
  doc: WebhookDocument;
  previousDoc?: WebhookDocument | null;
}): WebhookEvent | null {
  const { operation, doc, previousDoc } = args;
  if (operation === 'create') return 'entry.created';

  // Autosaves and ordinary draft edits are editorial work in progress, not a
  // publishable change. A draft becoming published is handled below.
  if (doc?._status === 'draft' && previousDoc?._status === 'draft') return null;
  if (doc?._status === 'published' && previousDoc?._status !== 'published') {
    return 'entry.published';
  }
  if (doc?.publishedAt && !previousDoc?.publishedAt) return 'entry.published';
  return 'entry.updated';
}

/** The event for a deletion. */
export function webhookEventForDelete(): WebhookEvent {
  return 'entry.deleted';
}

/** Whether one webhook subscribed to an event. */
export function webhookSubscribes(webhook: WebhookDocument, event: WebhookEvent): boolean {
  return (
    webhook?.enabled !== false &&
    Array.isArray(webhook?.events) &&
    webhook.events.includes(event)
  );
}

/** The JSON envelope every delivery posts. */
export interface WebhookPayload {
  id: string;
  event: WebhookEvent;
  createdAt: string;
  collection?: string;
  global?: string;
  documentId?: string;
  data: WebhookDocument;
}

/** Build the stable public envelope for one event. */
export function buildWebhookPayload(args: {
  id: string;
  event: WebhookEvent;
  collection?: string;
  global?: string;
  documentId?: string;
  data: WebhookDocument;
  createdAt?: string;
}): WebhookPayload {
  return {
    id: args.id,
    event: args.event,
    createdAt: args.createdAt ?? new Date().toISOString(),
    ...(args.collection ? { collection: args.collection } : {}),
    ...(args.global ? { global: args.global } : {}),
    ...(args.documentId ? { documentId: args.documentId } : {}),
    data: args.data,
  };
}