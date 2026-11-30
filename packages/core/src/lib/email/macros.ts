/** Macro token resolution helpers for HTML and plain-text email templates. */

import { macroHref, normalizeMacroKey, type MacroMap } from '../macros/macros.js';
import { escapeHtml } from '../posts/html.js';

/**
 * `{{macros-key}}` inserts the macro's text; `{{macros-key.url}}` inserts its
 * resolved link, so a template can point at a profile without repeating the
 * address in the markup.
 */
const EMAIL_MACRO_TOKEN = /\{\{\s*macros-([a-z0-9][a-z0-9_-]*)(\.url)?\s*\}\}/gi;

/**
 * Look up a macro by key, or `null` when the template names an unknown one.
 * @param macros - Map of normalized macro keys to macro definitions.
 * @param key - Raw macro key extracted from a template token.
 */
function macroFor(macros: MacroMap, key: string) {
  return macros[normalizeMacroKey(key)] ?? null;
}

/**
 * Text a macro token should render: its link for `.url` tokens, otherwise the
 * value. Returns `null` when the token cannot be resolved.
 */
function macroReplacement(macros: MacroMap, key: string, urlSuffix?: string): string | null {
  const macro = macroFor(macros, key);
  if (!macro) return null;
  if (!urlSuffix) return macro.value;
  return macroHref(macro);
}

/**
 * Resolve `{{macros-key}}` tokens for email HTML. The value is escaped before
 * it is inserted, so a macro cannot inject markup into the email template.
 * This is intentionally email-only; website content uses inline macro blocks.
 * @param template - Email HTML template containing macro tokens.
 * @param macros - Map of available macros.
 */
export function renderEmailMacros(template: string, macros: MacroMap): string {
  if (!template || !Object.keys(macros).length) return template;

  return template.replace(EMAIL_MACRO_TOKEN, (match, key: string, urlSuffix?: string) => {
    const replacement = macroReplacement(macros, key, urlSuffix);
    return replacement === null ? match : escapeHtml(replacement);
  });
}

/**
 * Resolve macro tokens in a plain-text email field such as a subject.
 * @param template - Plain-text template containing macro tokens.
 * @param macros - Map of available macros.
 */
export function renderEmailMacrosText(template: string, macros: MacroMap): string {
  if (!template || !Object.keys(macros).length) return template;

  return template.replace(EMAIL_MACRO_TOKEN, (match, key: string, urlSuffix?: string) => {
    const replacement = macroReplacement(macros, key, urlSuffix);
    return replacement === null ? match : replacement;
  });
}
