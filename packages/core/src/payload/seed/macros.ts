/** Module for macros (payload/seed/macros.ts). */
import type { Payload } from 'payload';
import { COMPANY } from './company.js';
import { macrosFromDocs } from '../../lib/cms/macros.js';
import { googleMapsSearchUrl } from './lib/map.js';
import { textToLexical } from './lib/lexical.js';
import type { MacroMap } from '../../lib/macros/macros.js';

/** SeedMacro interface. */
export interface SeedMacro {
  title: string;
  key: string;
  value: string;
  link?: { url: string; newTab: boolean };
}

/** MACROS. */
export const MACROS: SeedMacro[] = [
  {
    title: 'Phone',
    key: 'phone',
    value: COMPANY.phone,
    link: { url: COMPANY.phoneHref, newTab: false },
  },
  {
    title: 'Email',
    key: 'email',
    value: COMPANY.email,
    link: { url: `mailto:${COMPANY.email}`, newTab: false },
  },
  {
    title: 'Address',
    key: 'address',
    value: COMPANY.mapAddress,
    link: { url: googleMapsSearchUrl(COMPANY.mapAddress), newTab: true },
  },
  {
    title: 'Hours',
    key: 'hours',
    value: COMPANY.hours,
  },
  {
    title: 'Facebook',
    key: 'facebook',
    value: 'Facebook',
    link: { url: COMPANY.social.facebook, newTab: true },
  },
  {
    title: 'Instagram',
    key: 'instagram',
    value: 'Instagram',
    link: { url: COMPANY.social.instagram, newTab: true },
  },
  {
    title: 'Yelp',
    key: 'yelp',
    value: 'Yelp',
    link: { url: COMPANY.social.yelp, newTab: true },
  },
  {
    title: 'Google',
    key: 'google',
    value: 'Google',
    link: { url: COMPANY.social.googleBusiness, newTab: true },
  },
  {
    title: 'Contact Page',
    key: 'contact-page',
    value: "contact page",
    // The pages do not exist yet, so this starts as a site path and the seed's
    // link normalisation publishes it as an internal Page relationship.
    link: { url: "/contact", newTab: false },
  }
];

/** getSeedMacroMap. */
export async function getSeedMacroMap(payload: Payload): Promise<MacroMap> {
  const result = await payload.find({
    collection: 'macros',
    limit: 200,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  return macrosFromDocs(result.docs);
}

/** seedMacros. */
export async function seedMacros(payload: Payload): Promise<number> {
  for (const macro of MACROS) {
    const { link, ...fields } = macro;
    await payload.create({
      collection: 'macros',
      data: {
        ...fields,
        // Seed links are custom URLs, stored in the shared link field whose
        // URL is rich text (so a Macro block can be embedded in it).
        ...(link
          ? {
              link: {
                type: 'external' as const,
                url: textToLexical(link.url),
                newTab: link.newTab,
              },
            }
          : {}),
      },
      overrideAccess: true,
    });
  }

  return MACROS.length;
}
