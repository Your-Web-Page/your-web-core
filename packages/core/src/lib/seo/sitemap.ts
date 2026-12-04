/** Module for sitemap (lib/seo/sitemap.ts). */
import { Readable } from 'node:stream';
import type { MetadataRoute } from 'next';
import { ErrorLevel, SitemapStream, streamToPromise } from 'sitemap';
import {
  getCmsPages,
  getCmsPosts,
  getCmsProjects,
  getCmsSectionPage,
  getCmsServices,
  getCmsSettings,
} from '../cms.js';
import { getSiteCollectionDocuments } from '../cms/site-collections.js';
import { getSiteCollectionDefinitions } from '../../payload/site-collection-registry.js';
import {
  contentRoutes,
  contentSectionKeys,
  feedGroup,
  sectionPath,
  type ContentSectionKey,
} from '../../routing/content-routes.js';
import { getSiteGroupByCollection } from '../../payload/site-runtime.js';
import { resolveImageUrl, type PayloadMediaObject } from '../media/media.js';
import { getBaseUrl } from './seo.js';

/** SitemapEntry type. */
type SitemapEntry = MetadataRoute.Sitemap[number];

/**
 * absoluteImage.
 * @param image - The image parameter.
 * @param base - The base parameter.
 */
function absoluteImage(
  image: PayloadMediaObject | null | undefined,
  base: string,
): string[] | undefined {
  const url = resolveImageUrl(image, 'og');
  if (!url) return undefined;
  return [url.startsWith('http') ? url : `${base}${url.startsWith('/') ? url : `/${url}`}`];
}

/**
 * Build one sitemap from the same CMS data the site renders. With no section,
 * this is the full sitemap; with a section, it contains that section's landing
 * page and detail pages only.
 */
