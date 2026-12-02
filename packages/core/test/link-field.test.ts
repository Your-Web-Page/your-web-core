import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultLinkCollections, linkField } from '../src/payload/fields/link.js';
import { configureFixtureSite } from './fixtures/site.js';

configureFixtureSite();

/** Find a nested field by name. */
function field(fields: any[], name: string): any {
  for (const candidate of fields) {
    if (candidate.name === name) return candidate;
    if (Array.isArray(candidate.fields)) {
      const nested = field(candidate.fields, name);
      if (nested) return nested;
    }
  }
  return null;
}

test('the default link field targets core pages and sections', () => {
  const built = linkField({ name: 'primaryLink', label: 'Primary link' });
  assert.equal((built as any).name, 'primaryLink');
  assert.deepEqual(
    field(built.fields as any[], 'internal').relationTo,
    defaultLinkCollections(),
  );
  assert.deepEqual(
    field(built.fields as any[], 'section').options.map((option: any) => option.value),
    ['projects', 'posts', 'services', 'testimonials', 'faqs'],
  );
});

test('a site can pass its own group collections and section options', () => {
  const built = linkField({
    collections: ['pages', 'press', 'team'],
    sections: [{ label: 'Press room', value: 'press-room' }],
  });
  assert.deepEqual(field(built.fields as any[], 'internal').relationTo, [
    'pages',
    'press',
    'team',
  ]);
  assert.deepEqual(field(built.fields as any[], 'section').options, [
    { label: 'Press room', value: 'press-room' },
  ]);
});

test('optional link fields keep the enable checkbox and label controls', () => {
  const built = linkField({ name: 'link', optional: true, withLabel: false });
  assert.ok(field(built.fields as any[], 'enabled'));
  assert.equal(field(built.fields as any[], 'label'), null);
});

test('link labels are macro text and custom URLs keep the macro rich editor', () => {
  const built = linkField({ name: 'link' });
  const label = field(built.fields as any[], 'label');
  const url = field(built.fields as any[], 'url');

  assert.equal(label.type, 'text');
  assert.equal(label.custom.macroField, 'token');
  assert.equal(url.type, 'richText');
  assert.equal(url.custom.macroField, 'lexical');
});
