/** Macro-aware field factories. */
import type { Config, Field, TextareaField, TextField } from 'payload';
import { coreAdminComponents } from '../components/paths.js';
import { macroEditor, withMacroEditor } from './macroEditor.js';
import { markMacroField } from '../plugins/macroValidation.js';

/** Options for a macro-aware single-line text field. */
export type MacroTextFieldOptions = Omit<TextField, 'type'>;
/** Options for a macro-aware textarea field. */
export type MacroTextareaFieldOptions = Omit<TextareaField, 'type'>;

/**
 * Mark any supported field as macro-aware, preserving its native type.
 *
 * richText gets core's macro editor (including the inline macro block) unless
 * the site supplied its own editor. text/textarea get an insert-macro select and
 * a resolved preview toggle in the label row, in the admin. Every marked field
 * is validated on save.
 */
export function macroField<T extends Field>(field: T): T {
  if (field.type === 'richText') {
    const supplied = field.editor as unknown;
    const editor = supplied as { __macroEditor?: boolean } | undefined;
    // Keep a macro-aware editor as supplied. Any other editor provider is
    // wrapped so its features stay and the macro block is appended.
    const resolvedEditor = editor?.__macroEditor
      ? field.editor
      : typeof supplied === 'function'
        ? withMacroEditor(supplied as NonNullable<Config['editor']>)
        : (field.editor ?? macroEditor());
    return markMacroField(
      {
        ...field,
        editor: resolvedEditor,
      } as T,
      'lexical',
    );
  }
  if (field.type === 'text' || field.type === 'textarea') {
    return markMacroField(
      {
        ...field,
        admin: {
          ...field.admin,
          components: {
            ...field.admin?.components,
            Field: coreAdminComponents.macroTextField,
          },
        },
      } as T,
      'token',
    );
  }
  return field;
}

/** A text field that accepts and validates `{{macros-key}}` tokens. */
export function macroTextField(options: MacroTextFieldOptions): TextField {
  return macroField({ ...options, type: 'text' } as Field) as TextField;
}

/** A textarea field that accepts and validates `{{macros-key}}` tokens. */
export function macroTextareaField(options: MacroTextareaFieldOptions): TextareaField {
  return macroField({ ...options, type: 'textarea' } as Field) as TextareaField;
}
