/**
 * Helpers for normalizing, validating, and resolving CMS link fields into safe URLs.
 */
import { hasLexicalMacro, lexicalToPlainText } from '../lexical/text.js';
import {
  disabledSectionForPath,
  isContentSectionKey,
  sectionPath,
  type ContentRoutes,
} from './content-routes.js';
import { macroHref } from '../macros/macros.js';
import { getSiteRuntime } from '../../payload/site-runtime.js';

/** Strip leading and trailing slashes from a page slug. */
export function canonicalPageSlug(value: string): string {
  return value.trim().replace(/^\/+|\/+$/g, '');
}

/** Convert a page slug into its public root-relative path (`home` becomes `/`). */
export function canonicalPagePath(value: string): string {
  const slug = canonicalPageSlug(value);
  return !slug || slug === 'home' ? '/' : `/${slug}`;
}

/** Structured link value stored by Payload CMS link and navigation fields. */
export interface CmsLink {
  /** Set on optional page links; false hides the link without deleting its values. */
  enabled?: boolean | null;
  /** Set on navigation/footer array items; the link value itself is nested here. */
  link?: CmsLink | null;
  /** Link labels are Lexical so the editor can hold Macro inline blocks. */
  label?: unknown;
  type?: 'internal' | 'section' | 'external' | string | null;
  /** Which section landing page to link to when `type` is `section`. */
  section?: string | null;
  internal?: {
    relationTo?: string | null;
    value?: string | { slug?: string | null; title?: string | null } | null;
  } | null;
  /** Legacy URL source for links saved before the URL field became Lexical. */
  urlSource?: 'custom' | 'macro' | string | null;
  /** URL text or a Lexical document containing a Macro inline block. */
  url?: unknown;
  /** Legacy populated Macro document or its id. */
  macro?: unknown;
  newTab?: boolean | null;
}

/** Resolved link ready for rendering in UI components. */
export interface ResolvedLink {
  href: string;
  label: string;
  newTab: boolean;
}


/** Accept site-relative paths, anchors, http(s), mailto and tel links only. */
export function safeHref(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const href = value.trim();
  // `//host` is protocol-relative and leaves this site, so it is not a
  // site-relative path even though it starts with a slash.
  if (!href || href.startsWith('//')) return null;
  return /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(href) ? href : null;
}

/** Rich-text link labels are stored for the editor; links render their label text. */
export function linkLabelText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  return lexicalToPlainText(value).trim();
}

/**
 * Read a macro relationship whether Payload returned the raw macro doc or a
 * flattened macro. The macro's link field is either an internal page/entry or
 * a custom URL (which may itself hold a Macro block), and either way it is
 * resolved to a full site URL.
 */
function macroLink(
  value: unknown,
  routes?: ContentRoutes,
): { href: string; label: string; newTab: boolean } | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const link =
    record.link && typeof record.link === 'object' && !Array.isArray(record.link)
      ? (record.link as Record<string, unknown>)
      : null;

  const type = typeof link?.type === 'string' ? link.type : '';
  const internal =
    type !== 'external' && link?.internal && typeof link.internal === 'object'
      ? resolveLink(
          { type: 'internal', internal: link.internal as CmsLink['internal'] },
          '',
          routes,
        )
      : null;

  const href = macroHref({
    key: typeof record.key === 'string' ? record.key : undefined,
    value: typeof record.value === 'string' ? record.value : '',
    url: internal?.href ?? linkUrl(link?.url, routes) ?? linkUrl(record.url, routes),
  });
  if (!href) return null;
  return {
    href,
    label: typeof record.value === 'string' ? record.value.trim() : '',
    newTab: Boolean(record.newTab ?? link?.newTab),
  };
}

/** UrlDetails interface. */
interface UrlDetails {
  href: string;
  label?: string;
  newTab?: boolean;
}

/** lexicalNodeText. */
function lexicalNodeText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const record = node as Record<string, unknown>;
  if (typeof record.text === 'string') return record.text;
  if (!Array.isArray(record.children)) return '';
  return record.children.map(lexicalNodeText).join('');
}

/**
 * Read a URL value stored either as legacy text or as Lexical. A Macro inline
 * block becomes a link node when macros are resolved, so use that href. A macro
 * without a link becomes its text value and is accepted when the value is a URL.
 */
function urlDetails(value: unknown, routes?: ContentRoutes): UrlDetails | null {
  if (typeof value === 'string') {
    const href = safeHref(value);
    return href ? { href } : null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  const wrapper = value as { root?: unknown };
  if (!wrapper.root) return null;

  let text = '';
  let linked: UrlDetails | null = null;

  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;

    if (record.type === 'link' || record.type === 'autolink') {
      const fields =
        record.fields && typeof record.fields === 'object' && !Array.isArray(record.fields)
          ? (record.fields as Record<string, unknown>)
          : null;
      const href = safeHref(fields?.url);
      if (href && !linked) {
        linked = {
          href,
          label: lexicalNodeText(record).trim(),
          newTab: Boolean(fields?.newTab),
        };
      }
    }

    if (record.type === 'inlineBlock') {
      const fields =
        record.fields && typeof record.fields === 'object' && !Array.isArray(record.fields)
          ? (record.fields as Record<string, unknown>)
          : null;
      if (fields?.blockType === 'macro') {
        const macro = macroLink(fields.macro, routes);
        if (macro && !linked) {
          linked = { href: macro.href, label: macro.label, newTab: macro.newTab };
        }
      }
    }

    if (typeof record.text === 'string') text += record.text;
    if (Array.isArray(record.children)) record.children.forEach(walk);
  };

  walk(wrapper.root);
  if (linked) return linked;

  const href = safeHref(text);
  return href ? { href } : null;
}

