/** Editorial page-builder fields that genuinely need Lexical. */
export const PAGE_RICH_TEXT_FIELDS = new Set(['content']);

/** Page-builder copy that stays rich because it carries linked macros. */
export const PAGE_LINKED_RICH_TEXT_FIELDS = new Set(['address']);

/**
 * Page-builder fields that use macro-aware text or textarea controls.
 *
 * Seed copy may use mixed string/macro parts for any of these; the seed builder
 * joins them into `{{macros-key}}` tokens instead of Lexical documents.
 */
export const PAGE_MACRO_TEXT_FIELDS = new Set([
  'eyebrow',
  'title',
  'highlight',
  'lead',
  'heading',
  'notice',
  'text',
  'description',
  'intro',
]);
