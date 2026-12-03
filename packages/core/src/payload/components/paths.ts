/**
 * Import-map specifiers for the admin components core owns.
 *
 * Payload resolves these package paths when it generates a site's import map.
 * Keeping the specifiers in one module means a collection, global or field and
 * the site's propagated defaults cannot drift apart.
 */
import { createRequire } from 'node:module';

/**
 * The package name core is installed under. Read from this package's own
 * manifest instead of repeating a literal, so a fork, rename or local link
 * keeps generating valid admin import specifiers.
 */
function resolvePackageName(): string {
  try {
    const require = createRequire(import.meta.url);
    const manifest = require('../../../package.json') as { name?: unknown };
    if (typeof manifest?.name === 'string' && manifest.name.trim()) {
      return manifest.name.trim();
    }
  } catch {
    // Bundled configs and tests may not expose the manifest; keep the published
    // name so the import map still resolves.
  }
  return '@your-web-page/yourweb-core';
}

const PACKAGE_NAME = resolvePackageName();

/** Build one admin component specifier for this package. */
function component(subpath: string, exportName: string): string {
  return `${PACKAGE_NAME}/payload/components/${subpath}#${exportName}`;
}

export const coreAdminComponents = {
  /** Slug field with auto-generation controls, used by every core slug field. */
  slugField: component('SlugField', 'SlugField'),

  /** Text/textarea field with the insert-macro select and resolved preview. */
  macroTextField: component('admin/MacroTextField', 'MacroTextField'),

  /** HTML preview for email templates and form confirmation messages. */
  htmlRenderer: component('admin/HtmlRenderer', 'HtmlRenderer'),
  emailTemplateRenderer: component('admin/HtmlRenderer', 'EmailTemplateRenderer'),

  /** Drawer that edits a block clicked in a live preview. */
  visualEditorBridge: component('admin/VisualEditorBridge', 'VisualEditorBridge'),

  /** Admin sidebar helpers every site gets by default. */
  viewSiteLink: component('admin/ViewSiteLink', 'ViewSiteLink'),
  clearAdminBarCache: component('admin/ClearAdminBarCache', 'ClearAdminBarCache'),
  sectionsNavVisibility: component(
    'admin/SectionsNavVisibility',
    'SectionsNavVisibility',
  ),

  /** Settings tools for seeding content and clearing the public cache. */
  seedBanner: component('admin/SeedBanner', 'SeedBanner'),

  /** Social publishing settings, connections, account pickers and switches. */
  socialSettings: component('admin/SocialSettings', 'SocialSettings'),

  /** Textarea/HTML field with schema-derived social tokens and samples. */
  socialTokenField: component('admin/SocialTokenField', 'SocialTokenField'),

  /** Live channel preview and email test-send control. */
  socialPreview: component('admin/SocialPreview', 'SocialPreview'),

  /** Small document action that creates and opens a document's social posts. */
  socialDocumentAction: component('admin/SocialDocumentAction', 'SocialDocumentAction'),

  /** Publish, schedule and retry controls on one social post log row. */
  socialPostActions: component('admin/SocialPostActions', 'SocialPostActions'),

  /** Sidebar shortcut for the authenticated form-submission CSV export. */
  exportSubmissions: component('admin/ExportSubmissions', 'ExportSubmissions'),
} as const;
