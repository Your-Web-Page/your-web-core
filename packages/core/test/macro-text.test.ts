import assert from 'node:assert/strict';
import test from 'node:test';
import {
  coerceLexical,
  coerceMacroRichText,
  lexicalToPlainText,
} from '../src/lib/lexical/text.js';
import { lexicalToMacroText } from '../src/lib/macros/text.js';
import {
  convertMacroTextFields,
  migrateMacroTextFields,
} from '../src/payload/migrations/macro-text.js';
import { macroTextareaField, macroTextField } from '../src/payload/fields/macroField.js';

const macros = new Map([['macro-phone', 'phone']]);

/** A minimal Lexical document with one paragraph. */
function lexical(children: any[]): any {
  return {
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr',
      children: [
        {
          type: 'paragraph',
          format: '',
          indent: 0,
          version: 1,
          direction: 'ltr',
          textStyle: '',
          textFormat: 0,
          children,
        },
      ],
    },
  };
}

const macroBlock = {
  type: 'inlineBlock',
  version: 1,
  fields: { blockType: 'macro', macro: 'macro-phone', id: 'block-1' },
};

test('lexicalToMacroText preserves copy and rebuilds macro tokens', () => {
  const value = lexical([
    { type: 'text', text: 'Call ', format: 0, style: '', mode: 'normal', detail: 0, version: 1 },
    macroBlock,
    { type: 'text', text: ' today.', format: 0, style: '', mode: 'normal', detail: 0, version: 1 },
  ]);

  assert.equal(lexicalToMacroText(value, macros), 'Call {{macros-phone}} today.');
  assert.equal(lexicalToMacroText('Already plain', macros), null);
  assert.equal(lexicalToMacroText(null, macros), null);
});

test('lexicalToMacroText separates blocks and drops unknown macros', () => {
  const value = {
    root: {
      type: 'root',
      children: [
        { type: 'paragraph', children: [{ type: 'text', text: 'First line' }] },
        {
          type: 'paragraph',
          children: [
            { type: 'text', text: 'Second line' },
            { type: 'linebreak' },
            { type: 'inlineBlock', fields: { blockType: 'macro', macro: 'gone' } },
            { type: 'text', text: 'after' },
          ],
        },
      ],
    },
  };

  assert.equal(lexicalToMacroText(value, macros), 'First line\nSecond line\nafter');
});

test('convertMacroTextFields walks arrays, groups and page blocks', () => {
  const fields = [
    macroTextareaField({ name: 'lead' }),
    macroTextField({ name: 'eyebrow' }),
    { name: 'plain', type: 'text' as const },
    {
      name: 'facts',
      type: 'array' as const,
      fields: [macroTextField({ name: 'text' })],
    },
    {
      name: 'layout',
      type: 'blocks' as const,
      blocks: [
        {
          slug: 'hero',
          fields: [macroTextareaField({ name: 'title' })],
        },
      ],
    },
  ];
  const data = {
    lead: lexical([{ type: 'text', text: 'Call ' }, macroBlock]),
    eyebrow: 'About',
    plain: lexical([{ type: 'text', text: 'leave me' }]),
    facts: [{ id: '1', text: lexical([{ type: 'text', text: 'Since 2016' }]) }],
    layout: [
      {
        blockType: 'hero',
        id: 'hero-1',
        title: lexical([{ type: 'text', text: 'Hi ' }, macroBlock]),
      },
    ],
  };

  assert.deepEqual(convertMacroTextFields(fields as any, data, macros), {
    lead: 'Call {{macros-phone}}',
    facts: [{ id: '1', text: 'Since 2016' }],
    layout: [
      {
        blockType: 'hero',
        id: 'hero-1',
        title: 'Hi {{macros-phone}}',
      },
    ],
  });
});

test('convertMacroTextFields leaves plain strings alone', () => {
  const fields = [macroTextareaField({ name: 'lead' })];
  assert.equal(convertMacroTextFields(fields as any, { lead: 'Already text' }, macros), null);
  assert.equal(convertMacroTextFields(fields as any, {}, macros), null);
});

test('coerceLexical keeps plain string lines as separate paragraphs', () => {
  const value = coerceLexical('{{macros-email}}\n{{macros-phone}}') as any;
  assert.equal(value.root.children.length, 2);
  assert.equal(lexicalToPlainText(value), '{{macros-email}}\n{{macros-phone}}');
});

test('coerceMacroRichText restores known macro tokens as inline blocks', async () => {
  const payload = {
    find: async () => ({ docs: [{ id: 'macro-email', key: 'email' }] }),
  };
  const value = (await coerceMacroRichText({
    value: 'Email {{macros-email}}\n{{macros-phone}}',
    req: { payload } as any,
  })) as any;

  assert.equal(value.root.children[0].children[1].type, 'inlineBlock');
  assert.equal(value.root.children[0].children[1].fields.macro, 'macro-email');
  assert.equal(value.root.children[1].children[0].text, '{{macros-phone}}');
});

test('coerceMacroRichText gives repeated macros unique block ids', async () => {
  const payload = {
    find: async () => ({ docs: [{ id: 'macro-email', key: 'email' }] }),
  };
  const value = (await coerceMacroRichText({
    value: '{{macros-email}}\n{{macros-email}}',
    req: { payload } as any,
  })) as any;
  const first = value.root.children[0].children[0].fields.id;
  const second = value.root.children[1].children[0].fields.id;

  assert.notEqual(first, second);
});

test('coerceMacroRichText does not query macros from a macro URL', async () => {
  const payload = {
    find: async () => {
      throw new Error('should not run');
    },
  };
  const value = (await coerceMacroRichText({
    value: '{{macros-email}}',
    collection: { slug: 'macros' },
    req: { payload } as any,
  })) as any;

  assert.equal(value.root.children[0].children[0].type, 'text');
});

test('the migration writes nothing when the macros collection cannot be read', async () => {
  const updates: unknown[] = [];
  const payload: any = {
    config: {
      collections: [{ slug: 'pages', fields: [macroTextareaField({ name: 'lead' })] }],
      globals: [],
    },
    find: async () => {
      throw new Error('macros unavailable');
    },
    update: async (args: unknown) => updates.push(args),
  };
  const originalError = console.error;
  console.error = () => {};
  try {
    await migrateMacroTextFields(payload);
  } finally {
    console.error = originalError;
  }

  assert.deepEqual(updates, []);
});
