/** Module for pages (payload/seed/pages.ts). */
import type { Payload } from 'payload';
import { ACCESSIBILITY_PAGE, ACCESSIBILITY_SECTIONS } from './accessibility.js';
import { COMPANY } from './company.js';
import {
  HOME_PROCESS_STEPS,
  PRIVACY_SECTIONS,
  PROCESS_STAGES,
  REGION_TIERS,
  REMOTE_PRACTICES,
  SECTORS,
  TERMS_SECTIONS,
} from './page-content.js';
import { sectionsToLexical, textToLexical } from './lib/lexical.js';
import { APPLE_MAPS_PLACE_URL, GOOGLE_MAPS_PLACE_URL, MAP_LOCATION } from './lib/map.js';
import { PAGE_RICH_TEXT_FIELDS } from '../../lib/lexical/fields.js';
import { SECTION_PAGE_GLOBALS } from '../globals/SectionPages.js';
import { SEED_CONTENT_ROUTES } from './globals.js';
import { CONTENT_SECTION_KEYS } from '../../lib/routing/content-routes.js';
import type { MacroMap } from '../../lib/macros/macros.js';

/** PageBlueprint type. */
type PageBlueprint = {
  slug: string;
  title: string;
  meta: { title: string; description: string };
  layout: any[];
};

/** The shop map is shared by Contact and Visit; headings differ per page. */
function shopMapBlock(heading = 'Come by the shop') {
  return {
    blockType: 'map',
    eyebrow: 'Find us',
    heading,
    address: [{ macro: 'address' }],
    latitude: MAP_LOCATION.latitude,
    longitude: MAP_LOCATION.longitude,
    googleMapsUrl: GOOGLE_MAPS_PLACE_URL,
    appleMapsUrl: APPLE_MAPS_PLACE_URL,
    googleMapsLabel: 'Open in Google Maps',
    appleMapsLabel: 'Open in Apple Maps',
  };
}

const PARKING_LOCATIONS = [
  {
    name: 'Back parking',
    latitude: 46.256133694780154,
    longitude: -63.15773219489222,
    note: 'Preferred. Continue on Beach Grove Road until you reach the back of the building. You will see parking spots at the side or back. Use the first door on the left.',
  },
  {
    name: 'Front parking',
    latitude: 46.256034426325094,
    longitude: -63.15730644836621,
    note: 'Also okay. Park in front and ring bell three. You will be buzzed in.',
  },
];

/** parkingBlock. */
function parkingBlock() {
  return {
    blockType: 'parking',
    eyebrow: 'Parking',
    heading: 'Where to park',
    intro: 'Parking 1 at the back is preferred. Parking 2 in front is also okay. Directions for each are below.',
    locations: PARKING_LOCATIONS.map((location) => ({ ...location })),
  };
}

