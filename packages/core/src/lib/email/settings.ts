/**
 * Site-owned subscriber email envelope.
 *
 * Core's Social global deliberately has no email fields; a site that enables
 * subscriber email adds them. These helpers read that site-owned shape without
 * making core's schema own the design or the copy.
 */
import Handlebars from 'handlebars';
import { renderEmailMacrosText } from './macros.js';
import type { MacroMap } from '../macros/macros.js';
import { normalizeEmailAddress } from '../site/contact.js';
import { cleanEmailText } from './text.js';

/** The email settings a site may add to Social Integration. */
export interface SiteSocialEmail {
  enabled?: boolean | null;
  fromEmail?: string | null;
  fromName?: string | null;
  template?: string | null;
  title?: string | null;
}

/** Values available to a site's email subject template. */
export interface PostEmailSubjectContent {
  excerpt?: string;
  publishDate?: string;
  title: string;
}

/** Whether a sender address is syntactically usable in a From header. */
export function isValidEmailAddress(value: unknown): boolean {
  const address = normalizeEmailAddress(value);
  return Boolean(address) && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address);
}

/** Whether email publishing is switched on. Missing means legacy/on. */
export function isPostEmailEnabled(email: SiteSocialEmail | null | undefined): boolean {
  return email?.enabled !== false;
}

/** Render the site's subject template, falling back to the Post title. */
export function renderPostEmailSubject(
  email: SiteSocialEmail | null | undefined,
  content: PostEmailSubjectContent,
  macros: MacroMap = {},
): string {
  const source = renderEmailMacrosText(
    email?.title?.trim() || '{{title}}',
    macros,
  );

  let rendered: string;
  try {
    rendered = Handlebars.compile(source, { noEscape: true })({
      excerpt: content.excerpt ?? '',
      publishDate: content.publishDate ?? '',
      title: content.title,
    });
  } catch (error) {
    throw new Error(
      `The subscriber email subject could not be rendered: ${
        error instanceof Error ? error.message : 'invalid template'
      }`,
    );
  }

  return cleanEmailText(rendered.replace(/\s+/g, ' ')).slice(0, 255);
}

/**
 * Build a `From` header from the site's sender. A missing or malformed address
 * leaves the configured transport default in place; it never invents one.
 */
export function postEmailFrom(
  email: SiteSocialEmail | null | undefined,
): string | undefined {
  const address = normalizeEmailAddress(email?.fromEmail);
  if (!address) return undefined;

  const name =
    typeof email?.fromName === 'string'
      ? email.fromName.replace(/[<>\r\n"]/g, ' ').replace(/\s+/g, ' ').trim()
      : '';

  return name ? `${name} <${address}>` : address;
}
