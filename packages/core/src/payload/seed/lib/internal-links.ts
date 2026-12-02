/** Module for internal links (payload/seed/lib/internal-links.ts). */
import type { Payload } from 'payload';
import { getServerSideURL } from '../../../lib/http/get-url.js';
import { hasLexicalMacro } from '../../../lib/lexical/text.js';
import { contentRoutesWithDefaults, publicPagePath, sectionPath } from '../../../lib/routing/content-routes.js';
import { linkUrl } from '../../../lib/routing/links.js';
import { canonicalPageSlug } from '../../../lib/routing/links.js';
import { getSiteRuntime } from '../../site-runtime.js';

/** A collection slug a seeded link can point at (from the site declaration). */
export type InternalCollection = string;

/** InternalLinkTarget interface. */
export interface InternalLinkTarget {
  relationTo: InternalCollection;
  id: string;
  path: string;
}

/** Internal destinations keyed by their public path, e.g. `/contact`. */
export type LinkTargets = Map<string, InternalLinkTarget>;

/** LinkChange interface. */
export interface LinkChange {
  collection: string;
  where: string;
  from: string;
  to: string;
  relationTo: InternalCollection;
  id: string;
}

/** NormalizeLinksReport interface. */
export interface NormalizeLinksReport {
  scanned: number;
  changes: LinkChange[];
}

/** Normalize a URL's hostname and port, stripping a leading `www.`. */
function hostKey(url: URL): string {
  const hostname = url.hostname.toLowerCase().replace(/^www\./, '');
  return `${hostname}${url.port ? `:${url.port}` : ''}`;
}

/** Return the normalized host key for the configured public site URL, or null. */
function configuredHostKey(): string | null {
  const publicUrl = getServerSideURL();
  if (!publicUrl) return null;
  try {
    return hostKey(new URL(publicUrl));
  } catch {
    return null;
  }
}

/** Normalize a link to a site-relative path, or null when it is not internal. */
export function internalPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.startsWith('//')) return null;

  let path = raw;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const ownHost = configuredHostKey();
      if (!ownHost || hostKey(url) !== ownHost) return null;
      path = url.pathname;
    } catch {
      return null;
    }
  } else if (!raw.startsWith('/')) {
    return null;
  }

  const href = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  return href === '/home' ? '/' : href;
}

/** Build a lookup map of public paths to their Payload collection and document ID. */
export async function getLinkTargets(payload: Payload): Promise<LinkTargets> {
  const runtime = getSiteRuntime();
  const query = (collection: string) =>
    payload.find({
      collection: collection as any,
      limit: 1000,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    });

  const [settings, pageResult, ...groupResults] = await Promise.all([
    payload
      .findGlobal({ slug: 'settings', depth: 0, overrideAccess: true })
      .catch(() => null),
    query(runtime.pageSlug || 'pages'),
    ...runtime.groups.map((group) => query(group.collectionSlug)),
  ]);
  const routes = contentRoutesWithDefaults(settings);

  const targets: LinkTargets = new Map();
  const add = (path: string, relationTo: InternalCollection, id: string) => {
    if (!targets.has(path)) targets.set(path, { relationTo, id, path });
  };

  for (const page of pageResult.docs) {
    const slug = canonicalPageSlug(String(page.slug ?? ''));
    if (!slug) continue;
    add(publicPagePath(slug), runtime.pageSlug || 'pages', String(page.id));
  }

  // Every declared group with per-entry pages, in the site's own order. Core
  // keeps no list of section collections, so adding or renaming a group needs
  // no core change.
  runtime.groups.forEach((group, index) => {
    if (!group.detail) return;
    const prefix = sectionPath(group.key, routes);
    for (const doc of groupResults[index].docs as Array<{ id: string | number; slug?: unknown }>) {
      const slug = String(doc.slug ?? '').replace(/^\/+|\/+$/g, '');
      if (!slug) continue;
      add(`${prefix}/${slug}`, group.collectionSlug, String(doc.id));
    }
  });

  return targets;
}

/** Upgrade a structured link group from a custom site path to an internal relation. */
export function upgradeInternalLink<T>(
  link: T,
  targets: LinkTargets,
): { link: T; target: InternalLinkTarget | null } {
  if (!link || typeof link !== 'object' || Array.isArray(link)) {
    return { link, target: null };
  }
  const value = link as Record<string, unknown>;
  if (value.type !== 'external' || value.urlSource === 'macro' || hasLexicalMacro(value.url)) {
    return { link, target: null };
  }
  const path = internalPath(linkUrl(value.url));
  if (!path) return { link, target: null };
  const target = targets.get(path);
  if (!target) return { link, target: null };

  return {
    link: {
      ...value,
      type: 'internal',
      internal: { relationTo: target.relationTo, value: target.id },
      url: null,
      enabled: true,
    } as T,
    target,
  };
}

/** Read the raw custom URL string from a link object for change-report logging. */
function linkCustomUrl(link: unknown): string {
  if (!link || typeof link !== 'object') return '';
  return linkUrl((link as Record<string, unknown>).url) ?? '';
}

/** True when an object has the shared structured-link shape. */
function isLinkLike(value: Record<string, unknown>): boolean {
  return (
    (value.type === 'external' || value.type === 'internal' || value.type === 'section') &&
    ('url' in value || 'internal' in value || 'section' in value)
  );
}

/** Page fields that identify or version a document, never hold a CMS link. */
const PAGE_SYSTEM_FIELDS = new Set(['id', 'createdAt', 'updatedAt', '_status']);

/**
 * Walk any page layout, global or Lexical tree and upgrade every link-shaped
 * object, whatever block or field name holds it. Core knows no block names, so
 * a site can add, rename or remove blocks without a core change.
 */
