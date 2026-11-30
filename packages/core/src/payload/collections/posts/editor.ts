/**
 * Lexical rich-text editor configuration for blog post bodies, including
 * formatting, media uploads, macros, and custom content blocks.
 */

import {
  AlignFeature,
  BlocksFeature,
  BlockquoteFeature,
  BoldFeature,
  ChecklistFeature,
  HeadingFeature,
  HorizontalRuleFeature,
  IndentFeature,
  InlineCodeFeature,
  ItalicFeature,
  lexicalEditor,
  LinkFeature,
  OrderedListFeature,
  ParagraphFeature,
  StrikethroughFeature,
  SubscriptFeature,
  SuperscriptFeature,
  UnderlineFeature,
  UnorderedListFeature,
  UploadFeature,
} from '@payloadcms/richtext-lexical';
import type { Config } from 'payload';
/**
 * Lexical rich-text editor configuration for blog post bodies, including
 * formatting, media uploads, macros, and custom content blocks.
 */

import { linkField } from '../../fields/link.js';
/**
 * Lexical rich-text editor configuration for blog post bodies, including
 * formatting, media uploads, macros, and custom content blocks.
 */

import { MACRO_INLINE_BLOCK } from '../../fields/macroEditor.js';

/** Builds the Lexical editor configuration used by the Posts collection. */
export function postsEditor(): NonNullable<Config['editor']> {
  return lexicalEditor({
    features: () => [
      ParagraphFeature(),
      HeadingFeature({ enabledHeadingSizes: ['h2', 'h3', 'h4'] }),
      BoldFeature(),
      ItalicFeature(),
      UnderlineFeature(),
      StrikethroughFeature(),
      SubscriptFeature(),
      SuperscriptFeature(),
      InlineCodeFeature(),
      AlignFeature(),
      IndentFeature(),
      OrderedListFeature(),
      UnorderedListFeature(),
      ChecklistFeature(),
      BlockquoteFeature(),
      HorizontalRuleFeature(),
      LinkFeature({
        enabledCollections: ['pages', 'posts', 'services', 'projects'],
      }),
      UploadFeature({
        collections: {
          media: {
            fields: [
              { name: 'caption', type: 'text' },
              {
                name: 'size',
                type: 'select',
                options: ['full', 'wide', 'medium'],
              },
            ],
          },
        },
      }),
      BlocksFeature({
        inlineBlocks: [MACRO_INLINE_BLOCK],
        blocks: [
          {
            slug: 'mediaBlock',
            interfaceName: 'PostMediaBlock',
            labels: { singular: 'Media Block', plural: 'Media Blocks' },
            fields: [
              { name: 'image', type: 'upload', relationTo: 'media', required: true },
              { name: 'caption', type: 'text' },
              {
                name: 'size',
                type: 'select',
                options: [
                  { label: 'Full width', value: 'full' },
                  { label: 'Wide (default)', value: 'wide' },
                  { label: 'Medium', value: 'medium' },
                ],
              },
            ],
          },
          {
            slug: 'linkBlock',
            interfaceName: 'PostLinkBlock',
            labels: { singular: 'Link / Button Block', plural: 'Link / Button Blocks' },
            fields: [
              linkField({ name: 'link', label: 'Link' }),
              {
                name: 'style',
                type: 'select',
                options: [
                  { label: 'Button', value: 'button' },
                  { label: 'Plain link', value: 'link' },
                ],
              },
            ],
          },
        ],
      }),
    ],
  });
}
