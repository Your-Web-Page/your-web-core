/** Delivery attempts for each outbound webhook event. */
import type { CollectionConfig } from 'payload';
import { isAuthenticated } from '../access.js';
import { WEBHOOK_EVENTS, WEBHOOK_DELIVERIES_COLLECTION, WEBHOOKS_COLLECTION } from '../../lib/webhooks/constants.js';

export const WebhookDeliveries: CollectionConfig = {
  slug: WEBHOOK_DELIVERIES_COLLECTION,
  labels: { singular: 'Webhook delivery', plural: 'Webhook deliveries' },
  admin: {
    group: 'Integrations',
    hidden: true,
    useAsTitle: 'event',
    defaultColumns: ['event', 'webhook', 'status', 'attempts', 'createdAt'],
    description: 'Read-only delivery history. Retries are attempted automatically.',
  },
  access: {
    read: isAuthenticated,
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  lockDocuments: false,
  fields: [
    { name: 'webhook', type: 'relationship', relationTo: WEBHOOKS_COLLECTION, required: true, index: true },
    { name: 'event', type: 'select', required: true, options: WEBHOOK_EVENTS.map((event) => ({ ...event })) },
    { name: 'collectionSlug', type: 'text' },
    { name: 'globalSlug', type: 'text' },
    { name: 'documentId', type: 'text' },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'queued',
      index: true,
      options: ['queued', 'delivering', 'delivered', 'failed'],
    },
    { name: 'attempts', type: 'number', defaultValue: 0 },
    { name: 'responseStatus', type: 'number' },
    { name: 'responseBody', type: 'textarea' },
    { name: 'error', type: 'textarea' },
    { name: 'payload', type: 'json', required: true },
  ],
};