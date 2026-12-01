/** Module for macro editor (payload/fields/macroEditor.ts). */
import { BlocksFeature, lexicalEditor } from '@payloadcms/richtext-lexical';
import type { Block, Config, Field } from 'payload';
import { markMacroField } from '../plugins/macroValidation.js';

/** MACRO_INLINE_BLOCK. */
export const MACRO_INLINE_BLOCK: Block = {
  slug: 'macro',
  interfaceName: 'MacroInlineBlock',
  labels: { singular: 'Macro', plural: 'Macros' },
  admin: {
    group: 'Macros',
    disableBlockName: true,
  },
  fields: [
    {
      name: 'macro',
      type: 'relationship',
      relationTo: 'macros',
      required: true,
    },
  ],
};

/** Feature input a site can extend while keeping the macro block. */
type MacroEditorArgs = NonNullable<Parameters<typeof lexicalEditor>[0]>;
type MacroEditorFeatures = MacroEditorArgs['features'];
type MacroEditorLexical = MacroEditorArgs['lexical'];

/** The server-side props a BlocksFeature exposes before it is resolved. */
type BlocksFeatureShape = {
  key?: string;
  serverFeatureProps?: {
    blocks?: unknown[];
    inlineBlocks?: unknown[];
  };
};

function hasMacroBlock(blocks: unknown[]): boolean {
  return blocks.some(
    (block) =>
      Boolean(block) &&
      typeof block === 'object' &&
      (block as { slug?: unknown }).slug === MACRO_INLINE_BLOCK.slug,
  );
}

/**
 * Add the macro inline block without creating a second `blocks` feature.
 * Payload keeps only the last feature with a given key, so appending a
 * macro-only BlocksFeature beside a site's own blocks feature would silently
 * remove the site's media/link blocks. Merge both block and inline block lists
 * into one feature instead.
 */
export function withMacroBlockFeature(features: unknown[]): unknown[] {
  const blockFeatures = features.filter(
    (feature): feature is BlocksFeatureShape =>
      Boolean(feature) &&
      typeof feature === 'object' &&
      (feature as BlocksFeatureShape).key === 'blocks',
  );

  if (!blockFeatures.length) {
    return [...features, BlocksFeature({ inlineBlocks: [MACRO_INLINE_BLOCK] })];
  }

  const blocks = blockFeatures.flatMap((feature) =>
    Array.isArray(feature.serverFeatureProps?.blocks)
      ? feature.serverFeatureProps.blocks
      : [],
  );
  const inlineBlocks = blockFeatures.flatMap((feature) =>
    Array.isArray(feature.serverFeatureProps?.inlineBlocks)
      ? feature.serverFeatureProps.inlineBlocks
      : [],
  );

  return [
    ...features.filter((feature) => !blockFeatures.includes(feature as BlocksFeatureShape)),
    BlocksFeature({
      blocks: blocks as never,
      inlineBlocks: [
        ...inlineBlocks,
        ...(hasMacroBlock(inlineBlocks) ? [] : [MACRO_INLINE_BLOCK]),
      ] as never,
    }),
  ];
}

/**
 * Wrap a site's lexical editor provider so its features stay intact and core's
 * macro inline block is appended. A provider that cannot expose its feature
 * list is rejected instead of being marked macro-aware without a macro block.
 */
export function withMacroEditor(editor: NonNullable<Config['editor']>): NonNullable<Config['editor']> {
  const wrapped: NonNullable<Config['editor']> = (args) => {
    const adapter = editor(args) as unknown as {
      editorConfig?: { lexical?: MacroEditorLexical };
      features?: unknown;
    };
    if (!Array.isArray(adapter.features)) {
      throw new Error(
        '[yourweb] macroField rich text needs a Lexical editor that exposes its features, ' +
          'or an editor built with macroEditor().',
      );
    }
    return lexicalEditor({
      features: withMacroBlockFeature(adapter.features) as never,
      ...(adapter.editorConfig?.lexical ? { lexical: adapter.editorConfig.lexical } : {}),
    })(args);
  };
  (wrapped as unknown as { __macroEditor?: boolean }).__macroEditor = true;
  return wrapped;
}

/**
 * The shared rich-text editor with the macro inline block enabled. Pass
 * `features` to add site-specific formatting; core appends the macro block to
 * whatever feature list the site returns.
 */
export function macroEditor(options: { features?: MacroEditorFeatures } = {}): NonNullable<Config['editor']> {
  const siteFeatures = options.features;
  const editor = lexicalEditor({
    features: (args) => {
      const resolved = siteFeatures
        ? typeof siteFeatures === 'function'
          ? siteFeatures(args)
          : siteFeatures
        : args.defaultFeatures;
      return withMacroBlockFeature(resolved) as never;
    },
  });
  // The validation plugin recognises this editor even when a site builds its own
  // field config instead of using macroField().
  (editor as unknown as { __macroEditor?: boolean }).__macroEditor = true;
  return editor;
}


/** MacroRichTextOptions type. */
type MacroRichTextOptions = {
  name: string;
  required?: boolean;
  admin?: { description?: string };
};

/** An editorial field that stores Lexical and always offers the macro block. */
export function macroRichText({
  name,
  required = false,
  admin,
}: MacroRichTextOptions): Field {
  return markMacroField(
    {
      name,
      type: 'richText',
      editor: macroEditor(),
      ...(required ? { required: true } : {}),
      ...(admin?.description ? { admin: { description: admin.description } } : {}),
    } as Field,
    'lexical',
  );
}
