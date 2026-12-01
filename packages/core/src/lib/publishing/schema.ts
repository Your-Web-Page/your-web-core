/**
 * Payload fields for a group collection's entry-level publishing overrides.
 *
 * Group defaults live on the site definition; an editor overrides them here.
 * The array keeps each placement independent, so a Post can go to Facebook and
 * email without also going to Instagram.
 */
import type { Field, FieldAccess } from 'payload';
import {
  PUBLISHING_PLACEMENTS,
  PUBLISHING_PLACEMENT_IDS,
} from './placements.js';

/** Hidden provider identifiers and timestamps written after publishing. */
export function publishingStatusFields(): Field[] {
  const staffOnly: FieldAccess = ({ req }) => Boolean(req.user);
  const access = { read: staffOnly };
  return [
    { name: 'lastSentAt', type: 'date', label: 'Last sent for email', access, admin: { hidden: true, readOnly: true } },
    { name: 'facebookPostId', type: 'text', access, admin: { hidden: true, readOnly: true } },
    { name: 'facebookPublishedAt', type: 'date', access, admin: { hidden: true, readOnly: true } },
    { name: 'facebookStoryPostId', type: 'text', access, admin: { hidden: true, readOnly: true } },
    { name: 'facebookStoryPublishedAt', type: 'date', access, admin: { hidden: true, readOnly: true } },
    { name: 'instagramPostId', type: 'text', access, admin: { hidden: true, readOnly: true } },
    { name: 'instagramPublishedAt', type: 'date', access, admin: { hidden: true, readOnly: true } },
    { name: 'instagramStoryPostId', type: 'text', access, admin: { hidden: true, readOnly: true } },
    { name: 'instagramStoryPublishedAt', type: 'date', access, admin: { hidden: true, readOnly: true } },
    // Legacy Google status, kept so existing entries keep their history.
    { name: 'googleProfilePostId', type: 'text', access, admin: { hidden: true, readOnly: true } },
    { name: 'googleProfilePublishedAt', type: 'date', access, admin: { hidden: true, readOnly: true } },
    { name: 'googleUpdatesPostId', type: 'text', access, admin: { hidden: true, readOnly: true } },
    { name: 'googleUpdatesPublishedAt', type: 'date', access, admin: { hidden: true, readOnly: true } },
    { name: 'googlePhotosPostId', type: 'text', access, admin: { hidden: true, readOnly: true } },
    { name: 'googlePhotosPublishedAt', type: 'date', access, admin: { hidden: true, readOnly: true } },
    { name: 'linkedinPostId', type: 'text', access, admin: { hidden: true, readOnly: true } },
    { name: 'linkedinPublishedAt', type: 'date', access, admin: { hidden: true, readOnly: true } },
  ];
}

/** Return the publishing group appended to every generated group collection. */
export function publishingFields({ email = true }: { email?: boolean } = {}): Field {
  return {
    // Core's Posts/Projects already register a UI-only `publishing` field for
    // their publish panel. Generated groups use a data field with a distinct
    // name so adding that panel later cannot collide with entry overrides.
    name: 'publishingOverrides',
    type: 'group',
    label: 'Publishing',
    admin: {
      description:
        'Override the group publishing defaults for this entry. Leave a placement off to use its group default.',
    },
    fields: [
      {
        name: 'enabled',
        type: 'checkbox',
        label: 'Allow publishing this entry',
        defaultValue: true,
      },
      ...(email
        ? [
            {
              name: 'email',
              type: 'group' as const,
              label: 'Email overrides',
              admin: {
                description:
                  'Optional per-send subject, sender and HTML. Blank fields use the group publishing defaults.',
              },
              fields: [
                {
                  name: 'subject',
                  type: 'text',
                  label: 'Subject',
                  admin: {
                    description:
                      'Handlebars. {{title}}, {{excerpt}}, {{publishDate}} and {{macros-key}} are available.',
                  },
                },
                {
                  name: 'fromName',
                  type: 'text',
                  label: 'From name',
                },
                {
                  name: 'fromEmail',
                  type: 'email',
                  label: 'From email',
                },
                {
                  name: 'template',
                  type: 'code',
                  label: 'Email HTML',
                  admin: { language: 'html' },
                },
              ] as Field[],
            },
          ]
        : []),
      {
        name: 'placements',
        type: 'array',
        label: 'Placement overrides',
        labels: { plural: 'Placement overrides', singular: 'Placement override' },
        fields: [
          {
            name: 'placement',
            type: 'select',
            required: true,
            options: PUBLISHING_PLACEMENT_IDS.map((value) => ({
              label: PUBLISHING_PLACEMENTS[value].label,
              value,
            })),
          },
          {
            name: 'enabled',
            type: 'checkbox',
            label: 'Enabled for this entry',
          },
          {
            name: 'text',
            type: 'textarea',
            label: 'Text',
            admin: {
              description:
                'Handlebars copy. {{title}}, {{excerpt}}, {{url}} and {{imageUrl}} are available.',
            },
          },
          {
            name: 'image',
            type: 'upload',
            relationTo: 'media',
            label: 'Custom image',
            admin: {
              description:
                'Overrides the entry image, SEO image, group default and Settings image for this placement.',
            },
          },
        ],
      },
    ],
  };
}
