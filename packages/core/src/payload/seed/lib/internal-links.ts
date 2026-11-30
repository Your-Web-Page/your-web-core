/** Module for internal links (payload/seed/lib/internal-links.ts). */
import type { Payload } from 'payload';
import { getServerSideURL } from '../../../lib/http/get-url.js';
import { hasLexicalMacro } from '../../../lib/lexical/text.js';
import { contentRoutesWithDefaults, publicPagePath, sectionPath } from '../../../lib/routing/content-routes.js';
import { linkUrl } from '../../../lib/routing/links.js';
import { canonicalPageSlug } from '../../../lib/routing/links.js';

/** InternalCollection type. */
export type InternalCollection = 'pages' | 'services' | 'projects' | 'posts';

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
  collection: 'pages' | 'navigation' | 'footer' | 'posts' | 'macros';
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
  const query = (collection: InternalCollection) =>
    payload.find({ collection, limit: 1000, pagination: false, depth: 0, overrideAccess: true });

  const [settings, pages, services, projects, posts] = await Promise.all([
    payload
      .findGlobal({ slug: 'settings', depth: 0, overrideAccess: true })
      .catch(() => null),
    query('pages'),
    query('services'),
    query('projects'),
    query('posts'),
  ]);
  const routes = contentRoutesWithDefaults(settings);

  const targets: LinkTargets = new Map();
  const add = (path: string, relationTo: InternalCollection, id: string) => {
    if (!targets.has(path)) targets.set(path, { relationTo, id, path });
  };

  for (const page of pages.docs) {
    const slug = canonicalPageSlug(String(page.slug ?? ''));
    if (!slug) continue;
    add(publicPagePath(slug), 'pages', String(page.id));
  }

  const sectionCollections: Array<{
    prefix: string;
    relationTo: InternalCollection;
    docs: Array<{ id: string | number; slug?: unknown }>;
  }> = [
    { prefix: sectionPath('services', routes), relationTo: 'services', docs: services.docs },
    { prefix: sectionPath('projects', routes), relationTo: 'projects', docs: projects.docs },
    { prefix: sectionPath('posts', routes), relationTo: 'posts', docs: posts.docs },
  ];

  for (const { prefix, relationTo, docs } of sectionCollections) {
    for (const doc of docs) {
      const slug = String(doc.slug ?? '').replace(/^\/+|\/+$/g, '');
      if (!slug) continue;
      add(`${prefix}/${slug}`, relationTo, String(doc.id));
    }
  }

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

/** Recursively upgrade any `linkBlock` nodes inside a Lexical document tree. */
function upgradeLexicalNode(
  node: any,
  onLink: (link: any) => any,
): { node: any; changed: boolean } {
  if (!node || typeof node !== 'object') return { node, changed: false };

  if (node.root && typeof node.root === 'object') {
    const root = upgradeLexicalNode(node.root, onLink);
    return root.changed
      ? { node: { ...node, root: root.node }, changed: true }
      : { node, changed: false };
  }

  let next = node;
  let changed = false;

  if (node.type === 'block' && node.fields?.blockType === 'linkBlock' && node.fields?.link) {
    const upgraded = onLink(node.fields.link);
    if (upgraded !== node.fields.link) {
      next = { ...next, fields: { ...node.fields, link: upgraded } };
      changed = true;
    }
  }

  if (Array.isArray(next.children)) {
    let childrenChanged = false;
    const children = next.children.map((child: any) => {
      const result = upgradeLexicalNode(child, onLink);
      if (result.changed) childrenChanged = true;
      return result.node;
    });
    if (childrenChanged) {
      next = { ...next, children };
      changed = true;
    }
  }

  return { node: next, changed };
}

/** Upgrade an array of `{ link }` wrapper items, returning whether any item changed. */
function upgradeLinkWrappers<T extends { link?: any }>(
  items: T[] | undefined,
  upgrade: (link: any, label: string) => any,
  labelAt: (item: T, index: number) => string,
): { items: T[] | undefined; changed: boolean } {
  if (!Array.isArray(items)) return { items, changed: false };
  let changed = false;
  const next = items.map((item, index) => {
    if (!item?.link) return item;
    const link = upgrade(item.link, labelAt(item, index));
    if (link === item.link) return item;
    changed = true;
    return { ...item, link };
  });
  return { items: next, changed };
}

