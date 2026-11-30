/** Module for link (payload/fields/link.ts). */
import type { CollectionSlug, Field, GroupField } from 'payload';
import { coerceLexical } from '../../lib/lexical/text.js';
import { validateLinkUrl } from '../../lib/routing/links.js';
import { macroEditor } from './macroEditor.js';

/** LINK_COLLECTIONS. */
export const LINK_COLLECTIONS: CollectionSlug[] = ['pages', 'services', 'projects', 'posts'];

/** LinkFieldOptions interface. */
interface LinkFieldOptions {
  /** Field name; defaults to `link`. */
  name?: string;
  /** Group label; defaults to `Link`. */
  label?: string;
  /** Show the free-text label. Turn off where the surrounding UI already supplies one. */
  withLabel?: boolean;
  /** Wrap the link in an enable checkbox so an unused optional link stays compact. */
  optional?: boolean;
  /** Help text shown on the link group. */
  description?: string;
  /** Require the editor to choose internal or external. Defaults to true. */
  requiredType?: boolean;
}

/**
 * Reusable link field: pick a document from Pages, Services, Projects or Posts,
 * pick a configurable section landing page, or provide a custom URL. Resolve at
 * render time with `resolveLink` from `lib/routing/links`.
 */
export function linkField({
  name = 'link',
  label = 'Link',
  withLabel = true,
  optional = false,
  description,
  requiredType = true,
}: LinkFieldOptions = {}): GroupField {
  const fields: Field[] = [];

  const visible = (condition?: (data: any, siblingData: any) => boolean) => {
    if (!optional) return condition;
    return (data: any, siblingData: any) =>
      siblingData?.enabled === true && (condition ? condition(data, siblingData) : true);
  };

  if (optional) {
    fields.push({
      name: 'enabled',
      type: 'checkbox',
      label: 'Show this link',
    });
  }

  if (withLabel) {
    fields.push({
      name: 'label',
      type: 'richText',
      label: 'Text to display',
      editor: macroEditor(),
      admin: {
        condition: visible(),
      },
    });
  }

  fields.push(
    {
      name: 'type',
      type: 'select',
      label: 'Link to',
      required: requiredType,
      options: [
        { label: 'A page or entry', value: 'internal' },
        { label: 'A section page', value: 'section' },
        { label: 'A custom URL', value: 'external' },
      ],
      admin: { condition: visible() },
    },
    {
      name: 'internal',
      type: 'relationship',
      label: 'Page or entry',
      relationTo: LINK_COLLECTIONS,
      admin: {
        condition: visible((_, siblingData: any) => siblingData?.type === 'internal'),
      },
    },
    {
      name: 'section',
      type: 'select',
      label: 'Section',
      options: [
        { label: 'Projects', value: 'projects' },
        { label: 'Posts', value: 'posts' },
        { label: 'Services', value: 'services' },
        { label: 'Testimonials', value: 'testimonials' },
        { label: 'FAQs', value: 'faqs' },
      ],
      admin: {
        condition: visible((_, siblingData: any) => siblingData?.type === 'section'),
      },
    },
    {
      name: 'url',
      type: 'richText',
      label: 'URL',
      editor: macroEditor(),
      admin: {
        condition: visible((_, siblingData: any) => siblingData?.type === 'external'),
      },
      hooks: {
        // Existing links were saved as plain URL strings. Convert them on read
        // and on the next write so the rich-text editor can open them.
        afterRead: [({ value }) => coerceLexical(value)],
        beforeChange: [({ value }) => coerceLexical(value)],
      },
      validate: validateLinkUrl,
    },
    {
      name: 'newTab',
      type: 'checkbox',
      label: 'Open in new tab',
      admin: { condition: visible() },
    },
  );

  return {
    name,
    type: 'group',
    label,
    ...(description ? { admin: { description } } : {}),
    fields,
  };
}
