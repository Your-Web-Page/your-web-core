/** Server-safe helpers that annotate rendered blocks for the preview overlay. */

/** A block that can be clicked in the preview. */
export interface EditableBlockOptions {
  /** Dot-path of the blocks field, for example `layout`. */
  field: string;
  /** Zero-based row index inside that blocks field. */
  index: number;
  /** The block slug, for example `hero`. */
  blockType: string;
  /** Optional label shown on hover instead of the block slug. */
  label?: string;
  /** Emit the attributes. Sites pass their draft flag so public HTML stays clean. */
  enabled?: boolean;
}

/** An element inside a block that opens just that field. */
export interface EditableFieldOptions {
  name: string;
  label?: string;
  enabled?: boolean;
}

/** HTML attributes the preview overlay reads. */
export type EditableAttributes = Record<string, string>;

/** Attributes that mark one block in the preview. */
export function blockEditingAttributes({
  field,
  index,
  blockType,
  label,
  enabled = true,
}: EditableBlockOptions): EditableAttributes {
  if (!enabled || !field || !blockType || !Number.isInteger(index) || index < 0) {
    return {};
  }
  const attributes: EditableAttributes = {
    'data-pve-block': field,
    'data-pve-index': String(index),
    'data-pve-type': blockType,
  };
  if (label) attributes['data-pve-label'] = label;
  return attributes;
}

/** Attributes that narrow a click to one field inside a block. */
export function fieldEditingAttributes({
  name,
  label,
  enabled = true,
}: EditableFieldOptions): EditableAttributes {
  if (!enabled || !name) return {};
  const attributes: EditableAttributes = { 'data-pve-field': name };
  if (label) attributes['data-pve-field-label'] = label;
  return attributes;
}
