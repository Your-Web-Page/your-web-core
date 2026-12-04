import assert from 'node:assert/strict';
import test from 'node:test';
import type { Config, Field } from 'payload';
import { macroField, macroTextField } from '../src/payload/fields/macroField.js';
import { macroEditor, withMacroBlockFeature } from '../src/payload/fields/macroEditor.js';
import { findMacroReferences } from '../src/lib/macros/macro-usage.js';
import {
  macroValidationPlugin,
} from '../src/payload/plugins/macroValidation.js';
import { coreAdminComponents } from '../src/payload/components/paths.js';
import { cmsCollectionCacheHooks } from '../src/cache/cms-cache.js';
import {
  collectMacroReferences,
  extractMacroKeys,
  validateMacroRichText,
  validateMacroTokens,
} from '../src/lib/macros/validation.js';

function findField(fields: Field[], name: string): any {
  for (const field of fields) {
    if ('name' in field && field.name === name) return field;
    if (field.type === 'tabs') {
      for (const tab of field.tabs) {
        const found = findField(tab.fields, name);
        if (found) return found;
      }
    } else if ('fields' in field && Array.isArray(field.fields)) {
      const found = findField(field.fields, name);
      if (found) return found;
    }
  }
  return null;
}

/** A request whose macro collection has one known macro. */
function requestWith(keys: string[], ids: string[] = ['1']) {
  return {
    payload: {
      find: async () => ({
        docs: keys.map((key, index) => ({ id: ids[index] ?? String(index + 1), key })),
      }),
    },
  } as any;
}

test('macro tokens are extracted and normalized', () => {
  assert.deepEqual(
    extractMacroKeys('Call {{macros-phone}} or {{ MACROS-Email }}; not {{phone}}.'),
    ['phone', 'email'],
  );
  assert.deepEqual(extractMacroKeys(undefined), []);

  // A token in a text/textarea value must be visible to the delete guard, not
  // just inline blocks.
  assert.deepEqual(findMacroReferences({ brand: '{{macros-brand}}' }, { id: '1', key: 'brand' }), [
    'brand',
  ]);
  assert.deepEqual(findMacroReferences({ brand: '{{macros-other}}' }, { id: '1', key: 'brand' }), []);
});

test('unknown tokens and inline blocks fail; known ones pass', async () => {
  const req = requestWith(['phone'], ['macro-1']);
  assert.equal(await validateMacroTokens('Call {{macros-phone}}', req), true);
  assert.match(
    String(await validateMacroTokens('Call {{macros-missing}}', req)),
    /Unknown macro token: \{\{macros-missing\}\}/,
  );

  const richText = {
    root: {
      children: [
        {
          type: 'inlineBlock',
          fields: { blockType: 'macro', macro: 'macro-1' },
        },
      ],
    },
  };
  assert.deepEqual(collectMacroReferences(richText).length, 1);
  assert.equal(await validateMacroRichText(richText, req), true);

  // The admin form can submit a relationship wrapper rather than a bare id.
  // It must resolve to the selected macro, both populated and unpopulated.
  const wrapped = {
    root: {
      children: [
        {
          type: 'inlineBlock',
          fields: {
            blockType: 'macro',
            macro: { relationTo: 'macros', value: 'macro-1' },
          },
        },
      ],
    },
  };
  assert.equal(await validateMacroRichText(wrapped, req), true);

  const populatedWrapper = {
    root: {
      children: [
        {
          type: 'inlineBlock',
          fields: {
            blockType: 'macro',
            macro: {
              relationTo: 'macros',
              value: { id: 'macro-1', key: 'phone', title: 'Phone', value: '902-555-0100' },
            },
          },
        },
      ],
    },
  };
  assert.equal(await validateMacroRichText(populatedWrapper, req), true);

  const valueOnlyWrapper = {
    root: {
      children: [
        {
          type: 'inlineBlock',
          fields: { blockType: 'macro', macro: { value: 'macro-1' } },
        },
      ],
    },
  };
  assert.equal(await validateMacroRichText(valueOnlyWrapper, req), true);

  // A stale first read must not turn an existing macro into a false error.
  let reads = 0;
  const retryingReq = {
    payload: {
      find: async () => {
        reads += 1;
        return { docs: reads === 1 ? [] : [{ id: 'macro-1', key: 'phone' }] };
      },
    },
  } as any;
  assert.equal(await validateMacroRichText(richText, retryingReq), true);
  assert.equal(reads, 2);

  const missing = {
    root: {
      children: [
        {
          type: 'inlineBlock',
          fields: { blockType: 'macro', macro: 'macro-9' },
        },
      ],
    },
  };
  assert.match(String(await validateMacroRichText(missing, req)), /no longer exists/);

  // Tokens typed directly into rich text are checked too, not only inline
  // blocks, so a deleted macro cannot survive in a text node.
  const tokenRichText = {
    root: {
      children: [
        { type: 'paragraph', children: [{ type: 'text', text: 'Call {{macros-missing}}.' }] },
      ],
    },
  };
  assert.match(String(await validateMacroRichText(tokenRichText, req)), /Unknown macro token/);
});