/** PAGE_BLUEPRINTS. */
export const PAGE_BLUEPRINTS: PageBlueprint[] = [
  { slug: 'home', title: 'Home', meta: { title: 'Tailoring & Embroidery in Charlottetown | Your Seamstress and Embroidery', description: 'Alterations, custom sewing and machine embroidery from a small shop on Beach Grove Road in Charlottetown, PEI.' }, layout: [
      { blockType: 'hero', eyebrow: 'Charlottetown, Prince Edward Island', title: 'Your Seamstress', highlight: 'Tailoring, alterations and embroidery, made to measure.', lead: 'A small shop on Beach Grove Road for alterations, custom sewing and machine embroidery. Every piece starts with a fitting and an honest assessment.', primaryLink: { type: 'external', url: '/contact', label: 'Book an appointment' }, secondaryLink: { type: 'section', section: 'projects', label: `See ${SEED_CONTENT_ROUTES.projects.label}` }, facts: [{ text: 'Tailoring since 2016' }, { text: 'Custom and bridal sewing' }, { text: 'Embroidery shipped Canada-wide' }, { text: 'Local pickup in Charlottetown' }] },
      { blockType: 'content', eyebrow: 'Studio update', heading: 'Tailoring is paused. Embroidery is open.', content: sectionsToLexical([{ paragraphs: ['Tailoring and alteration appointments are paused while Sana is on maternity leave. Embroidery orders remain open, with pricing and turnaround confirmed after we review your design, and delivery across Canada. Tailoring will resume as soon as appointments reopen.'] }]), columns: 'two' },
      { blockType: 'cardGrid', eyebrow: 'Services', heading: 'Tailoring and embroidery', source: 'services', limit: 3 },
      { blockType: 'cardGrid', eyebrow: SEED_CONTENT_ROUTES.projects.label, heading: 'Recent pieces', source: 'projects', limit: 3 },
      { blockType: 'cardGrid', eyebrow: 'The process', heading: 'What a fitting involves', source: 'custom', cards: HOME_PROCESS_STEPS.map((step) => ({ number: step.number, title: step.title, description: step.description })) },
      { blockType: 'content', eyebrow: 'Appointments', heading: 'What to expect at a fitting.', content: sectionsToLexical([{ paragraphs: ['A fitting is a dedicated appointment, not a counter drop-off. The shop stays quiet, the piece goes on more than once, and there is time to talk through the details without rushing.', 'For weddings, proms and other fixed dates, book one to two weeks ahead. Custom pieces and gowns with several fittings need more time.'] }]), columns: 'two' },
      { blockType: 'cardGrid', eyebrow: 'Customer feedback', heading: 'In their words', source: 'testimonials', limit: 3 },
      {
        blockType: 'reviewInvite',
        eyebrow: 'Reviews',
        heading: 'Happy with your fitting? Tell Charlottetown.',
        description: 'A short review on Google, Facebook or Yelp helps neighbours find a tailor they can trust — and helps us keep improving.',
        buttonLabel: 'Leave a review',
        note: 'Takes less than a minute',
        links: [
          { link: { type: 'external', url: COMPANY.reviews.google, label: 'Google', newTab: true } },
          { link: { type: 'external', url: COMPANY.social.facebook, label: 'Facebook', newTab: true } },
          { link: { type: 'external', url: COMPANY.social.yelp, label: 'Yelp', newTab: true } },
        ],
        secondaryLink: { enabled: true, type: 'external', url: '/contact', label: 'Book another appointment' },
      },
      { blockType: 'cardGrid', eyebrow: SEED_CONTENT_ROUTES.posts.label, heading: 'Notes from the shop', source: 'posts', limit: 3 },
      { blockType: 'cardGrid', eyebrow: SEED_CONTENT_ROUTES.faqs.label, heading: 'Common questions', source: 'faqs', limit: 4 },
      { blockType: 'cta', eyebrow: 'Appointments', title: 'Tell us what you are bringing.', text: 'Send a photo, the date and the changes you have in mind. We will reply with the next available appointment and explain what we need to assess before confirming a price.', primaryLink: { type: 'external', url: '/contact', label: 'Request an appointment' } },
    ] },
  { slug: 'about', title: 'About', meta: { title: 'About Your Seamstress and Embroidery | Tailoring in Charlottetown', description: 'Meet Sana and the Charlottetown shop behind Your Seamstress and Embroidery, with a focus on careful fitting, custom clothing and embroidery.' }, layout: [
      { blockType: 'hero', eyebrow: 'About', title: 'A tailoring practice built on precision and care.', lead: 'Sana has been tailoring since 2016 and opened the shop after moving to PEI.', facts: [{ text: 'Shop opened in 2025' }, { text: 'Charlottetown, PEI' }, { text: 'Custom and bridal sewing' }, { text: 'Embroidery in-house' }] },
      { blockType: 'content', eyebrow: 'Our story', heading: 'From a passion project to a full-service shop', content: sectionsToLexical([
        { paragraphs: [
          'Sana began sewing professionally in 2016. What started as a passion project grew into a full-time tailoring practice, and in 2024 she moved to Prince Edward Island.',
          'In 2025 she opened Your Seamstress on Beach Grove Road, a full-service shop built on nearly a decade of fitting, construction and embroidery experience.',
        ] },
      ]), columns: 'two' },
      { blockType: 'content', eyebrow: 'Our commitment', heading: 'What you can count on', content: sectionsToLexical([
        { bullets: [
          'One piece at a time, so every fitting gets proper attention',
          'Quality materials and professional techniques',
          'Honest pricing and timelines after we assess the piece',
          'Workmanship guaranteed, with corrections made at no extra charge',
        ] },
      ]), columns: 'two' },
      { blockType: 'cta', eyebrow: 'Visit us', title: 'Book a visit.', text: 'Bring the piece, or a photo of it, and we will talk through the fit, the fabric and the timeline.', primaryLink: { type: 'external', url: '/contact', label: 'Request a visit' } },
    ] },
  { slug: 'process', title: 'Our Process', meta: { title: 'Our Tailoring Process | Your Seamstress and Embroidery in Charlottetown', description: 'See how a fitting unfolds at Your Seamstress and Embroidery, from consultation and measurements to careful construction and the final fitting.' }, layout: [
      { blockType: 'hero', eyebrow: 'Our process', title: 'From first fitting to final stitch.', lead: 'Four stages, with the price and timeline confirmed before we begin.' },
      { blockType: 'cardGrid', source: 'custom', cards: PROCESS_STAGES.map((item) => ({ number: item.number, title: item.title, description: item.whatHappens })) },
      { blockType: 'content', eyebrow: 'Before you arrive', heading: 'What to bring to a fitting', content: sectionsToLexical([
        { bullets: [
          'The garment, clean and ready to try on',
          'The shoes you plan to wear with it',
          'The undergarments or shapewear you will use',
          'Photos or a reference piece that shows the fit you want',
          'The date you need it by, if there is one',
        ] },
      ]), columns: 'two' },
      { blockType: 'cta', eyebrow: 'Book a fitting', title: 'Book the first fitting.', text: 'Bring the piece and the date. We will confirm the fitting plan, price and pickup window before we begin.', primaryLink: { type: 'external', url: '/contact', label: 'Request a fitting' } },
    ] },
  { slug: 'where-we-work', title: 'Visit', meta: { title: 'Visit the Shop | Your Seamstress and Embroidery in Charlottetown', description: `Find the Your Seamstress and Embroidery shop in Charlottetown. Open ${COMPANY.hours}.` }, layout: [
      { blockType: 'hero', eyebrow: 'Visit us', title: 'Find us in Charlottetown.', lead: ['Open ', { macro: 'hours' }, '.'] },
      { blockType: 'cardGrid', source: 'custom', cards: REGION_TIERS.map((item) => ({ number: item.number, title: item.title, description: `${item.subtitle}: ${item.description}` })) },
      { blockType: 'cardGrid', eyebrow: 'At your appointment', heading: 'What to expect', source: 'custom', cards: REMOTE_PRACTICES.map((item) => ({ number: item.number, title: item.title, description: item.description })) },
      { blockType: 'content', eyebrow: 'Getting here', heading: 'The details', content: [
        { paragraphs: [
          ['You’ll find the shop at ', { macro: 'address' }, '. Call ', { macro: 'phone' }, ' or email ', { macro: 'email' }, ' to book, ask for directions or arrange local pickup.'],
          'Embroidery orders can be collected in Charlottetown or shipped anywhere in Canada.',
        ] },
      ], columns: 'two' },
      shopMapBlock('Find the shop'),
      parkingBlock(),
      { blockType: 'cta', eyebrow: 'Book a fitting', title: 'Plan your visit.', text: 'Tell us what you are bringing and when you need it, and we will find a time that suits.', primaryLink: { type: 'external', url: '/contact', label: 'Request a time' } },
    ] },
  { slug: 'contact', title: 'Contact', meta: { title: 'Book a Fitting Today | Contact Your Seamstress and Embroidery PEI', description: `Contact the Charlottetown shop about alterations, custom sewing or embroidery. Open ${COMPANY.hours}.` }, layout: [
      { blockType: 'hero', eyebrow: 'Contact', title: 'Book your fitting.', lead: ['Call, email or send the form. Open ', { macro: 'hours' }, '.'] },
      { blockType: 'cardGrid', eyebrow: 'Get in touch', heading: 'Contact us your way', source: 'custom', cards: [
        { title: 'Email', description: ['Send your questions, photos or project details to ', { macro: 'email' }, '.'], link: { type: 'external', url: `mailto:${COMPANY.email}`, newTab: false } },
        { title: 'Phone', description: ['Prefer to talk? Call us at ', { macro: 'phone' }, '.'], link: { type: 'external', url: COMPANY.phoneHref, newTab: false } },
        { title: 'Visit', description: 'Find us on the map below.' },
      ] },
      { blockType: 'content', eyebrow: 'Update', heading: 'Embroidery orders only, for now.', content: sectionsToLexical([{ paragraphs: ['Sana is taking care of her health and expecting a new arrival, so tailoring and alteration appointments are paused. Embroidery is still open, with pricing and turnaround confirmed after we review your design, and delivery across Canada. Tailoring will return as soon as she is ready.'] }]), columns: 'two' },
      { blockType: 'form', eyebrow: 'Appointment request', heading: 'Tell us about your piece' },
      { blockType: 'cardGrid', eyebrow: 'Helpful details', heading: 'What to include in your message', source: 'custom', cards: [
        { title: 'The piece', description: 'Tell us what it is: a garment for alteration, a custom design, an embroidery order or an upholstery project.' },
        { title: 'Photos', description: 'A picture of the piece and the area that bothers you is the fastest way to start.' },
        { title: 'The date', description: 'Tell us when you need it. For weddings, proms and events, include the date so we can plan the fittings.' },
      ] },
      { blockType: 'content', eyebrow: 'Next steps', heading: 'What happens after you reach out', content: sectionsToLexical([
        { paragraphs: ['If a fitting is needed, we will book a time, assess the piece and confirm the price before we begin.', 'For embroidery, we review your design first, then confirm pricing, digitizing and delivery options.'] },
      ]) },
      shopMapBlock(),
      parkingBlock(),
    ] },
  { slug: 'sitemap', title: 'Sitemap', meta: { title: 'Sitemap | Your Seamstress and Embroidery', description: `A visual sitemap of Your Seamstress and Embroidery: every page, service, ${SEED_CONTENT_ROUTES.projects.label} and ${SEED_CONTENT_ROUTES.posts.label} in one place.` }, layout: [
      { blockType: 'hero', eyebrow: 'Sitemap', title: 'Every page, in one place.', lead: `A visual index of the shop website: pages, services, ${SEED_CONTENT_ROUTES.projects.label} and ${SEED_CONTENT_ROUTES.posts.label}.` },
      { blockType: 'sitemap', showXmlLink: true },
    ] },
  { slug: 'privacy', title: 'Privacy Policy', meta: { title: 'Privacy Policy | Your Seamstress and Embroidery in Charlottetown, PEI', description: 'Learn how Your Seamstress and Embroidery collects, uses and protects personal information when you visit the website, book a fitting or place an order.' }, layout: [{ blockType: 'hero', eyebrow: 'Legal', title: 'Privacy Policy', lead: 'How personal information is handled at Your Seamstress and Embroidery.' }, { blockType: 'content', content: PRIVACY_SECTIONS, columns: 'one' }] },
  { slug: 'terms', title: 'Terms of Service', meta: { title: 'Terms of Service | Your Seamstress and Embroidery Tailoring in PEI', description: 'Read the terms for using the Your Seamstress and Embroidery website and shop services, including pricing, appointments, payment and cancellations.' }, layout: [{ blockType: 'hero', eyebrow: 'Legal', title: 'Terms of Service', lead: 'Terms for using this website and our services.' }, { blockType: 'content', content: TERMS_SECTIONS, columns: 'one' }] },
  { slug: 'accessibility', title: 'Accessibility', meta: { title: ACCESSIBILITY_PAGE.metaTitle, description: ACCESSIBILITY_PAGE.metaDescription }, layout: [
      { blockType: 'hero', eyebrow: 'Accessibility', title: ACCESSIBILITY_PAGE.heroTitle, lead: ACCESSIBILITY_PAGE.lead },
      { blockType: 'content', content: ACCESSIBILITY_SECTIONS, columns: 'one' },
    ] },
  ];


