/** Module for lexical (payload/seed/lib/lexical.ts). */
import { randomBytes } from 'node:crypto';
import type { Post } from '../../../payload-types.js';
import type { MacroDefinition, MacroMap } from '../../../lib/macros/macros.js';
import type { SeedText } from './types.js';

/** PostSection interface. */
interface PostSection {
  heading?: SeedText;
  paragraphs?: SeedText[];
  bullets?: SeedText[];
}

/** LexicalNode type. */
type LexicalNode = Post['content']['root']['children'][number];
/** LexicalTextNode type. */
type LexicalTextNode = Extract<LexicalNode, { type: 'text' }>;
/** LexicalParagraphNode type. */
type LexicalParagraphNode = Extract<LexicalNode, { type: 'paragraph' }>;
/** LexicalHeadingNode type. */
type LexicalHeadingNode = Extract<LexicalNode, { type: 'heading' }>;
/** LexicalListNode type. */
type LexicalListNode = Extract<LexicalNode, { type: 'list' }>;
/** LexicalListItemNode type. */
type LexicalListItemNode = Extract<LexicalNode, { type: 'listitem' }>;

/** lexicalText. */
function lexicalText(text: string): LexicalTextNode {
  return { type: 'text', text, format: 0, style: '', mode: 'normal', detail: 0, version: 1 };
}

/** Build a Macro inline block. The seed copy never stores a token string. */
function macroInlineNode(macro: MacroDefinition): LexicalNode | null {
  if (macro.id === undefined || macro.id === null) return null;
  const blockId = randomBytes(12).toString('hex');

  return {
    type: 'inlineBlock',
    version: 1,
    fields: { blockType: 'macro', macro: String(macro.id), id: blockId },
  } as LexicalNode;
}

/**
 * Seed copy can be a string or explicit parts. A macro part becomes a real
 * Lexical inline block; plain strings are stored as text nodes. All contact
 * details should be provided as macro parts so their links stay editable.
 */
function lexicalInline(value: SeedText, macros?: MacroMap): LexicalNode[] {
  const parts = typeof value === 'string' ? [value] : value;
  const nodes = parts.flatMap((part): LexicalNode[] => {
    if (typeof part === 'string') return part ? [lexicalText(part)] : [];

    const macro = macros?.[part.macro];
    if (!macro) throw new Error(`Seed macro "${part.macro}" is missing.`);
    const block = macroInlineNode(macro);
    return block ? [block] : [];
  });

  return nodes.length ? nodes : [lexicalText('')];
}

/** lexicalParagraph. */
function lexicalParagraph(...children: LexicalNode[]): LexicalParagraphNode {
  return { type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', textStyle: '', textFormat: 0, children };
}

/**
 * lexicalParagraphFromText.
 * @param text - The text parameter.
 * @param macros - The macros parameter.
 */
function lexicalParagraphFromText(text: SeedText, macros?: MacroMap): LexicalParagraphNode {
  return lexicalParagraph(...lexicalInline(text, macros));
}

/**
 * lexicalHeading.
 * @param tag - The tag parameter.
 * @param text - The text parameter.
 * @param macros - The macros parameter.
 */
function lexicalHeading(tag: 'h2' | 'h3' | 'h4', text: SeedText, macros?: MacroMap): LexicalHeadingNode {
  return { type: 'heading', tag, format: '', indent: 0, version: 1, direction: 'ltr', children: lexicalInline(text, macros) };
}

/**
 * lexicalBulletList.
 * @param items - The items parameter.
 * @param macros - The macros parameter.
 */
function lexicalBulletList(items: SeedText[], macros?: MacroMap): LexicalListNode {
  return {
    type: 'list',
    listType: 'bullet',
    tag: 'ul',
    format: '',
    indent: 0,
    version: 1,
    start: 1,
    direction: 'ltr',
    children: items.map((text, i): LexicalListItemNode => ({
      type: 'listitem',
      value: i + 1,
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr',
      children: lexicalInline(text, macros),
    })),
  };
}

/**
 * textToLexical.
 * @param text - The text parameter.
 * @param macros - The macros parameter.
 */
export function textToLexical(text: SeedText, macros?: MacroMap): any {
  return {
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr',
      children: [lexicalParagraphFromText(text, macros)],
    },
  };
}

/**
 * sectionsToLexical.
 * @param sections - The sections parameter.
 * @param macros - The macros parameter.
 */
export function sectionsToLexical(sections: PostSection[], macros?: MacroMap): any {
  const children: LexicalNode[] = sections.flatMap((section) => {
    const nodes: LexicalNode[] = [];
    if (section.heading) nodes.push(lexicalHeading('h2', section.heading, macros));
    for (const para of section.paragraphs ?? []) nodes.push(lexicalParagraphFromText(para, macros));
    if (section.bullets?.length) nodes.push(lexicalBulletList(section.bullets, macros));
    return nodes;
  });
  // Always have at least one paragraph so Lexical doesn't reject an empty root
  if (!children.length) children.push(lexicalParagraphFromText(''));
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
