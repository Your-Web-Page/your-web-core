/**
 * Wrap one rendered page block so it can be picked in the preview.
 *
 * Without `enabled` (a site's draft flag) it renders the children untouched,
 * so public HTML never carries editing attributes.
 */
import type { ReactNode } from 'react';
import { blockEditingAttributes } from './editable.js';

/** Props for `EditableBlock`. */
export interface EditableBlockProps {
  /** Dot-path of the blocks field, for example `layout`. */
  field: string;
  /** Zero-based row index inside that blocks field. */
  index: number;
  /** The block slug, for example `hero`. */
  blockType: string;
  /** Optional label shown on hover instead of the block slug. */
  label?: string;
  /** Emit the editing attributes. Pass the page's draft flag. */
  enabled?: boolean;
  className?: string;
  children: ReactNode;
}

/** One page block, annotated for the preview overlay. */
export function EditableBlock({
  field,
  index,
  blockType,
  label,
  enabled = true,
  className,
  children,
}: EditableBlockProps) {
  const attributes = blockEditingAttributes({ field, index, blockType, label, enabled });
  if (!Object.keys(attributes).length) return <>{children}</>;
  return (
    <div className={className} {...attributes}>
      {children}
    </div>
  );
}