/** Resolve a URL field value, including a Lexical Macro inline block, to its href. */
export function linkUrl(value: unknown, routes?: ContentRoutes): string | null {
  return urlDetails(value, routes)?.href ?? null;
}

/** A custom URL made only of one macro token, resolved before the link is used. */
const MACRO_TOKEN_ONLY = /^\{\{\s*macros-[a-z0-9][a-z0-9_-]*\s*\}\}$/i;

/** Validate a custom URL field that may hold typed text, a Macro block or a token. */
export function validateLinkUrl(value: unknown): true | string {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string' && MACRO_TOKEN_ONLY.test(value.trim())) return true;
  if (typeof value === 'string') {
    return safeHref(value)
      ? true
      : 'Enter a full URL, or an address starting with /, mailto: or tel.';
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    return 'Enter a full URL, or add a Macro block.';
  }
  if (hasLexicalMacro(value)) return true;
  if (urlDetails(value)) return true;
  if (!lexicalToPlainText(value).trim()) return true;
  return 'Enter a full URL, or an address starting with /, mailto: or tel.';
}

/** Resolve a structured CMS link (internal relation, external URL, or macro) into `{ href, label, newTab }`. */
export function resolveLink(
  link?: CmsLink | null,
  fallbackLabel = '',
  routes?: ContentRoutes,
): ResolvedLink | null {
  if (!link || link.enabled === false) return null;

  if (link.type === 'section') {
    const section = link.section;
    if (!routes || !isContentSectionKey(section) || routes[section].enabled === false) {
      return null;
    }
    return {
      href: sectionPath(section, routes),
      label: linkLabelText(link.label) || routes[section].label,
      newTab: Boolean(link.newTab),
    };
  }

  if (link.type === 'external') {
    const legacyMacro = link.urlSource === 'macro' ? macroLink(link.macro, routes) : null;
    const resolved = legacyMacro ?? urlDetails(link.url, routes);
    if (!resolved?.href) return null;
    if (routes && disabledSectionForPath(resolved.href, routes)) return null;
    return {
      href: resolved.href,
      label: linkLabelText(link.label) || resolved.label || fallbackLabel || resolved.href,
      newTab: Boolean(link.newTab || resolved.newTab),
    };
  }

  if (link.type !== 'internal') return null;

  const relationTo = link.internal?.relationTo;
  const value = link.internal?.value;
  if (!relationTo || !value || typeof value !== 'object') return null;

  const runtime = getSiteRuntime();
  const group = runtime.groups.find(
    (candidate) => candidate.collectionSlug === relationTo,
  );
  const isPage = relationTo === runtime.pageSlug;
  if (!isPage && !group) return null;
  if (!isPage && !routes) return null;

  if (group && !group.detail) {
    // A group without per-entry pages renders its documents on the landing
    // page, so it does not need a slug (such documents may use keyId).
    if (routes?.[group.key]?.enabled === false) return null;
    const href = sectionPath(group.key, routes as ContentRoutes);
    const label =
      linkLabelText(link.label) ||
      (typeof value.title === 'string' ? value.title.trim() : '') ||
      fallbackLabel ||
      routes?.[group.key]?.label ||
      href;
    return { href, label, newTab: Boolean(link.newTab) };
  }

  const slug = typeof value.slug === 'string' ? value.slug.trim() : '';
  if (!slug) return null;

  const pagePath = canonicalPageSlug(slug);
  let href: string;
  if (isPage) {
    href = pagePath === 'home' ? '/' : `/${pagePath}`;
  } else if (!group) {
    return null;
  } else {
    if (routes?.[group.key]?.enabled === false) return null;
    href = sectionPath(group.key, routes as ContentRoutes, slug);
  }
  const label =
    linkLabelText(link.label) ||
    (typeof value.title === 'string' ? value.title.trim() : '') ||
    fallbackLabel ||
    href;

  return { href, label, newTab: Boolean(link.newTab) };
}

/** Resolve the link nested in a navigation or footer item. */
export function resolveItemLink(
  item: CmsLink | null | undefined,
  routes: ContentRoutes,
): ResolvedLink | null {
  if (!item?.link) return null;
  const resolved = resolveLink(item.link, linkLabelText(item.label), routes);
  if (!resolved) return null;

  // Navigation and footer entries for a section follow its Settings label, so
  // renaming a section does not leave an old label in either menu.
  const section = item.link.section;
  if (item.link.type === 'section' && isContentSectionKey(section)) {
    return { ...resolved, label: routes[section].label };
  }

  return resolved;
}
