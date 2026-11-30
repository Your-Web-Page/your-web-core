/** Reusable block layout for CMS pages and the section landing pages. */
import type { Field } from 'payload';
import { linkField } from './link.js';
import { macroEditor, macroRichText } from './macroEditor.js';
import { urlField } from './urlField.js';
import { mapLinkUrl } from '../../lib/maps/map.js';

/** Fold secondary fields away so a page block opens with only its main controls. */
const optionalSection = (
  label: string,
  fields: Field[],
  admin?: Extract<Field, { type: 'collapsible' }>['admin'],
): Field => ({
  type: 'collapsible',
  label,
  fields,
  admin: { initCollapsed: true, ...admin },
});

/** The shared page layout field. Section pages use the same blocks as Pages. */
export const pageLayoutField: Field = {
      name: 'layout',
      type: 'blocks',
      required: true,
      admin: { initCollapsed: true },
      blocks: [
        {
          slug: 'hero',
          interfaceName: 'HeroBlock',
          admin: { disableBlockName: true },
          fields: [
            macroRichText({ name: 'title', required: true }),
            optionalSection('Eyebrow, highlight & lead', [
              macroRichText({ name: 'eyebrow' }),
              macroRichText({ name: 'highlight' }),
              macroRichText({ name: 'lead' }),
            ]),
            optionalSection('Background image', [
              {
                name: 'image',
                label: 'Hero background image',
                type: 'upload',
                relationTo: 'media',
                admin: {
                  description:
                    'Optional photo shown softly behind the homepage hero title and used as the page metadata image if none is set in the SEO tab.',
                },
              },
            ]),
            optionalSection('Stats / facts', [
              {
                name: 'facts',
                type: 'array',
                admin: { initCollapsed: true },
                fields: [macroRichText({ name: 'text', required: true })],
              },
            ]),
            optionalSection('Links', [
              linkField({ name: 'primaryLink', label: 'Primary link', optional: true }),
              linkField({ name: 'secondaryLink', label: 'Secondary link', optional: true }),
            ]),
          ],
        },
        {
          slug: 'content',
          interfaceName: 'ContentBlock',
          admin: { disableBlockName: true },
          fields: [
            optionalSection('Section heading', [
              macroRichText({ name: 'eyebrow' }),
              macroRichText({ name: 'heading' }),
            ]),
            {
              name: 'content',
              type: 'richText',
              editor: macroEditor(),
            },
            optionalSection('Layout', [
              { name: 'columns', type: 'select', options: ['one', 'two'] },
            ]),
          ],
        },
        {
          slug: 'cta',
          interfaceName: 'CtaBlock',
          admin: { disableBlockName: true },
          fields: [
            macroRichText({ name: 'title', required: true }),
            optionalSection('Supporting copy', [
              macroRichText({ name: 'eyebrow' }),
              macroRichText({ name: 'text' }),
            ]),
            optionalSection('Links', [
              linkField({ name: 'primaryLink', label: 'Primary link', optional: true }),
              linkField({ name: 'secondaryLink', label: 'Secondary link', optional: true }),
            ]),
          ],
        },
        {
          slug: 'cardGrid',
          interfaceName: 'CardGridBlock',
          admin: { disableBlockName: true },
          fields: [
            optionalSection('Section heading', [
              macroRichText({ name: 'eyebrow' }),
              macroRichText({ name: 'heading' }),
              macroRichText({ name: 'notice' }),
            ]),
            { name: 'source', type: 'select', required: true, options: ['services', 'projects', { label: 'Posts', value: 'posts' }, 'faqs', 'testimonials', 'process', 'custom'] },
            { name: 'limit', type: 'number' },
            {
              name: 'selectedServices',
              type: 'relationship',
              relationTo: 'services',
              hasMany: true,
              label: 'Services to display',
              admin: {
                condition: (_, siblingData) => siblingData?.source === 'services',
              },
            },
            {
              name: 'selectedProjects',
              type: 'relationship',
              relationTo: 'projects',
              hasMany: true,
              label: 'Projects to display',
              admin: {
                condition: (_, siblingData) => siblingData?.source === 'projects',
              },
            },
            {
              name: 'selectedPosts',
              type: 'relationship',
              relationTo: 'posts',
              hasMany: true,
              label: 'Posts to display',
              admin: {
                condition: (_, siblingData) => siblingData?.source === 'posts',
              },
            },
            {
              name: 'selectedFaqs',
              type: 'relationship',
              relationTo: 'faqs',
              hasMany: true,
              label: 'FAQs to display',
              admin: {
                condition: (_, siblingData) => siblingData?.source === 'faqs',
              },
            },
            {
              name: 'selectedTestimonials',
              type: 'relationship',
              relationTo: 'testimonials',
              hasMany: true,
              label: 'Testimonials to display',
              admin: {
                condition: (_, siblingData) => siblingData?.source === 'testimonials',
              },
            },
            optionalSection(
              'Custom cards',
              [
                {
                  name: 'cards',
                  type: 'array',
                  admin: {
                    initCollapsed: true,
                  },
                  fields: [
                    macroRichText({ name: 'title', required: true }),
                    optionalSection('Card details', [
                      macroRichText({ name: 'eyebrow' }),
                      macroRichText({ name: 'description' }),
                      linkField({
                        name: 'link',
                        label: 'Link',
                        withLabel: false,
                        optional: true,
                      }),
                      { name: 'number', type: 'text' },
                    ]),
                  ],
                },
              ],
              { condition: (_, siblingData) => siblingData?.source === 'custom' },
            ),
          ],
        },
        {
          slug: 'posts',
          interfaceName: 'PostsBlock',
          admin: { disableBlockName: true },
          labels: { singular: 'Posts listing', plural: 'Posts listings' },
          fields: [
            {
              name: 'showSubscribe',
              type: 'checkbox',
              label: 'Show subscribe form',
            },
          ],
        },
        {
          slug: 'sitemap',
          interfaceName: 'SitemapBlock',
          admin: { disableBlockName: true },
          labels: { singular: 'Sitemap', plural: 'Sitemaps' },
          fields: [
            optionalSection('Section heading', [
              macroRichText({ name: 'eyebrow' }),
              macroRichText({ name: 'heading' }),
              macroRichText({ name: 'notice' }),
            ]),
            {
              name: 'showXmlLink',
              type: 'checkbox',
              label: 'Show XML sitemap link',
            },
          ],
        },
        {
          slug: 'map',
          interfaceName: 'MapBlock',
          admin: { disableBlockName: true },
          labels: { singular: 'Map', plural: 'Maps' },
          fields: [
            optionalSection('Section heading', [
              macroRichText({ name: 'eyebrow' }),
              macroRichText({ name: 'heading' }),
            ]),
            macroRichText({ name: 'address' }),
            optionalSection('Map pin', [
              {
                name: 'latitude',
                type: 'number',
                min: -90,
                max: 90,
                admin: { step: 0.00000000000001 },
              },
              {
                name: 'longitude',
                type: 'number',
                min: -180,
                max: 180,
                admin: { step: 0.00000000000001 },
              },
            ]),
            optionalSection('Map links', [
              urlField({
                name: 'googleMapsUrl',
                label: 'Google Maps URL',
                validate: (value: unknown) => {
                  const url = typeof value === 'string' ? value.trim() : '';
                  return !url || mapLinkUrl(url) ? true : 'Enter a full http:// or https:// URL.';
                },
              }),
              {
                name: 'googleMapsLabel',
                type: 'text',
                label: 'Google Maps button label',
              },
              urlField({
                name: 'appleMapsUrl',
                label: 'Apple Maps URL',
                validate: (value: unknown) => {
                  const url = typeof value === 'string' ? value.trim() : '';
                  return !url || mapLinkUrl(url) ? true : 'Enter a full http:// or https:// URL.';
                },
              }),
              {
                name: 'appleMapsLabel',
                type: 'text',
                label: 'Apple Maps button label',
              },
            ]),
          ],
        },
        {
          slug: 'parking',
          interfaceName: 'ParkingBlock',
          admin: { disableBlockName: true },
          labels: { singular: 'Parking', plural: 'Parking areas' },
          fields: [
            optionalSection('Section heading', [
              macroRichText({ name: 'eyebrow' }),
              macroRichText({ name: 'heading' }),
              {
                name: 'intro',
                type: 'textarea',
                label: 'Intro',
              },
            ]),
            {
              name: 'locations',
              type: 'array',
              label: 'Parking locations',
              labels: { singular: 'Parking location', plural: 'Parking locations' },
              admin: {
                initCollapsed: true,
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'name',
                      type: 'text',
                      label: 'Name',
                      required: true,
                      admin: { width: '50%' },
                    },
                    {
                      name: 'note',
                      type: 'textarea',
                      label: 'Directions or note',
                      admin: { width: '50%' },
                    },
                  ],
                },
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'latitude',
                      type: 'number',
                      label: 'Latitude',
                      required: true,
                      min: -90,
                      max: 90,
                      admin: { step: 0.00000000000001, width: '50%' },
                    },
                    {
                      name: 'longitude',
                      type: 'number',
                      label: 'Longitude',
                      required: true,
                      min: -180,
                      max: 180,
                      admin: { step: 0.00000000000001, width: '50%' },
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          slug: 'testimonials',
          interfaceName: 'TestimonialsBlock',
          admin: { disableBlockName: true },
          fields: [
            optionalSection('Section heading', [
              macroRichText({ name: 'eyebrow' }),
              macroRichText({ name: 'heading' }),
            ]),
            { name: 'limit', type: 'number' },
          ],
        },
        {
          slug: 'reviewInvite',
          interfaceName: 'ReviewInviteBlock',
          admin: { disableBlockName: true },
          labels: { singular: 'Review invitation', plural: 'Review invitations' },
          fields: [
            optionalSection('Section heading', [
              macroRichText({ name: 'eyebrow' }),
              macroRichText({ name: 'heading', required: true }),
            ]),
            macroRichText({ name: 'description', required: true }),
            {
              name: 'links',
              type: 'array',
              label: 'Review links',
              labels: { singular: 'Review link', plural: 'Review links' },
              required: true,
              admin: { initCollapsed: true },
              fields: [linkField({ name: 'link', label: 'Review link' })],
            },
            optionalSection('Button', [
              { name: 'buttonLabel', type: 'text', required: true },
              { name: 'note', type: 'text' },
            ]),
            optionalSection('Secondary link', [
              linkField({
                name: 'secondaryLink',
                label: 'Secondary link',
                optional: true,
              }),
            ]),
          ],
        },
        {
          slug: 'form',
          interfaceName: 'FormBlock',
          admin: { disableBlockName: true },
          fields: [
            optionalSection('Heading & description', [
              macroRichText({ name: 'eyebrow' }),
              macroRichText({ name: 'heading' }),
              { name: 'description', type: 'richText', editor: macroEditor() },
            ]),
            { name: 'form', type: 'relationship', relationTo: 'forms', required: true },
          ],
        },
      ],
    };

export default pageLayoutField;
