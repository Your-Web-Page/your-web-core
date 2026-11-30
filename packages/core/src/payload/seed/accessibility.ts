/** Module for accessibility (payload/seed/accessibility.ts). */
import type { LegalSection } from './page-content.js';

/**
 * Accessibility statement copy.
 *
 * The published page lives in the Pages collection; this is the seed copy used
 * for a fresh database and the baseline for new environments. The statement is
 * a normal Content block, edited the same way as Terms and Privacy.
 */
export const ACCESSIBILITY_PAGE = {
  metaTitle: 'Accessibility | Your Seamstress and Embroidery',
  metaDescription:
    'The practical accessibility steps at Your Seamstress and Embroidery, what is still outside our control, and how to get help. We are not certified or accredited.',
  heroTitle: 'A site we keep improving.',
  lead: 'We do not have accessibility certification or accreditation. We do try our best to make this site easier to use for people who need extra support, and we want to hear when it still falls short.',
};

/** ACCESSIBILITY_SECTIONS. */
export const ACCESSIBILITY_SECTIONS: LegalSection[] = [
  {
    heading: 'Our commitment',
    paragraphs: [
      'The shop should be easy to reach online, too.',
      'We do not have accessibility certification or accreditation, and we do not claim formal compliance with an accessibility standard. What we can do is keep adding the practical things that make the site easier to use, especially for people who rely on a keyboard, a screen reader, magnification or other support.',
      'We try our best to keep as many of those supports in place as we can. This page describes what is here now; it is not a certificate or an outside audit.',
      'If something here does not suit you, please get in touch so we can put it right or give you the information another way.',
    ],
  },
  {
    heading: 'What is in place',
    paragraphs: ['The practical supports we have added so far.'],
    bullets: [
      'A skip link lets keyboard users jump straight to the main content.',
      'Each page has one main landmark, ordered headings and descriptive link text.',
      'Buttons, links and form fields can be reached and used without a mouse.',
      'Focus is shown clearly on every interactive control.',
      'Form fields keep visible labels, and contact details are also written out as text.',
      'Copy reflows on small screens and remains readable when the browser is zoomed.',
      'Images that carry information have alt text; decorative shapes are hidden from screen readers.',
      'The light and dark themes contain the same content and controls.',
    ],
  },
  {
    heading: 'Known limitations',
    paragraphs: ['Where we still rely on other people, or have not been able to check everything.'],
    bullets: [
      'The contact map is an interactive third-party map. The full address, email and phone number are always listed beside it, with a link to open the location in Google Maps.',
      'Google, Facebook and Yelp pages are run by those platforms, so their accessibility is outside our control.',
      'Some photographs and files supplied by customers arrive without descriptions. We add useful alt text where we can before publishing.',
      'We have not commissioned an independent accessibility audit, and we do not have certification or accreditation. This statement reflects our own review and current practice.',
    ],
  },
  {
    heading: 'Feedback',
    paragraphs: [
      'Tell us what got in the way.',
      'Name the page and what happened. If you use a screen reader, keyboard or magnification, telling us which browser and assistive technology you use helps us reproduce it.',
      [
        'Email ',
        { macro: 'email' },
        ', call ',
        { macro: 'phone' },
        ', or write to ',
        { macro: 'address' },
        '. We will reply and, where we can, give you the information another way.',
      ],
    ],
  },
  {
    heading: 'Last reviewed',
    paragraphs: [
      'November 2026',
      'This statement covers the public pages at yourseamstress.ca. We will update it when the site changes substantially or when we find and fix a barrier.',
    ],
  },
];
