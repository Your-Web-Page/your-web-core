import assert from 'node:assert/strict';
import test from 'node:test';
import {
  blockEditingAttributes,
  fieldEditingAttributes,
} from '../src/lib/visual-editor/editable';
import {
  isVisualEditingMessage,
  selectionKey,
  VISUAL_EDITING_SOURCE,
} from '../src/lib/visual-editor/protocol';
import {
  blockFieldPermissions,
  fieldPermissionsAtPath,
  fieldPermissionsForScope,
  resolveBlockTarget,
  resolveDrawerPermissions,
} from '../src/lib/visual-editor/resolve-block-target';
import { readSelection } from '../src/lib/visual-editor/VisualEditing';
import type { Config, Plugin } from 'payload';
import { coreAdminComponents } from '../src/payload/components/paths';
import { createVisualEditorPlugin } from '../src/payload/plugins/visualEditor';

/** Apply a plugin synchronously; this one never returns a promise. */
function apply(plugin: Plugin, config: any): any {
  return plugin(config as Config);
}

test('only draft previews annotate blocks and fields', () => {
  assert.deepEqual(
    blockEditingAttributes({ field: 'layout', index: 2, blockType: 'hero', label: 'Hero' }),
    {
      'data-pve-block': 'layout',
      'data-pve-index': '2',
      'data-pve-type': 'hero',
      'data-pve-label': 'Hero',
    },
  );
  assert.deepEqual(
    blockEditingAttributes({ field: 'layout', index: 2, blockType: 'hero', enabled: false }),
    {},
  );
  assert.deepEqual(blockEditingAttributes({ field: '', index: 0, blockType: 'hero' }), {});
  assert.deepEqual(blockEditingAttributes({ field: 'layout', index: -1, blockType: 'hero' }), {});
  assert.deepEqual(blockEditingAttributes({ field: 'layout', index: 1.5, blockType: 'hero' }), {});
  assert.deepEqual(fieldEditingAttributes({ name: 'title', label: 'Title' }), {
    'data-pve-field': 'title',
    'data-pve-field-label': 'Title',
  });
  assert.deepEqual(fieldEditingAttributes({ name: 'title', enabled: false }), {});
});

test('the protocol ignores unrelated window messages', () => {
  assert.equal(isVisualEditingMessage(null), false);
  assert.equal(isVisualEditingMessage({ type: 'ready' }), false);
  assert.equal(isVisualEditingMessage({ source: 'something-else', type: 'ready' }), false);
  assert.equal(isVisualEditingMessage({ source: VISUAL_EDITING_SOURCE, type: 'unknown' }), false);
  assert.equal(
    isVisualEditingMessage({
      source: VISUAL_EDITING_SOURCE,
      type: 'select',
      selection: { field: 'layout', index: 0, blockType: 'hero' },
    }),
    true,
  );
  assert.equal(
    isVisualEditingMessage({ source: VISUAL_EDITING_SOURCE, type: 'init', enabled: true }),
    true,
  );
  assert.equal(isVisualEditingMessage({ source: VISUAL_EDITING_SOURCE, type: 'saved' }), true);
  assert.equal(
    isVisualEditingMessage({ source: VISUAL_EDITING_SOURCE, type: 'editor-ready' }),
    true,
  );
  assert.equal(
    isVisualEditingMessage({ source: VISUAL_EDITING_SOURCE, type: 'editor-size', height: 360 }),
    true,
  );
  assert.equal(isVisualEditingMessage({ source: VISUAL_EDITING_SOURCE, type: 'close-request' }), true);
  assert.equal(
    isVisualEditingMessage({ source: VISUAL_EDITING_SOURCE, type: 'dirty', dirty: true }),
    true,
  );
  assert.equal(isVisualEditingMessage({ source: VISUAL_EDITING_SOURCE, type: 'closed' }), true);
  assert.equal(selectionKey({ field: 'layout', index: 3 }), 'layout.3');
});

