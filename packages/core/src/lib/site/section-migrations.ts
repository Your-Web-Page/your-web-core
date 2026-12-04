/**
 * One-time, idempotent upgrades for the content-section Settings model.
 *
 * Existing sites predate per-section visibility and the Testimonials landing
 * page global. Startup fills the new section values and moves the old
 * Testimonials page into its global so editors keep the same content.
 */
import type { Payload } from 'payload';
import {
  contentSectionKeys,
  groupDefaults,
  type ContentSectionKey,
} from '../../routing/content-routes.js';
import { lexicalToPlainText } from '../lexical/text.js';
import { toSlug } from '../../payload/fields/slug.js';

type SettingsRoute = {
  enabled?: unknown;
  label?: unknown;
  pluralLabel?: unknown;
  singularLabel?: unknown;
  slug?: unknown;
};

type StoredLink = {
  enabled?: unknown;
  internal?: { relationTo?: unknown; value?: unknown } | null;
  label?: unknown;
  newTab?: unknown;
  section?: unknown;
  type?: unknown;
  url?: unknown;
};

type PageLinkMatcher = {
  pageId?: string;
  pageIds: Set<string>;
  pageSlug: string;
  pageTitle: string;
};

/** Replace a Pages relationship to a migrated page with its section link. */
function rewritePageLink<T>(
  link: T,
  matcher: PageLinkMatcher,
  section: 'testimonials' | 'faqs',
): T {
  if (!link || typeof link !== 'object' || Array.isArray(link)) return link;
  const value = link as StoredLink;
  if (value.type !== 'internal' || value.internal?.relationTo !== 'pages') return link;

  const target = value.internal.value;
  const targetId =
    target && typeof target === 'object'
      ? String((target as { id?: unknown }).id ?? '')
      : String(target ?? '');
  const targetSlug =
    target && typeof target === 'object' && typeof (target as { slug?: unknown }).slug === 'string'
      ? String((target as { slug?: unknown }).slug)
      : '';
  const label = lexicalToPlainText(value.label).trim().toLowerCase();
  const targetIsMissing = Boolean(targetId) && !matcher.pageIds.has(targetId);
  const labelMatchesPage =
    Boolean(matcher.pageTitle) &&
    (label === matcher.pageTitle.toLowerCase() || label === `${matcher.pageTitle.toLowerCase()}s`);
  const matchesPage =
    (Boolean(matcher.pageId) && targetId === matcher.pageId) ||
    targetSlug === matcher.pageSlug ||
    (targetIsMissing && labelMatchesPage);
  if (!matchesPage) return link;

  return {
    ...value,
    type: 'section',
    section,
    internal: null,
    url: null,
  } as T;
}

/** Rewrite navigation array items, including dropdown children and CTA. */
function rewriteNavigation(
  navigation: Record<string, any> | null,
  matcher: PageLinkMatcher,
  section: 'testimonials' | 'faqs',
): boolean {
  if (!navigation) return false;
  let changed = false;
  const items = Array.isArray(navigation.items)
    ? navigation.items.map((item: any) => {
        if (!item || typeof item !== 'object') return item;
        const link = rewritePageLink(item.link, matcher, section);
        const children = Array.isArray(item.children)
          ? item.children.map((child: any) => {
              if (!child || typeof child !== 'object') return child;
              const childLink = rewritePageLink(child.link, matcher, section);
              return childLink === child.link ? child : { ...child, link: childLink };
            })
          : item.children;
        if (link === item.link && children === item.children) return item;
        changed = true;
        return { ...item, link, children };
      })
    : navigation.items;
  const ctaLink = rewritePageLink(navigation.ctaLink, matcher, section);
  if (ctaLink !== navigation.ctaLink) changed = true;
  if (changed) {
    navigation.items = items;
    navigation.ctaLink = ctaLink;
  }
  return changed;
}

