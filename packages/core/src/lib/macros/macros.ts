/** Module for macros (lib/macros/macros.ts). */
import { getServerSideURL } from '../http/get-url.js';
import { telHref } from '../site/contact.js';

/** MacroDefinition interface. */
export interface MacroDefinition {
  id?: string | number;
  key: string;
  title?: string;
  value: string;
  url?: string | null;
  newTab?: boolean;
}

/** MacroMap type. */
export type MacroMap = Record<string, MacroDefinition>;

/** Allowed pattern for CMS macro keys: lowercase alphanumeric with hyphens or underscores. */
export const MACRO_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;

/** Normalize a raw macro key string by trimming and lowercasing it. */
export function normalizeMacroKey(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * Turns a site-relative href into a full site URL. Macros are used in emails,
 * social posts and page content, where `/contact` alone is meaningless, so the
 * configured public origin is prefixed. External, `tel:` and `mailto:` links
 * are returned untouched, and the href is left as-is when no site URL is set.
 */
export function absoluteMacroHref(href: string): string {
  const url = href.trim();
  if (!url) return url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//')) return url;

  const base = getServerSideURL();
  if (!base) return url;
  if (url.startsWith('#') || url.startsWith('?')) return `${base}/${url}`;
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
}

/** Return true if the given value is a safe relative, http(s), mailto, or tel URL. */
export function isSafeMacroHref(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const url = value.trim();
  return /^(https?:\/\/|mailto:|tel:|\/)/i.test(url);
}

const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;

/**
 * Phone and email links are derived from the current macro value, so editing
 * the number or address in one place cannot leave an inline link pointing at
 * a previous value. A non-tel/mailto URL is used as entered.
 */
export function macroHref(
  macro: Pick<MacroDefinition, 'value' | 'url'> & { key?: string },
): string | null {
  if (!isSafeMacroHref(macro.url)) return null;
  const url = macro.url.trim();

  if (/^tel:/i.test(url)) {
    const href = telHref(macro.value);
    return /^tel:\+?\d{7,}$/.test(href) ? href : null;
  }

  if (/^mailto:/i.test(url)) {
    const email = macro.value.match(EMAIL_PATTERN)?.[0].toLowerCase();
    return email ? `mailto:${email}` : null;
  }

  // The address macro can link to Maps, but the pin/coordinates belong to
  // Settings. Derive a search from the address instead of storing coordinates
  // in the macro's link URL, so both stay independently editable.
  if (macro.key === 'address' && /^https?:\/\/(?:www\.)?google\.[^/]+\/maps/i.test(url)) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(macro.value)}`;
  }

  return absoluteMacroHref(url);
}

/** isPlainObject. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * macroLinkNode.
 * @param node - The node parameter.
 * @param macro - The macro parameter.
 * @param href - The href parameter.
 * @param id - The id parameter.
 */
function macroLinkNode(
  node: Record<string, unknown>,
  macro: MacroDefinition,
  href: string,
  id: number,
): Record<string, unknown> {
  return {
    type: 'link',
    fields: {
      linkType: 'custom',
      url: href,
      newTab: Boolean(macro.newTab),
    },
    format: '',
    indent: typeof node.indent === 'number' ? node.indent : 0,
    version: 1,
    direction: typeof node.direction === 'string' ? node.direction : 'ltr',
    children: [
      {
        type: 'text',
        text: macro.value,
        format: typeof node.format === 'number' ? node.format : 0,
        style: typeof node.style === 'string' ? node.style : '',
        mode: typeof node.mode === 'string' ? node.mode : 'normal',
        detail: typeof node.detail === 'number' ? node.detail : 0,
        version: 1,
      },
    ],
    id: `macro-link-${id}`,
  };
}

/**
 * macroValueText.
 * @param macro - The macro parameter.
 * @param format - The format parameter.
 */
function macroValueText(macro: MacroDefinition, format = 0): Record<string, unknown> {
  return {
    type: 'text',
    text: macro.value,
    format,
    style: '',
    mode: 'normal',
    detail: 0,
    version: 1,
  };
}

/**
 * macroFromReference.
 * @param ref - The ref parameter.
 * @param macros - The macros parameter.
 */
function macroFromReference(ref: unknown, macros: MacroMap): MacroDefinition | null {
  if (Array.isArray(ref)) {
    for (const item of ref) {
      const macro = macroFromReference(item, macros);
      if (macro) return macro;
    }
    return null;
  }

  if (ref && typeof ref === 'object') {
    const value = ref as Record<string, unknown>;
    const key = normalizeMacroKey(value.key);
    if (key && macros[key]) return macros[key];

    if (value.id !== undefined && value.id !== null) {
      const byId = Object.values(macros).find(
        (macro) => macro.id !== undefined && String(macro.id) === String(value.id),
      );
      if (byId) return byId;
    }

    if ('value' in value) return macroFromReference(value.value, macros);
    return null;
  }

  const byId = Object.values(macros).find(
    (macro) => macro.id !== undefined && String(macro.id) === String(ref),
  );
  return byId ?? null;
}

/**
 * resolveInlineMacroBlock.
 * @param node - The node parameter.
 * @param macros - The macros parameter.
 * @param insideLink - The inside link parameter.
 * @param context - The context parameter.
 */
function resolveInlineMacroBlock(
  node: Record<string, unknown>,
  macros: MacroMap,
  insideLink: boolean,
  context: { nextLinkId: number },
): Record<string, unknown> | null {
  const fields = node.fields;
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return null;
  const block = fields as Record<string, unknown>;
  if (block.blockType !== 'macro') return null;

  const macro = macroFromReference(block.macro, macros);
  if (!macro) return null;

  const format = typeof node.format === 'number' ? node.format : 0;
  const href = insideLink ? null : macroHref(macro);
  if (href) return macroLinkNode(node, macro, href, context.nextLinkId++);

  return macroValueText(macro, format);
}

/**
 * resolveValue.
 * @param value - The value parameter.
 * @param macros - The macros parameter.
 * @param insideLink - The inside link parameter.
 * @param context - The context parameter.
 */
function resolveValue(
  value: unknown,
  macros: MacroMap,
  insideLink: boolean,
  context: { nextLinkId: number },
): unknown {
  if (typeof value === 'string') {
    return value.replace(/\{\{\s*macros-([a-z0-9][a-z0-9_-]*)\s*\}\}/gi, (token, key) =>
      macros[normalizeMacroKey(key)]?.value ?? token,
    );
  }
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const resolved = resolveValue(item, macros, insideLink, context);
      if (resolved !== item) changed = true;
      return resolved;
    });
    return changed ? next : value;
  }
  if (!isPlainObject(value)) return value;

  if (value.type === 'inlineBlock') {
    const inlineMacro = resolveInlineMacroBlock(value, macros, insideLink, context);
    if (inlineMacro) return inlineMacro;
  }

  const linkNode = value.type === 'link' || value.type === 'autolink';
  let changed = false;
  const next: Record<string, unknown> = {};

  for (const [key, child] of Object.entries(value)) {
    const resolved = resolveValue(child, macros, insideLink || linkNode, context);
    next[key] = resolved;
    if (resolved !== child) changed = true;
  }

  return changed ? next : value;
}

/**
 * Resolves macros throughout a CMS document: inline blocks become their value
 * (or a link node when the macro has a target), and `{{macros-key}}` tokens in
 * strings are replaced with the macro value. Unknown keys stay as written.
 */
export function resolveMacrosInValue<T>(value: T, macros: MacroMap): T {
  if (!Object.keys(macros).length) return value;
  return resolveValue(value, macros, false, { nextLinkId: 1 }) as T;
}
