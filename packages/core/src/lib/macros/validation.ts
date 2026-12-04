/** Save-time validation for macro-aware fields. */
import type { Payload, PayloadRequest } from 'payload';
import { normalizeMacroKey } from './macros.js';

/** The token form accepted in macro-aware text and textarea fields. */
const MACRO_TOKEN_PATTERN = /\{\{\s*macros-([a-z0-9][a-z0-9_-]*)\s*\}\}/gi;

/** A macro reference stored inside a Lexical inline macro block. */
export interface MacroReferenceValue {
  id?: string | number;
  key?: string;
}

/** Existing macro keys and ids for one request. */
export interface MacroIndex {
  keys: Set<string>;
  ids: Set<string>;
}

const macroIndexCache = new WeakMap<object, Promise<MacroIndex>>();

/** Read the committed macro collection, independent of the save transaction. */
async function readMacroIndex(payload: Payload): Promise<MacroIndex> {
  const result = await payload.find({
    collection: 'macros',
    depth: 0,
    limit: 10000,
    pagination: false,
    overrideAccess: true,
    // Deliberately no `req`: field validation inside a transaction can see a
    // snapshot that predates a macro committed by another request. A separate
    // read sees the committed collection and cannot be pulled into the save
    // transaction.
  });

  return {
    keys: new Set(result.docs.map((macro) => normalizeMacroKey(macro.key))),
    ids: new Set(result.docs.map((macro) => String(macro.id))),
  };
}

/** Extract every distinct macro key used by `{{macros-key}}` tokens. */
export function extractMacroKeys(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  const keys = new Set<string>();
  for (const match of value.matchAll(MACRO_TOKEN_PATTERN)) {
    const key = normalizeMacroKey(match[1]);
    if (key) keys.add(key);
  }
  return [...keys];
}

/** Load every macro key and id once per request. */
export async function loadMacroIndex(req: PayloadRequest): Promise<MacroIndex> {
  const cached = macroIndexCache.get(req as unknown as object);
  if (cached) return cached;

  const payload = req?.payload as Payload | undefined;
  const loading = payload
    ? readMacroIndex(payload)
    : Promise.resolve({ keys: new Set<string>(), ids: new Set<string>() });

  macroIndexCache.set(req as unknown as object, loading);
  return loading;
}

/**
 * Re-read the macro collection when a reference was not found in the cached
 * index. A macro save that committed between two field validators could leave
 * the first read stale; a second independent read settles it before a false
 * "macro no longer exists" error reaches the editor.
 */
async function refreshMacroIndex(req: PayloadRequest): Promise<MacroIndex> {
  const payload = req?.payload as Payload | undefined;
  if (!payload) return { keys: new Set<string>(), ids: new Set<string>() };
  const fresh = readMacroIndex(payload);
  macroIndexCache.set(req as unknown as object, fresh);
  return fresh;
}


/** Validate every `{{macros-key}}` token in a text or textarea value. */
export async function validateMacroTokens(
  value: unknown,
  req: PayloadRequest,
): Promise<true | string> {
  const keys = extractMacroKeys(value);
  if (!keys.length) return true;

  let index = await loadMacroIndex(req);
  let missing = keys.filter((key) => !index.keys.has(key));
  if (missing.length) {
    index = await refreshMacroIndex(req);
    missing = keys.filter((key) => !index.keys.has(key));
  }
  if (!missing.length) return true;

  const tokens = missing.map((key) => `{{macros-${key}}}`).join(', ');
  return `Unknown macro ${missing.length === 1 ? 'token' : 'tokens'}: ${tokens}. Create the macro or remove the token before saving.`;
}