/** Layout and SEO copy for the section landing page globals. */
export const SECTION_PAGE_BLUEPRINTS = {
  projects: { meta: { title: `${SEED_CONTENT_ROUTES.projects.label} | Your Seamstress and Embroidery in PEI`, description: 'Browse custom garments, bridal alterations and embroidery made by Your Seamstress and Embroidery in Charlottetown, PEI.' }, layout: [
      { blockType: 'hero', eyebrow: SEED_CONTENT_ROUTES.projects.label, title: 'Pieces made to fit.', lead: 'A selection of custom garments, alterations and finished pieces from the shop.' },
      { blockType: 'cardGrid', source: 'projects', limit: 50 },
      { blockType: 'cta', eyebrow: 'Your piece next', title: 'Have something in mind?', text: 'Bring a photo, a fabric or a garment that almost fits. We will take it from there.', primaryLink: { type: 'external', url: '/contact', label: 'Start a piece' } },
    ] },
  posts: { meta: { title: `${SEED_CONTENT_ROUTES.posts.label} | Fitting Notes from Your Seamstress and Embroidery in PEI`, description: `Read ${SEED_CONTENT_ROUTES.posts.label} from Your Seamstress and Embroidery for practical notes on fittings, alterations, embroidery and caring for the pieces you love.` }, layout: [
      { blockType: 'hero', eyebrow: SEED_CONTENT_ROUTES.posts.label, title: 'Notes from the shop.', lead: 'Practical guides on fittings, alterations, embroidery and caring for the pieces you love.' },
      { blockType: 'posts', showSubscribe: true },
    ] },
  services: { meta: { title: 'Tailoring and Embroidery Services | Your Seamstress and Embroidery', description: 'Tailoring, alterations, custom sewing and machine embroidery from a Charlottetown shop. Pricing confirmed after assessment, before we begin.' }, layout: [
      { blockType: 'hero', eyebrow: 'Services', title: 'Tailoring and embroidery, under one roof.', lead: 'From a hem to a fully custom piece, every job starts with a fitting and a price you approve before we begin.' },
      { blockType: 'cardGrid', source: 'services', limit: 50 },
      { blockType: 'cardGrid', eyebrow: 'Perfect for', heading: 'Who we serve', source: 'custom', cards: SECTORS.map((item) => ({ number: item.number, title: item.title, description: item.description })) },
      { blockType: 'content', eyebrow: 'Not sure where to start?', heading: 'Send a photo first.', content: sectionsToLexical([
        { paragraphs: ['A photo of the piece, the label and the area that bothers you is enough to start. We will tell you whether it is a straightforward alteration, a rebuild or an embroidery job, and what the change involves.'] },
      ]), columns: 'two' },
      { blockType: 'cta', eyebrow: 'Book a fitting', title: 'Tell us about the piece.', text: 'Send a photo and the date you need it. We will assess the piece, confirm the right service and book the next fitting.', primaryLink: { type: 'external', url: '/contact', label: 'Request a fitting' } },
    ] },
  testimonials: { meta: { title: 'Client Reviews | Your Seamstress and Embroidery Tailoring PEI', description: 'Read reviews from Your Seamstress and Embroidery customers in Charlottetown and across PEI.' }, layout: [
      { blockType: 'hero', eyebrow: 'Customer reviews', title: 'What our customers say', lead: 'Reviews from customers in Charlottetown and across PEI, shown as written.', facts: [{ text: 'Customer reviews' }, { text: 'Google · Facebook · Yelp' }, { text: 'Charlottetown, PE' }] },
      { blockType: 'testimonials', eyebrow: 'Customer reviews', heading: 'In their words', limit: 12 },
      { blockType: 'cta', eyebrow: 'Book a fitting', title: 'See the pieces in person.', text: 'Book a fitting and judge the finish for yourself.', primaryLink: { type: 'external', url: '/contact', label: 'Request a fitting' } },
    ] },
  faqs: { meta: { title: `${SEED_CONTENT_ROUTES.faqs.label} | Your Seamstress and Embroidery in Charlottetown, PEI`, description: 'Find answers about booking, fittings, alterations, embroidery, turnaround times and pricing at Your Seamstress and Embroidery in Charlottetown, PEI.' }, layout: [
      { blockType: 'hero', eyebrow: SEED_CONTENT_ROUTES.faqs.label, title: 'Questions, answered.', lead: ['Open ', { macro: 'hours' }, '. Booking, pricing and what to expect at your fitting.'] },
      { blockType: 'cardGrid', source: 'faqs', limit: 100 },
      { blockType: 'cta', eyebrow: 'Still wondering?', title: 'Ask us directly.', text: 'Send a photo of the piece or describe what you need. We will give you a straight answer.', primaryLink: { type: 'external', url: '/contact', label: 'Contact us' } },
    ] },
};