/** Rewrite footer columns and bottom links. */
function rewriteFooter(
  footer: Record<string, any> | null,
  matcher: PageLinkMatcher,
  section: 'testimonials' | 'faqs',
): boolean {
  if (!footer) return false;
  let changed = false;
  const columns = Array.isArray(footer.columns)
    ? footer.columns.map((column: any) => {
        if (!column || !Array.isArray(column.items)) return column;
        const items = column.items.map((item: any) => {
          if (!item || typeof item !== 'object') return item;
          const link = rewritePageLink(item.link, matcher, section);
          return link === item.link ? item : { ...item, link };
        });
        if (items.every((item: any, index: number) => item === column.items[index])) {
          return column;
        }
        changed = true;
        return { ...column, items };
      })
    : footer.columns;
  const bottomLinks = Array.isArray(footer.bottomLinks)
    ? footer.bottomLinks.map((item: any) => {
        if (!item || typeof item !== 'object') return item;
        const link = rewritePageLink(item.link, matcher, section);
        return link === item.link ? item : { ...item, link };
      })
    : footer.bottomLinks;
  if (bottomLinks !== footer.bottomLinks && bottomLinks.some((item: any, index: number) => item !== footer.bottomLinks[index])) {
    changed = true;
  }
  if (changed) {
    footer.columns = columns;
    footer.bottomLinks = bottomLinks;
  }
  return changed;
}

/** Move an old Pages document into its section landing-page global. */
async function migrateSectionPage(
  payload: Payload,
  {
    pageSlug,
    globalSlug,
    section,
  }: {
    pageSlug: string;
    globalSlug: string;
    section: 'testimonials' | 'faqs';
  },
): Promise<void> {
  const pageResult = await payload.find({
    collection: 'pages',
    where: { slug: { equals: pageSlug } },
    limit: 1,
    pagination: false,
    draft: true,
    depth: 0,
    overrideAccess: true,
  });
  const page = pageResult.docs[0] as Record<string, any> | undefined;
  if (!page) return;

  const pageId = String(page.id);
  const pageTitle = typeof page.title === 'string' ? page.title : pageSlug;
  const allPages = await payload.find({
    collection: 'pages',
    limit: 1000,
    pagination: false,
    draft: true,
    depth: 0,
    overrideAccess: true,
  });
  const pageIds = new Set(
    (allPages.docs as Record<string, any>[]).map((entry) => String(entry.id)),
  );
  const pageMatcher = { pageId, pageIds, pageSlug, pageTitle };
  const current = (await payload.findGlobal({
    slug: globalSlug as any,
    depth: 0,
    overrideAccess: true,
  })) as Record<string, any> | null;
  const hasSectionContent =
    Array.isArray(current?.layout) && current.layout.length > 0;

  // Once the section has content, only a page that still mirrors the migrated
  // copy is treated as the legacy page. A page an editor creates later at this
  // slug must not be deleted by a restart.
  if (hasSectionContent && JSON.stringify(page.layout) !== JSON.stringify(current?.layout)) {
    return;
  }

  if (!hasSectionContent) {
    await payload.updateGlobal({
      slug: globalSlug as any,
      data: {
        meta: page.meta,
        layout: page.layout,
      },
      overrideAccess: true,
    });
  }

  const [navigation, footer] = await Promise.all([
    payload.findGlobal({ slug: 'navigation', depth: 0, overrideAccess: true }) as Promise<Record<string, any> | null>,
    payload.findGlobal({ slug: 'footer', depth: 0, overrideAccess: true }) as Promise<Record<string, any> | null>,
  ]);

  if (rewriteNavigation(navigation, pageMatcher, section)) {
    await payload.updateGlobal({
      slug: 'navigation',
      data: {
        items: navigation?.items,
        ...(navigation?.ctaLink !== undefined ? { ctaLink: navigation.ctaLink } : {}),
      },
      overrideAccess: true,
    });
  }

  if (rewriteFooter(footer, pageMatcher, section)) {
    await payload.updateGlobal({
      slug: 'footer',
      data: {
        tagline: footer?.tagline,
        contact: footer?.contact,
        columns: footer?.columns,
        bottomLinks: footer?.bottomLinks,
      },
      overrideAccess: true,
    });
  }

  await payload.delete({
    collection: 'pages',
    id: page.id,
    overrideAccess: true,
  });
}