const fields = [
  {
    name: 'title',
    type: 'text',
  },
  {
    name: 'layout',
    type: 'blocks',
    blocks: [
      {
        slug: 'hero',
        labels: { singular: 'Hero' },
        fields: [
          { name: 'title', type: 'text' },
          { name: 'eyebrow', type: 'text' },
        ],
      },
      {
        slug: 'content',
        fields: [{ name: 'content', type: 'richText' }],
      },
      {
        slug: 'cta',
        labels: { singular: 'Call to action' },
        fields: [
          {
            type: 'collapsible',
            label: 'Supporting copy',
            fields: [
              { name: 'eyebrow', type: 'text' },
              { name: 'text', type: 'textarea' },
            ],
          },
        ],
      },
    ],
  },
  {
    name: 'sections',
    type: 'group',
    fields: [
      {
        name: 'layout',
        type: 'blocks',
        blocks: [{ slug: 'cta', fields: [{ name: 'title', type: 'text' }] }],
      },
    ],
  },
  { name: 'id', type: 'text' },
] as any;

test('a picked block resolves to the row and schema path Payload renders', () => {
  const target = resolveBlockTarget(
    fields,
    { field: 'layout', index: 4, blockType: 'hero' },
    'pages',
  );

  assert.ok(target);
  assert.equal(target.fieldPath, 'layout');
  assert.equal(target.fieldName, 'layout');
  assert.equal(target.blockType, 'hero');
  assert.equal(target.parentPath, 'layout.4');
  assert.equal(target.parentSchemaPath, 'pages.layout.hero');
  assert.equal(target.label, 'Hero');
  assert.deepEqual(
    target.fields.map((field) => (field as { name?: string }).name),
    ['title', 'eyebrow'],
  );

  const label = resolveBlockTarget(fields, { field: 'layout', index: 0, blockType: 'content' }, 'pages');
  assert.equal(label?.label, 'Content');
});

test('a field inside a block narrows the drawer and nested blocks keep their group path', () => {
  const narrowed = resolveBlockTarget(
    fields,
    { field: 'layout', index: 1, blockType: 'hero', fieldName: 'eyebrow' },
    'pages',
  );
  assert.ok(narrowed);
  assert.deepEqual(
    narrowed.fields.map((field) => (field as { name?: string }).name),
    ['eyebrow'],
  );
  assert.equal(narrowed.label, 'Eyebrow in Hero');

  const nested = resolveBlockTarget(
    fields,
    { field: 'sections.layout', index: 2, blockType: 'cta' },
    'pages',
  );
  assert.ok(nested);
  assert.equal(nested.fieldPath, 'sections.layout');
  assert.equal(nested.fieldName, 'layout');
  assert.equal(nested.parentPath, 'sections.layout.2');
  assert.equal(nested.parentSchemaPath, 'pages.sections.layout.cta');
});

test('a field inside a collapsible resolves to that field', () => {
  const nested = resolveBlockTarget(
    fields,
    { field: 'layout', index: 0, blockType: 'cta', fieldName: 'text' },
    'pages',
  );
  assert.ok(nested);
  assert.deepEqual(
    nested.fields.map((field) => (field as { name?: string }).name),
    ['text'],
  );
  assert.equal(nested.label, 'Text in Call to action');
  // The collapsible has no name, so its values and permissions stay on the
  // block row; no extra scope is involved.
  assert.equal(nested.permissionsScope, undefined);
});

test('a document detail field resolves against the root document form', () => {
  const target = resolveBlockTarget(
    fields,
    { field: 'document', index: 0, blockType: 'posts', fieldName: 'title' },
    'posts',
  );
  assert.ok(target);
  assert.equal(target.fieldPath, '');
  assert.equal(target.parentPath, '');
  assert.equal(target.parentSchemaPath, 'posts');
  assert.equal(target.label, 'Title in Posts');
  assert.deepEqual(
    target.fields.map((field) => (field as { name?: string }).name),
    ['title'],
  );

  const whole = resolveBlockTarget(fields, { field: 'document', index: 0, blockType: 'posts' }, 'posts');
  // The document editor omits Payload's own bookkeeping fields.
  assert.equal(whole?.fields.length, fields.length - 1);
  assert.ok(!whole?.fields.some((field) => (field as { name?: string }).name === 'id'));
  assert.equal(
    resolveBlockTarget(
      fields,
      { field: 'document', index: 0, blockType: 'posts', fieldName: 'missing' },
      'posts',
    ),
    null,
  );
});

