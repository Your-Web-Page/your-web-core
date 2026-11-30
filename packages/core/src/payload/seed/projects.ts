/** PROJECT_TYPES. */
/** Module for projects (payload/seed/projects.ts). */
export const PROJECT_TYPES = ['Tailoring', 'Embroidery'] as const;

/** ProjectType type. */
export type ProjectType = (typeof PROJECT_TYPES)[number];

/** Project interface. */
export interface Project {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  type: ProjectType;
  tags: string[];
  role: string;
  summary: string;
  challenge: string;
  approach: string;
  outcomes: string[];
}

/** PROJECTS. */
export const PROJECTS: Project[] = [
  {
    slug: 'custom-indian-bridal-wear',
    title: 'Custom Indian Bridal Wear',
    metaTitle: 'Custom Indian Bridal Wear | Your Seamstress and Embroidery in PEI',
    metaDescription:
      'How a custom Indian bridal outfit was fitted over several appointments in Charlottetown, with hand-finished details and room to move.',
    type: 'Tailoring',
    tags: ['Bridal', 'Custom', 'Hand-finished'],
    role: 'Design consultation, fittings and construction',
    summary:
      'A bespoke bridal outfit built around the customer’s fabric, embroidery and vision, with a precise, comfortable fit for a long celebration.',
    challenge:
      'Bridalwear has to sit perfectly through hours of standing, photographs and movement. Ready-made sizing rarely lines up through the shoulders, waist and hem at the same time.',
    approach:
      'We planned the piece over several fittings: the structure and lining first, then the neckline, sleeves and hem, with hand finishing at the points that show most.',
    outcomes: [
      'A bridal outfit that fits through the shoulders, waist and hem without constant adjustment',
      'Hand-finished details matched to the customer’s fabric and embroidery',
      'Enough room for movement and sitting during the ceremony and reception',
    ],
  },
  {
    slug: 'wildflower-grace-maxi-dress',
    title: 'Wildflower Grace Maxi Dress',
    metaTitle: 'Custom Wildflower Grace Maxi Dress | Your Seamstress and Embroidery',
    metaDescription:
      'A floral maxi with a shaped, lined bodice and an even hem, built and fitted at the Charlottetown shop.',
    type: 'Tailoring',
    tags: ['Custom dress', 'Floral', 'Maxi'],
    role: 'Patternmaking, fittings and construction',
    summary:
      'A flowing floral maxi dress with a shaped bodice and a hem finished to move cleanly with the customer.',
    challenge:
      'The fabric was light enough to move beautifully but unforgiving at the seams. The bodice needed structure without making the dress feel stiff.',
    approach:
      'We tested the drape before cutting, used a lined bodice with carefully placed seams, and finished the hem over several fittings so it fell evenly all the way around.',
    outcomes: [
      'A bodice that holds its shape while staying comfortable',
      'An even hem that works with the customer’s height and shoes',
      'A finished dress that can be worn for a full day and evening',
    ],
  },
  {
    slug: 'magenta-gown-with-sheer-overlay',
    title: 'Magenta Gown with Sheer Overlay',
    metaTitle: 'Magenta Gown with Sheer Overlay | Your Seamstress and Embroidery PEI',
    metaDescription:
      'A sheer-overlay evening gown stabilised at the waist and re-hemmed so the layers move together, altered in Charlottetown.',
    type: 'Tailoring',
    tags: ['Evening wear', 'Gown', 'Formal'],
    role: 'Alterations, structure and finishing',
    summary:
      'A statement evening gown with a sheer overlay, adjusted through the bodice and hem for a clean, floor-skimming finish.',
    challenge:
      'The overlay shifted against the lining, and the original length caught underfoot. Both needed fixing without changing the shape of the gown.',
    approach:
      'We stabilised the overlay at the waist, took in the bodice in small stages, and re-finished the hem so the layers moved together.',
    outcomes: [
      'A bodice that stays in place through the evening',
      'A floor-skimming hem that clears the shoes',
      'Overlay and lining sitting smoothly together',
    ],
  },
  {
    slug: 'patterned-v-neck-tunic-dress',
    title: 'Patterned V-neck Tunic Dress',
    metaTitle: 'Patterned V-Neck Tunic Dress | Your Seamstress and Embroidery PEI',
    metaDescription:
      'A printed tunic dress taken in through the shoulders and sides while keeping the pattern aligned, altered in Charlottetown.',
    type: 'Tailoring',
    tags: ['Everyday', 'Tunic', 'Alterations'],
    role: 'Fit alterations and finishing',
    summary:
      'A relaxed patterned tunic dress adjusted through the shoulders and body for everyday wear.',
    challenge:
      'The print was bold and the seams had little spare fabric, so any adjustment had to preserve the pattern across the front and keep the V-neck balanced.',
    approach:
      'We worked from the inside, taking in the side seams and shoulders gradually and matching the print at each stage before finishing the edges.',
    outcomes: [
      'A tunic that sits cleanly across the shoulders',
      'The pattern kept aligned through the body',
      'A comfortable everyday piece with room to move',
    ],
  },
  {
    slug: 'square-neck-floral-midi-dress',
    title: 'Square Neck Floral Midi Dress',
    metaTitle: 'Square Neck Floral Midi Dress | Your Seamstress and Embroidery PEI',
    metaDescription:
      'A square-neck floral midi with a test bodice, an adjusted neckline and a hem set for the customer’s shoes.',
    type: 'Tailoring',
    tags: ['Midi', 'Floral', 'Custom'],
    role: 'Patternmaking, fittings and construction',
    summary:
      'A square-neck floral midi with a structured bodice and a hem that falls exactly where the customer wanted.',
    challenge:
      'A square neckline has to sit level and close to the body without gaping. The midi length also needed to be right for the shoes the customer planned to wear.',
    approach:
      'We built a test bodice first, adjusted the neckline and straps across two fittings, then cut the final fabric and set the hem with the shoes on.',
    outcomes: [
      'A level square neckline that stays close without gaping',
      'A bodice with enough structure to hold the shape',
      'A midi hem measured for the customer’s shoes and height',
    ],
  },
  {
    slug: 'floral-jacket-maxi-dress',
    title: 'Floral Jacket Maxi Dress',
    metaTitle: 'Custom Floral Jacket Maxi Dress | Your Seamstress and Embroidery PEI',
    metaDescription:
      'A matching floral maxi and jacket fitted as a two-piece so the print lines up and the jacket closes cleanly.',
    type: 'Tailoring',
    tags: ['Two-piece', 'Jacket', 'Custom'],
    role: 'Design consultation, fittings and construction',
    summary:
      'A floor-length floral maxi with a matching jacket, fitted as a two-piece so the layers sit together.',
    challenge:
      'The dress and jacket were cut from the same print, and the jacket had to close cleanly over the bodice without pulling or hiding the neckline.',
    approach:
      'We fitted the dress first, then drafted the jacket around it, matching the print at the front edges and checking the shoulder line with the dress on.',
    outcomes: [
      'A jacket that closes smoothly over the finished dress',
      'The floral print matched across the front edges',
      'A two-piece outfit that works together or separately',
    ],
  },
];

/** getProjectBySlug. */
export function getProjectBySlug(slug: string): Project | undefined {
  return PROJECTS.find((p) => p.slug === slug);
}

/**
 * getRelatedProjects.
 * @param currentSlug - The current slug parameter.
 * @param count - The count parameter.
 */
export function getRelatedProjects(currentSlug: string, count = 3): Project[] {
  const index = PROJECTS.findIndex((p) => p.slug === currentSlug);
  if (index === -1) return PROJECTS.slice(0, count);
  const next: Project[] = [];
  for (let i = 1; i <= count; i++) {
    next.push(PROJECTS[(index + i) % PROJECTS.length]);
  }
  return next;
}
