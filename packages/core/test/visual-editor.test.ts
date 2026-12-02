import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isAllowedPveOrigin,
  isPveMessage,
  payloadEditable,
  PVE_MESSAGE_SOURCE,
  pve,
  resolveTargetOrigin,
  setVisualEditingEnabled,
} from '../src/lib/visual-editor/index.js';
import { createVisualEditorPlugin } from '../src/payload/plugins/visualEditor.js';
import { coreAdminComponents } from '../src/payload/components/paths.js';

test('payloadEditable builds field, scoped, and block attributes', () => {
  setVisualEditingEnabled(true);
  try {
    assert.deepEqual(payloadEditable('title', { label: 'Title' }), {
      'data-pve-path': 'title',
      'data-pve-label': 'Title',
    });

    const blockScope = pve.scope('layout.0');
    assert.deepEqual(blockScope('heading', { label: 'Heading' }), {
      'data-pve-path': 'layout.0.heading',
      'data-pve-label': 'Heading',
    });

    const linkScope = blockScope.scope('primaryLink');
    assert.deepEqual(linkScope('label'), {
      'data-pve-path': 'layout.0.primaryLink.label',
    });

    assert.deepEqual(
      pve.block({ path: 'layout', index: 2, blockType: 'cta', label: 'Call to Action' }),
      {
        'data-pve-block': 'layout',
        'data-pve-block-index': '2',
        'data-pve-block-type': 'cta',
        'data-pve-block-label': 'Call to Action',
      },
    );
  } finally {
    setVisualEditingEnabled(undefined);
  }
});

test('payloadEditable strips attributes when disabled', () => {
  setVisualEditingEnabled(false);
  try {
    assert.deepEqual(payloadEditable('title', { label: 'Title' }), {});
    assert.deepEqual(pve.block({ path: 'layout', index: 0, blockType: 'hero' }), {});
    assert.deepEqual(payloadEditable({ path: 'title', enabled: true }), {
      'data-pve-path': 'title',
    });
  } finally {
    setVisualEditingEnabled(undefined);
  }
});

test('protocol origin and message validation', () => {
  assert.equal(isAllowedPveOrigin('https://example.com', 'https://example.com/admin'), true);
  assert.equal(isAllowedPveOrigin('https://evil.com', 'https://example.com/admin'), false);
  assert.equal(isAllowedPveOrigin('null', 'https://example.com'), false);
  assert.equal(resolveTargetOrigin('https://example.com/api/core/draft/enable'), 'https://example.com');

  assert.equal(
    isPveMessage({ source: PVE_MESSAGE_SOURCE, type: 'PVE_READY' }),
    true,
  );
  assert.equal(isPveMessage({ source: 'other', type: 'PVE_READY' }), false);
  assert.equal(isPveMessage(null), false);
});

test('createVisualEditorPlugin attaches bridge to live-preview collections and globals without duplicates', async () => {
  const plugin = createVisualEditorPlugin();
  const result = await plugin({
    collections: [
      {
        slug: 'pages',
        admin: {
          livePreview: { url: '/preview' },
          components: {
            edit: {
              beforeDocumentControls: ['@/custom/Control#Control'],
            },
          },
        },
        fields: [],
      },
      {
        slug: 'users',
        fields: [],
      },
    ],
    globals: [
      {
        slug: 'settings',
        admin: {
          livePreview: { url: '/preview' },
        },
        fields: [],
      },
    ],
  } as any);

  const pagesControls = (result.collections?.[0]?.admin?.components?.edit as any)?.beforeDocumentControls;
  assert.deepEqual(pagesControls, ['@/custom/Control#Control', coreAdminComponents.visualEditorBridge]);

  const usersControls = (result.collections?.[1]?.admin?.components?.edit as any)?.beforeDocumentControls;
  assert.equal(usersControls, undefined);

  const settingsControls = (result.globals?.[0]?.admin?.components?.edit as any)?.beforeDocumentControls;
  assert.deepEqual(settingsControls, [coreAdminComponents.visualEditorBridge]);

  // Running a second time does not duplicate the bridge.
  const secondPass = await plugin(result as any);
  const pagesControlsAgain = (secondPass.collections?.[0]?.admin?.components?.edit as any)?.beforeDocumentControls;
  assert.deepEqual(pagesControlsAgain, ['@/custom/Control#Control', coreAdminComponents.visualEditorBridge]);
});