/** Repair nav/footer links left behind when the old page ID was already stale. */
async function repairSectionLinks(
  payload: Payload,
  {
    pageSlug,
    pageTitle,
    section,
  }: {
    pageSlug: string;
    pageTitle: string;
    section: 'testimonials' | 'faqs';
  },
): Promise<void> {
  const [navigation, footer, allPages] = await Promise.all([
    payload.findGlobal({ slug: 'navigation', depth: 0, overrideAccess: true }) as Promise<Record<string, any> | null>,
    payload.findGlobal({ slug: 'footer', depth: 0, overrideAccess: true }) as Promise<Record<string, any> | null>,
    payload.find({
      collection: 'pages',
      limit: 1000,
      pagination: false,
      draft: true,
      depth: 0,
      overrideAccess: true,
    }),
  ]);
  const pageIds = new Set(
    (allPages.docs as Record<string, any>[]).map((entry) => String(entry.id)),
  );
  const matcher = { pageIds, pageSlug, pageTitle };

  if (rewriteNavigation(navigation, matcher, section)) {
    await payload.updateGlobal({
      slug: 'navigation',
      data: {
        items: navigation?.items,
        ...(navigation?.ctaLink !== undefined ? { ctaLink: navigation.ctaLink } : {}),
      },
      overrideAccess: true,
    });
  }

  if (rewriteFooter(footer, matcher, section)) {
    await payload.updateGlobal({
      slug: 'footer',
      data: {
        tagline: footer?.tagline,
        contact: footer?.contact,
        columns: footer?.columns,
        bottomLinks: footer?.bottomLinks,
      },
      overrideAccess: true,
    });
  }
}

/** Fill the four per-section visibility, label, plural and slug values. */
async function ensureSectionSettings(payload: Payload): Promise<void> {
  const settings = (await payload.findGlobal({
    slug: 'settings',
    depth: 0,
    overrideAccess: true,
  }).catch(() => null)) as Record<string, any> | null;
  if (!settings) return;

  // A brand-new database has no business details yet. Updating only the
  // section routes here would fail required-field validation before the seed
  // gets a chance to fill Settings, so leave the whole global untouched.
  if (
    typeof settings.brand !== 'string' ||
    !settings.brand.trim() ||
    typeof settings.domain !== 'string' ||
    !settings.domain.trim()
  ) {
    return;
  }

  const configured =
    settings.contentRoutes && typeof settings.contentRoutes === 'object'
      ? (settings.contentRoutes as Record<string, SettingsRoute | undefined>)
      : {};
  const next = {} as Record<
    ContentSectionKey,
    {
      enabled: boolean;
      label: string;
      singularLabel: string;
      pluralLabel: string;
      slug: string;
    }
  >;

  for (const section of contentSectionKeys()) {
    const value = configured[section];
    const fallback = groupDefaults(section);
    const slug = typeof value?.slug === 'string' && value.slug.trim()
      ? value.slug.trim()
      : fallback.slug;
    const label = typeof value?.label === 'string' && value.label.trim()
      ? value.label.trim()
      : fallback.label;
    const singularLabel =
      typeof value?.singularLabel === 'string' && value.singularLabel.trim()
        ? value.singularLabel.trim()
        : fallback.singularLabel;
    const pluralLabel =
      typeof value?.pluralLabel === 'string' && value.pluralLabel.trim()
        ? value.pluralLabel.trim()
        : fallback.pluralLabel;
    const enabled = typeof value?.enabled === 'boolean' ? value.enabled : true;

    next[section] = { enabled, label, singularLabel, pluralLabel, slug };
  }

  if (JSON.stringify(configured) === JSON.stringify(next)) return;

  await payload.updateGlobal({
    slug: 'settings',
    data: { contentRoutes: next },
    overrideAccess: true,
  });
}

