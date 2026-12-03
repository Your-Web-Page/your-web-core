/**
 * Newsletter subscribers.
 *
 * The public only reaches this collection through the signed double opt-in
 * routes; the Payload API itself stays admin-only so an address or its consent
 * state is never exposed by a collection read.
 */
import type { CollectionConfig } from 'payload';
import { adminOnly } from '../access.js';
import { isNewsletterEmail, normalizeEmail } from '../../lib/newsletter/tokens.js';

/** Collection slug used by the newsletter routes and site form. */
export const NEWSLETTER_SUBSCRIBERS_SLUG = 'newsletter-subscribers' as const;

/** Newsletter subscriber records. */
export const NewsletterSubscribers: CollectionConfig = {
  slug: NEWSLETTER_SUBSCRIBERS_SLUG,
  labels: { singular: 'Newsletter subscriber', plural: 'Newsletter subscribers' },
  admin: {
    group: 'Forms & Audience',
    hidden: true,
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'status', 'source', 'confirmedAt', 'createdAt'],
    description:
      'Double opt-in email subscribers. Confirmation and unsubscribe links are signed and expire independently of the social publishing keys. Signed-in admins can download confirmed addresses from /api/core/newsletter/export.',
  },
  access: adminOnly,
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (!data || typeof data !== 'object') return data;
        if (typeof data.email !== 'string') return data;
        return { ...data, email: normalizeEmail(data.email) };
      },
    ],
    beforeChange: [
      ({ data, originalDoc }) => {
        const next = { ...data };
        const previousStatus = originalDoc?.status;
        if (next.status === 'subscribed' && previousStatus !== 'subscribed' && !next.confirmedAt) {
          next.confirmedAt = new Date().toISOString();
        }
        if (
          next.status === 'unsubscribed' &&
          previousStatus !== 'unsubscribed' &&
          !next.unsubscribedAt
        ) {
          next.unsubscribedAt = new Date().toISOString();
        }
        return next;
      },
    ],
  },
  fields: [
    {
      name: 'email',
      type: 'email',
      label: 'Email address',
      required: true,
      unique: true,
      index: true,
      validate: (value: unknown) =>
        isNewsletterEmail(value) ? true : 'Enter a valid email address.',
    },
    {
      name: 'name',
      type: 'text',
      label: 'Name',
      maxLength: 120,
    },
    {
      name: 'status',
      type: 'select',
      label: 'Status',
      required: true,
      defaultValue: 'pending',
      index: true,
      options: [
        { label: 'Pending confirmation', value: 'pending' },
        { label: 'Subscribed', value: 'subscribed' },
        { label: 'Unsubscribed', value: 'unsubscribed' },
      ],
    },
    {
      name: 'source',
      type: 'text',
      label: 'Source',
      defaultValue: 'website',
      maxLength: 120,
      admin: { description: 'Where the signup came from, for example the site footer.' },
    },
    { name: 'consentAt', type: 'date', label: 'Consent recorded at' },
    { name: 'confirmedAt', type: 'date', label: 'Confirmed at' },
    { name: 'unsubscribedAt', type: 'date', label: 'Unsubscribed at' },
  ],
};