/** Read macro references out of a Lexical inline macro block. */
function referenceValues(value: unknown): MacroReferenceValue[] {
  if (Array.isArray(value)) return value.flatMap(referenceValues);
  if (typeof value === 'string' || typeof value === 'number') return [{ id: value }];
  if (!value || typeof value !== 'object') return [];

  const record = value as Record<string, unknown>;

  // The admin form can send a relationship as `{ relationTo, value }` even
  // when an API read returns the bare id. Treat that wrapper as the reference
  // it contains; otherwise a valid block looked empty and failed as if its
  // macro had been deleted.
  if ('relationTo' in record) {
    const relation = record.relationTo;
    const targets = Array.isArray(relation) ? relation : [relation];
    if (targets.some((target) => String(target) === 'macros') && 'value' in record) {
      return referenceValues(record.value);
    }
  }

  const reference: MacroReferenceValue = {};
  if (record.id !== undefined && record.id !== null) reference.id = String(record.id);
  if (typeof record.key === 'string' && record.key.trim()) reference.key = record.key;
  if (Object.keys(reference).length) return [reference];

  // Some form states keep only the relationship's `value`. A populated macro
  // document has `id` and/or `key`, so reaching here with only `value` means
  // the wrapper is still unflattened.
  if ('value' in record) return referenceValues(record.value);
  return [];
}

/** Collect every inline macro block reference in a Lexical value. */
export function collectMacroReferences(value: unknown): MacroReferenceValue[][] {
  const references: MacroReferenceValue[][] = [];

  const walk = (node: unknown) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (!node || typeof node !== 'object') return;

    const object = node as Record<string, unknown>;
    if (object.type === 'inlineBlock' && object.fields && typeof object.fields === 'object') {
      const fields = object.fields as Record<string, unknown>;
      if (fields.blockType === 'macro') {
        references.push(referenceValues(fields.macro));
      }
    }

    Object.values(object).forEach(walk);
  };

  walk(value);
  return references;
}

/** Collect every `{{macros-key}}` token from string values at any depth. */
function collectTokenKeys(value: unknown): string[] {
  const keys = new Set<string>();
  const walk = (node: unknown) => {
    if (typeof node === 'string') {
      extractMacroKeys(node).forEach((key) => keys.add(key));
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (!node || typeof node !== 'object') return;
    Object.values(node as Record<string, unknown>).forEach(walk);
  };
  walk(value);
  return [...keys];
}

/** Validate every inline macro block and typed token in a rich-text value. */
export async function validateMacroRichText(
  value: unknown,
  req: PayloadRequest,
): Promise<true | string> {
  const references = collectMacroReferences(value);
  const tokenKeys = collectTokenKeys(value);
  if (!references.length && !tokenKeys.length) return true;

  let index = await loadMacroIndex(req);
  const missingReference = (reference: MacroReferenceValue) =>
    !(
      (reference.id !== undefined && index.ids.has(String(reference.id))) ||
      (reference.key !== undefined && index.keys.has(normalizeMacroKey(reference.key)))
    );
  let missingBlocks = references.filter(
    (group) => !group.length || !group.some((reference) => !missingReference(reference)),
  );
  let missingTokens = tokenKeys.filter((key) => !index.keys.has(key));

  if (missingBlocks.length || missingTokens.length) {
    index = await refreshMacroIndex(req);
    missingBlocks = references.filter(
      (group) => !group.length || !group.some((reference) => !missingReference(reference)),
    );
    missingTokens = tokenKeys.filter((key) => !index.keys.has(key));
  }

  const errors: string[] = [];
  if (missingBlocks.length) {
    errors.push(
      `This field contains ${missingBlocks.length} macro ${missingBlocks.length === 1 ? 'block' : 'blocks'} whose macro no longer exists. Choose another macro or remove the block before saving.`,
    );
  }
  if (missingTokens.length) {
    const tokens = missingTokens.map((key) => `{{macros-${key}}}`).join(', ');
    errors.push(
      `Unknown macro ${missingTokens.length === 1 ? 'token' : 'tokens'}: ${tokens}. Create the macro or remove the token before saving.`,
    );
  }
  return errors.length ? errors.join(' ') : true;
}
