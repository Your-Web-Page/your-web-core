/** Module for page (lib/schema/page.ts). */
import type { PostEntry } from '../cms.js';
import { getPostPublishedDate } from '../seo/news-feed.js';
import type { JsonLdNode } from './types.js';
import { getSocialLinks } from '../site/social-links.js';
import { organizationId, websiteId } from './ids.js';
import {
  buildCanonicalUrl,
  DEFAULT_OG_IMAGE_PATH,
  getBaseUrl,
  resolveOgImageUrl,
  resolveStructuredImageUrls,
  type SeoImage,
} from '../seo/seo.js';

/** Build a JSON-LD WebPage (or subtype) node for a public route. */
export function webPageNode({
  path,
  title,
  description,
  image,
  type = 'WebPage',
  datePublished,
  dateModified,
  breadcrumb = false,
  keywords,
  mainEntity,
}: {
  path: string;
  title: string;
  description?: string;
  image?: string;
  type?: 'WebPage' | 'CollectionPage' | 'AboutPage' | 'ContactPage' | 'FAQPage';
  datePublished?: string;
  dateModified?: string;
  breadcrumb?: boolean;
  keywords?: string[];
  mainEntity?: JsonLdNode | JsonLdNode[];
}): JsonLdNode {
  const url = buildCanonicalUrl(path);
  return {
    '@type': type,
    '@id': `${url}#webpage`,
    url,
    name: title,
    ...(description ? { description } : {}),
    ...(image ? { primaryImageOfPage: { '@type': 'ImageObject', url: image } } : {}),
    isPartOf: { '@id': websiteId() },
    about: { '@id': organizationId() },
    publisher: { '@id': organizationId() },
    inLanguage: 'en-CA',
    ...(breadcrumb ? { breadcrumb: { '@id': `${url}#breadcrumb` } } : {}),
    ...(datePublished ? { datePublished } : {}),
    ...(dateModified ? { dateModified } : {}),
    ...(keywords?.length ? { keywords: keywords.join(', ') } : {}),
    ...(mainEntity ? { mainEntity } : {}),
  };
}

/** Build a JSON-LD BreadcrumbList node from breadcrumb trail items. */
export function breadcrumbNode(
  items: { label: string; href?: string }[],
  path: string,
): JsonLdNode {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${buildCanonicalUrl(path)}#breadcrumb`,
    itemListElement: items.map((item, index) => {
      // Google's breadcrumb examples include the page's own URL on the final item.
      const href = item.href ?? (index === items.length - 1 ? path : undefined);
      return {
        '@type': 'ListItem',
        position: index + 1,
        name: item.label,
        ...(href ? { item: buildCanonicalUrl(href) } : {}),
      };
    }),
  };
}

/** Build a JSON-LD NewsArticle node for a published post page. */
export function articleNode({
  entry,
  settings,
  path,
}: {
  entry: PostEntry & { updatedAt?: string };
  settings: any;
  path: string;
}): JsonLdNode {
  const url = buildCanonicalUrl(path);
  const base = getBaseUrl();
  const images = resolveStructuredImageUrls(entry.image);
  if (!images.length) images.push(`${base}${DEFAULT_OG_IMAGE_PATH}`);
  const logo =
    resolveOgImageUrl(settings?.meta?.image as SeoImage | undefined) ||
    `${base}/icons/android-chrome-512x512.png`;
  const published = entry.isoDate ? getPostPublishedDate(entry.isoDate)?.toISOString() : undefined;
  const modified = entry.updatedAt ? new Date(entry.updatedAt).toISOString() : published;
  const publisherName = settings?.seoName || settings?.brand || '';
  const sameAs = getSocialLinks(settings?.social).map(({ href }) => href);

  return {
    '@type': 'NewsArticle',
    '@id': `${url}#article`,
    headline: entry.title,
    description: entry.excerpt,
    image: images,
    ...(published ? { datePublished: published } : {}),
    ...(modified ? { dateModified: modified } : {}),
    author: entry.author
      ? { '@type': 'Person', name: entry.author.name }
      : { '@type': 'Organization', '@id': organizationId(), name: publisherName, url: base },
    publisher: {
      '@type': 'Organization',
      '@id': organizationId(),
      name: publisherName,
      url: base,
      ...(sameAs.length ? { sameAs } : {}),
      logo: { '@type': 'ImageObject', url: logo },
    },
    isPartOf: { '@id': websiteId() },
    about: { '@id': organizationId() },
    mainEntityOfPage: { '@id': `${url}#webpage` },
    articleSection: entry.category,
    ...(entry.tags?.length ? { keywords: entry.tags.join(', ') } : {}),
    isAccessibleForFree: true,
    inLanguage: 'en-CA',
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['h1', 'article p'],
    },
  };
}
