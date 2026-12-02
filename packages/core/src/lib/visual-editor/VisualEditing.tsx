'use client';

/**
 * Preview-side runtime for inline editing.
 *
 * It renders nothing until an authenticated Payload admin window says it is
 * editing this document. Then hovering a block outlines it and clicking it
 * asks the admin to open that block in Payload's own field drawer, instead of
 * following the link or submitting the page.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  adminOrigin,
  isVisualEditingMessage,
  selectionKey,
  VISUAL_EDITING_SOURCE,
  type PreviewMessage,
  type VisualEditingSelection,
} from './protocol.js';

/** Props for the preview runtime. */
export interface VisualEditingProps {
  /**
   * Origin of the admin that is allowed to drive this page. Defaults to the
   * page's own origin, which is where a same-app admin lives.
   */
  serverURL?: string;
  /** Mount the runtime at all; sites can switch it off per environment. */
  enabled?: boolean;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface HoverTarget {
  selection: VisualEditingSelection;
  label: string;
  rect: Rect;
}

function measure(element: Element): Rect {
  const rect = element.getBoundingClientRect();
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
}

function sameRect(a: Rect, b: Rect): boolean {
  return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;
}

/** Read the block a DOM node belongs to. */
export function readSelection(element: HTMLElement): VisualEditingSelection | null {
  const field = element.getAttribute('data-pve-block');
  const blockType = element.getAttribute('data-pve-type');
  const rawIndex = element.getAttribute('data-pve-index');
  // `Number(null)` and `Number('')` are 0, which would silently select the
  // first row for a hand-written element that named no row at all.
  if (!field || !blockType || rawIndex === null || !rawIndex.trim()) return null;
  const index = Number(rawIndex);
  if (!Number.isInteger(index) || index < 0) return null;
  const selection: VisualEditingSelection = { field, index, blockType };
  const label = element.getAttribute('data-pve-label');
  if (label) selection.label = label;
  return selection;
}

/** The field inside a block that the pointer is over, when one is marked. */
function readFieldName(target: Element, block: Element): string | undefined {
  const fieldElement = target.closest('[data-pve-field]');
  if (!fieldElement || !block.contains(fieldElement)) return undefined;
  return fieldElement.getAttribute('data-pve-field') || undefined;
}

function readFieldLabel(target: Element, block: Element): string | undefined {
  const fieldElement = target.closest('[data-pve-field]');
  if (!fieldElement || !block.contains(fieldElement)) return undefined;
  return fieldElement.getAttribute('data-pve-field-label') || undefined;
}

/** Hover outline and click-to-edit runtime for draft previews. */
export function VisualEditing({ serverURL, enabled = true }: VisualEditingProps) {
  const [active, setActive] = useState(false);
  const [hover, setHover] = useState<HoverTarget | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const hoverRef = useRef<HoverTarget | null>(null);
  const frameRef = useRef(0);

  const postToAdmin = useCallback(
    (message: PreviewMessage) => {
      if (typeof window === 'undefined') return;
      const parent = window.parent !== window ? window.parent : window.opener;
      const origin = adminOrigin(serverURL);
      if (!parent || !origin) return;
      (parent as Window).postMessage(message, origin);
    },
    [serverURL],
  );

  // Announce the preview and follow the admin's edit state. The admin bridge
  // may mount after this page (or reload with it), so keep announcing until it
  // answers instead of assuming it heard the first `ready`.
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    let answered = false;
    let attempts = 0;

    const announce = () => {
      if (answered || attempts >= 40) return;
      attempts += 1;
      postToAdmin({ source: VISUAL_EDITING_SOURCE, type: 'ready' });
    };
    announce();
    const timer = window.setInterval(announce, 500);

    const handleMessage = (event: MessageEvent) => {
      const origin = adminOrigin(serverURL);
      if (!origin || event.origin !== origin) return;
      if (!isVisualEditingMessage(event.data)) return;
      if (event.data.type === 'init' || event.data.type === 'active') {
        answered = true;
        window.clearInterval(timer);
      }
      if (event.data.type === 'init') setActive(event.data.enabled);
      if (event.data.type === 'active') setActiveKey(event.data.key);
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('message', handleMessage);
    };
  }, [enabled, postToAdmin, serverURL]);

  useEffect(() => {
    if (!active) {
      hoverRef.current = null;
      setHover(null);
    }
  }, [active]);

  // Track the block under the pointer without re-rendering on every move.
  useEffect(() => {
    if (!active) return;

    const update = (clientX: number, clientY: number) => {
      const element = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
      if (!element) return;
      const block = element.closest('[data-pve-block]') as HTMLElement | null;
      const selection = block ? readSelection(block) : null;
      if (!block || !selection) {
        if (hoverRef.current) {
          hoverRef.current = null;
          setHover(null);
        }
        return;
      }

      const fieldName = readFieldName(element, block);
      const fieldLabel = readFieldLabel(element, block);
      const next: HoverTarget = {
        selection: fieldName ? { ...selection, fieldName } : selection,
        label: fieldLabel ?? selection.label ?? selection.blockType,
        rect: measure(block),
      };
      const previous = hoverRef.current;
      if (
        previous &&
        previous.label === next.label &&
        previous.selection.field === next.selection.field &&
        previous.selection.index === next.selection.index &&
        previous.selection.fieldName === next.selection.fieldName &&
        sameRect(previous.rect, next.rect)
      ) {
        return;
      }
      hoverRef.current = next;
      setHover(next);
    };

    const handleMove = (event: PointerEvent) => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(() => update(event.clientX, event.clientY));
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const block = target.closest('[data-pve-block]') as HTMLElement | null;
      const selection = block ? readSelection(block) : null;
      if (!block || !selection) return;

      // In preview an editor is picking a block, not following a link.
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      const fieldName = readFieldName(target, block);
      postToAdmin({
        source: VISUAL_EDITING_SOURCE,
        type: 'select',
        selection: {
          ...selection,
          ...(fieldName ? { fieldName } : {}),
        },
      });
    };

    const handleScroll = () => {
      const current = hoverRef.current;
      if (!current) return;
      const block = document.querySelector(
        `[data-pve-block="${CSS.escape(current.selection.field)}"][data-pve-index="${current.selection.index}"]`,
      );
      if (!block) return;
      const rect = measure(block);
      const next = { ...current, rect };
      hoverRef.current = next;
      setHover(next);
    };

    document.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('click', handleClick, true);
    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });
    window.addEventListener('resize', handleScroll, { passive: true });

    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      document.removeEventListener('pointermove', handleMove);
      document.removeEventListener('click', handleClick, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [active, postToAdmin]);

  if (!active || !hover) return null;

  const key = selectionKey(hover.selection);
  const isActive = activeKey === key;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        top: hover.rect.top,
        left: hover.rect.left,
        width: hover.rect.width,
        height: hover.rect.height,
        border: isActive ? '2px solid #16a34a' : '2px solid #2563eb',
        background: isActive ? 'rgba(22, 163, 74, 0.08)' : 'rgba(37, 99, 235, 0.06)',
        borderRadius: 4,
        boxSizing: 'border-box',
        pointerEvents: 'none',
        zIndex: 2147483000,
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: -22,
          left: 0,
          display: 'inline-block',
          padding: '2px 8px',
          borderRadius: 4,
          background: isActive ? '#16a34a' : '#2563eb',
          color: '#ffffff',
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: 11,
          fontWeight: 600,
          lineHeight: '18px',
          whiteSpace: 'nowrap',
          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.2)',
        }}
      >
        {hover.label} · Click to edit
      </span>
    </div>
  );
}
