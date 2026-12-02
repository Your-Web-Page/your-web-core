/**
 * Public entry point for `@your-web-page/yourweb-core/visual-editor`.
 *
 * Sites render `<VisualEditing />` once in a draft preview and wrap each page
 * block in `<EditableBlock>`, which is all the frontend needs.
 */
export {
  blockEditingAttributes,
  fieldEditingAttributes,
  type EditableAttributes,
  type EditableBlockOptions,
  type EditableFieldOptions,
} from './editable.js';
export { EditableBlock, type EditableBlockProps } from './EditableBlock.js';
export { VisualEditing, type VisualEditingProps } from './VisualEditing.js';
export {
  adminOrigin,
  allowedPreviewOrigins,
  isVisualEditingMessage,
  selectionKey,
  VISUAL_EDITING_SOURCE,
  type AdminMessage,
  type PreviewMessage,
  type VisualEditingSelection,
} from './protocol.js';
