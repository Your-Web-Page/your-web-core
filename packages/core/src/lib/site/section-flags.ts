/**
 * Process-local copy of the content section switches from Settings.
 *
 * Payload resolves collection config (labels, admin visibility, access) before
 * a request reaches the database, so the switches are read synchronously here.
 * The values are filled during Payload initialization and refreshed whenever
 * the Settings global changes. Missing values mean the section is on.
 */

import {
  CONTENT_SECTION_KEYS,
  type ContentSectionKey,
} from '../routing/content-routes.js';

type SectionSwitches = Record<ContentSectionKey, boolean>;

const enabled: SectionSwitches = {
  projects: true,
  posts: true,
  services: true,
  testimonials: true,
  faqs: true,
};

/** Read one section's switch from a Settings document. */
export function sectionEnabledFrom(
  settings: unknown,
  section: ContentSectionKey,
): boolean {
  const doc = settings as
    | { contentRoutes?: Record<string, { enabled?: unknown } | undefined>; postsEnabled?: unknown }
    | null;
  const configured = doc?.contentRoutes?.[section]?.enabled;
  if (typeof configured === 'boolean') return configured;
  // Sites that predate the per-section switch stored Posts visibility alone.
  if (section === 'posts') return doc?.postsEnabled !== false;
  return true;
}

/** Copy the Settings switches into the process cache. */
export function syncSectionFlags(settings: unknown): void {
  for (const section of CONTENT_SECTION_KEYS) {
    enabled[section] = sectionEnabledFrom(settings, section);
  }
}

/** Whether one content section is currently enabled. */
export function isSectionEnabled(section: ContentSectionKey): boolean {
  return enabled[section];
}

/** Whether the Posts section is currently enabled. */
export function isPostsSectionEnabled(): boolean {
  return isSectionEnabled('posts');
}
