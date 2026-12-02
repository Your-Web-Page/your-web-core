/**
 * Shared postMessage protocol between Payload Admin (VisualEditorBridge) and
 * the previewed frontend (VisualEditing).
 */

export const PVE_MESSAGE_SOURCE = 'yourweb-pve' as const;

export interface PveBlockMeta {
  slug: string;
  label: string;
}

export type PveBlockActionType = 'move' | 'add' | 'duplicate' | 'remove';

export type PveFrontendMessage =
  | {
      source: typeof PVE_MESSAGE_SOURCE;
      type: 'PVE_READY';
      url?: string;
    }
  | {
      source: typeof PVE_MESSAGE_SOURCE;
      type: 'PVE_SELECT_FIELD';
      path: string;
      label?: string;
      collectionSlug?: string;
      globalSlug?: string;
      docId?: string | number;
    }
  | {
      source: typeof PVE_MESSAGE_SOURCE;
      type: 'PVE_BLOCK_ACTION';
      action: PveBlockActionType;
      /** Dot-path to the blocks array field (e.g. "layout"). */
      path: string;
      rowIndex: number;
      toIndex?: number;
      blockType?: string;
    }
  | {
      source: typeof PVE_MESSAGE_SOURCE;
      type: 'PVE_UPDATE_FIELD';
      path: string;
      value: unknown;
    }
  | {
      source: typeof PVE_MESSAGE_SOURCE;
      type: 'PVE_SAVE';
    }
  | {
      source: typeof PVE_MESSAGE_SOURCE;
      type: 'PVE_SET_EDIT_MODE';
      editMode: boolean;
    };

export type PveAdminMessage =
  | {
      source: typeof PVE_MESSAGE_SOURCE;
      type: 'PVE_INIT';
      collectionSlug?: string;
      globalSlug?: string;
      docId?: string | number;
      locale?: string;
      editMode: boolean;
      /** Available blocks keyed by blocks field path (e.g. { layout: [...] }). */
      blocks: Record<string, PveBlockMeta[]>;
    }
  | {
      source: typeof PVE_MESSAGE_SOURCE;
      type: 'PVE_TOGGLE_EDIT';
      editMode: boolean;
    }
  | {
      source: typeof PVE_MESSAGE_SOURCE;
      type: 'PVE_ACTIVE_FIELD';
      path: string | null;
    };

export type PveMessage = PveFrontendMessage | PveAdminMessage;

/** Type guard for messages originating from the visual editor protocol. */
export function isPveMessage(data: unknown): data is PveMessage {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { source?: unknown }).source === PVE_MESSAGE_SOURCE &&
    typeof (data as { type?: unknown }).type === 'string'
  );
}

/**
 * Verify that a postMessage origin matches the expected serverURL or current
 * browser origin. Rejects empty/wildcard origins.
 */
export function isAllowedPveOrigin(origin: string, serverURL?: string): boolean {
  if (!origin || origin === 'null') return false;
  if (typeof window !== 'undefined' && origin === window.location.origin) {
    return true;
  }
  if (!serverURL) return false;
  try {
    return new URL(serverURL, typeof window !== 'undefined' ? window.location.origin : 'http://localhost').origin === origin;
  } catch {
    return false;
  }
}

/** Resolve the target origin for postMessage without using wildcard "*". */
export function resolveTargetOrigin(serverURL?: string): string | null {
  if (serverURL) {
    try {
      return new URL(
        serverURL,
        typeof window !== 'undefined' ? window.location.origin : 'http://localhost',
      ).origin;
    } catch {
      return null;
    }
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return null;
}
