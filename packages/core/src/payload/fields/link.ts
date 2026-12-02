/** Module for link (payload/fields/link.ts). */
import type { CollectionSlug, Field, GroupField } from 'payload';
import { coerceLexical } from '../../lib/lexical/text.js';
import { validateLinkUrl } from '../../lib/routing/links.js';
import { macroEditor } from './macroEditor.js';
import { macroField, macroTextField } from './macroField.js';
import { getSiteRuntime } from '../site-runtime.js';

/** One section destination a site can expose on a link field. */
export type LinkSectionOption = { label: string; value: string };

/** Document targets for the current site: its page plus every declared group. */
export function defaultLinkCollections(): string[] {
  const runtime = getSiteRuntime();
  return [
    runtime.pageSlug,
    ...runtime.groups.map((group) => group.collectionSlug),
  ].filter((slug) => Boolean(slug));
}

/** Section targets for the current site, generated from its groups. */
export function defaultLinkSections(): LinkSectionOption[] {
  return getSiteRuntime().groups.map((group) => ({
    label: group.label,
    value: group.key,
  }));
}

/** Options for a reusable link field. */
export interface LinkFieldOptions {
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
  /**
   * Document collections this field can link to. Defaults to the site's own
   * page and group collections.
   */
  collections?: string[];
  /** Section landing pages this field can link to. */
  sections?: LinkSectionOption[];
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
  collections,
  sections,
}: LinkFieldOptions = {}): GroupField {
  // A site's own `collections`/`sections` are explicit; `rebaseLinkFields`
  // must not overwrite them with the declaration defaults.
  const documentCollections = collections ?? defaultLinkCollections();
  const sectionOptions = sections ?? defaultLinkSections();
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
    fields.push(
      macroTextField({
        name: 'label',
        label: 'Text to display',
        admin: {
          condition: visible(),
        },
      }),
    );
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
      relationTo: documentCollections as CollectionSlug[],
      admin: {
        condition: visible((_, siblingData: any) => siblingData?.type === 'internal'),
      },
    },
    {
      name: 'section',
      type: 'select',
      label: 'Section',
      options: sectionOptions,
      admin: {
        condition: visible((_, siblingData: any) => siblingData?.type === 'section'),
      },
    },
    macroField({
      name: 'url',
      type: 'richText',
      label: 'URL',
      editor: macroEditor(),
      admin: {
        condition: visible((_, siblingData: any) => siblingData?.type === 'external'),
      },
      hooks: {
        // A URL can embed a Macro block, whose link becomes the href. Plain
        // strings are coerced so the editor and older values keep working.
        afterRead: [({ value }: { value?: unknown }) => coerceLexical(value)],
        beforeChange: [({ value }: { value?: unknown }) => coerceLexical(value)],
      },
      validate: validateLinkUrl,
    }),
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
    custom: {
      explicitLinkCollections: Array.isArray(collections),
      explicitLinkSections: Array.isArray(sections),
    },
  };
}