function upgradeLinkTree(
  value: any,
  upgrade: (link: any, where: string) => any,
  where: string,
): { value: any; changed: boolean } {
  if (Array.isArray(value)) {
    let changed = false;
    const items = value.map((item, index) => {
      const result = upgradeLinkTree(item, upgrade, `${where}[${index}]`);
      if (result.changed) changed = true;
      return result.value;
    });
    return { value: changed ? items : value, changed };
  }
  if (!value || typeof value !== 'object') return { value, changed: false };

  if (isLinkLike(value)) {
    const next = upgrade(value, where);
    return { value: next, changed: next !== value };
  }

  let changed = false;
  const next: Record<string, any> = {};
  for (const [key, child] of Object.entries(value)) {
    const result = upgradeLinkTree(child, upgrade, where ? `${where}.${key}` : key);
    if (result.changed) changed = true;
    next[key] = result.value;
  }
  return { value: changed ? { ...value, ...next } : value, changed };
}

/**
 * Audit every structured CMS link and, when `apply` is set, rewrite custom
 * site URLs that point at a published page, service, project or Post into
 * internal relationships. Idempotent: internal links are left untouched.
 */
export async function normalizeCmsLinks(
  payload: Payload,
  { apply = false }: { apply?: boolean } = {},
): Promise<NormalizeLinksReport> {
  const targets = await getLinkTargets(payload);
  const report: NormalizeLinksReport = { scanned: 0, changes: [] };

  const upgrade = (link: any, where: string, collection: LinkChange['collection']) => {
    report.scanned += 1;
    const { link: next, target } = upgradeInternalLink(link, targets);
    if (!target) return link;
    report.changes.push({
      collection,
      where,
      from: linkCustomUrl(link),
      to: target.path,
      relationTo: target.relationTo,
      id: target.id,
    });
    return next;
  };

  const pageCollection = getSiteRuntime().pageSlug || 'pages';
  const [pageResult, navigation, footer, postResult, macroResult] = await Promise.all([
    payload.find({ collection: pageCollection as any, limit: 1000, pagination: false, depth: 0, overrideAccess: true }),
    payload.findGlobal({ slug: 'navigation', depth: 0, overrideAccess: true }),
    payload.findGlobal({ slug: 'footer', depth: 0, overrideAccess: true }),
    payload.find({ collection: 'posts', limit: 1000, pagination: false, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'macros', limit: 1000, pagination: false, depth: 0, overrideAccess: true }),
  ]);

  // A site owns its page fields, so walk every one instead of a known layout
  // field. Only changed fields are written back.
  for (const page of pageResult.docs as any[]) {
    const data: Record<string, unknown> = {};
    let changed = false;

    for (const [field, value] of Object.entries(page)) {
      if (PAGE_SYSTEM_FIELDS.has(field)) continue;
      const result = upgradeLinkTree(
        value,
        (link, where) =>
          upgrade(
            link,
            `${page.title ?? 'Page'} · ${field}${where ? (where.startsWith('[') ? where : `.${where}`) : ''}`,
            pageCollection,
          ),
        '',
      );
      if (!result.changed) continue;
      data[field] = result.value;
      changed = true;
    }

    if (!changed || !apply) continue;
    await payload.update({
      collection: pageCollection as any,
      id: page.id,
      data: { ...data, _status: 'published' },
      depth: 0,
      overrideAccess: true,
    });
  }

  const navigationResult = upgradeLinkTree(
    { items: navigation?.items ?? [], ctaLink: navigation?.ctaLink },
    (link, where) => upgrade(link, `Navigation · ${where}`, 'navigation'),
    '',
  );

  if (navigationResult.changed && apply) {
    await payload.updateGlobal({
      slug: 'navigation',
      data: {
        items: navigationResult.value.items,
        ...(navigationResult.value.ctaLink !== undefined
          ? { ctaLink: navigationResult.value.ctaLink }
          : {}),
      },
      depth: 0,
      overrideAccess: true,
    });
  }

  const footerResult = upgradeLinkTree(
    {
      tagline: footer?.tagline,
      columns: footer?.columns ?? [],
      bottomLinks: footer?.bottomLinks ?? [],
    },
    (link, where) => upgrade(link, `Footer · ${where}`, 'footer'),
    '',
  );

  if (footerResult.changed && apply) {
    await payload.updateGlobal({
      slug: 'footer',
      data: {
        tagline: footerResult.value.tagline,
        columns: footerResult.value.columns,
        bottomLinks: footerResult.value.bottomLinks,
      },
      depth: 0,
      overrideAccess: true,
    });
  }

  // Seeded macros are created before the pages they point at exist, so their
  // links start as custom paths and are upgraded here, like every other link.
  for (const macro of macroResult.docs as any[]) {
    if (!macro?.link) continue;
    const link = upgrade(macro.link, `Macro · ${macro.title ?? macro.key}`, 'macros');
    if (link === macro.link || !apply) continue;

    await payload.update({
      collection: 'macros',
      id: macro.id,
      data: { link },
      depth: 0,
      overrideAccess: true,
    });
  }

  for (const post of postResult.docs) {
    const content = post.content;
    if (!content || typeof content !== 'object' || !('root' in content)) continue;
    const result = upgradeLinkTree(
      content,
      (link, where) => upgrade(link, `Post · ${post.title} · ${where}`, 'posts'),
      'content',
    );
    if (result.changed && apply) {
      await payload.update({
        collection: 'posts',
        id: post.id,
        data: { content: result.value },
        depth: 0,
        overrideAccess: true,
      });
    }
  }

  return report;
}
