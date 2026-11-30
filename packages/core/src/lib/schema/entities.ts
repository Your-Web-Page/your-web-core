/** Module for entities (lib/schema/entities.ts). */
import type { FaqItem, Project, Service } from '../cms.js';
import type { JsonLdNode } from './types.js';
import { organizationId } from './ids.js';
import { buildCanonicalUrl, resolveOgImageUrl, type SeoImage } from '../seo/seo.js';

/** Build a JSON-LD Service node for a service detail page. */
export function serviceNode(service: Service, path: string): JsonLdNode {
  const url = buildCanonicalUrl(path);
  const image = resolveOgImageUrl(service.image as SeoImage | undefined);
  return {
    '@type': 'Service',
    '@id': `${url}#service`,
    name: service.title,
    serviceType: service.title,
    description: service.meta?.description || service.short,
    ...(image ? { image } : {}),
    provider: { '@id': organizationId() },
    areaServed: ['Prince Edward Island', 'Canada', 'Worldwide'],
    url,
    mainEntityOfPage: { '@id': `${url}#seamstress` },
    ...(service.included?.length
      ? {
          hasOfferCatalog: {
            '@type': 'OfferCatalog',
            name: `${service.title} scope`,
            itemListElement: service.included.map((item) => ({
              '@type': 'Offer',
              itemOffered: { '@type': 'Service', name: item },
            })),
          },
        }
      : {}),
  };
}

/** Build a JSON-LD CreativeWork node for a project detail page. */
export function projectNode(project: Project, path: string): JsonLdNode {
  const url = buildCanonicalUrl(path);
  const image = resolveOgImageUrl(project.image as SeoImage | undefined);
  return {
    '@type': 'CreativeWork',
    '@id': `${url}#project`,
    name: project.title,
    description: project.summary,
    ...(image ? { image } : {}),
    url,
    creator: { '@id': organizationId() },
    ...(project.tags?.length ? { keywords: project.tags.join(', ') } : {}),
    genre: project.type,
    ...(project.updatedAt ? { dateModified: new Date(project.updatedAt).toISOString() } : {}),
    mainEntityOfPage: { '@id': `${url}#seamstress` },
    inLanguage: 'en-CA',
  };
}

/** Convert FAQ items into JSON-LD Question nodes. */
export function faqQuestions(items: FaqItem[]): JsonLdNode[] {
  return items.map((item) => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: { '@type': 'Answer', text: item.answer },
  }));
}

/** Build a JSON-LD FAQPage node from a list of FAQ items. */
export function faqNode(items: FaqItem[], path?: string): JsonLdNode {
  const url = path ? buildCanonicalUrl(path) : undefined;
  return {
    '@type': 'FAQPage',
    ...(url
      ? {
          '@id': `${url}#faq`,
          url,
          isPartOf: { '@id': `${url}#seamstress` },
          inLanguage: 'en-CA',
        }
      : {}),
    mainEntity: faqQuestions(items),
  };
}

/** Build a JSON-LD ItemList node for a collection listing page. */
export function itemListNode({
  name,
  items,
  path,
}: {
  name: string;
  items: { title: string; slug: string; date?: string }[];
  path: string;
}): JsonLdNode {
  return {
    '@type': 'ItemList',
    '@id': `${buildCanonicalUrl(path)}#items`,
    url: buildCanonicalUrl(path),
    name,
    numberOfItems: items.length,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.title,
      url: buildCanonicalUrl(`${path.replace(/\/$/, '')}/${item.slug}`),
    })),
  };
}
