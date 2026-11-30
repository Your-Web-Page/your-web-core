/** Module for subscribers (payload/collections/Subscribers.ts). */
import { randomBytes } from 'node:crypto';
import type { CollectionConfig } from 'payload';
import { adminOnly } from '../access.js';

/** Subscribers. */
export const Subscribers: CollectionConfig = {
  slug: 'subscribers',
  labels: { singular: 'Subscriber', plural: 'Subscribers' },
  admin: {
    group: 'Forms & Audience',
    useAsTitle: 'email',
    defaultColumns: ['email', 'status', 'createdAt'],
  },
  access: adminOnly,
  fields: [
    { name: 'email', type: 'email', required: true, unique: true, index: true },
    { name: 'status', type: 'select', required: true, options: ['subscribed', 'unsubscribed'] },
    {
      name: 'unsubscribeToken', type: 'text', required: true, unique: true, index: true,
      defaultValue: () => randomBytes(32).toString('hex'),
      admin: { hidden: true },
      access: { read: () => false },
    },
  ],
};
