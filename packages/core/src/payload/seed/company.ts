/** Module for company (payload/seed/company.ts). */
import type { SocialLinks } from '../../lib/site/social-links.js';

/** COMPANY. */
export const COMPANY = {
  brand: 'Your Seamstress',
  // Full business name for meta titles, social cards and structured data. The
  // visible wordmark and the legal name below stay "Your Seamstress".
  seoName: 'Your Seamstress and Embroidery',
  tagline: 'Tailoring and embroidery in Charlottetown.',
  domain: 'yourseamstress.ca',
  url: 'https://yourseamstress.ca',
  email: 'info@yourseamstress.ca',
  phone: '902-315-3691',
  phoneHref: 'tel:+19023153691',
  priceRange: '$$',
  credit: {
    label: 'Made by',
    name: 'Your Web Page',
    url: 'https://yourwebpage.ca',
  },
  hours: '9 AM to 8 PM daily, by appointment only',
  mapAddress: '44 Beach Grove Road Unit 3, Charlottetown, PE C1E 1Y5',
  reviews: {
    google: 'https://search.google.com/local/writereview?placeid=ChIJr-8giIq3X0sRb1vM3GBkm0k',
  },
  location: {
    streetNumber: '44',
    streetAddress: 'Beach Grove Rd #3',
    city: 'Charlottetown',
    province: 'Prince Edward Island',
    provinceCode: 'PE',
    country: 'Canada',
    countryCode: 'CA',
    postalCode: 'C1E 1Y5',
    summary: 'Charlottetown, Prince Edward Island, Canada',
    short: 'Charlottetown, PEI',
  },
  legal: {
    entity: 'Your Seamstress',
    tradeNameStatement: 'Tailoring and custom embroidery in Charlottetown, PEI.',
    copyrightHolder: 'Your Seamstress',
    jurisdiction:
      'the laws of Prince Edward Island and the federal laws of Canada that apply there',
  },
  reach: {
    summary:
      'A tailoring and embroidery shop on Beach Grove Road in Charlottetown, serving Prince Edward Island and shipping embroidery orders across Canada.',
    workingStyle: '9 AM to 8 PM daily, by appointment only.',
    areaServed: ['Prince Edward Island', 'Canada'] as const,
  },
  social: {
    facebook: 'https://www.facebook.com/people/Your-Seamstress/61575495053065',
    instagram: 'https://www.instagram.com/your.seamstress/',
    googleBusiness: 'https://share.google/Gk7HwmKiP3uHnR5xa',
    yelp: 'https://www.yelp.ca/biz/your-seamstress-charlottetown?osq=Your+Seamstress',
    linkedin: 'https://linkedin.com/company/your-seamstress-and-embroidery',
    github: '',
    x: '',
  } satisfies SocialLinks,
} as const;
