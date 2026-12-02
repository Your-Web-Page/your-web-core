/** Apply save-time macro validation to macro-aware fields. */
import type { Config, Field, Plugin } from 'payload';
import {
  validateMacroRichText,
  validateMacroTokens,
} from '../../lib/macros/validation.js';

/** How a field opts into macro validation. */
export type MacroFieldKind = 'token' | 'lexical';

/** Read the macro marker from a field without widening every field type. */
export function macroFieldKind(field: Field): MacroFieldKind | undefined {
  if (field.type === 'richText') {
    const marked = field.custom?.macroField;
    if (marked === 'lexical') return 'lexical';
    // Fields built with core's macroEditor() are macro-aware even when an older
    // collection was not migrated to macroRichText/macroField.
    const editor = field.editor as unknown as { __macroEditor?: boolean } | undefined;
    return editor?.__macroEditor ? 'lexical' : undefined;
  }
  if (field.type !== 'text' && field.type !== 'textarea') return undefined;
  return field.custom?.macroField === 'token' ? 'token' : undefined;
}

/** Mark a field as macro-aware while preserving every native option. */
export function markMacroField<T extends Field>(field: T, kind: MacroFieldKind): T {
  return {
    ...field,
    custom: {
      ...(field.custom ?? {}),
      macroField: kind,
    },
  } as T;
}

/** True when a required field's value counts as empty. */
function isEmptyRequiredValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object' && 'root' in (value as Record<string, unknown>)) {
    const children = (value as { root?: { children?: unknown } }).root?.children;
    return !Array.isArray(children) || children.length === 0;
  }
  return false;
}

/** Chain a macro validator after the field's own validator. */
function withMacroValidation(field: Field, kind: MacroFieldKind): Field {
  if (field.custom?.macroValidated === true) return field;

  const existing = (field as { validate?: (value: unknown, options: any) => unknown }).validate;
  const validate = async (value: unknown, options: any) => {
    // A custom validate replaces Payload's built-in one, which used to enforce
    // `required`; without this a required title or alt could be saved empty.
    if ((field as { required?: unknown }).required === true && isEmptyRequiredValue(value)) {
      return options?.req?.i18n?.t?.('validation:required') ?? 'This field is required.';
    }
    if (existing) {
      const result = await existing(value, options);
      if (result !== true) return result;
    }
    return kind === 'lexical'
      ? validateMacroRichText(value, options.req)
      : validateMacroTokens(value, options.req);
  };

  return {
    ...field,
    validate,
    custom: {
      ...(field.custom ?? {}),
      macroValidated: true,
    },
  } as Field;
}

/** Recurse through every field shape Payload supports. */
function mapField(field: Field): Field {
  let next = field;

  if (next.type === 'tabs') {
    next = {
      ...next,
      tabs: next.tabs.map((tab) => ({
        ...tab,
        fields: mapFields(tab.fields),
      })),
    };
  } else if ('fields' in next && Array.isArray(next.fields)) {
    next = { ...next, fields: mapFields(next.fields) } as Field;
  }

  if ('blocks' in next && Array.isArray(next.blocks)) {
    next = {
      ...next,
      blocks: next.blocks.map((block) =>
        typeof block === 'string'
          ? block
          : {
              ...block,
              fields: mapFields(block.fields),
            },
      ),
    } as Field;
  }

  const kind = macroFieldKind(next);
  return kind ? withMacroValidation(next, kind) : next;
}

/** Map every field in a collection or global. */
function mapFields(fields: Field[]): Field[] {
  return fields.map(mapField);
}

/** Plugin: validate unknown macros wherever a macro-aware field is saved. */
export function macroValidationPlugin(): Plugin {
  return (config: Config): Config => ({
    ...config,
    collections: (config.collections ?? []).map((collection) => ({
      ...collection,
      fields: mapFields(collection.fields),
    })),
    globals: (config.globals ?? []).map((global) => ({
      ...global,
      fields: mapFields(global.fields),
    })),
  });
}
