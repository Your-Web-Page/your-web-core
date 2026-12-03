/**
 * The postMessage protocol between a Payload admin document being edited and
 * the draft preview of that document.
 *
 * The preview never trusts the page on its own: it stays inert until an admin
 * window sends `init`, and the admin only accepts messages from the preview
 * window it opened, on an allowed origin.
 */

/** Marks a message as part of this protocol so unrelated posts are ignored. */
export const VISUAL_EDITING_SOURCE = 'yourweb-visual-editing' as const;

/** One block (or one field inside a block) picked in the preview. */
export interface VisualEditingSelection {
  /** Dot-path of the blocks field, for example `layout`. */
  field: string;
  /** Zero-based row index inside that blocks field. */
  index: number;
  /** The block slug, for example `hero`. */
  blockType: string;
  /** A single field inside the block, when the element named one. */
  fieldName?: string;
  /** Human label for the drawer title. */
  label?: string;
}

/** Messages the preview sends to the admin. */
export type PreviewMessage =
  | { source: typeof VISUAL_EDITING_SOURCE; type: 'ready' }
  /** Ask the standalone editor to close, so it can guard unsaved edits. */
  | { source: typeof VISUAL_EDITING_SOURCE; type: 'close-request' }
  | {
      source: typeof VISUAL_EDITING_SOURCE;
      type: 'select';
      selection: VisualEditingSelection;
    };

/** Messages the admin sends to the preview. */
export type AdminMessage =
  | { source: typeof VISUAL_EDITING_SOURCE; type: 'init'; enabled: boolean }
  | { source: typeof VISUAL_EDITING_SOURCE; type: 'active'; key: string | null }
  /** The standalone editor is mounted and can accept a close request. */
  | { source: typeof VISUAL_EDITING_SOURCE; type: 'editor-ready' }
  /** The standalone editor's natural content height, for a compact popup. */
  | { source: typeof VISUAL_EDITING_SOURCE; type: 'editor-size'; height: number }
  /** The document was saved from the inline editor. */
  | { source: typeof VISUAL_EDITING_SOURCE; type: 'saved' }
  /**
   * Reload the preview page. The standalone editor is an iframe on that page,
   * so only a full load reliably repaints the server-rendered blocks from the
   * draft that was just written.
   */
  | { source: typeof VISUAL_EDITING_SOURCE; type: 'refresh' }
  /** Whether the standalone editor has unsaved form changes. */
  | { source: typeof VISUAL_EDITING_SOURCE; type: 'dirty'; dirty: boolean }
  /** The inline editor closed without saving. */
  | { source: typeof VISUAL_EDITING_SOURCE; type: 'closed' };

/** Type guard for a message that belongs to this protocol. */
export function isVisualEditingMessage(data: unknown): data is PreviewMessage | AdminMessage {
  if (!data || typeof data !== 'object') return false;
  const message = data as { source?: unknown; type?: unknown };
  return (
    message.source === VISUAL_EDITING_SOURCE &&
    (message.type === 'ready' ||
      message.type === 'close-request' ||
      message.type === 'select' ||
      message.type === 'init' ||
      message.type === 'active' ||
      message.type === 'editor-ready' ||
      message.type === 'editor-size' ||
      message.type === 'saved' ||
      message.type === 'refresh' ||
      message.type === 'dirty' ||
      message.type === 'closed')
  );
}

/** Stable identity for one selected block, used to outline it in the preview. */
export function selectionKey(selection: Pick<VisualEditingSelection, 'field' | 'index'>): string {
  return `${selection.field}.${selection.index}`;
}

/**
 * The admin origin a preview may talk to. The preview is served by the site,
 * which normally shares the admin's origin; a separately hosted admin passes
 * its own URL.
 */
export function adminOrigin(serverURL?: string): string | null {
  if (typeof window === 'undefined') return null;
  if (!serverURL) return window.location.origin;
  try {
    return new URL(serverURL, window.location.origin).origin;
  } catch {
    return null;
  }
}

/** Origins an admin accepts preview messages from. */
export function allowedPreviewOrigins(serverURL?: string): string[] {
  const origins = new Set<string>();
  if (typeof window !== 'undefined') origins.add(window.location.origin);
  if (serverURL) {
    try {
      origins.add(new URL(serverURL, typeof window === 'undefined' ? undefined : window.location.origin).origin);
    } catch {
      // An unparseable URL contributes no origin.
    }
  }
  return [...origins];
}
