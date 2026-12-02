/**
 * Convert old rich-text values in macro-aware text fields to token strings.
 *
 * Fields were once Lexical only because macro text/textarea did not exist. A
 * field type change leaves stored Lexical objects behind, which text inputs
 * cannot edit and plain-string readers cannot show. This walker follows the
 * final field schema and rewrites just those values, preserving every Macro
 * inline block as its `{{macros-key}}` token.
 */
import type { Field, Payload } from 'payload';
import { lexicalToMacroText } from '../../lib/macros/text.js';
import { macroFieldKind } from '../plugins/macroValidation.js';

/** A patch of the top-level field names whose values changed. */
export type MacroTextPatch = Record<string, unknown>;

type Data = Record<string, unknown>;

/** Read a field's name without widening every Payload field variant. */
function fieldName(field: Field): string | undefined {
  return 'name' in field && typeof field.name === 'string' ? field.name : undefined;
}

/** Convert one text/textarea value, if it is still a Lexical document. */
function convertTokenField(
  field: Field & { name: string; type: 'text' | 'textarea' },
  data: Data,
  macroKeys: Map<string, string>,
): MacroTextPatch | null {
  const value = data[field.name];
  const converted = lexicalToMacroText(value, macroKeys);
  if (converted === null) return null;

  const text =
    field.type === 'text'
      ? converted.replace(/\s+/g, ' ').trim()
      : converted;
  return text === value ? null : { [field.name]: text };
}

/** Merge child patches into one patch, returning null when nothing changed. */
function merge(patches: (MacroTextPatch | null)[]): MacroTextPatch | null {
  const changed = patches.filter((patch): patch is MacroTextPatch => Boolean(patch));
  if (!changed.length) return null;
  return Object.assign({}, ...changed);
}

/**
 * Walk a field list over a document and return the converted values.
 *
 * The result is a patch rather than a whole document, so migrations do not
 * rewrite unrelated fields or fail a required-field check. Nested arrays and
 * blocks are replaced with their full converted array when one row changes.
 */
export function convertMacroTextFields(
  fields: Field[],
  data: Data,
  macroKeys: Map<string, string> = new Map(),
): MacroTextPatch | null {
  return merge(fields.map((field) => convertField(field, data, macroKeys)));
}

/** Walk one field, dispatching on its Payload shape. */
function convertField(
  field: Field,
  data: Data,
  macroKeys: Map<string, string>,
): MacroTextPatch | null {
  if (field.type === 'text' || field.type === 'textarea') {
    if (macroFieldKind(field) !== 'token') return null;
    const name = fieldName(field);
    if (!name) return null;
    return convertTokenField(field as Field & { name: string; type: 'text' | 'textarea' }, data, macroKeys);
  }

  if (field.type === 'tabs') {
    return merge(field.tabs.map((tab) => convertMacroTextFields(tab.fields, data, macroKeys)));
  }

  if (field.type === 'row' || field.type === 'collapsible') {
    return convertMacroTextFields(field.fields, data, macroKeys);
  }

  if (field.type === 'group') {
    const name = fieldName(field);
    if (!name) return null;
    const value = data[name];
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const child = convertMacroTextFields(field.fields, value as Data, macroKeys);
    return child ? { [name]: { ...(value as Data), ...child } } : null;
  }

  if (field.type === 'array') {
    const name = fieldName(field);
    if (!name) return null;
    const value = data[name];
    if (!Array.isArray(value)) return null;
    let changed = false;
    const rows = value.map((row) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
      const child = convertMacroTextFields(field.fields, row as Data, macroKeys);
      if (!child) return row;
      changed = true;
      return { ...(row as Data), ...child };
    });
    return changed ? { [name]: rows } : null;
  }

  if (field.type === 'blocks') {
    const name = fieldName(field);
    if (!name) return null;
    const value = data[name];
    if (!Array.isArray(value)) return null;
    const bySlug = new Map(
      field.blocks
        .filter((block) => typeof block !== 'string')
        .map((block) => [block.slug, block]),
    );
    let changed = false;
    const rows = value.map((row) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
      const record = row as Data;
      const block = bySlug.get(String(record.blockType ?? ''));
      if (!block) return row;
      const child = convertMacroTextFields(block.fields, record, macroKeys);
      if (!child) return row;
      changed = true;
      return { ...record, ...child };
    });
    return changed ? { [name]: rows } : null;
  }

  return null;
}

