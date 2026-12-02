/**
 * Public entry point for `@your-web-page/yourweb-core/visual-editor`.
 */
export {
  isVisualEditingEnabled,
  payloadEditable,
  pve,
  setVisualEditingEnabled,
  type PayloadBlockOptions,
  type PayloadEditableAttributes,
  type PayloadEditableHelper,
  type PayloadEditableOptions,
  type ScopedPayloadEditable,
} from './editable.js';
export { VisualEditing, type VisualEditingProps } from './VisualEditing.js';
export {
  isAllowedPveOrigin,
  isPveMessage,
  PVE_MESSAGE_SOURCE,
  resolveTargetOrigin,
  type PveAdminMessage,
  type PveBlockActionType,
  type PveBlockMeta,
  type PveFrontendMessage,
  type PveMessage,
} from './protocol.js';
