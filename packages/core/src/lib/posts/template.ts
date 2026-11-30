/** Module for template (lib/posts/template.ts). */
import { renderEmailMacros } from '../email/macros.js';
import type { MacroMap } from '../macros/macros.js';
import type { ContentRoutes } from '../routing/content-routes.js';

/** Token prefixes for the configurable content sections. */
export const SECTION_EMAIL_TOKEN_PREFIXES = {
  projects: 'project',
  posts: 'post',
  services: 'service',
  testimonials: 'testimonial',
  faqs: 'faq',
} as const satisfies Record<keyof ContentRoutes, string>;

const SECTION_EMAIL_TOKEN_SUFFIXES = ['display-name', 'plural', 'singular', 'slug'] as const;

/** Every section metadata token available to the subscriber email. */
export type SectionEmailToken = `${(typeof SECTION_EMAIL_TOKEN_PREFIXES)[keyof typeof SECTION_EMAIL_TOKEN_PREFIXES]}-${(typeof SECTION_EMAIL_TOKEN_SUFFIXES)[number]}`;

/** Generated tokens for each section's display name, labels, plural and slug. */
export const SECTION_EMAIL_TOKENS = Object.entries(SECTION_EMAIL_TOKEN_PREFIXES).flatMap(
  ([, prefix]) =>
    SECTION_EMAIL_TOKEN_SUFFIXES.map((suffix) => `${prefix}-${suffix}` as SectionEmailToken),
);

/**
 * Dynamic values an admin can drop into the subscriber email HTML. These are
 * Post and site values only; the email design belongs in the seeded HTML.
 * Tokens are replaced in a single pass, so text inside a rendered value is
 * never treated as another token.
 */
export const SUBSCRIBER_EMAIL_TOKENS = [
  'articleUrl',
  'content',
  'excerpt',
  'heroAlt',
  'heroUrl',
  ...SECTION_EMAIL_TOKENS,
  'publishDate',
  'title',
  'unsubscribeUrl',
] as const;

/** Comma-separated placeholder help string shown in the CMS subscriber email template field. */
export const SUBSCRIBER_EMAIL_TOKEN_HELP = SUBSCRIBER_EMAIL_TOKENS.map(
  (token) => `{{${token}}}`,
).join(', ');

/** SubscriberEmailToken type. */
export type SubscriberEmailToken = (typeof SUBSCRIBER_EMAIL_TOKENS)[number];
/** SubscriberEmailTokens type. */
export type SubscriberEmailTokens = Record<SubscriberEmailToken, string>;

/** Build the current section labels and routes for subscriber email tokens. */
export function buildSectionEmailTokens(
  routes: ContentRoutes,
): Record<SectionEmailToken, string> {
  const tokens = {} as Record<SectionEmailToken, string>;
  for (const [section, prefix] of Object.entries(SECTION_EMAIL_TOKEN_PREFIXES) as Array<
    [keyof ContentRoutes, string]
  >) {
    const route = routes[section];
    tokens[`${prefix}-display-name` as SectionEmailToken] = route.label;
    tokens[`${prefix}-plural` as SectionEmailToken] = route.pluralLabel;
    tokens[`${prefix}-singular` as SectionEmailToken] = route.singularLabel;
    tokens[`${prefix}-slug` as SectionEmailToken] = route.slug;
  }
  return tokens;
}

/**
 * Fill the editable subscriber email. A blank template renders nothing; the
 * complete document is seeded in `seed/email.ts`.
 */
export function renderSubscriberEmailHtml(
  template: string | null | undefined,
  tokens: SubscriberEmailTokens,
  macros: MacroMap = {},
): string {
  const source = template?.trim() ?? '';
  const html = source.replace(
    /\{\{\s*([a-zA-Z][a-zA-Z0-9-]*)\s*\}\}/g,
    (match, name: string) => (tokens as Record<string, string>)[name] ?? match,
  );

  return renderEmailMacros(html, macros);
}
