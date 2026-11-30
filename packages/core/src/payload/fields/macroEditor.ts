/** Module for macro editor (payload/fields/macroEditor.ts). */
import { BlocksFeature, lexicalEditor } from '@payloadcms/richtext-lexical';
import type { Block, Config, Field } from 'payload';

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

/** The shared rich-text editor with the macro inline block enabled. */
export function macroEditor(): NonNullable<Config['editor']> {
  return lexicalEditor({
    features: ({ defaultFeatures }) => [
      ...defaultFeatures,
      BlocksFeature({ inlineBlocks: [MACRO_INLINE_BLOCK] }),
    ],
  });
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
  return {
    name,
    type: 'richText',
    editor: macroEditor(),
    ...(required ? { required: true } : {}),
    ...(admin?.description ? { admin: { description: admin.description } } : {}),
  } as Field;
}
