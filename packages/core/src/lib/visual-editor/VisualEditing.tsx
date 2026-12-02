'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isAllowedPveOrigin,
  isPveMessage,
  PVE_MESSAGE_SOURCE,
  resolveTargetOrigin,
  type PveBlockMeta,
  type PveFrontendMessage,
} from './protocol.js';

export interface VisualEditingProps {
  /** Origin of the Payload Admin server (defaults to `window.location.origin`). */
  serverURL?: string;
  /** Whether clicking an editable element triggers on single click (default) or double click. */
  trigger?: 'click' | 'dblclick';
}

interface BoxRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface HoveredField {
  path: string;
  label: string;
  collectionSlug?: string;
  globalSlug?: string;
  docId?: string;
  rect: BoxRect;
}

interface HoveredBlock {
  path: string;
  index: number;
  blockType: string;
  label: string;
  totalBlocks: number;
  rect: BoxRect;
}

function measureElement(el: Element): BoxRect {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

function clampToolbarTop(rectTop: number): number {
  return Math.max(8, rectTop - 32);
}

/**
 * Frontend visual-editing overlay runtime.
 *
 * Remains completely inert (renders nothing) until it receives a valid
 * `PVE_INIT` handshake from an authenticated Payload Admin window.
 */
export function VisualEditing({ serverURL, trigger = 'click' }: VisualEditingProps) {
  const [connected, setConnected] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [blocksByPath, setBlocksByPath] = useState<Record<string, PveBlockMeta[]>>({});
  const [activeFieldPath, setActiveFieldPath] = useState<string | null>(null);
  const [hoveredField, setHoveredField] = useState<HoveredField | null>(null);
  const [hoveredBlock, setHoveredBlock] = useState<HoveredBlock | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  const hoveredFieldElRef = useRef<HTMLElement | null>(null);
  const hoveredBlockElRef = useRef<HTMLElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const postToAdmin = useCallback(
    (msg: PveFrontendMessage) => {
      if (typeof window === 'undefined') return;
      const target = window.parent !== window ? window.parent : window.opener;
      if (!target) return;
      const targetOrigin = resolveTargetOrigin(serverURL);
      if (!targetOrigin) return;
      target.postMessage(msg, targetOrigin);
    },
    [serverURL],
  );

  // Send PVE_READY on mount and listen for admin messages.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleMessage = (event: MessageEvent) => {
      if (!isAllowedPveOrigin(event.origin, serverURL)) return;
      if (!isPveMessage(event.data)) return;

      switch (event.data.type) {
        case 'PVE_INIT': {
          setConnected(true);
          setEditMode(event.data.editMode);
          setBlocksByPath(event.data.blocks ?? {});
          break;
        }
        case 'PVE_TOGGLE_EDIT': {
          setEditMode(event.data.editMode);
          if (!event.data.editMode) {
            setHoveredField(null);
            setHoveredBlock(null);
            setAddMenuOpen(false);
          }
          break;
        }
        case 'PVE_ACTIVE_FIELD': {
          setActiveFieldPath(event.data.path);
          break;
        }
        default:
          break;
      }
    };

    window.addEventListener('message', handleMessage);
    postToAdmin({
      source: PVE_MESSAGE_SOURCE,
      type: 'PVE_READY',
      url: window.location.href,
    });

    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [postToAdmin, serverURL]);

  const syncMeasurements = useCallback(() => {
    if (hoveredFieldElRef.current && hoveredFieldElRef.current.isConnected) {
      const el = hoveredFieldElRef.current;
      const path = el.getAttribute('data-pve-path') ?? '';
      if (path) {
        setHoveredField((prev) =>
          prev
            ? { ...prev, rect: measureElement(el) }
            : null,
        );
      }
    }
    if (hoveredBlockElRef.current && hoveredBlockElRef.current.isConnected) {
      const el = hoveredBlockElRef.current;
      setHoveredBlock((prev) =>
        prev
          ? { ...prev, rect: measureElement(el) }
          : null,
      );
    }
  }, []);

  // Track pointer hover and click/dblclick when editMode is active.
  useEffect(() => {
    if (!connected || !editMode || typeof document === 'undefined') return;

    let rafId = 0;

    const updateFromPoint = (clientX: number, clientY: number) => {
      const target = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
      if (!target) return;

      // Ignore pointer movement inside our own floating toolbars.
      if (overlayRef.current?.contains(target)) return;

      const fieldEl = target.closest('[data-pve-path]') as HTMLElement | null;
      const blockEl = target.closest('[data-pve-block]') as HTMLElement | null;

      hoveredFieldElRef.current = fieldEl;
      hoveredBlockElRef.current = blockEl;

      if (fieldEl) {
        const path = fieldEl.getAttribute('data-pve-path') ?? '';
        setHoveredField({
          path,
          label: fieldEl.getAttribute('data-pve-label') || path,
          collectionSlug: fieldEl.getAttribute('data-pve-collection') || undefined,
          globalSlug: fieldEl.getAttribute('data-pve-global') || undefined,
          docId: fieldEl.getAttribute('data-pve-id') || undefined,
          rect: measureElement(fieldEl),
        });
      } else {
        setHoveredField(null);
      }

      if (blockEl) {
        const blockPath = blockEl.getAttribute('data-pve-block') ?? '';
        const blockIndex = Number(blockEl.getAttribute('data-pve-block-index') ?? '0');
        const blockType = blockEl.getAttribute('data-pve-block-type') ?? '';
        const blockLabel = blockEl.getAttribute('data-pve-block-label') || blockType || 'Block';
        const totalBlocks = document.querySelectorAll(
          `[data-pve-block="${CSS.escape(blockPath)}"]`,
        ).length;

        setHoveredBlock((prev) => {
          if (
            prev &&
            prev.path === blockPath &&
            prev.index === blockIndex &&
            prev.totalBlocks === totalBlocks
          ) {
            return { ...prev, rect: measureElement(blockEl) };
          }
          setAddMenuOpen(false);
          return {
            path: blockPath,
            index: blockIndex,
            blockType,
            label: blockLabel,
            totalBlocks,
            rect: measureElement(blockEl),
          };
        });
      } else {
        setHoveredBlock(null);
        setAddMenuOpen(false);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => updateFromPoint(e.clientX, e.clientY));
    };

    const handleActivate = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || overlayRef.current?.contains(target)) return;
      const fieldEl = target.closest('[data-pve-path]') as HTMLElement | null;
      if (!fieldEl) return;

      e.preventDefault();
      e.stopPropagation();

      const path = fieldEl.getAttribute('data-pve-path') ?? '';
      if (!path) return;

      postToAdmin({
        source: PVE_MESSAGE_SOURCE,
        type: 'PVE_SELECT_FIELD',
        path,
        label: fieldEl.getAttribute('data-pve-label') || undefined,
        collectionSlug: fieldEl.getAttribute('data-pve-collection') || undefined,
        globalSlug: fieldEl.getAttribute('data-pve-global') || undefined,
        docId: fieldEl.getAttribute('data-pve-id') || undefined,
      });
    };

    const handleScrollOrResize = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(syncMeasurements);
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener(trigger, handleActivate, true);
    window.addEventListener('scroll', handleScrollOrResize, { passive: true, capture: true });
    window.addEventListener('resize', handleScrollOrResize, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener(trigger, handleActivate, true);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [connected, editMode, postToAdmin, syncMeasurements, trigger]);

  const availableBlocks = useMemo(() => {
    if (!hoveredBlock) return [];
    return blocksByPath[hoveredBlock.path] ?? [];
  }, [blocksByPath, hoveredBlock]);

  if (!connected) return null;

  const toggleEditMode = () => {
    const next = !editMode;
    setEditMode(next);
    if (!next) {
      setHoveredField(null);
      setHoveredBlock(null);
      setAddMenuOpen(false);
    }
    postToAdmin({
      source: PVE_MESSAGE_SOURCE,
      type: 'PVE_SET_EDIT_MODE',
      editMode: next,
    });
  };

  return (
    <div
      ref={overlayRef}
      data-pve-overlay="true"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 2147483640,
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      {/* Hovered Block Outline + Toolbar */}
      {editMode && hoveredBlock && (
        <>
          <div
            style={{
              position: 'fixed',
              top: hoveredBlock.rect.top,
              left: hoveredBlock.rect.left,
              width: hoveredBlock.rect.width,
              height: hoveredBlock.rect.height,
              border: '1.5px dashed rgba(37, 99, 235, 0.7)',
              borderRadius: 4,
              pointerEvents: 'none',
              boxSizing: 'border-box',
            }}
          />
          <div
            style={{
              position: 'fixed',
              top: clampToolbarTop(hoveredBlock.rect.top),
              left: Math.max(8, hoveredBlock.rect.left),
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '3px 6px',
              borderRadius: 6,
              background: '#0f172a',
              color: '#f8fafc',
              fontSize: 11,
              fontWeight: 500,
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
              pointerEvents: 'auto',
            }}
          >
            <span style={{ paddingInline: 4, color: '#93c5fd', textTransform: 'capitalize' }}>
              {hoveredBlock.label}
            </span>
            <button
              type="button"
              title="Move block up"
              disabled={hoveredBlock.index <= 0}
              onClick={() =>
                postToAdmin({
                  source: PVE_MESSAGE_SOURCE,
                  type: 'PVE_BLOCK_ACTION',
                  action: 'move',
                  path: hoveredBlock.path,
                  rowIndex: hoveredBlock.index,
                  toIndex: hoveredBlock.index - 1,
                })
              }
              style={toolbarBtnStyle(hoveredBlock.index <= 0)}
            >
              ↑
            </button>
            <button
              type="button"
              title="Move block down"
              disabled={hoveredBlock.index >= hoveredBlock.totalBlocks - 1}
              onClick={() =>
                postToAdmin({
                  source: PVE_MESSAGE_SOURCE,
                  type: 'PVE_BLOCK_ACTION',
                  action: 'move',
                  path: hoveredBlock.path,
                  rowIndex: hoveredBlock.index,
                  toIndex: hoveredBlock.index + 1,
                })
              }
              style={toolbarBtnStyle(hoveredBlock.index >= hoveredBlock.totalBlocks - 1)}
            >
              ↓
            </button>
            <button
              type="button"
              title="Duplicate block"
              onClick={() =>
                postToAdmin({
                  source: PVE_MESSAGE_SOURCE,
                  type: 'PVE_BLOCK_ACTION',
                  action: 'duplicate',
                  path: hoveredBlock.path,
                  rowIndex: hoveredBlock.index,
                })
              }
              style={toolbarBtnStyle(false)}
            >
              Duplicate
            </button>
            {availableBlocks.length > 0 && (
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  title="Add block below"
                  onClick={() => setAddMenuOpen((open) => !open)}
                  style={toolbarBtnStyle(false)}
                >
                  + Add
                </button>
                {addMenuOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      marginTop: 4,
                      minWidth: 160,
                      maxHeight: 240,
                      overflowY: 'auto',
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: 6,
                      padding: 4,
                      boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
                      zIndex: 10,
                    }}
                  >
                    {availableBlocks.map((block) => (
                      <button
                        key={block.slug}
                        type="button"
                        onClick={() => {
                          setAddMenuOpen(false);
                          postToAdmin({
                            source: PVE_MESSAGE_SOURCE,
                            type: 'PVE_BLOCK_ACTION',
                            action: 'add',
                            path: hoveredBlock.path,
                            rowIndex: hoveredBlock.index + 1,
                            blockType: block.slug,
                          });
                        }}
                        style={{
                          display: 'block',
                          width: '100%',
                          textAlign: 'left',
                          padding: '5px 8px',
                          background: 'transparent',
                          color: '#f8fafc',
                          border: 'none',
                          borderRadius: 4,
                          fontSize: 12,
                          cursor: 'pointer',
                        }}
                      >
                        {block.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <button
              type="button"
              title="Remove block"
              onClick={() =>
                postToAdmin({
                  source: PVE_MESSAGE_SOURCE,
                  type: 'PVE_BLOCK_ACTION',
                  action: 'remove',
                  path: hoveredBlock.path,
                  rowIndex: hoveredBlock.index,
                })
              }
              style={{ ...toolbarBtnStyle(false), color: '#fca5a5' }}
            >
              ×
            </button>
          </div>
        </>
      )}

      {/* Hovered Field Outline + Label Pill */}
      {editMode && hoveredField && (
        <div
          style={{
            position: 'fixed',
            top: hoveredField.rect.top,
            left: hoveredField.rect.left,
            width: hoveredField.rect.width,
            height: hoveredField.rect.height,
            border:
              activeFieldPath === hoveredField.path
                ? '2px solid #16a34a'
                : '2px solid #2563eb',
            background: 'rgba(37, 99, 235, 0.06)',
            borderRadius: 4,
            pointerEvents: 'none',
            boxSizing: 'border-box',
          }}
        >
          <span
            style={{
              position: 'absolute',
              top: -20,
              left: 0,
              background: '#2563eb',
              color: '#ffffff',
              fontSize: 10,
              fontWeight: 600,
              padding: '2px 6px',
              borderRadius: 4,
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
            }}
          >
            {hoveredField.label} · {trigger === 'dblclick' ? 'Double-click' : 'Click'} to edit
          </span>
        </div>
      )}

      {/* Floating Mini-Bar */}
      <div
        style={{
          position: 'fixed',
          bottom: 16,
          right: 16,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 10px',
          borderRadius: 9999,
          background: '#0f172a',
          color: '#f8fafc',
          fontSize: 12,
          fontWeight: 500,
          boxShadow: '0 6px 20px rgba(0, 0, 0, 0.28)',
          pointerEvents: 'auto',
        }}
      >
        <button
          type="button"
          onClick={toggleEditMode}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            background: editMode ? '#2563eb' : '#1e293b',
            color: '#ffffff',
            border: '1px solid rgba(255,255,255,0.14)',
            borderRadius: 9999,
            padding: '4px 10px',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: editMode ? '#4ade80' : '#94a3b8',
            }}
          />
          {editMode ? 'Visual Edit: ON' : 'Visual Edit: OFF'}
        </button>
        {editMode && (
          <button
            type="button"
            onClick={() =>
              postToAdmin({
                source: PVE_MESSAGE_SOURCE,
                type: 'PVE_SAVE',
              })
            }
            style={{
              background: '#16a34a',
              color: '#ffffff',
              border: 'none',
              borderRadius: 9999,
              padding: '4px 10px',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Save
          </button>
        )}
      </div>
    </div>
  );
}

function toolbarBtnStyle(disabled: boolean): React.CSSProperties {
  return {
    background: 'rgba(255, 255, 255, 0.1)',
    color: disabled ? '#64748b' : '#f8fafc',
    border: 'none',
    borderRadius: 4,
    padding: '2px 6px',
    fontSize: 11,
    fontWeight: 500,
    cursor: disabled ? 'not-allowed' : 'pointer',
  };
}
