/**
 * Process-local copy of the content section switches from Settings.
 *
 * Payload resolves collection config (labels, admin visibility, access) before
 * a request reaches the database, so the switches are read synchronously here.
 * The values are filled during Payload initialization and refreshed whenever
 * the Settings global changes. Missing values mean the section is on.
 */

import { contentSectionKeys, type ContentSectionKey } from '../../routing/content-routes.js';

type SectionSwitches = Record<ContentSectionKey, boolean>;

/**
 * The switches live on globalThis for the same reason the site runtime does:
 * Next can evaluate this module once per layer, and a module-local cache
 * filled by the startup layer would be empty in the API layer. An empty cache
 * defaults every section to enabled.
 */
const flagStore = globalThis as typeof globalThis & {
  __yourwebSectionFlags?: SectionSwitches;
};

/** The process-wide switch cache, created on first use. */
function flags(): SectionSwitches {
  flagStore.__yourwebSectionFlags ??= {};
  return flagStore.__yourwebSectionFlags;
}

/** Read one section's switch from a Settings document. */
export function sectionEnabledFrom(
  settings: unknown,
  section: ContentSectionKey,
): boolean {
  const doc = settings as
    | { contentRoutes?: Record<string, { enabled?: unknown } | undefined> }
    | null;
  const configured = doc?.contentRoutes?.[section]?.enabled;
  return typeof configured === 'boolean' ? configured : true;
}

/** Copy the Settings switches into the process cache. */
export function syncSectionFlags(settings: unknown): void {
  const enabled = flags();
  for (const section of contentSectionKeys()) {
    enabled[section] = sectionEnabledFrom(settings, section);
  }
}

/** Whether one content section is currently enabled. */
export function isSectionEnabled(section: ContentSectionKey): boolean {
  return flags()[section] ?? true;
}