test('every content collection primes a transaction before validating a save', async () => {
  const hooks = cmsCollectionCacheHooks('services');
  const operation = hooks.beforeOperation?.[0] as any;
  assert.equal(typeof operation, 'function');

  const calls: unknown[] = [];
  const req = {
    transactionID: 'tx-1',
    payload: {
      find: async (args: unknown) => {
        calls.push(args);
        return { docs: [] };
      },
    },
  };
  await operation({ operation: 'create', req });
  assert.equal(calls.length, 1);
  assert.equal((calls[0] as any).collection, 'services');

  // Updates start a transaction too, and their field validation can hit the
  // same first-command race as a create.
  await operation({ operation: 'update', req });
  assert.equal(calls.length, 2);
  assert.equal((calls[1] as any).collection, 'services');

  await operation({ operation: 'create', req: { ...req, transactionID: null } });
  await operation({ operation: 'update', req: { ...req, transactionID: null } });
  assert.equal(calls.length, 2);
});

test('the macro block merges into an existing blocks feature', () => {
  const merged = withMacroBlockFeature([
    { key: 'paragraph' },
    {
      key: 'blocks',
      serverFeatureProps: {
        blocks: [{ slug: 'mediaBlock' }, { slug: 'linkBlock' }],
        inlineBlocks: [],
      },
    },
  ]) as any[];

  const blocksFeatures = merged.filter((feature) => feature?.key === 'blocks');
  assert.equal(blocksFeatures.length, 1, 'Payload keeps only the last blocks feature');
  assert.deepEqual(
    blocksFeatures[0].serverFeatureProps.blocks.map((block: any) => block.slug),
    ['mediaBlock', 'linkBlock'],
  );
  assert.deepEqual(
    blocksFeatures[0].serverFeatureProps.inlineBlocks.map((block: any) => block.slug),
    ['macro'],
  );

  const again = withMacroBlockFeature(merged) as any[];
  const inline = again.find((feature) => feature?.key === 'blocks').serverFeatureProps.inlineBlocks;
  assert.equal(inline.filter((block: any) => block.slug === 'macro').length, 1);
});

test('the interceptor wires rich text and the admin token picker', () => {
  const rich = macroField({ name: 'body', type: 'richText' }) as any;
  assert.ok(rich.editor, 'rich text did not receive the macro editor');
  assert.equal(rich.custom.macroField, 'lexical');

  const text = macroTextField({ name: 'brand', required: true }) as any;
  assert.equal(text.custom.macroField, 'token');
  assert.equal(text.admin.components.Field, coreAdminComponents.macroTextField);

  const textarea = macroField({ name: 'summary', type: 'textarea' }) as any;
  assert.equal(textarea.custom.macroField, 'token');
  assert.equal(textarea.admin.components.Field, coreAdminComponents.macroTextField);
});

test('the plugin validates marked fields through tabs and nested fields only', async () => {
  const config = {
    collections: [
      {
        slug: 'example',
        fields: [
          {
            type: 'tabs',
            tabs: [
              {
                label: 'Content',
                fields: [
                  macroTextField({ name: 'brand', required: true }),
                  {
                    name: 'requiredRich',
                    type: 'richText',
                    editor: macroEditor(),
                    required: true,
                  },
                  { name: 'legacy', type: 'richText', editor: macroEditor() },
                  { name: 'plain', type: 'text' },
                ],
              },
            ],
          },
        ],
      },
    ],
    globals: [],
  } as unknown as Config;

  const assembled = macroValidationPlugin()(config) as Config;
  const collection = assembled.collections?.[0] as any;
  const brand = findField(collection.fields, 'brand');
  const requiredRich = findField(collection.fields, 'requiredRich');
  const legacy = findField(collection.fields, 'legacy');
  const plain = findField(collection.fields, 'plain');
  const req = requestWith(['phone']);

  assert.equal(await brand.validate('{{macros-phone}}', { req }), true);
  assert.match(String(await brand.validate('{{macros-missing}}', { req })), /Unknown/);
  // Replacing the field validator must not drop Payload's required check.
  assert.equal(await brand.validate(undefined, { req }), 'This field is required.');
  assert.equal(await brand.validate('   ', { req }), 'This field is required.');
  assert.equal(
    await requiredRich.validate({ root: { children: [] } }, { req }),
    'This field is required.',
  );
  // A rich-text field built with macroEditor() is detected even when it was not
  // migrated to macroRichText().
  assert.ok(legacy.validate, 'macroEditor rich text did not get macro validation');
  assert.match(
    String(
      await legacy.validate(
        {
          root: {
            children: [
              {
                type: 'inlineBlock',
                fields: { blockType: 'macro', macro: 'missing' },
              },
            ],
          },
        },
        { req },
      ),
    ),
    /no longer exists/,
  );
  // A plain text field is not macro-aware, so its braces are ordinary text.
  assert.equal(plain.validate, undefined);
});
