/** Module for text (lib/lexical/text.ts). */
const BLOCK_TYPES = new Set(['root', 'paragraph', 'heading', 'quote', 'list', 'listitem', 'block']);

/** Returns a Lexical document, or null for any other value. */
export function lexicalValue(value: unknown): unknown | null {
  return value && typeof value === 'object' && 'root' in (value as Record<string, unknown>)
    ? value
    : null;
}

/** Build a Lexical document from a plain string for editor defaults. */
export function coerceLexical(value: unknown): unknown {
  if (lexicalValue(value)) return value;
  if (typeof value !== 'string') return value;

  // A flattened textarea or rich field uses newlines between blocks. Keep
  // those lines as separate paragraphs so they do not collapse on display.
  const lines = value.split(/\r?\n/);
  const children = lines.map((line) => ({
    type: 'paragraph',
    format: '',
    indent: 0,
    version: 1,
    direction: 'ltr',
    textStyle: '',
    textFormat: 0,
    children: [
      { type: 'text', text: line, format: 0, style: '', mode: 'normal', detail: 0, version: 1 },
    ],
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
