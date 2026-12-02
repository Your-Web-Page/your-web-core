/** Module for text (lib/macros/text.ts). */
import { normalizeMacroKey } from './macros.js';

/** A lookup from macro document id to macro key, or a key-by-id record. */
export type MacroKeyLookup = ReadonlyMap<string, string> | Readonly<Record<string, string>>;

/** Read a key from the lookup, accepting either a Map or a plain record. */
function lookupKey(lookup: MacroKeyLookup, id: string): string | undefined {
  if (lookup instanceof Map) return lookup.get(id);
  return (lookup as Readonly<Record<string, string>>)[id];
}

/** Resolve the key stored on a Macro inline block. */
function macroKey(value: unknown, lookup: MacroKeyLookup): string {
  if (typeof value === 'string' || typeof value === 'number') {
    return lookupKey(lookup, String(value)) ?? '';
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return '';

  const record = value as Record<string, unknown>;
  if (typeof record.key === 'string' && record.key.trim()) {
    return normalizeMacroKey(record.key);
  }
  if (record.id !== undefined && record.id !== null) {
    return lookupKey(lookup, String(record.id)) ?? '';
  }
  return '';
}

const BLOCK_NODES = new Set(['root', 'list', 'block']);

/**
 * Flatten a Lexical document into the text a macro text/textarea field stores.
 *
 * Text and line breaks are preserved, every Macro inline block becomes its
 * `{{macros-key}}` token, and block nodes become newlines. Returns `null` for
 * any value that is not a Lexical document, so callers can leave already-plain
 * values alone.
 */
export function lexicalToMacroText(value: unknown, lookup: MacroKeyLookup = new Map()): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;

  const wrapper = value as { root?: unknown };
  if (!wrapper.root || typeof wrapper.root !== 'object') return null;

  const walk = (node: unknown): string => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return '';
    const record = node as {
      type?: unknown;
      text?: unknown;
      children?: unknown;
      fields?: unknown;
    };

    if (record.type === 'text' && typeof record.text === 'string') return record.text;
    if (record.type === 'linebreak') return '\n';
    if (record.type === 'tab') return '\t';

    if (record.type === 'inlineBlock') {
      const fields =
        record.fields && typeof record.fields === 'object' && !Array.isArray(record.fields)
          ? (record.fields as Record<string, unknown>)
          : null;
      if (fields?.blockType !== 'macro') return '';
      const key = macroKey(fields.macro, lookup);
      return key ? `{{macros-${key}}}` : '';
    }

    if (!Array.isArray(record.children)) return '';
    const children = record.children.map(walk);
    if (BLOCK_NODES.has(String(record.type))) return children.filter(Boolean).join('\n');
    return children.join('');
  };

  const text = walk(wrapper.root)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text;
}
