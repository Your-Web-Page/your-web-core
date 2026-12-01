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

  const loading = (async () => {
    const payload = req?.payload as Payload | undefined;
    if (!payload) return { keys: new Set<string>(), ids: new Set<string>() };

    const result = await payload.find({
      collection: 'macros',
      depth: 0,
      limit: 10000,
      pagination: false,
      overrideAccess: true,
    });

    return {
      keys: new Set(result.docs.map((macro) => normalizeMacroKey(macro.key))),
      ids: new Set(result.docs.map((macro) => String(macro.id))),
    };
  })();

  macroIndexCache.set(req as unknown as object, loading);
  return loading;
}


/** Validate every `{{macros-key}}` token in a text or textarea value. */
export async function validateMacroTokens(
  value: unknown,
  req: PayloadRequest,
): Promise<true | string> {
  const keys = extractMacroKeys(value);
  if (!keys.length) return true;

  const index = await loadMacroIndex(req);
  const missing = keys.filter((key) => !index.keys.has(key));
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
  const reference: MacroReferenceValue = {};
  if (record.id !== undefined && record.id !== null) reference.id = String(record.id);
  if (typeof record.key === 'string' && record.key.trim()) reference.key = record.key;
  return Object.keys(reference).length ? [reference] : [];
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

  const index = await loadMacroIndex(req);
  const missingBlocks = references.filter((group) => {
    if (!group.length) return true;
    return !group.some(
      (reference) =>
        (reference.id !== undefined && index.ids.has(String(reference.id))) ||
        (reference.key !== undefined && index.keys.has(normalizeMacroKey(reference.key))),
    );
  });
  const missingTokens = tokenKeys.filter((key) => !index.keys.has(key));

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
