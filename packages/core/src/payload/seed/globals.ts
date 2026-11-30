/** Module for globals (payload/seed/globals.ts). */
import type { Payload } from 'payload';
import { COMPANY } from './company.js';
import { SERVICES } from './services.js';
import { SUBSCRIBER_EMAIL_HTML } from './email.js';
import { sectionsToLexical, textToLexical } from './lib/lexical.js';
import type { MacroMap } from '../../lib/macros/macros.js';

/** SETTINGS_SEO. */
export const SETTINGS_SEO = {
  title: 'Seamstress in Charlottetown | Your Seamstress and Embroidery',
  description:
    `Sana’s tailoring and embroidery shop in Charlottetown, PEI. Open ${COMPANY.hours}.`,
};

/** SETTINGS_KEYWORDS. */
export const SETTINGS_KEYWORDS = [
  'tailoring Charlottetown',
  'embroidery Prince Edward Island',
  'clothing alterations PEI',
  'custom clothing Charlottetown',
  'bridal alterations Charlottetown',
  'embroidery services Canada',
  'seamstress Charlottetown',
];

/** SocialSeedState type. */
type SocialSeedState = {
  meta?: {
    appId?: string | null;
    appSecret?: string | null;
  } | null;
};

/** seedSocial. */
export async function seedSocial(payload: Payload): Promise<void> {
  const current = (await payload.findGlobal({
    slug: 'social-integration',
    depth: 0,
    overrideAccess: true,
  })) as SocialSeedState | null;
  const meta = current?.meta;
  const hasMetaCredentials = Boolean(
    typeof meta?.appId === 'string' &&
      meta.appId.trim() &&
      typeof meta?.appSecret === 'string' &&
      meta.appSecret.trim(),
  );

  await payload.updateGlobal({
    slug: 'social-integration',
    data: {
      email: {
        enabled: true,
        fromName: COMPANY.brand,
        fromEmail: COMPANY.email,
        title: '{{title}}',
        template: SUBSCRIBER_EMAIL_HTML,
      },
      ...(hasMetaCredentials
        ? {}
        : {
            meta: {
              enabled: false,
              appId: '',
              appSecret: '',
              facebook: { enabled: false, accessToken: '' },
              instagram: { enabled: false, accessToken: '' },
            },
          }),
    },
    overrideAccess: true,
  });
}

/** The section labels and public segments written by the seed. */
export const SEED_CONTENT_ROUTES = {
  projects: {
    enabled: true,
    label: 'From the Shop',
    singularLabel: 'From the Shop',
    pluralLabel: 'From the Shop',
    slug: 'from-the-shop',
  },
  posts: {
    enabled: true,
    label: 'Threads',
    singularLabel: 'Thread',
    pluralLabel: 'Threads',
    slug: 'threads',
  },
  services: {
    enabled: true,
    label: 'Services',
    singularLabel: 'Service',
    pluralLabel: 'Services',
    slug: 'services',
  },
  testimonials: {
    enabled: true,
    label: 'Kind Words',
    singularLabel: 'Kind Word',
    pluralLabel: 'Kind Words',
    slug: 'kind-words',
  },
  faqs: {
    enabled: true,
    label: 'FAQs',
    singularLabel: 'FAQ',
    pluralLabel: 'FAQs',
    slug: 'faqs',
  },
};

/** seedSettings. */
export async function seedSettings(payload: Payload): Promise<void> {
  await payload.updateGlobal({
    slug: 'settings',
    data: {
      brand: COMPANY.brand,
      seoName: COMPANY.seoName,
      domain: COMPANY.domain,
      meta: SETTINGS_SEO,
      priceRange: COMPANY.priceRange,
      location: {
        streetNumber: COMPANY.location.streetNumber,
        streetAddress: COMPANY.location.streetAddress,
        city: COMPANY.location.city,
        province: COMPANY.location.province,
        provinceCode: COMPANY.location.provinceCode,
        country: COMPANY.location.country,
        countryCode: COMPANY.location.countryCode,
        postalCode: COMPANY.location.postalCode,
        summary: COMPANY.location.summary,
      },
      legal: {
        entity: COMPANY.legal.entity,
        tradeNameStatement: COMPANY.legal.tradeNameStatement,
        copyrightHolder: COMPANY.legal.copyrightHolder,
      },
      credit: COMPANY.credit,
      areaServed: COMPANY.reach.areaServed.map((label) => ({ label })),
      keywords: SETTINGS_KEYWORDS.map((keyword) => ({ keyword })),
      social: COMPANY.social,
      contentRoutes: SEED_CONTENT_ROUTES,
    },
    overrideAccess: true,
  });
}