/** PAGE_COUNT. */
export const PAGE_COUNT = PAGE_BLUEPRINTS.length;

/** isLinkObject. */
function isLinkObject(value: any): boolean {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      (value.type === 'internal' || value.type === 'section' || value.type === 'external') &&
      ('url' in value || 'internal' in value),
  );
}

/** Keep the seed read easily as strings or explicit macro parts while creating
 * Lexical for every field the CMS edits with the macro-capable rich-text editor.
 * Link labels and custom URLs use that editor; form-field labels stay strings. */
function withPageRichText(value: any, key?: string, macros?: MacroMap, parentIsLink = false): any {
  // Already-built Lexical documents are left as they are.
  if (value && typeof value === 'object' && !Array.isArray(value) && 'root' in value) {
    return value;
  }

  if (key && PAGE_RICH_TEXT_FIELDS.has(key)) {
    if (typeof value === 'string' && !value.trim()) return value;
    if (key === 'content' && Array.isArray(value)) {
      return sectionsToLexical(value, macros);
    }
    if (typeof value === 'string' || Array.isArray(value)) {
      return textToLexical(value, macros);
    }
  }

  if (parentIsLink && (key === 'label' || key === 'url')) {
    if (typeof value === 'string') return textToLexical(value, macros);
    return value;
  }

  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((item) => withPageRichText(item, undefined, macros));
  if (!value || typeof value !== 'object') return value;

  const link = isLinkObject(value);
  const next = Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([childKey, child]) => [
      childKey,
      withPageRichText(child, childKey, macros, link),
    ]),
  );
  return link && next.enabled === undefined ? { ...next, enabled: true } : next;
}

