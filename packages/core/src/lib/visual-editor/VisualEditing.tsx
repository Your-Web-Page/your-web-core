'use client';

/**
 * Preview-side runtime for inline editing.
 *
 * In the admin's live-preview iframe it talks to the admin bridge. Opened on
 * its own (the site's `/preview` route) it hands selections to the site, which
 * can open the same compact editor inside the page. Hovering outlines the
 * field under the pointer, clicking edits that field, and right-clicking opens
 * the whole block.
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
  /**
   * Called when the preview is not running inside an admin live preview. A
   * site can use this to open its own editor instead of doing nothing.
   */
  onStandaloneSelect?: (selection: VisualEditingSelection) => void;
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
function readFieldElement(target: Element, block: Element): HTMLElement | null {
  const fieldElement = target.closest('[data-pve-field]') as HTMLElement | null;
  if (!fieldElement || !block.contains(fieldElement)) return null;
  return fieldElement;
}

function readFieldName(fieldElement: HTMLElement | null): string | undefined {
  return fieldElement?.getAttribute('data-pve-field') || undefined;
}

function readFieldLabel(fieldElement: HTMLElement | null): string | undefined {
  return fieldElement?.getAttribute('data-pve-field-label') || undefined;
}

/** Hover outline and click-to-edit runtime for draft previews. */
export function VisualEditing({
  serverURL,
  enabled = true,
  onStandaloneSelect,
}: VisualEditingProps) {
  const [active, setActive] = useState(false);
  const [hover, setHover] = useState<HoverTarget | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const hoverRef = useRef<HoverTarget | null>(null);
  const frameRef = useRef(0);
  const standaloneRef = useRef(false);
  const selectRef = useRef(onStandaloneSelect);

  useEffect(() => {
    selectRef.current = onStandaloneSelect;
  }, [onStandaloneSelect]);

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

  // Announce the preview and follow the admin's edit state. When nothing
  // answers — the preview was opened as its own page — fall back to standalone
  // mode so a click still has somewhere useful to go.
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const parent = window.parent !== window ? window.parent : window.opener;
    if (!parent) {
      // Without a handler there is nowhere to open an editor; stay inert
      // rather than opening one inside the admin's own live-preview iframe.
      if (selectRef.current) {
        standaloneRef.current = true;
        setActive(true);
      }
      return;
    }

    let answered = false;
    let finished = false;
    let attempts = 0;
    let interval = 0;
    let fallback = 0;

    const finish = () => {
      if (answered || finished) return;
      finished = true;
      window.clearInterval(interval);
      window.clearTimeout(fallback);
      if (!selectRef.current) return;
      standaloneRef.current = true;
      setActive(true);
    };

    const announce = () => {
      if (answered || attempts >= 20) {
        finish();
        return;
      }
      attempts += 1;
      postToAdmin({ source: VISUAL_EDITING_SOURCE, type: 'ready' });
    };

    announce();
    interval = window.setInterval(announce, 500);
    // A slow admin still gets a chance to answer before the page goes local.
    fallback = window.setTimeout(finish, 2000);

    const handleMessage = (event: MessageEvent) => {
      const origin = adminOrigin(serverURL);
      if (!origin || event.origin !== origin) return;
      if (!isVisualEditingMessage(event.data)) return;
      if (event.data.type === 'init' || event.data.type === 'active') {
        answered = true;
        finished = true;
        standaloneRef.current = false;
        window.clearInterval(interval);
        window.clearTimeout(fallback);
      }
      if (event.data.type === 'init') setActive(event.data.enabled);
      if (event.data.type === 'active') setActiveKey(event.data.key);
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(fallback);
      window.removeEventListener('message', handleMessage);
    };
  }, [enabled, postToAdmin, serverURL]);

  useEffect(() => {
    if (!active) {
      hoverRef.current = null;
      setHover(null);
    }
  }, [active]);

  // In preview a click picks content. Suppress text selection and native
  // dragging inside editable blocks, so a click-drag cannot paint a highlight
  // over the page instead of opening a block.
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.setAttribute('data-yourweb-visual-editing', '');
    style.textContent =
      '[data-pve-block], [data-pve-block] * { -webkit-user-select: none !important; user-select: none !important; -webkit-user-drag: none; }';
    document.head.appendChild(style);

    const inBlock = (target: EventTarget | null): boolean =>
      target instanceof Element && Boolean(target.closest('[data-pve-block]'));
    const preventDrag = (event: DragEvent) => {
      if (inBlock(event.target)) event.preventDefault();
    };
    const preventSelectStart = (event: Event) => {
      if (inBlock(event.target)) event.preventDefault();
    };
    document.addEventListener('dragstart', preventDrag, true);
    document.addEventListener('selectstart', preventSelectStart, true);
    return () => {
      document.removeEventListener('dragstart', preventDrag, true);
      document.removeEventListener('selectstart', preventSelectStart, true);
      style.remove();
    };
  }, [active]);

  // In the admin's live-preview iframe, key presses land in this document, so
  // the admin window never hears Escape. Forward it to the bridge, which owns
  // the editor modal and its save-on-close behaviour.
  useEffect(() => {
    if (!active || typeof window === 'undefined' || window.parent === window) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      postToAdmin({ source: VISUAL_EDITING_SOURCE, type: 'close-request' });
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [active, postToAdmin]);

  // Track the field under the pointer without re-rendering on every move.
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

      const fieldElement = readFieldElement(element, block);
      const fieldName = readFieldName(fieldElement);
      const fieldLabel = readFieldLabel(fieldElement);
      const next: HoverTarget = {
        selection: fieldName ? { ...selection, fieldName } : selection,
        label: fieldLabel ?? selection.label ?? selection.blockType,
        // Outline the actual field being edited, not the whole block behind it.
        rect: measure(fieldElement ?? block),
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

    const select = (block: HTMLElement, target: HTMLElement, wholeBlock: boolean) => {
      const selection = readSelection(block);
      if (!selection) return;
      const fieldElement = wholeBlock ? null : readFieldElement(target, block);
      const fieldName = readFieldName(fieldElement);
      const fieldLabel = readFieldLabel(fieldElement);
      const next: VisualEditingSelection = {
        ...selection,
        ...(fieldName ? { fieldName } : {}),
        ...(fieldLabel ? { label: fieldLabel } : {}),
      };

      if (standaloneRef.current) {
        selectRef.current?.(next);
        return;
      }
      postToAdmin({ source: VISUAL_EDITING_SOURCE, type: 'select', selection: next });
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const block = target.closest('[data-pve-block]') as HTMLElement | null;
      if (!block || !readSelection(block)) return;

      // In preview an editor is picking content, not following a link.
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      select(block, target, false);
    };

    const handleContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const block = target.closest('[data-pve-block]') as HTMLElement | null;
      if (!block || !readSelection(block)) return;

      // Right-click is the deliberate "edit the whole block" gesture.
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      select(block, target, true);
    };

    const handleScroll = () => {
      const current = hoverRef.current;
      if (!current) return;
      const block = document.querySelector(
        `[data-pve-block="${CSS.escape(current.selection.field)}"][data-pve-index="${current.selection.index}"]`,
      );
      if (!block) return;
      const fieldElement = current.selection.fieldName
        ? (block.querySelector(
            `[data-pve-field="${CSS.escape(current.selection.fieldName)}"]`,
          ) as HTMLElement | null)
        : null;
      const rect = measure(fieldElement ?? block);
      const next = { ...current, rect };
      hoverRef.current = next;
      setHover(next);
    };

    document.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('click', handleClick, true);
    document.addEventListener('contextmenu', handleContextMenu, true);
    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });
    window.addEventListener('resize', handleScroll, { passive: true });

    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      document.removeEventListener('pointermove', handleMove);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('contextmenu', handleContextMenu, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [active, postToAdmin]);

  if (!active || !hover) return null;

  const key = selectionKey(hover.selection);
  const isActive = activeKey === key;
  const hint = hover.selection.fieldName ? 'Click to edit field' : 'Click to edit · Right-click for all fields';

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
        {hover.label} · {hint}
      </span>
    </div>
  );
}
