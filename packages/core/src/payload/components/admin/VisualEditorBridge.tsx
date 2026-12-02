'use client';

/**
 * Admin side of inline editing.
 *
 * Mounted in a live-preview document's edit controls, this component answers a
 * preview page that announces itself, hears which block an editor clicked, and
 * opens that block's own fields in a Payload drawer bound to the document form.
 * Saving the document then refreshes the preview as usual.
 */
import {
  Drawer,
  EditDepthProvider,
  RenderFields,
  useConfig,
  useDocumentInfo,
  useLivePreviewContext,
  useModal,
} from '@payloadcms/ui';
import type { ClientField } from 'payload';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  allowedPreviewOrigins,
  isVisualEditingMessage,
  selectionKey,
  VISUAL_EDITING_SOURCE,
  type AdminMessage,
} from '../../../lib/visual-editor/protocol.js';
import {
  resolveBlockTarget,
  resolveDrawerPermissions,
  type ResolvedBlockTarget,
} from '../../../lib/visual-editor/resolve-block-target.js';

const DRAWER_SLUG = 'yourweb-visual-editing-block';

/** Post a protocol message back to the window that sent one. */
function reply(source: MessageEventSource | null, origin: string, message: AdminMessage): void {
  if (!source || typeof (source as Window).postMessage !== 'function') return;
  (source as Window).postMessage(message, origin);
}

/** Inline editing bridge for live-preview collections and globals. */
export const VisualEditorBridge: React.FC = () => {
  const { config } = useConfig();
  const { collectionSlug, globalSlug, docConfig, docPermissions, hasSavePermission } =
    useDocumentInfo();
  const { iframeRef, popupRef, isLivePreviewEnabled } = useLivePreviewContext();
  const { openModal, closeModal, modalState } = useModal();

  const [target, setTarget] = useState<ResolvedBlockTarget | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  // The preview that last selected a block, so closing the drawer can clear
  // its outline even after the click's event source is gone.
  const previewRef = useRef<{ origin: string; source: Window } | null>(null);

  const clearActive = useCallback(() => {
    const preview = previewRef.current;
    if (!preview) return;
    reply(preview.source, preview.origin, {
      source: VISUAL_EDITING_SOURCE,
      type: 'active',
      key: null,
    });
  }, []);

  const schemaRoot = collectionSlug || globalSlug || '';
  const fields = useMemo(
    () => ((docConfig as { fields?: ClientField[] } | undefined)?.fields ?? []),
    [docConfig],
  );
  const origin = useMemo(
    () => allowedPreviewOrigins((config as { serverURL?: string } | undefined)?.serverURL),
    [config],
  );

  // A drawer closed any other way than "Done" must not leave the preview green.
  useEffect(() => {
    const open = Boolean((modalState as Record<string, { isOpen?: boolean }> | undefined)?.[DRAWER_SLUG]?.isOpen);
    if (!open && activeKey) {
      setActiveKey(null);
      setTarget(null);
      clearActive();
    }
  }, [modalState, activeKey, clearActive]);

  useEffect(() => {
    if (!isLivePreviewEnabled || typeof window === 'undefined') return;

    const handleMessage = (event: MessageEvent) => {
      if (!origin.includes(event.origin)) return;
      if (!isVisualEditingMessage(event.data)) return;

      // Only the preview this document opened may drive its form.
      const frame = iframeRef.current?.contentWindow ?? null;
      const popup = popupRef?.current ?? null;
      if (event.source !== frame && event.source !== popup) return;

      if (event.data.type === 'ready') {
        reply(event.source, event.origin, {
          source: VISUAL_EDITING_SOURCE,
          type: 'init',
          enabled: true,
        });
        return;
      }

      if (event.data.type === 'select') {
        const resolved = resolveBlockTarget(fields, event.data.selection, schemaRoot);
        if (!resolved) return;
        const key = selectionKey(event.data.selection);
        previewRef.current = {
          origin: event.origin,
          source: event.source as Window,
        };
        setTarget(resolved);
        setActiveKey(key);
        openModal(DRAWER_SLUG);
        reply(event.source, event.origin, {
          source: VISUAL_EDITING_SOURCE,
          type: 'active',
          key,
        });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isLivePreviewEnabled, origin, iframeRef, popupRef, fields, schemaRoot, openModal]);

  const closeDrawer = useCallback(() => {
    closeModal(DRAWER_SLUG);
    setTarget(null);
    setActiveKey(null);
    clearActive();
  }, [closeModal, clearActive]);

  if (!isLivePreviewEnabled) return null;

  // A blocks field stores each block's field permissions one level deeper than
  // RenderFields expects; unwrap the clicked block's entry the way Payload's
  // own block rows do. Without document permissions the drawer waits; with them
  // a missing field map means the block is not readable, not still loading.
  const access = target
    ? resolveDrawerPermissions(docPermissions, target.fieldPath, target.blockType)
    : null;

  return (
    <Drawer
      slug={DRAWER_SLUG}
      title={target ? `Edit ${target.label}` : 'Edit block'}
      headerActions={target ? [{ label: 'Done', onClick: closeDrawer, style: 'primary' }] : undefined}
    >
      {target && access ? (
        <div className="yourweb-visual-editing__fields" style={{ padding: '1rem 0' }}>
          {/* The drawer renders the same form paths as the document underneath it.
              Payload derives input ids from path + edit depth, so the drawer needs
              its own depth or both copies would share ids and label targets. */}
          <EditDepthProvider>
            {access.status === 'ready' ? (
              <RenderFields
                fields={target.fields}
                parentIndexPath=""
                parentPath={target.parentPath}
                parentSchemaPath={target.parentSchemaPath}
                permissions={access.permissions as never}
                readOnly={hasSavePermission === false}
              />
            ) : (
              <p style={{ margin: 0, opacity: 0.7 }}>
                {access.status === 'loading'
                  ? 'Loading fields…'
                  : 'You do not have access to these fields.'}
              </p>
            )}
          </EditDepthProvider>
        </div>
      ) : null}
    </Drawer>
  );
};