export async function buildSitemapEntries(
  section?: ContentSectionKey,
): Promise<SitemapEntry[]> {
  const base = getBaseUrl();
  const sectionKeys = contentSectionKeys();
  // Only query the content collections the site actually declared. A site with
  // a custom group (or no content pack at all) must still build a sitemap.
  const servicesGroup = getSiteGroupByCollection('services');
  const projectsGroup = getSiteGroupByCollection('projects');
  const postsGroup = getSiteGroupByCollection('posts');
  const [pages, services, projects, posts, settings, sectionPages] = await Promise.all([
    getCmsPages(),
    servicesGroup ? getCmsServices() : Promise.resolve([]),
    projectsGroup ? getCmsProjects() : Promise.resolve([]),
    postsGroup ? getCmsPosts() : Promise.resolve([]),
    getCmsSettings(),
    Promise.all(sectionKeys.map((key) => getCmsSectionPage(key))),
  ]);
  const routes = contentRoutes(settings);
  const feed = feedGroup();
  const feedKey = feed?.key;
  const feedEntries = feed?.collectionSlug === 'posts' ? posts : [];
  const siteCollectionDefinitions = section
    ? []
    : getSiteCollectionDefinitions().filter((definition) => definition.path);
  const siteCollectionEntries = await Promise.all(
    siteCollectionDefinitions.map(async (definition) => ({
      definition,
      docs: await getSiteCollectionDocuments({
        collection: definition.slug,
        pagination: false,
        sort: 'sortOrder',
      }).catch(() => []),
    })),
  );
  const entries: SitemapEntry[] = [];
  const seen = new Set<string>();

  const add = (
    path: string,
    lastModified: string | Date | undefined,
    changeFrequency: NonNullable<SitemapEntry['changeFrequency']>,
    priority: number,
    images?: string[],
  ) => {
    const url = `${base}${path === '/' ? '' : path}`;
    if (seen.has(url)) return;
    seen.add(url);
    entries.push({
      url,
      ...(lastModified ? { lastModified: new Date(lastModified) } : {}),
      changeFrequency,
      priority,
      ...(images?.length ? { images } : {}),
    });
  };

  if (!section) {
    const home = pages.find((page: any) => page.slug === 'home');
    add('/', home?.updatedAt, 'daily', 1);
  }

  // Each enabled section owns a landing page global, so its URL exists even
  // though the Pages collection no longer holds a document for it.
  sectionKeys.forEach((key, index) => {
    if (section && section !== key) return;
    if (routes[key]?.enabled === false) return;
    add(
      sectionPath(key, routes),
      (sectionPages[index] as any)?.updatedAt,
      key === feedKey ? 'daily' : 'weekly',
      0.8,
    );
  });

  for (const page of pages as any[]) {
    const slug = typeof page.slug === 'string' ? page.slug.trim() : '';
    if (!slug || slug === 'home') continue;
    if (section || slug === 'sitemap') continue;
    add(`/${slug}`, page.updatedAt, 'weekly', 0.8);
  }

  if (
    (!section || section === servicesGroup?.key) &&
    servicesGroup &&
    routes[servicesGroup.key]?.enabled !== false
  ) {
    for (const service of services) {
      add(
        sectionPath(servicesGroup.key, routes, service.slug),
        service.updatedAt,
        'monthly',
        0.85,
        absoluteImage(service.image as PayloadMediaObject | null, base),
      );
    }
  }

  if (
    (!section || section === projectsGroup?.key) &&
    projectsGroup &&
    routes[projectsGroup.key]?.enabled !== false
  ) {
    for (const project of projects) {
      add(
        sectionPath(projectsGroup.key, routes, project.slug),
        project.updatedAt,
        'monthly',
        0.7,
        absoluteImage(project.image as PayloadMediaObject | null, base),
      );
    }
  }

  if ((!section || section === feedKey) && feedKey && routes[feedKey]?.enabled !== false) {
    for (const entry of feedEntries) {
      add(
        sectionPath(feedKey, routes, entry.slug),
        entry.updatedAt ?? entry.isoDate,
        'weekly',
        0.75,
        absoluteImage(entry.image as PayloadMediaObject | null, base),
      );
    }
  }

  for (const { definition, docs } of siteCollectionEntries) {
    const root = definition.path?.replace(/\/$/, '') || '';
    if (!root) continue;
    const indexUpdatedAt = docs.reduce<string | undefined>((latest, doc) => {
      const updated = (doc as { updatedAt?: string }).updatedAt;
      return updated && (!latest || updated > latest) ? updated : latest;
    }, undefined);
    add(root.startsWith('/') ? root : `/${root}`, indexUpdatedAt, 'weekly', 0.7);

    for (const doc of docs as Array<{
      image?: unknown;
      slug?: string;
      updatedAt?: string;
    }>) {
      const slug = typeof doc.slug === 'string' ? doc.slug.trim() : '';
      if (!slug) continue;
      add(
        `${root.startsWith('/') ? root : `/${root}`}/${slug}`,
        doc.updatedAt,
        'monthly',
        0.6,
        absoluteImage(doc.image as PayloadMediaObject | null, base),
      );
    }
  }

  if (!section) add('/sitemap', undefined, 'monthly', 0.3);

  return entries;
}

/** Render sitemap entries as a standards-compliant XML urlset. */
export async function renderSitemapXml(entries: SitemapEntry[]): Promise<string> {
  const base = getBaseUrl();
  const stream = new SitemapStream({ hostname: base, level: ErrorLevel.THROW });

  const items = entries.map((entry) => {
    const path = entry.url.startsWith(base)
      ? entry.url.slice(base.length) || '/'
      : entry.url;
    return {
      url: path,
      ...(entry.lastModified ? { lastmod: entry.lastModified } : {}),
      changefreq: entry.changeFrequency,
      priority: entry.priority,
      ...(entry.images?.length
        ? { img: entry.images.map((url) => ({ url })) }
        : {}),
    };
  });

  const xml = await streamToPromise(Readable.from(items).pipe(stream));
  return xml.toString();
}

