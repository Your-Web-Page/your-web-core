/** Module for text (payload/seed/lib/text.ts). */
import type { MacroMap } from '../../../lib/macros/macros.js';
import type { SeedText } from './types.js';

/**
 * Join mixed seed copy into the string a macro text/textarea field stores.
 *
 * Plain parts stay as written and every macro reference becomes its
 * `{{macros-key}}` token. The field preview and the site reader resolve the
 * tokens later, so the stored value stays editable as text.
 */
export function textToMacroString(value: SeedText, macros?: MacroMap): string {
  const parts = typeof value === 'string' ? [value] : value;
  return parts
    .map((part) => {
      if (typeof part === 'string') return part;
      if (macros && !macros[part.macro]) {
        throw new Error(`Seed macro "${part.macro}" is missing.`);
      }
      return `{{macros-${part.macro}}}`;
    })
    .join('');
}