/**
 * seedPages.
 * @param payload - The payload parameter.
 * @param contactFormId - The contact form id parameter.
 * @param macros - The macros parameter.
 */
export async function seedPages(
  payload: Payload,
  contactFormId: string | number | null,
  macros?: MacroMap,
): Promise<number> {
  let count = 0;

  for (const page of PAGE_BLUEPRINTS) {
    const layout = page.layout.map((block: any) => {
      const withForm = block.blockType === 'form' && contactFormId ? { ...block, form: contactFormId } : block;
      return withPageRichText(withForm, undefined, macros);
    });
    await payload.create({
      collection: 'pages',
      data: { ...page, layout, _status: 'published' },
      overrideAccess: true,
      // The seed is a full replace, so atomicity is unnecessary. Payload v4's
      // Mongo transactions can falsely reject nested macro relationships
      // during concurrent validation.
      disableTransaction: true,
    });
    count += 1;
  }

  return count;
}

/**
 * Seed the section landing page globals. Their public label, slug and
 * visibility come from Settings, so only page content and SEO copy live here.
 */
export async function seedSectionPages(
  payload: Payload,
  macros?: MacroMap,
): Promise<number> {
  let count = 0;
  for (const section of CONTENT_SECTION_KEYS) {
    const blueprint = SECTION_PAGE_BLUEPRINTS[section];
    const layout = blueprint.layout.map((block: any) =>
      withPageRichText(block, undefined, macros),
    );
    await payload.updateGlobal({
      slug: SECTION_PAGE_GLOBALS[section] as any,
      data: { meta: blueprint.meta, layout },
      overrideAccess: true,
    });
    count += 1;
  }
  return count;
}
