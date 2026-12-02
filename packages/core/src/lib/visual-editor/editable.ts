/**
 * Zero-dependency, SSR/RSC-safe markup helpers for annotating editable fields
 * and blocks in React / Next.js components.
 *
 * Attributes are stripped automatically in production unless explicitly enabled
 * (for example in a draft-mode preview route).
 */

export interface PayloadEditableOptions {
  /** Dot-path to the field relative to the document root (e.g. "layout.0.title"). */
  path: string;
  /** Human-readable label shown on hover in Visual Edit Mode. */
  label?: string;
  /** Optional collection slug when editing a cross-document field. */
  collection?: string;
  /** Optional global slug when editing a cross-document global field. */
  global?: string;
  /** Optional document ID for cross-document editing. */
  id?: string | number;
  /** Override whether attributes should be emitted. */
  enabled?: boolean;
}

export interface PayloadBlockOptions {
  /** Dot-path to the blocks field (e.g. "layout"). */
  path: string;
  /** Zero-based index of the block in the array. */
  index: number;
  /** Block slug / blockType (e.g. "hero"). */
  blockType: string;
  /** Optional human-readable block label. */
  label?: string;
  /** Override whether attributes should be emitted. */
  enabled?: boolean;
}

export type PayloadEditableAttributes = Record<string, string>;

let globalEnabledOverride: boolean | undefined;

/** Override visual editing attribute emission globally for the current runtime. */
export function setVisualEditingEnabled(enabled: boolean | undefined): void {
  globalEnabledOverride = enabled;
}

/**
 * Whether `data-pve-*` attributes should be emitted.
 *
 * In non-production builds this defaults to `true` so local dev and preview
 * work out of the box; in production builds it defaults to `false` unless
 * `enabled: true` is passed (e.g., inside the draft preview route).
 */
export function isVisualEditingEnabled(explicit?: boolean): boolean {
  if (typeof explicit === 'boolean') return explicit;
  if (typeof globalEnabledOverride === 'boolean') return globalEnabledOverride;
  return process.env.NODE_ENV !== 'production';
}

function buildEditableAttributes(
  input: string | PayloadEditableOptions,
  extra?: Omit<PayloadEditableOptions, 'path'>,
): PayloadEditableAttributes {
  const opts: PayloadEditableOptions =
    typeof input === 'string' ? { path: input, ...extra } : { ...input, ...extra };

  if (!opts.path || !isVisualEditingEnabled(opts.enabled)) {
    return {};
  }

  const attrs: PayloadEditableAttributes = {
    'data-pve-path': opts.path,
  };
  if (opts.label) attrs['data-pve-label'] = opts.label;
  if (opts.collection) attrs['data-pve-collection'] = opts.collection;
  if (opts.global) attrs['data-pve-global'] = opts.global;
  if (opts.id !== undefined && opts.id !== null && opts.id !== '') {
    attrs['data-pve-id'] = String(opts.id);
  }
  return attrs;
}

function buildBlockAttributes(opts: PayloadBlockOptions): PayloadEditableAttributes {
  if (!opts.path || !isVisualEditingEnabled(opts.enabled)) {
    return {};
  }

  const attrs: PayloadEditableAttributes = {
    'data-pve-block': opts.path,
    'data-pve-block-index': String(opts.index),
    'data-pve-block-type': opts.blockType,
  };
  if (opts.label) attrs['data-pve-block-label'] = opts.label;
  return attrs;
}

export interface ScopedPayloadEditable {
  (
    path: string | Omit<PayloadEditableOptions, 'path'> & { path: string },
    extra?: Omit<PayloadEditableOptions, 'path'>,
  ): PayloadEditableAttributes;
  /** Create a nested scope under the current prefix (e.g. `scope('primaryLink')`). */
  scope: (
    subPrefix: string,
    defaults?: Omit<PayloadEditableOptions, 'path'>,
  ) => ScopedPayloadEditable;
}

function createScope(
  prefix: string,
  defaults?: Omit<PayloadEditableOptions, 'path'>,
): ScopedPayloadEditable {
  const cleanPrefix = prefix.replace(/\.+$/, '');

  const scoped = ((
    input: string | PayloadEditableOptions,
    extra?: Omit<PayloadEditableOptions, 'path'>,
  ): PayloadEditableAttributes => {
    const rawPath = typeof input === 'string' ? input : input.path;
    const cleanPath = rawPath.replace(/^\.+/, '');
    const fullPath = cleanPath ? `${cleanPrefix}.${cleanPath}` : cleanPrefix;
    const merged: PayloadEditableOptions =
      typeof input === 'string'
        ? { ...defaults, ...extra, path: fullPath }
        : { ...defaults, ...input, ...extra, path: fullPath };
    return buildEditableAttributes(merged);
  }) as ScopedPayloadEditable;

  scoped.scope = (subPrefix: string, subDefaults?: Omit<PayloadEditableOptions, 'path'>) => {
    const cleanSub = subPrefix.replace(/^\.+|\.+$/g, '');
    return createScope(
      cleanSub ? `${cleanPrefix}.${cleanSub}` : cleanPrefix,
      { ...defaults, ...subDefaults },
    );
  };

  return scoped;
}

export interface PayloadEditableHelper {
  (
    input: string | PayloadEditableOptions,
    extra?: Omit<PayloadEditableOptions, 'path'>,
  ): PayloadEditableAttributes;
  /** Create a scoped field helper for a block or group (e.g. `payloadEditable.scope('layout.0')`). */
  scope: (
    prefix: string,
    defaults?: Omit<PayloadEditableOptions, 'path'>,
  ) => ScopedPayloadEditable;
  /** Mark a block container for reorder, duplicate, add, and remove controls. */
  block: (opts: PayloadBlockOptions) => PayloadEditableAttributes;
}

/**
 * Annotate an element with `data-pve-*` attributes so the visual editor can
 * highlight and open the corresponding Payload field on click.
 */
export const payloadEditable: PayloadEditableHelper = Object.assign(
  buildEditableAttributes,
  {
    scope: createScope,
    block: buildBlockAttributes,
  },
);

/** Short alias for `payloadEditable`. */
export const pve = payloadEditable;
