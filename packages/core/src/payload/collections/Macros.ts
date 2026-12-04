/**
 * Payload CMS collection configuration for reusable text and link macros
 * used across rich-text content and email templates.
 */

import { APIError, type CollectionConfig } from 'payload';
import { publicReadAdminWrite } from '../access.js';
import { revalidateCmsMacrosAfterCommit } from '../../lib/cache/cms-cache.js';
import { findMacroUsages, type MacroUsage } from '../../lib/macros/macro-usage.js';
import {
  MACRO_KEY_PATTERN,
  macroHref,
  normalizeMacroKey,
} from '../../lib/macros/macros.js';
import { linkUrl } from '../../lib/routing/links.js';
import { linkField } from '../fields/link.js';

/** Collection of reusable key-value macros with usage checks before deletion. */
export const Macros: CollectionConfig = {
  slug: 'macros',
  labels: { singular: 'Macro', plural: 'Macros' },
  admin: {
    group: 'Content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'key', 'value', 'updatedAt'],
    description:
      'Reusable values for the website and emails. In email templates, use {{macros-key}}.',
  },
  access: publicReadAdminWrite,
  hooks: {
    beforeValidate: [
      async ({ data, originalDoc, req }) => {
        const next = data?.key ? { ...data, key: normalizeMacroKey(data.key) } : data;

        // Renaming the key silently orphans every token that still points at
        // the old key, so block it while the macro is referenced.
        const previousKey =
          typeof originalDoc?.key === 'string' ? normalizeMacroKey(originalDoc.key) : '';
        const nextKey = typeof next?.key === 'string' ? next.key : '';
        if (
          previousKey &&
          nextKey &&
          previousKey !== nextKey &&
          !req.context?.skipMacroUsageCheck
        ) {
          const usages = await findMacroUsages(req.payload, {
            id: originalDoc.id,
            key: previousKey,
          });
          if (usages.length) {
            const shown = usages.slice(0, 5).map((usage) => usage.location).join('; ');
            const more = usages.length > 5 ? ` plus ${usages.length - 5} more` : '';
            throw new APIError(
              `The key “${previousKey}” is still used in ${usages.length} ${usages.length === 1 ? 'entry' : 'entries'}: ${shown}${more}. Update those references before renaming the key.`,
              400,
            );
          }
        }
        const value = typeof next?.value === 'string' ? next.value : '';
        const key = typeof next?.key === 'string' ? next.key : '';
        const link =
          next?.link && typeof next.link === 'object' && !Array.isArray(next.link)
            ? { ...(next.link as unknown as Record<string, unknown>) }
            : null;
        if (!link) return next;

        const target = linkUrl(link.url) ?? '';

        // Macros saved before the link field gained a type have only a URL;
        // treat those as custom URLs so the URL field stays visible.
        if (!link.type) {
          if (target) link.type = 'external';
          else if (link.internal) link.type = 'internal';
        }

        const syncableLink =
          /^(tel|mailto):/i.test(target) ||
          (key === 'address' && /^https?:\/\/(?:www\.)?google\.[^/]+\/maps/i.test(target));

        // Keep a tel:/mailto: link in sync when the value changes. Address map
        // links become an address search, so the pin stays in Settings only.
        if (value && target && syncableLink) {
          const href = macroHref({ key, value, url: target });
          if (href) link.url = href;
        }

        return { ...next, link } as typeof data;
      },
    ],
    afterChange: [
      ({ doc }) => {
        revalidateCmsMacrosAfterCommit();
        return doc;
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        // Seeding deletes every macro before it rebuilds the pages and globals
        // that embed them, so its wipe skips the usage check. Deletes made in
        // the admin panel still report every place the macro is used.
        if (req.context?.skipMacroUsageCheck) return;

        const macro = await req.payload.findByID({
          collection: 'macros',
          id,
          depth: 0,
          overrideAccess: true,
        });

        let usages: MacroUsage[];
        try {
          usages = await findMacroUsages(req.payload, {
            id: macro.id,
            key: normalizeMacroKey(macro.key),
          });
        } catch {
          throw new APIError(
            'Could not check where this macro is used, so it was not deleted. Please try again.',
            500,
          );
        }

        if (!usages.length) return;

        const shown = usages
          .slice(0, 5)
          .map((usage) => usage.location)
          .join('; ');
        const more = usages.length > 5 ? ` plus ${usages.length - 5} more` : '';

        throw new APIError(
          `The “${macro.title || macro.key}” macro is still used in ${usages.length} ${usages.length === 1 ? 'entry' : 'entries'}: ${shown}${more}. Remove those macro blocks before deleting it.`,
          400,
        );
      },
    ],
    afterDelete: [
      ({ doc }) => {
        revalidateCmsMacrosAfterCommit();
        return doc;
      },
    ],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    {
      name: 'key',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      validate: (value: unknown) =>
        typeof value === 'string' && MACRO_KEY_PATTERN.test(value)
          ? true
          : 'Use lowercase letters, numbers, hyphens or underscores, starting with a letter or number.',
      admin: {
        description: 'Use in emails as {{macros-key}}.',
      },
    },
    {
      name: 'value',
      type: 'text',
      required: true,
    },
    linkField({
      name: 'link',
      label: 'Link (optional)',
      withLabel: false,
      // Most macros are plain text; only ask for a target once one is set.
      requiredType: false,
      description:
        'Pick a page or entry, or enter a custom URL. It is used wherever the macro appears as a link, and resolves to the full site URL.',
    }),
  ],
};