test('the drawer renders the clicked block under its own field permissions', () => {
  const blocksPermissions = {
    read: true,
    create: true,
    update: true,
    blocks: {
      hero: { fields: { title: { read: true, update: true } } },
    },
  };

  // RenderFields needs the block's field-level map, not the blocks field's own
  // permissions, or it treats every field as unreadable and renders nothing.
  assert.deepEqual(blockFieldPermissions(blocksPermissions, 'hero'), {
    title: { read: true, update: true },
  });
  assert.equal(blockFieldPermissions(true, 'hero'), true);
  assert.equal(blockFieldPermissions({ blocks: true }, 'hero'), true);
  assert.deepEqual(blockFieldPermissions({ blocks: { fields: { title: true } } }, 'hero'), {
    title: true,
  });
  assert.equal(blockFieldPermissions(undefined, 'hero'), undefined);
  assert.equal(blockFieldPermissions('nope', 'hero'), undefined);

  // Permissions are sanitized to `true` when every block and field is allowed;
  // that must reach RenderFields as full access, not as an empty drawer.
  assert.equal(blockFieldPermissions({ blocks: true, read: true }, 'hero'), true);
  // Payload keeps a read-only blocks field visible and read-only instead of
  // hiding its inputs, so the drawer needs the same field map.
  assert.deepEqual(blockFieldPermissions({ read: true }, 'hero'), { read: true });
  assert.equal(blockFieldPermissions({ read: true, create: true, update: true }, 'hero'), undefined);
});

test('field permissions are read along the blocks field path', () => {
  const blocksField = { blocks: { hero: { fields: { title: { read: true, update: true } } } } };

  // A fully allowed document is sanitized to `true`, not a field map.
  assert.equal(fieldPermissionsAtPath(true, 'layout'), true);
  assert.deepEqual(fieldPermissionsAtPath({ layout: blocksField }, 'layout'), blocksField);
  // Groups nest their children under the group field's own `fields` map.
  assert.equal(fieldPermissionsAtPath({ sections: { fields: { layout: true } } }, 'sections.layout'), true);
  assert.equal(fieldPermissionsAtPath({ sections: true }, 'sections.layout'), true);
  assert.deepEqual(
    fieldPermissionsAtPath({ sections: { fields: { layout: blocksField } } }, 'sections.layout'),
    blocksField,
  );

  assert.equal(fieldPermissionsAtPath(undefined, 'layout'), undefined);
  assert.equal(fieldPermissionsAtPath({}, 'layout'), undefined);
  assert.equal(fieldPermissionsAtPath({ layout: false }, 'layout'), false);
  assert.equal(fieldPermissionsAtPath({}, 'constructor'), undefined);
  assert.equal(fieldPermissionsAtPath(true, ''), undefined);
});

test('the drawer tells loading, ready and denied apart', () => {
  assert.deepEqual(resolveDrawerPermissions(undefined, 'layout', 'hero'), { status: 'loading' });
  assert.deepEqual(resolveDrawerPermissions(null, 'layout', 'hero'), { status: 'loading' });

  // The document's fields sanitized to `true` is the full-access shape.
  assert.deepEqual(resolveDrawerPermissions({ fields: true }, 'layout', 'hero'), {
    status: 'ready',
    permissions: true,
  });
  assert.deepEqual(
    resolveDrawerPermissions(
      { fields: { layout: { blocks: { hero: { fields: { title: true } } } } } },
      'layout',
      'hero',
    ),
    { status: 'ready', permissions: { title: true } },
  );

  // Permissions are loaded but this block yields no readable field map; that
  // must not look like a drawer that is still loading.
  assert.deepEqual(resolveDrawerPermissions({ fields: {} }, 'layout', 'hero'), {
    status: 'denied',
  });
  assert.deepEqual(resolveDrawerPermissions({ fields: { layout: false } }, 'layout', 'hero'), {
    status: 'denied',
  });

  // Detail pages render the document's root fields, not a block row.
  assert.deepEqual(resolveDrawerPermissions({ fields: true }, '', 'posts'), {
    status: 'ready',
    permissions: true,
  });
  assert.deepEqual(resolveDrawerPermissions({ fields: { title: true } }, '', 'posts'), {
    status: 'ready',
    permissions: { title: true },
  });
  assert.deepEqual(resolveDrawerPermissions({ fields: {} }, '', 'posts'), { status: 'denied' });
});

test('scoped permissions render a named container\'s children', () => {
  const permissions = { group: { fields: { text: { read: true, update: true } } } };
  assert.deepEqual(fieldPermissionsForScope(permissions, 'group'), {
    text: { read: true, update: true },
  });
  assert.equal(fieldPermissionsForScope(permissions, 'missing'), permissions);
  assert.equal(fieldPermissionsForScope(true, 'group'), true);
});