/** Macro document id to key, used to rebuild inline tokens. */
async function macroKeyLookup(payload: Payload): Promise<Map<string, string> | null> {
  try {
    const result = await payload.find({
      collection: 'macros' as any,
      limit: 1000,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    });
    const keys = new Map<string, string>();
    for (const doc of result.docs as Record<string, unknown>[]) {
      const key = typeof doc.key === 'string' ? doc.key.trim().toLowerCase() : '';
      if (key && doc.id !== undefined && doc.id !== null) keys.set(String(doc.id), key);
    }
    return keys;
  } catch (error) {
    // Never flatten with an empty lookup: that would drop every inline macro
    // from the converted copy. Leaving the old Lexical values in place keeps
    // the content intact and lets the next boot retry.
    console.error('[yourweb] Macro text migration skipped: could not read macros.', error);
    return null;
  }
}

/** Collection/global config shape used by the migration. */
type Migratable = {
  slug: string;
  fields: Field[];
  versions?: { drafts?: unknown };
};

/** Convert one collection, returning the number of documents updated. */
async function migrateCollection(
  payload: Payload,
  collection: Migratable,
  macroKeys: Map<string, string>,
): Promise<number> {
  let updated = 0;
  const hasDrafts = Boolean(collection.versions?.drafts);
  const modes = hasDrafts ? [false, true] : [false];

  for (const draft of modes) {
    const result = await payload
      .find({
        collection: collection.slug as any,
        draft,
        limit: 1000,
        pagination: false,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null);
    for (const doc of (result?.docs ?? []) as Record<string, unknown>[]) {
      const id = doc.id;
      if (id === undefined || id === null) continue;
      const patch = convertMacroTextFields(collection.fields, doc, macroKeys);
      if (!patch) continue;
      await payload.update({
        collection: collection.slug as any,
        id: id as any,
        data: patch as any,
        draft,
        depth: 0,
        overrideAccess: true,
      });
      updated += 1;
    }
  }

  return updated;
}

/** Convert one global, returning the number of versions updated. */
async function migrateGlobal(
  payload: Payload,
  global: Migratable,
  macroKeys: Map<string, string>,
): Promise<number> {
  let updated = 0;
  const hasDrafts = Boolean(global.versions?.drafts);
  const modes = hasDrafts ? [false, true] : [false];

  for (const draft of modes) {
    const doc = await payload
      .findGlobal({
        slug: global.slug as any,
        draft,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null);
    if (!doc) continue;
    const patch = convertMacroTextFields(global.fields, doc as Record<string, unknown>, macroKeys);
    if (!patch) continue;
    await payload.updateGlobal({
      slug: global.slug as any,
      data: patch as any,
      draft,
      depth: 0,
      overrideAccess: true,
    });
    updated += 1;
  }

  return updated;
}

/**
 * Rewrite stored Lexical values in every macro text/textarea field.
 *
 * Idempotent: once a field holds a string it is left untouched. Runs inside
 * core's startup migrations after the schema is built, so newly added macro
 * fields are included without a site-maintained list of field paths.
 */
export async function migrateMacroTextFields(payload: Payload): Promise<void> {
  const macroKeys = await macroKeyLookup(payload);
  if (!macroKeys) return;
  const collections = (payload.config.collections ?? []) as unknown as Migratable[];
  const globals = (payload.config.globals ?? []) as unknown as Migratable[];

  let updated = 0;
  for (const collection of collections) {
    updated += await migrateCollection(payload, collection, macroKeys);
  }
  for (const global of globals) {
    updated += await migrateGlobal(payload, global, macroKeys);
  }

  if (updated) {
    console.log(`[yourweb] Converted ${updated} stored rich-text value set(s) to macro text.`);
  }
}