/**
 * seedNavigationAndFooter.
 * @param payload - The payload parameter.
 * @param macros - The macros parameter.
 */
export async function seedNavigationAndFooter(payload: Payload, macros?: MacroMap): Promise<void> {
  const [pageDocs, serviceDocs] = await Promise.all([
    payload.find({ collection: 'pages', limit: 1000, pagination: false, overrideAccess: true }),
    payload.find({ collection: 'services', limit: 1000, pagination: false, overrideAccess: true }),
  ]);

  const pageItem = (slug: string, label?: string) => {
    const doc = pageDocs.docs.find((candidate: any) => candidate.slug === slug);
    return doc
      ? { link: { type: 'internal' as const, internal: { relationTo: 'pages' as const, value: String(doc.id) }, label: textToLexical(label ?? doc.title) } }
      : null;
  };

  const serviceItem = (slug: string, label?: string) => {
    const doc = serviceDocs.docs.find((candidate: any) => candidate.slug === slug);
    return doc
      ? { link: { type: 'internal' as const, internal: { relationTo: 'services' as const, value: String(doc.id) }, label: textToLexical(label ?? doc.title) } }
      : null;
  };

  const sectionItem = (
    section: 'projects' | 'posts' | 'services' | 'testimonials' | 'faqs',
    label?: string,
  ) => ({
    link: {
      type: 'section' as const,
      section,
      label: textToLexical(label ?? SEED_CONTENT_ROUTES[section].label),
    },
  });

  const present = <T,>(items: (T | null)[]): T[] => items.filter((item): item is T => Boolean(item));

  const servicesNavItem = sectionItem('services', SEED_CONTENT_ROUTES.services.label);
  const servicesDropdownItems = present(
    SERVICES.map((service) => serviceItem(service.slug, service.title)),
  );
  const visitNavItem = pageItem('where-we-work', 'Visit Us');
  const contactPage = pageDocs.docs.find((candidate: any) => candidate.slug === 'contact');
  const headerCta = contactPage
    ? {
        enabled: true,
        type: 'internal' as const,
        internal: { relationTo: 'pages' as const, value: String(contactPage.id) },
        label: textToLexical('Book now'),
        newTab: false,
      }
    : undefined;

  await payload.updateGlobal({
    slug: 'navigation',
    data: {
      items: present([
        servicesNavItem
          ? {
              ...servicesNavItem,
              dropdownEnabled: true,
              dropdownEyebrow: 'Services',
              dropdownHeading: 'Tailoring and embroidery, made to measure.',
              dropdownCtaLabel: 'Explore all services',
              children: servicesDropdownItems,
            }
          : null,
        sectionItem('projects', SEED_CONTENT_ROUTES.projects.label),
        visitNavItem
          ? {
              ...visitNavItem,
              dropdownEnabled: true,
              dropdownEyebrow: 'Visit Us',
              dropdownHeading: 'Come by the shop in Charlottetown, PEI.',
              dropdownCtaLabel: 'Visit Us',
              children: present([
                pageItem('about', 'About'),
                pageItem('process', 'Our Process'),
              ]),
            }
          : null,
        sectionItem('testimonials', SEED_CONTENT_ROUTES.testimonials.label),
        sectionItem('posts', SEED_CONTENT_ROUTES.posts.label),
        sectionItem('faqs', SEED_CONTENT_ROUTES.faqs.label),
      ]),
      ...(headerCta ? { ctaLink: headerCta } : {}),
    },
    overrideAccess: true,
  });

  await payload.updateGlobal({
    slug: 'footer',
    data: {
      tagline: 'A tailoring and embroidery shop in Charlottetown.',
      contact: sectionsToLexical(
        [{ paragraphs: [[{ macro: 'email' }], [{ macro: 'phone' }]] }],
        macros,
      ),
      columns: [
        { label: 'Services', items: present(SERVICES.map((service) => serviceItem(service.slug, service.title))) },
        {
          label: 'Explore',
          items: present([
            pageItem('where-we-work'),
            pageItem('about'),
            sectionItem('projects'),
            pageItem('process'),
            sectionItem('testimonials'),
            sectionItem('posts'),
            sectionItem('faqs'),
          ]),
        },
        { label: 'Get in touch', items: present(['contact', 'privacy', 'terms'].map((slug) => pageItem(slug))) },
      ],
      bottomLinks: present([
        pageItem('accessibility', 'Accessibility'),
        pageItem('sitemap', 'Sitemap'),
      ]),
    },
    overrideAccess: true,
  });
}
