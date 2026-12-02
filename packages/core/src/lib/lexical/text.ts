/** Module for text (lib/lexical/text.ts). */
import type { Payload } from 'payload';

const BLOCK_TYPES = new Set(['root', 'paragraph', 'heading', 'quote', 'list', 'listitem', 'block']);
const MACRO_TOKEN = /\{\{\s*macros-([a-z0-9][a-z0-9_-]*)\s*\}\}/gi;

/** Returns a Lexical document, or null for any other value. */
export function lexicalValue(value: unknown): unknown | null {
  return value && typeof value === 'object' && 'root' in (value as Record<string, unknown>)
    ? value
    : null;
}

type MacroIdLookup = Map<string, string>;

/** Key-to-id lookups are shared by every rich field read in one request. */
const macroLookups = new WeakMap<object, Promise<MacroIdLookup | undefined>>();

/** A Lexical text node. */
function textNode(text: string) {
  return { type: 'text', text, format: 0, style: '', mode: 'normal', detail: 0, version: 1 };
}

/** Build the inline children for one line, turning known macro tokens into blocks. */
function lineChildren(
  line: string,
  paragraphIndex: number,
  macroIds?: MacroIdLookup,
): unknown[] {
  if (!macroIds?.size) return [textNode(line)];

  const children: unknown[] = [];
  let last = 0;
  let index = 0;
  for (const match of line.matchAll(MACRO_TOKEN)) {
    const start = match.index ?? 0;
    if (start > last) children.push(textNode(line.slice(last, start)));
    const key = match[1].toLowerCase();
    const id = macroIds.get(key);
    if (id) {
      children.push({
        type: 'inlineBlock',
        version: 1,
        fields: {
          blockType: 'macro',
          macro: id,
          id: `macro-${id}-${paragraphIndex}-${index}`,
        },
      });
      index += 1;
    } else {
      children.push(textNode(match[0]));
    }
    last = start + match[0].length;
  }
  if (last < line.length) children.push(textNode(line.slice(last)));
  return children.length ? children : [textNode('')];
}

/** Build a Lexical document from a plain string, optionally restoring macro blocks. */
function lexicalFromPlainText(value: string, macroIds?: MacroIdLookup): unknown {
  // A flattened textarea or rich field uses newlines between blocks. Keep
  // those lines as separate paragraphs so they do not collapse on display.
  const lines = value.split(/\r?\n/);
  const children = lines.map((line, index) => ({
    type: 'paragraph',
    format: '',
    indent: 0,
    version: 1,
    direction: 'ltr',
    textStyle: '',
    textFormat: 0,
    children: lineChildren(line, index, macroIds),
  }));

  return {
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr',
      children,
    },
  };
}

/** Build a Lexical document from a plain string for editor defaults. */
export function coerceLexical(value: unknown): unknown {
  if (lexicalValue(value)) return value;
  if (typeof value !== 'string') return value;
  return lexicalFromPlainText(value);
}

/** Read the macro key-to-id map once for a request. */
function macroLookupFor(req: { payload: Payload }): Promise<MacroIdLookup | undefined> {
  const cached = macroLookups.get(req);
  if (cached) return cached;

  const lookup = req.payload
    .find({
      collection: 'macros' as any,
      limit: 1000,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    })
    .then((result) => {
      const ids: MacroIdLookup = new Map();
      for (const doc of result.docs as Record<string, unknown>[]) {
        const key = typeof doc.key === 'string' ? doc.key.trim().toLowerCase() : '';
        if (key && doc.id !== undefined && doc.id !== null) {
          ids.set(key, String(doc.id));
        }
      }
      return ids;
    })
    // A failed lookup still gets readable copy, just without restored links.
    .catch(() => undefined);

  macroLookups.set(req, lookup);
  return lookup;
}

/**
 * Coerce a legacy plain string on a rich field, restoring any macro tokens as
 * real inline blocks. A token inside a text node would otherwise resolve to
 * unlinked text, because only inline blocks carry the macro's link target.
 */
export async function coerceMacroRichText(args: {
  value?: unknown;
  collection?: null | { slug?: string };
  req: { payload: Payload };
}): Promise<unknown> {
  const { value, collection, req } = args;
  if (lexicalValue(value) || typeof value !== 'string') return coerceLexical(value);
  // Reading a macro's own URL must not query macros again. Old URL strings
  // still become editable text; the normal rich macro blocks are untouched.
  if (collection?.slug === 'macros') return coerceLexical(value);

  const macroIds = await macroLookupFor(req);
  return lexicalFromPlainText(value, macroIds);
}

/**
 * Rich text is stored as Lexical and read in places that need plain text:
 * meta descriptions, JSON-LD, search and string-only props. Plain string
 * fields pass straight through.
 */
/** True when a rich-text value contains a Macro inline block. */
export function hasLexicalMacro(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(hasLexicalMacro);

  const wrapper = value as { root?: unknown };
  if (wrapper.root && typeof wrapper.root === 'object') {
    return hasLexicalMacro(wrapper.root);
  }

  const node = value as { children?: unknown[]; type?: unknown; fields?: unknown };
  if (node.type === 'inlineBlock') {
    const fields = node.fields as { blockType?: unknown } | undefined;
    if (fields?.blockType === 'macro') return true;
  }
  return Array.isArray(node.children) && node.children.some(hasLexicalMacro);
}

/** True when a rich-text value already contains an inline link node. */
export function hasLexicalLink(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(hasLexicalLink);

  const wrapper = value as { root?: unknown };
  if (wrapper.root && typeof wrapper.root === 'object') {
    return hasLexicalLink(wrapper.root);
  }

  const node = value as { children?: unknown[]; type?: unknown };
  if (node.type === 'link' || node.type === 'autolink') return true;
  return Array.isArray(node.children) && node.children.some(hasLexicalLink);
}

/** Extract plain text from a Lexical rich-text document, preserving block newlines. */
export function lexicalToPlainText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';

  const root = (value as { root?: unknown }).root;
  if (!root) return '';

  const walk = (node: unknown): string => {
    if (!node || typeof node !== 'object') return '';
    const n = node as { type?: string; text?: string; children?: unknown[] };
    if (typeof n.text === 'string') return n.text;
    if (!Array.isArray(n.children)) return '';

    const parts = n.children.map(walk);
    return BLOCK_TYPES.has(String(n.type)) ? parts.join('\n') : parts.join('');
  };

  return walk(root).replace(/\n{2,}/g, '\n').trim();
}
