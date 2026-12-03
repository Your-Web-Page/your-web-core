/** Outbound content webhook destinations. */
import type { CollectionConfig } from 'payload';
import { adminOnly } from '../access.js';
import {
  WEBHOOK_EVENTS,
  WEBHOOKS_COLLECTION,
} from '../../lib/webhooks/constants.js';
import { webhookUrlError } from '../../lib/webhooks/url.js';

export const Webhooks: CollectionConfig = {
  slug: WEBHOOKS_COLLECTION,
  labels: { singular: 'Webhook', plural: 'Webhooks' },
  admin: {
    group: 'Integrations',
    hidden: true,
    useAsTitle: 'name',
    defaultColumns: ['name', 'url', 'enabled', 'lastStatus', 'lastDeliveredAt'],
    description:
      'Send signed content events to an HTTPS endpoint such as an automation tool or another app. Set WEBHOOK_SECRET in the server environment; without it, saves continue but no deliveries are created.',
  },
  access: adminOnly,
  lockDocuments: false,
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'url',
      type: 'text',
      required: true,
      validate: (value: unknown) => webhookUrlError(value) ?? true,
      admin: { description: 'Public HTTPS endpoint only. Redirects are not followed.' },
    },
    { name: 'enabled', type: 'checkbox', defaultValue: true },
    {
      name: 'events',
      type: 'select',
      hasMany: true,
      required: true,
      options: WEBHOOK_EVENTS.map((event) => ({ ...event })),
      admin: { description: 'At least one event. Draft-only edits are not sent.' },
    },
    { name: 'description', type: 'textarea' },
    {
      name: 'lastStatus',
      type: 'select',
      defaultValue: 'never',
      options: [
        { label: 'Never delivered', value: 'never' },
        { label: 'Last delivery succeeded', value: 'success' },
        { label: 'Last delivery failed', value: 'failed' },
      ],
      admin: { readOnly: true },
    },
    { name: 'lastDeliveredAt', type: 'date', admin: { readOnly: true } },
    { name: 'lastError', type: 'textarea', admin: { readOnly: true } },
  ],
};