/** Create categories from legacy `groupTitle` values and link each FAQ to one. */
async function migrateFaqCategories(payload: Payload): Promise<void> {
  // The FAQ collections are site-owned; a site that does not declare this
  // content pair simply has nothing to migrate.
  if (!payload.collections?.faqs || !payload.collections?.['faq-categories']) return;

  const result = await payload.find({
    collection: 'faqs',
    limit: 1000,
    pagination: false,
    draft: true,
    depth: 0,
    sort: 'createdAt',
    overrideAccess: true,
  });
  const legacy = (result.docs as Record<string, any>[]).filter(
    (doc) =>
      !doc.category &&
      typeof doc.groupTitle === 'string' &&
      doc.groupTitle.trim(),
  );
  if (!legacy.length) return;

  const existing = await payload.find({
    collection: 'faq-categories',
    limit: 200,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  const categoryIds = new Map<string, string>(
    (existing.docs as Record<string, any>[]).map((category) => [
      String(category.title),
      String(category.id),
    ]),
  );
  let sortOrder = existing.docs.length + 1;

  for (const doc of legacy) {
    const title = String(doc.groupTitle).trim();
    if (categoryIds.has(title)) continue;
    const created = await payload.create({
      collection: 'faq-categories',
      data: { title, slug: toSlug(title), sortOrder: sortOrder++ },
      overrideAccess: true,
    });
    categoryIds.set(title, String(created.id));
  }

  for (const doc of legacy) {
    const category = categoryIds.get(String(doc.groupTitle).trim());
    if (!category) continue;
    await payload.update({
      collection: 'faqs',
      id: doc.id,
      data: { category },
      overrideAccess: true,
    });
  }
}

/** Fill the dropdown switch on navigation items saved before it existed. */
async function ensureNavigationDropdownSwitches(payload: Payload): Promise<void> {
  const navigation = (await payload
    .findGlobal({ slug: 'navigation', depth: 0, overrideAccess: true })
    .catch(() => null)) as Record<string, any> | null;
  if (!navigation || !Array.isArray(navigation.items)) return;

  let changed = false;
  const items = navigation.items.map((item: any) => {
    if (!item || typeof item.dropdownEnabled === 'boolean') return item;
    changed = true;
    return { ...item, dropdownEnabled: true };
  });
  if (!changed) return;

  await payload.updateGlobal({
    slug: 'navigation',
    data: {
      items,
      ...(navigation.ctaLink !== undefined ? { ctaLink: navigation.ctaLink } : {}),
    },
    overrideAccess: true,
  });
}

/** Run the idempotent section upgrades before the site starts serving. */
export async function migrateContentSections(payload: Payload): Promise<void> {
  try {
    await migrateSectionPage(payload, {
      pageSlug: 'testimonials',
      globalSlug: 'testimonials-page',
      section: 'testimonials',
    });
  } catch (error) {
    console.error(
      '[section-migrations] could not move the Testimonials page:',
      error instanceof Error ? error.message : error,
    );
  }

  try {
    await migrateSectionPage(payload, {
      pageSlug: 'faq',
      globalSlug: 'faqs-page',
      section: 'faqs',
    });
  } catch (error) {
    console.error(
      '[section-migrations] could not move the FAQ page:',
      error instanceof Error ? error.message : error,
    );
  }

  try {
    await repairSectionLinks(payload, {
      pageSlug: 'testimonials',
      pageTitle: 'Testimonials',
      section: 'testimonials',
    });
  } catch (error) {
    console.error(
      '[section-migrations] could not repair the Testimonials links:',
      error instanceof Error ? error.message : error,
    );
  }

  try {
    await repairSectionLinks(payload, {
      pageSlug: 'faq',
      pageTitle: 'FAQ',
      section: 'faqs',
    });
  } catch (error) {
    console.error(
      '[section-migrations] could not repair the FAQ links:',
      error instanceof Error ? error.message : error,
    );
  }

  try {
    await ensureSectionSettings(payload);
  } catch (error) {
    console.error(
      '[section-migrations] could not fill the section settings:',
      error instanceof Error ? error.message : error,
    );
  }

  try {
    await ensureNavigationDropdownSwitches(payload);
  } catch (error) {
    console.error(
      '[section-migrations] could not fill the navigation dropdown switches:',
      error instanceof Error ? error.message : error,
    );
  }

  try {
    await migrateFaqCategories(payload);
  } catch (error) {
    console.error(
      '[section-migrations] could not move FAQ groups into categories:',
      error instanceof Error ? error.message : error,
    );
  }
}
