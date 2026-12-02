/** Module for url field (payload/fields/urlField.ts). */
import type { TextField } from 'payload';
import { safeHref } from '../../lib/routing/links.js';

/** SingleTextField type. */
type SingleTextField = Extract<TextField, { hasMany?: false }>;

/** UrlFieldOptions type. */
type UrlFieldOptions = {
  name: string;
  label?: string;
  description?: string;
  required?: boolean;
  validate?: SingleTextField['validate'];
  admin?: SingleTextField['admin'];
};

/**
 * A plain URL text field for values that are not editorial links. Link groups
 * use the macro-capable rich-text URL field instead.
 */
export function urlField({
  name,
  label = 'URL',
  description,
  required,
  validate,
  admin,
}: UrlFieldOptions): SingleTextField {
  return {
    name,
    type: 'text',
    // A plain URL is machine-readable, not editorial copy: the marker keeps it
    // out of macro-aware Settings fields and their insert-macro controls.
    custom: { urlField: true },
    ...(required ? { required: true } : {}),
    admin: {
      ...admin,
      ...(description ? { description } : {}),
    },
    validate:
      validate ??
      ((value: unknown) =>
        !value || safeHref(value)
          ? true
          : 'Enter a full URL.'),
  };
}