/** Upgrade named link fields on an object (e.g. `primaryLink`, `secondaryLink`). */
function upgradeNamedLinks<T extends Record<string, any>>(
  obj: T,
  keys: string[],
  upgrade: (link: any, key: string) => any,
): { value: T; changed: boolean } {
  let changed = false;
  const patch: Record<string, any> = {};
  for (const key of keys) {
    if (!obj[key]) continue;
    const next = upgrade(obj[key], key);
    if (next !== obj[key]) {
      patch[key] = next;
      changed = true;
    }
  }
  return { value: changed ? { ...obj, ...patch } : obj, changed };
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

  const [pageResult, navigation, footer, postResult, macroResult] = await Promise.all([
    payload.find({ collection: 'pages', limit: 1000, pagination: false, depth: 0, overrideAccess: true }),
    payload.findGlobal({ slug: 'navigation', depth: 0, overrideAccess: true }),
    payload.findGlobal({ slug: 'footer', depth: 0, overrideAccess: true }),
    payload.find({ collection: 'posts', limit: 1000, pagination: false, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'macros', limit: 1000, pagination: false, depth: 0, overrideAccess: true }),
  ]);

  for (const page of pageResult.docs) {
    if (!Array.isArray(page.layout)) continue;
    let pageChanged = false;
    const layout = (page.layout as any[]).map((block: any, index: number) => {
      if (!block || typeof block !== 'object') return block;
      const where = `${page.title} · ${block.blockType} ${index + 1}`;

      if (block.blockType === 'hero' || block.blockType === 'cta') {
        const res = upgradeNamedLinks(block, ['primaryLink', 'secondaryLink'], (link, key) =>
          upgrade(link, `${where} ${key === 'primaryLink' ? 'primary link' : 'secondary link'}`, 'pages'),
        );
        if (res.changed) pageChanged = true;
        return res.value;
      }

      if (block.blockType === 'cardGrid' && Array.isArray(block.cards)) {
        const res = upgradeLinkWrappers(
          block.cards,
          (link, label) => upgrade(link, label, 'pages'),
          (_card, cardIndex) => `${where} card ${cardIndex + 1}`,
        );
        if (!res.changed) return block;
        pageChanged = true;
        return { ...block, cards: res.items };
      }

      if (block.blockType === 'reviewInvite') {
        const linksRes = upgradeLinkWrappers(
          block.links,
          (link, label) => upgrade(link, label, 'pages'),
          (_item, itemIndex) => `${where} review link ${itemIndex + 1}`,
        );
        const secRes = upgradeNamedLinks(block, ['secondaryLink'], (link) =>
          upgrade(link, `${where} secondary link`, 'pages'),
        );
        if (!linksRes.changed && !secRes.changed) return block;
        pageChanged = true;
        return { ...secRes.value, links: linksRes.items };
      }

      return block;
    });

    if (pageChanged && apply) {
      await payload.update({
        collection: 'pages',
        id: page.id,
        data: { layout, _status: 'published' },
        depth: 0,
        overrideAccess: true,
      });
    }
  }

  let navigationChanged = false;
  const items = (Array.isArray(navigation?.items) ? navigation.items : []).map((item: any, index: number) => {
    const link = upgrade(item.link, `Navigation · item ${index + 1}`, 'navigation');
    const childrenRes = upgradeLinkWrappers(
      item.children,
      (childLink, label) => upgrade(childLink, label, 'navigation'),
      (_child, childIndex) => `Navigation · item ${index + 1} dropdown ${childIndex + 1}`,
    );
    if (link === item.link && !childrenRes.changed) return item;
    navigationChanged = true;
    return { ...item, link, children: childrenRes.items };
  });

  const headerCta = navigation?.ctaLink;
  const ctaLink = headerCta ? upgrade(headerCta, 'Navigation · header button', 'navigation') : headerCta;
  if (ctaLink !== headerCta) navigationChanged = true;

  if (navigationChanged && apply) {
    await payload.updateGlobal({
      slug: 'navigation',
      data: { items, ...(ctaLink !== undefined ? { ctaLink } : {}) },
      depth: 0,
      overrideAccess: true,
    });
  }

  let footerChanged = false;
  const nextColumns = (Array.isArray(footer?.columns) ? footer.columns : []).map(
    (column: any, columnIndex: number) => {
      const res = upgradeLinkWrappers(
        column.items,
        (link, label) => upgrade(link, label, 'footer'),
        (_item, itemIndex) =>
          `Footer · ${column.label || `column ${columnIndex + 1}`} item ${itemIndex + 1}`,
      );
      if (!res.changed) return column;
      footerChanged = true;
      return { ...column, items: res.items };
    },
  );

  const bottomRes = upgradeLinkWrappers(
    Array.isArray(footer?.bottomLinks) ? footer.bottomLinks : [],
    (link, label) => upgrade(link, label, 'footer'),
    (_item, index) => `Footer · bottom link ${index + 1}`,
  );
  if (bottomRes.changed) footerChanged = true;

  if (footerChanged && apply) {
    await payload.updateGlobal({
      slug: 'footer',
      data: {
        tagline: footer.tagline,
        columns: nextColumns,
        bottomLinks: bottomRes.items,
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
    const result = upgradeLexicalNode(content, (link) =>
      upgrade(link, `Post · ${post.title} link block`, 'posts'),
    );
    if (result.changed && apply) {
      await payload.update({
        collection: 'posts',
        id: post.id,
        data: { content: result.node },
        depth: 0,
        overrideAccess: true,
      });
    }
  }

  return report;
}