function fakeElement(attributes: Record<string, string | null>): HTMLElement {
  return {
    getAttribute: (name: string) => attributes[name] ?? null,
  } as unknown as HTMLElement;
}

test('the preview only reads complete, valid block annotations', () => {
  const full = { 'data-pve-block': 'layout', 'data-pve-type': 'hero', 'data-pve-index': '2' };

  assert.deepEqual(readSelection(fakeElement(full)), {
    field: 'layout',
    blockType: 'hero',
    index: 2,
  });
  assert.deepEqual(readSelection(fakeElement({ ...full, 'data-pve-label': 'Hero' })), {
    field: 'layout',
    blockType: 'hero',
    index: 2,
    label: 'Hero',
  });

  assert.equal(readSelection(fakeElement({})), null);
  assert.equal(
    readSelection(fakeElement({ 'data-pve-block': 'layout', 'data-pve-type': 'hero' })),
    null,
  );
  for (const badIndex of ['', '   ', '-1', '1.5', 'abc']) {
    assert.equal(readSelection(fakeElement({ ...full, 'data-pve-index': badIndex })), null);
  }
  assert.deepEqual(readSelection(fakeElement({ ...full, 'data-pve-index': '0' })), {
    field: 'layout',
    blockType: 'hero',
    index: 0,
  });
});

test('unknown blocks, fields and documents resolve to nothing', () => {
  assert.equal(resolveBlockTarget(fields, { field: 'layout', index: 0, blockType: 'nope' }, 'pages'), null);
  assert.equal(resolveBlockTarget(fields, { field: 'missing', index: 0, blockType: 'hero' }, 'pages'), null);
  assert.equal(
    resolveBlockTarget(fields, { field: 'layout', index: 0, blockType: 'hero', fieldName: 'nope' }, 'pages'),
    null,
  );
  assert.equal(resolveBlockTarget(fields, { field: 'title', index: 0, blockType: 'hero' }, 'pages'), null);
  assert.equal(resolveBlockTarget(fields, { field: 'layout', index: 0, blockType: 'hero' }, ''), null);
});

test('the preview accepts the save and refresh messages the editor sends', () => {
  for (const type of ['saved', 'refresh', 'closed', 'editor-ready']) {
    assert.equal(isVisualEditingMessage({ source: VISUAL_EDITING_SOURCE, type }), true, type);
  }
  assert.equal(isVisualEditingMessage({ source: 'other', type: 'refresh' }), false);
  assert.equal(isVisualEditingMessage({ source: VISUAL_EDITING_SOURCE, type: 'reload' }), false);
  assert.equal(isVisualEditingMessage(null), false);
});

test('the plugin attaches the bridge only where live preview exists', () => {
  const bridge = coreAdminComponents.visualEditorBridge;
  const config = {
    collections: [
      { slug: 'pages', fields: [], admin: { livePreview: { url: '/preview' } } },
      { slug: 'users', fields: [], admin: {} },
    ],
    globals: [
      { slug: 'footer', fields: [], admin: {} },
      { slug: 'settings', fields: [], admin: {} },
    ],
  } as any;

  const attached = apply(createVisualEditorPlugin(), config);
  assert.deepEqual(attached.collections[0].admin.components.edit.beforeDocumentControls, [bridge]);
  assert.equal(attached.collections[1].admin.components, undefined);
  // Core installs live preview globally, so a global without its own config
  // still belongs to the editor's reach when that flag is set.
  assert.equal(attached.globals[0].admin.components, undefined);

  const withLivePreview = apply(createVisualEditorPlugin(), {
    ...config,
    admin: { livePreview: { url: '/preview' } },
  });
  assert.deepEqual(withLivePreview.globals[0].admin.components.edit.beforeDocumentControls, [bridge]);

  // Running the plugin twice never renders two bridges.
  const twice = apply(createVisualEditorPlugin(), attached);
  assert.deepEqual(twice.collections[0].admin.components.edit.beforeDocumentControls, [bridge]);

  const off = apply(createVisualEditorPlugin({ enabled: false }), config);
  assert.equal(off.collections[0].admin.components, undefined);

  const allowlisted = apply(createVisualEditorPlugin({ globals: ['footer'] }), config);
  assert.deepEqual(allowlisted.globals[0].admin.components.edit.beforeDocumentControls, [bridge]);
  assert.equal(allowlisted.globals[1].admin.components, undefined);
});

