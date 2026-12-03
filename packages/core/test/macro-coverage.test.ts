import assert from 'node:assert/strict';
import test from 'node:test';
import type { Field } from 'payload';
import { coreCollections, coreGlobals } from '../src/payload/site-defaults';
import { createSettings } from '../src/payload/globals/Settings';
import { createSiteCollection } from '../src/payload/site-collections';
import { macroFieldKind } from '../src/payload/plugins/macroValidation';
import { configureFixtureSite } from './fixtures/site';

// Settings is generated from the declared groups, so the fixture site must be
// in place before it is built.
configureFixtureSite();

/** One text-bearing field and whether it opted into macros. */
type Audited = {
  path: string;
  type: string;
  macroAware: boolean;
  /** A plain address built with urlField, which is not editorial copy. */
  plainUrl: boolean;
};

const TEXT_TYPES = new Set(['text', 'textarea', 'richText']);

/** Every text-bearing field in a field tree, with its dotted path. */
function audit(fields: Field[], base = '', found: Audited[] = []): Audited[] {
  for (const field of fields) {
    const shape = field as Field & {
      name?: string;
      fields?: Field[];
      tabs?: Array<{ fields?: Field[] }>;
      blocks?: Array<string | { slug?: string; fields?: Field[] }>;
    };
    const path = shape.name ? (base ? `${base}.${shape.name}` : shape.name) : base;
    if (TEXT_TYPES.has(field.type)) {
      found.push({
        path,
        type: field.type,
        macroAware: macroFieldKind(field) !== undefined,
        plainUrl: field.custom?.urlField === true,
      });
    }
    if (Array.isArray(shape.fields)) audit(shape.fields, path, found);
    for (const tab of shape.tabs ?? []) audit(tab.fields ?? [], path, found);
    for (const block of shape.blocks ?? []) {
      if (typeof block === 'string') continue;
      audit(
        block.fields ?? [],
        path ? `${path}.${block.slug}` : String(block.slug ?? ''),
        found,
      );
    }
  }
  return found;
}

const schemas = [
  ...coreCollections.map((collection) => ({
    label: collection.slug,
    fields: collection.fields,
  })),
  ...coreGlobals.map((global) => ({ label: global.slug, fields: global.fields })),
  { label: 'settings', fields: createSettings().fields },
  {
    label: 'site-collection',
    fields: createSiteCollection({ slug: 'press', label: 'Press' }).fields,
  },
  {
    label: 'site-collection-minimal',
    fields: createSiteCollection({
      slug: 'tags',
      label: 'Tags',
      defaults: 'minimal',
    }).fields,
  },
];

/**
 * Values that address or identify content instead of reading as copy: a URL
 * marked as one, a macro's own key and value, the canonical domain and an
 * account name. Everything else an editor types is editorial copy and offers
 * the macro editor or tokens.
 */
const STRUCTURAL = new Set([
  'macros:title',
  'macros:key',
  'macros:value',
  'media:acquireLicensePage',
  // System records, not site copy: audience and delivery metadata.
  'newsletter-subscribers:name',
  'newsletter-subscribers:source',
  'webhooks:name',
  'webhooks:url',
  'webhooks:description',
  'webhooks:lastError',
  'webhook-deliveries:collectionSlug',
  'webhook-deliveries:globalSlug',
  'webhook-deliveries:documentId',
  'webhook-deliveries:responseBody',
  'webhook-deliveries:error',
  'settings:domain',
  'users:name',
]);

function isStructural(schema: string, path: string): boolean {
  if (STRUCTURAL.has(`${schema}:${path}`)) return true;
  // A slug is a URL segment.
  if (/(^|\.)slug$/.test(path)) return true;
  // Section routes are URL segments too.
  return schema === 'settings' && /^contentRoutes\.[^.]+\.slug$/.test(path);
}

test('every core text field offers the macro editor or macro tokens', () => {
  const audited = schemas.flatMap(({ label, fields }) =>
    audit(fields).map((field) => ({ schema: label, ...field })),
  );
  assert.ok(audited.length > 40, 'the field walk found no core text fields');

  const unmarked = audited
    .filter(
      (field) =>
        !field.macroAware && !field.plainUrl && !isStructural(field.schema, field.path),
    )
    .map((field) => `${field.schema}:${field.path} (${field.type})`);

  assert.deepEqual(
    unmarked,
    [],
    `Text fields that do not accept macros:\n${unmarked.join('\n')}`,
  );
});

test('core rich text always offers the inline macro block', () => {
  const richText = schemas.flatMap(({ label, fields }) =>
    audit(fields)
      .filter((field) => field.type === 'richText')
      .map((field) => `${label}:${field.path}:${String(field.macroAware)}`),
  );
  assert.ok(richText.length > 0);
  for (const entry of richText) {
    assert.match(entry, /:true$/, `${entry} is missing the macro block`);
  }
});
