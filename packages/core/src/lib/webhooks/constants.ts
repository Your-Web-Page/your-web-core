/** Shared names and headers for outbound content webhooks. */
export const WEBHOOKS_COLLECTION = 'webhooks';
export const WEBHOOK_DELIVERIES_COLLECTION = 'webhook-deliveries';
export const WEBHOOK_TASK = 'webhook-deliver';
export const WEBHOOK_MAX_ATTEMPTS = 3;

export const WEBHOOK_HEADER_SIGNATURE = 'X-YourWeb-Signature';
export const WEBHOOK_HEADER_EVENT = 'X-YourWeb-Event';
export const WEBHOOK_HEADER_DELIVERY = 'X-YourWeb-Delivery';

export const WEBHOOK_EVENTS = [
  { label: 'Entry created', value: 'entry.created' },
  { label: 'Entry updated', value: 'entry.updated' },
  { label: 'Entry published', value: 'entry.published' },
  { label: 'Entry deleted', value: 'entry.deleted' },
  { label: 'Global updated', value: 'global.updated' },
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]['value'];

/** Only these events can be selected on a webhook. */
export const WEBHOOK_EVENT_VALUES: ReadonlySet<string> = new Set(
  WEBHOOK_EVENTS.map((event) => event.value),
);