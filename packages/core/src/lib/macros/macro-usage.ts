/** Module for macro usage (lib/macros/macro-usage.ts). */
import type { Payload } from 'payload';
import { extractMacroKeys } from './validation.js';
import { normalizeMacroKey } from './macros.js';

/** MacroReference interface. */
export interface MacroReference {
  id: string | number;
  key: string;
}

/** MacroUsage interface. */
export interface MacroUsage {
  location: string;
  occurrences: number;
}

/** Runtime collections that cannot hold authored macro references. */
const SKIPPED_COLLECTIONS = new Set([
  'macros',
  'users',
  'form-submissions',
  'form-uploads',
  'search',
]);

/** titleCase. */
function titleCase(value: string): string {
  return value
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * relationMatches.
 * @param ref - The ref parameter.
 * @param macro - The macro parameter.
 */
function relationMatches(ref: unknown, macro: MacroReference): boolean {
  if (Array.isArray(ref)) return ref.some((item) => relationMatches(item, macro));
  if (ref === null || ref === undefined) return false;

  if (typeof ref === 'string' || typeof ref === 'number') {
    return String(ref) === String(macro.id);
  }

  if (typeof ref !== 'object') return false;
  const value = ref as Record<string, unknown>;

  if (value.id !== undefined && String(value.id) === String(macro.id)) return true;
  if (typeof value.key === 'string' && normalizeMacroKey(value.key) === macro.key) return true;
  if ('value' in value && relationMatches(value.value, macro)) return true;

  return false;
}

/**
 * inlineBlockMatches.
 * @param fields - The fields parameter.
 * @param macro - The macro parameter.
 */
function inlineBlockMatches(fields: Record<string, unknown>, macro: MacroReference): boolean {
  return fields.blockType === 'macro' && relationMatches(fields.macro, macro);
}

/** Finds every place inside one CMS document that references a macro through
 * a Lexical macro inline block. */
export function findMacroReferences(value: unknown, macro: MacroReference): string[] {
  const paths: string[] = [];

  const walk = (node: unknown, path: string) => {
    if (typeof node === 'string') {
      // Text/textarea fields store {{macros-key}} tokens directly. The delete
      // guard must see those as well as Lexical inline blocks.
      if (extractMacroKeys(node).includes(macro.key)) paths.push(path || 'text');
      return;
    }

    if (Array.isArray(node)) {
      node.forEach((item, index) => walk(item, `${path}[${index}]`));
      return;
    }

    if (!node || typeof node !== 'object') return;
    const object = node as Record<string, unknown>;

    if (object.type === 'inlineBlock' && object.fields && typeof object.fields === 'object') {
      const fields = object.fields as Record<string, unknown>;
      if (inlineBlockMatches(fields, macro)) paths.push(path || 'inline block');
    }

    for (const [key, child] of Object.entries(object)) {
      walk(child, path ? `${path}.${key}` : key);
    }
  };

  walk(value, '');
  return paths;
}

/** collectionLabel. */
function collectionLabel(config: {
  labels?: unknown;
  slug: string;
}): string {
  const labels = config.labels;
  if (typeof labels === 'string') return labels;
  if (labels && typeof labels === 'object' && 'plural' in labels) {
    const plural = (labels as { plural?: unknown }).plural;
    if (typeof plural === 'string') return plural;
  }
  return titleCase(config.slug);
}

/**
 * documentTitle.
 * @param doc - The doc parameter.
 * @param useAsTitle - The use as title parameter.
 */
function documentTitle(doc: Record<string, unknown>, useAsTitle?: string): string {
  const preferred = useAsTitle ? doc[useAsTitle] : undefined;
  const value = preferred ?? doc.title ?? doc.name ?? doc.question ?? doc.filename ?? doc.id;
  return typeof value === 'string' && value.trim() ? value.trim() : String(value ?? 'Untitled');
}

/** globalLabel. */
function globalLabel(config: { label?: unknown; slug: string }): string {
  return typeof config.label === 'string' ? config.label : titleCase(config.slug);
}

/**
 * Scans every content collection and global, including drafts, so a macro
 * cannot be deleted while any saved content still points at it.
 */
export async function findMacroUsages(
  payload: Payload,
  macro: MacroReference,
): Promise<MacroUsage[]> {
  const found = new Map<string, { location: string; paths: Set<string> }>();

  for (const collection of payload.config.collections) {
    const slug = collection.slug;
    if (SKIPPED_COLLECTIONS.has(slug) || slug.startsWith('payload-')) continue;

    const label = collectionLabel(collection);
    const useAsTitle =
      typeof collection.admin?.useAsTitle === 'string' ? collection.admin.useAsTitle : undefined;

    for (const draft of [false, true]) {
      let docs: Record<string, unknown>[];
      try {
        const result = await payload.find({
          collection: slug,
          depth: 0,
          draft,
          pagination: false,
          overrideAccess: true,
        });
        docs = result.docs as unknown as Record<string, unknown>[];
      } catch (error) {
        // Not every collection supports drafts. The published query above
        // still runs; a failed published query must abort the delete.
        if (draft) continue;
        throw error;
      }

      for (const doc of docs) {
        const paths = findMacroReferences(doc, macro);
        if (!paths.length) continue;

        const key = `${slug}:${String(doc.id)}`;
        const existing = found.get(key) ?? {
          location: `${label} — ${documentTitle(doc, useAsTitle)}`,
          paths: new Set<string>(),
        };
        paths.forEach((path) => existing.paths.add(path));
        found.set(key, existing);
      }
    }
  }

  for (const global of payload.config.globals) {
    const label = globalLabel(global);

    for (const draft of [false, true]) {
      let doc: Record<string, unknown> | null;
      try {
        doc = (await payload.findGlobal({
          slug: global.slug,
          depth: 0,
          draft,
          overrideAccess: true,
        })) as unknown as Record<string, unknown> | null;
      } catch (error) {
        if (draft) continue;
        throw error;
      }

      if (!doc) continue;
      const paths = findMacroReferences(doc, macro);
      if (!paths.length) continue;

      const key = `global:${global.slug}`;
      const existing = found.get(key) ?? {
        location: `${label} (global)`,
        paths: new Set<string>(),
      };
      paths.forEach((path) => existing.paths.add(path));
      found.set(key, existing);
    }
  }

  return [...found.values()]
    .map(({ location, paths }) => ({ location, occurrences: paths.size }))
    .sort((a, b) => a.location.localeCompare(b.location));
}
