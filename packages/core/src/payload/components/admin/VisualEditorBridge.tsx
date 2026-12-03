'use client';

/**
 * Admin side of inline editing.
 *
 * Mounted in a live-preview document's edit controls, this component answers a
 * preview page that announces itself, hears which block or field an editor
 * clicked, and opens those fields in a compact editor bound to the document
 * form. Opened from the site's standalone preview — `/admin/...?visualEdit...`
 * in a popup iframe — it can also open that editor directly from the URL and
 * saves the document before telling the preview to refresh.
 *
 * The editor is a Payload Drawer styled as a centered modal rather than a
 * portal above the admin. That keeps it inside Payload's modal stack, so a
 * media picker, relationship picker, select menu or rich-text dialog opened
 * from a field appears above the editor instead of behind it.
 */
import {
  Button,
  Drawer,
  EditDepthProvider,
  RenderFields,
  useConfig,
  useDocumentInfo,
  useDrawerSlug,
  useForm,
  useFormModified,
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
  type VisualEditingSelection,
} from '../../../lib/visual-editor/protocol.js';
import {
  fieldPermissionsForScope,
  resolveBlockTarget,
  resolveDrawerPermissions,
  type ResolvedBlockTarget,
} from '../../../lib/visual-editor/resolve-block-target.js';

/** Post a protocol message back to the window that sent one. */
function reply(source: MessageEventSource | null, origin: string, message: AdminMessage): void {
  if (!source || typeof (source as Window).postMessage !== 'function') return;
  (source as Window).postMessage(message, origin);
}

/** Post a status message to the preview page hosting this admin in an iframe. */
function replyToParent(message: AdminMessage): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  window.parent.postMessage(message, window.location.origin);
}

/** Read the block the standalone preview asked this admin page to edit. */
function selectionFromLocation(): VisualEditingSelection | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const field = params.get('visualEditField');
  const blockType = params.get('visualEditType');
  const rawIndex = params.get('visualEditIndex');
  if (!field || !blockType || rawIndex === null) return null;
  const index = Number(rawIndex);
  if (!Number.isInteger(index) || index < 0) return null;
  const fieldName = params.get('visualEditName') || undefined;
  return {
    field,
    index,
    blockType,
    ...(fieldName ? { fieldName } : {}),
  };
}

/** Compact inline editor for live-preview collections and globals. */
type SaveStatus =
  | 'idle'
  | 'saving-draft'
  | 'saved-draft'
  | 'saving-publish'
  | 'saved-publish'
  | 'saving-changes'
  | 'saved-changes';

export const VisualEditorBridge: React.FC = () => {
  const { config } = useConfig();
  const {
    collectionSlug,
    globalSlug,
    docConfig,
    docPermissions,
    hasPublishPermission,
    hasPublishedDoc,
    hasSavePermission,
    id,
  } = useDocumentInfo();
  const { iframeRef, popupRef, isLivePreviewEnabled } = useLivePreviewContext();
  const { submit } = useForm();
  // Payload tracks whether any field has changed; unlike a document snapshot,
  // this is not thrown off by form initialization or server normalization.
  const dirty = useFormModified();
  const { closeModal, modalState, openModal } = useModal();
  const drawerSlug = useDrawerSlug('visual-editor');

  const initialSelection = useMemo(selectionFromLocation, []);
  const [target, setTarget] = useState<ResolvedBlockTarget | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [publishPrompt, setPublishPrompt] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const confirmRef = useRef<HTMLDivElement | null>(null);
  const publishRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const saveInFlightRef = useRef(false);
  const autoOpened = useRef(false);
  // The preview that last selected a block, so closing the editor can clear
  // its outline and hear Escape even after the click's event source is gone.
  const previewRef = useRef<{ origin: string; source: Window } | null>(null);

  useEffect(() => {
    setStandalone(window.parent !== window);
  }, []);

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
  const hasDrafts = Boolean(
    (docConfig as { versions?: { drafts?: boolean } } | undefined)?.versions?.drafts,
  );
  const willPublish = hasDrafts && Boolean(hasPublishedDoc) && hasPublishPermission !== false;
  const saveLabel = !hasDrafts ? 'Save changes' : willPublish ? 'Save & publish' : 'Save draft';
  const statusLabel =
    saveStatus === 'saving-draft'
      ? 'Saving draft…'
      : saveStatus === 'saved-draft'
        ? 'Saved draft'
        : saveStatus === 'saving-publish'
          ? 'Saving & publishing…'
          : saveStatus === 'saved-publish'
            ? 'Published'
            : saveStatus === 'saving-changes'
              ? 'Saving changes…'
              : saveStatus === 'saved-changes'
                ? 'Saved'
                : dirty
                  ? 'Unsaved changes'
                  : open
                    ? 'Live edit · saved to this document'
                    : 'Live edit';
  const statusState = saveStatus.startsWith('saving')
    ? 'saving'
    : saveStatus.startsWith('saved')
      ? 'saved'
      : dirty
        ? 'dirty'
        : 'idle';
  const fields = useMemo(
    () => ((docConfig as { fields?: ClientField[] } | undefined)?.fields ?? []),
    [docConfig],
  );
  const origin = useMemo(
    () => allowedPreviewOrigins((config as { serverURL?: string } | undefined)?.serverURL),
    [config],
  );
  // The standalone preview opens this admin page in an iframe with the block
  // it clicked, so there is no postMessage handshake to wait for.
  useEffect(() => {
    if (!initialSelection || autoOpened.current || !fields.length || !schemaRoot) return;
    autoOpened.current = true;
    const resolved = resolveBlockTarget(fields, initialSelection, schemaRoot);
    if (!resolved) return;
    setTarget(resolved);
    setOpen(true);
    openModal(drawerSlug);
  }, [drawerSlug, fields, initialSelection, openModal, schemaRoot]);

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
        // Remember the live-preview iframe so a forwarded Escape and the
        // active outline can reach it before a block has been selected.
        previewRef.current = { origin: event.origin, source: event.source as Window };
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
        setError(null);
        setConfirmDiscard(false);
        setOpen(true);
        openModal(drawerSlug);
        reply(event.source, event.origin, {
          source: VISUAL_EDITING_SOURCE,
          type: 'active',
          key,
        });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isLivePreviewEnabled, origin, iframeRef, popupRef, fields, schemaRoot, drawerSlug, openModal]);

  const finishClose = useCallback(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setOpen(false);
    setTarget(null);
    setError(null);
    setConfirmDiscard(false);
    setPublishPrompt(false);
    setSaveStatus('idle');
    saveInFlightRef.current = false;
    setSaving(false);
    clearActive();
    closeModal(drawerSlug);
    replyToParent({ source: VISUAL_EDITING_SOURCE, type: 'closed' });
  }, [clearActive, closeModal, drawerSlug]);

  // In the admin's live-preview panel the bridge is not inside the preview
  // iframe, so tell the preview to refetch as soon as the draft write lands.
  const refreshPreview = useCallback(() => {
    if (standalone) return;
    const message = { type: 'payload-document-event' };
    const targets = [iframeRef?.current?.contentWindow, popupRef?.current].filter(
      (target): target is Window => Boolean(target),
    );
    for (const target of targets) {
      for (const targetOrigin of origin) target.postMessage(message, targetOrigin);
    }
  }, [iframeRef, origin, popupRef, standalone]);

  const save = useCallback(async (
    mode: 'draft' | 'publish' | 'changes',
    options?: { promptPublish?: boolean },
  ) => {
    if (saveInFlightRef.current) return;
    saveInFlightRef.current = true;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const startedAt = Date.now();
    // Take the caret out before the form locks: a keystroke must not land in
    // the version that is already being written.
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSaving(true);
    setError(null);
    setSaveStatus(
      mode === 'publish'
        ? 'saving-publish'
        : mode === 'draft'
          ? 'saving-draft'
          : 'saving-changes',
    );
    let savedSuccessfully = false;
    try {
      // Match Payload's own Publish and Save Draft actions instead of the
      // form's default action. `?draft=true` stores an edit without taking a
      // published page offline; publishing is explicit and needs permission.
      const api = (config as { routes?: { api?: string } }).routes?.api ?? '/api';
      const path = globalSlug
        ? `${api}/globals/${globalSlug}`
        : `${api}/${collectionSlug}/${String(id)}`;
      const useDraft = hasDrafts && mode !== 'publish';
      const result = await submit(
        hasDrafts
          ? {
              action: `${path}?${useDraft ? 'draft=true&' : ''}depth=0`,
              overrides: { _status: useDraft ? 'draft' : 'published' },
              skipValidation: useDraft,
            }
          : undefined,
      );
      const saved = Boolean(
        result &&
          typeof result === 'object' &&
          'res' in result &&
          (result as { res?: { ok?: boolean } }).res?.ok,
      );
      if (!saved) {
        setSaveStatus('idle');
        setError('Check the highlighted fields and try again.');
        return;
      }
      savedSuccessfully = true;
      // A local draft write can finish before the browser paints "Saving".
      // Hold that state briefly so the editor sees the same save feedback it
      // gets in Settings, then show the completed state before closing.
      const savingFor = Date.now() - startedAt;
      if (savingFor < 450) {
        await new Promise((resolve) => window.setTimeout(resolve, 450 - savingFor));
      }
      setSaveStatus(
        mode === 'publish'
          ? 'saved-publish'
          : mode === 'draft'
            ? 'saved-draft'
            : 'saved-changes',
      );
      replyToParent({ source: VISUAL_EDITING_SOURCE, type: 'saved' });
      if (standalone) {
        // The editor is an iframe on the preview page; ask that page to reload
        // so the saved draft, not the version it loaded with, is on screen.
        replyToParent({ source: VISUAL_EDITING_SOURCE, type: 'refresh' });
      }
      refreshPreview();
      // A close-time draft save asks the one question that matters before the
      // editor disappears: publish this now, or keep the draft?
      if (options?.promptPublish && willPublish) {
        saveInFlightRef.current = false;
        setSaving(false);
        setPublishPrompt(true);
        return;
      }
      // Leave the completed status visible for a beat, then close. The parent
      // preview refetches on `saved`; it waits for `closed` before hiding the
      // modal so the status does not disappear before it is painted.
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        finishClose();
      }, 1_400);
    } catch (cause) {
      setSaveStatus('idle');
      setError(cause instanceof Error ? cause.message : 'Could not save this document.');
    } finally {
      // A successful save stays locked through the Saved status and close
      // timer, so a second edit or save cannot race the write we just made.
      if (!savedSuccessfully) {
        saveInFlightRef.current = false;
        setSaving(false);
      }
    }
  }, [collectionSlug, config, finishClose, globalSlug, hasDrafts, id, refreshPreview, standalone, submit, willPublish]);

  const requestClose = useCallback(() => {
    if (saving) return;
    if (publishPrompt) {
      finishClose();
      return;
    }
    if (!dirty) {
      finishClose();
      return;
    }
    // Closing is a save action for draft-enabled documents: no extra click and
    // no discard prompt. Publishing still requires the explicit button.
    if (hasDrafts && hasSavePermission !== false) {
      void save('draft', { promptPublish: true });
      return;
    }
    // No drafts or no save permission: the close cannot be a safe save, so
    // ask before throwing the change away in every context.
    setConfirmDiscard(true);
  }, [dirty, finishClose, hasDrafts, hasSavePermission, publishPrompt, save, saving]);

  // Escape is a save gesture, never a decision prompt: it writes the current
  // values as a draft and closes. Saving unconditionally also covers a form
  // whose modified flag has not caught up with the last keystroke.
  const closeFromEscape = useCallback(() => {
    if (saving) return;
    if (confirmDiscard || publishPrompt) {
      finishClose();
      return;
    }
    if (hasDrafts && hasSavePermission !== false) {
      void save('draft', { promptPublish: false });
      return;
    }
    finishClose();
  }, [confirmDiscard, finishClose, hasDrafts, hasSavePermission, publishPrompt, save, saving]);

  // In the admin's live-preview panel, key presses land in the preview iframe.
  // The preview forwards Escape here as a close request.
  useEffect(() => {
    if (!isLivePreviewEnabled || !open) return;
    const handleMessage = (event: MessageEvent) => {
      if (!origin.includes(event.origin)) return;
      if (!isVisualEditingMessage(event.data) || event.data.type !== 'close-request') return;
      const frame = iframeRef.current?.contentWindow ?? null;
      const popup = popupRef?.current ?? null;
      if (event.source !== frame && event.source !== popup) return;
      closeFromEscape();
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [closeFromEscape, iframeRef, isLivePreviewEnabled, open, origin, popupRef]);

  // The standalone preview delegates its top-right close and Escape here. Both
  // save a draft and close without a prompt, so the page can reload straight
  // away; only the drawer's own Close button asks whether to publish.
  useEffect(() => {
    if (!standalone || !open) return;
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== window.location.origin) return;
      if (!isVisualEditingMessage(event.data) || event.data.type !== 'close-request') return;
      closeFromEscape();
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [closeFromEscape, open, standalone]);

  useEffect(() => () => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
  }, []);

  // Escape closes; with a nested picker open it leaves that picker alone. The
  // page underneath must not scroll while the editor is open.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Let an open select menu handle Escape itself.
      if (document.querySelector('.rs__menu')) return;
      // A field's own dialog (rich text, a picker) sits above the editor.
      const nested = Object.entries(modalState).some(
        ([slug, state]) => slug !== drawerSlug && Boolean(state?.isOpen),
      );
      if (nested) return;
      // Escape always leaves this modal; it never leaves a question behind.
      event.preventDefault();
      event.stopPropagation();
      closeFromEscape();
    };
    // Capture so a handler inside the drawer cannot swallow Escape before the
    // modal gets to close.
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', handleKey, true);
    };
  }, [closeFromEscape, drawerSlug, modalState, open]);

  // Keep keyboard focus inside the discard confirmation while it is open.
  useEffect(() => {
    if (!confirmDiscard) return;
    const panel = confirmRef.current;
    if (!panel) return;
    const previous = document.activeElement as HTMLElement | null;
    const controls = () =>
      [...panel.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')].filter(
        (control) => control.offsetParent !== null,
      );
    controls()[0]?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setConfirmDiscard(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const items = controls();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('keydown', handleKey, true);
      previous?.focus?.();
    };
  }, [confirmDiscard]);

  // The publish prompt is a required choice after a close-time draft save.
  // Move focus into it and keep keyboard navigation there until answered.
  useEffect(() => {
    if (!publishPrompt) return;
    const panel = publishRef.current;
    if (!panel) return;
    const controls = () =>
      [...panel.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')].filter(
        (control) => control.offsetParent !== null,
      );
    controls()[0]?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finishClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = controls();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKey, true);
    return () => document.removeEventListener('keydown', handleKey, true);
  }, [finishClose, publishPrompt]);

  // Tell the standalone preview this editor can take a delegated close.
  useEffect(() => {
    if (!open || !target) return;
    replyToParent({ source: VISUAL_EDITING_SOURCE, type: 'editor-ready' });
  }, [open, target]);

  // The standalone preview only warns on a tab close when the form is actually
  // dirty; it cannot read useFormModified across the iframe boundary.
  useEffect(() => {
    if (!standalone || !open) return;
    replyToParent({ source: VISUAL_EDITING_SOURCE, type: 'dirty', dirty: Boolean(dirty) });
  }, [dirty, open, standalone]);

  // The standalone page sizes its popup to the drawer instead of reserving a
  // mostly-empty full-height panel for a one-line field.
  useEffect(() => {
    if (!standalone || !open || !target) return;
    let cancelled = false;
    let retry = 0;
    let observer: ResizeObserver | null = null;
    const report = () => {
      const content = contentRef.current?.closest('.drawer__content') as HTMLElement | null;
      if (!content || cancelled) return;
      // Measure the natural content, not the already-clamped card: a tall
      // field must be able to grow the standalone popup instead of being cut
      // off by the iframe's current viewport.
      const header = content.querySelector<HTMLElement>('.yourweb-visual-editor__header');
      const fields = content.querySelector<HTMLElement>('.yourweb-visual-editor__fields');
      const footer = content.querySelector<HTMLElement>('.yourweb-visual-editor__footer');
      const height = Math.ceil(
        (header?.offsetHeight ?? 0) + (fields?.scrollHeight ?? 0) + (footer?.offsetHeight ?? 0) + 3,
      );
      if (height > 0) {
        replyToParent({ source: VISUAL_EDITING_SOURCE, type: 'editor-size', height });
      }
    };
    // Payload mounts the Drawer portal just after this effect first runs, so
    // wait for its content instead of measuring an unrendered ref once.
    const attach = () => {
      if (cancelled) return;
      const content = contentRef.current?.closest('.drawer__content') as HTMLElement | null;
      if (!content) {
        retry = window.setTimeout(attach, 40);
        return;
      }
      report();
      observer = new ResizeObserver(report);
      observer.observe(content);
    };
    attach();
    return () => {
      cancelled = true;
      window.clearTimeout(retry);
      observer?.disconnect();
    };
  }, [open, standalone, target]);

  // Put the caret in the first control so an editor can start typing at once.
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      const control = contentRef.current?.querySelector<HTMLElement>(
        'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), [contenteditable="true"]',
      );
      control?.focus();
    }, 160);
    return () => window.clearTimeout(timer);
  }, [open, target]);

  // Warn before a browser-level close or reload throws unsaved work away.
  useEffect(() => {
    if (!standalone || !open) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty, open, standalone]);

  // A blocks field stores each block's field permissions one level deeper than
  // RenderFields expects; unwrap the clicked block's entry the way Payload's
  // own block rows do. Without document permissions the editor waits; with them
  // a missing field map means the block is not readable, not still loading.
  const access = target
    ? resolveDrawerPermissions(docPermissions, target.fieldPath, target.blockType)
    : null;
  const renderPermissions =
    access?.status === 'ready'
      ? fieldPermissionsForScope(access.permissions, target?.permissionsScope)
      : null;

  if ((!isLivePreviewEnabled && !initialSelection) || !open || !target) return null;

  const editorClassName = standalone
    ? 'yourweb-visual-editor yourweb-visual-editor--embedded'
    : 'yourweb-visual-editor';

  return (
    <Drawer
      className={editorClassName}
      slug={drawerSlug}
      Header={
        <header className="yourweb-visual-editor__header">
          <div className="yourweb-visual-editor__heading">
            <span
              className={`yourweb-visual-editor__kicker yourweb-visual-editor__kicker--${statusState}`}
              aria-live="polite"
            >
              <span className="yourweb-visual-editor__status-dot" aria-hidden="true" />
              {statusLabel}
            </span>
            <h2 className="yourweb-visual-editor__title">{target.label}</h2>
          </div>
          {error ? (
            <p className="yourweb-visual-editor__error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="yourweb-visual-editor__actions">
            <Button
              buttonStyle="ghost"
              onClick={requestClose}
              disabled={saving || publishPrompt}
              tooltip="Close the editor (Esc)"
            >
              {dirty && hasDrafts && hasSavePermission !== false ? 'Save draft & close' : 'Close'}
            </Button>
            <Button
              buttonStyle="primary"
              onClick={() =>
                void save(willPublish ? 'publish' : hasDrafts ? 'draft' : 'changes')
              }
              disabled={saving || publishPrompt || hasSavePermission === false}
            >
              {saving ? 'Saving…' : saveLabel}
            </Button>
          </div>
        </header>
      }
    >
      <style>{`
        .yourweb-visual-editor.drawer {
          align-items: center;
          justify-content: center;
          padding: 16px;
        }
        .yourweb-visual-editor .drawer__content {
          width: min(820px, 100%);
          max-width: 820px;
          height: auto;
          max-height: min(86vh, 900px);
          margin: 0;
          background: var(--color-bg, #fff);
          color: var(--color-text, #111);
          border-radius: 14px;
          box-shadow: 0 28px 90px rgba(0, 0, 0, 0.35);
          overflow: hidden;
          transform: none !important;
        }
        .yourweb-visual-editor .drawer__content-children {
          display: flex;
          flex-direction: column;
          height: 100%;
          overflow: hidden;
        }
        .yourweb-visual-editor--embedded .drawer__blur-bg { display: none; }
        .yourweb-visual-editor:not(.yourweb-visual-editor--embedded) .drawer__blur-bg {
          background: rgba(0, 0, 0, 0.55);
          backdrop-filter: blur(3px);
        }
        .yourweb-visual-editor--embedded.drawer { padding: 0; }
        .yourweb-visual-editor--embedded .drawer__content {
          width: 100%;
          max-width: 100%;
          height: 100%;
          max-height: 100vh;
          border-radius: 0;
          box-shadow: none;
        }
        @media (max-width: 640px) {
          .yourweb-visual-editor .drawer__content {
            width: 100%;
            max-width: 100%;
            height: 100%;
            max-height: 100%;
            border-radius: 0;
          }
        }
        .yourweb-visual-editor__header {
          display: flex;
          align-items: center;
          gap: 16px;
          flex: 0 0 auto;
          padding: 12px clamp(16px, 3vw, 30px);
          border-bottom: 1px solid var(--color-border, #e5e5e5);
          background: var(--color-bg-secondary, #f5f5f5);
          color: var(--color-text, #111);
        }
        .yourweb-visual-editor__heading { flex: 1; min-width: 0; }
        .yourweb-visual-editor__kicker {
          display: block;
          position: relative;
          padding-left: 14px;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 11px;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          color: var(--color-text-assistive, #666);
        }
        .yourweb-visual-editor__status-dot {
          position: absolute;
          left: 0;
          top: 0.42em;
          width: 6px;
          height: 6px;
          border-radius: 999px;
          background: currentColor;
          opacity: 0.55;
        }
        .yourweb-visual-editor__kicker--saving { color: var(--theme-warning-500, #a16207); }
        .yourweb-visual-editor__kicker--dirty { color: var(--theme-warning-600, #b45309); }
        .yourweb-visual-editor__kicker--saving .yourweb-visual-editor__status-dot {
          animation: yourweb-status-pulse 900ms ease-in-out infinite;
        }
        .yourweb-visual-editor__kicker--saved { color: var(--theme-success-600, #15803d); }
        .yourweb-visual-editor__kicker--saved .yourweb-visual-editor__status-dot {
          opacity: 1;
        }
        @keyframes yourweb-status-pulse {
          0%, 100% { opacity: 0.3; }
          50% { opacity: 1; }
        }
        .yourweb-visual-editor__title {
          margin: 2px 0 0;
          font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
          font-size: clamp(18px, 2vw, 24px);
          line-height: 1.2;
          font-weight: 600;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .yourweb-visual-editor__error {
          margin: 0;
          max-width: 320px;
          color: var(--color-text-danger, #b91c1c);
          font-size: 13px;
          line-height: 1.35;
        }
        .yourweb-visual-editor__actions { display: flex; align-items: center; gap: 8px; }
        .yourweb-visual-editor__body {
          position: relative;
          display: flex;
          flex: 1;
          flex-direction: column;
          min-height: 0;
        }
        .yourweb-visual-editor__fields {
          flex: 1;
          min-height: 0;
          max-height: calc(min(86vh, 900px) - 116px);
          overflow-y: auto;
          padding: clamp(16px, 3vw, 36px);
        }
        .yourweb-visual-editor__fields[aria-busy="true"] { pointer-events: none; }
        .yourweb-visual-editor__fieldset {
          min-width: 0;
          margin: 0;
          padding: 0;
          border: 0;
        }
        .yourweb-visual-editor--embedded .yourweb-visual-editor__fields {
          max-height: calc(100vh - 102px);
        }
        .yourweb-visual-editor__inner { width: 100%; max-width: 900px; margin: 0 auto; }
        .yourweb-visual-editor__footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          flex: 0 0 auto;
          padding: 10px clamp(16px, 3vw, 30px);
          border-top: 1px solid var(--color-border, #e5e5e5);
          background: var(--color-bg-secondary, #f5f5f5);
          font-size: 12px;
          color: var(--color-text-secondary, #555);
        }
        .yourweb-visual-editor__confirm {
          position: absolute;
          inset: 0;
          z-index: 2;
          display: grid;
          place-items: center;
          padding: 24px;
          background: rgba(8, 8, 8, 0.45);
        }
        .yourweb-visual-editor__confirm-panel {
          width: min(420px, 100%);
          padding: 24px;
          border-radius: 10px;
          border: 1px solid var(--color-border-default, #d4d4d4);
          background: var(--color-bg, #fff);
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.28);
        }
        .yourweb-visual-editor__confirm-panel h3 { margin: 0 0 6px; font-size: 18px; }
        .yourweb-visual-editor__confirm-panel p { margin: 0 0 18px; opacity: 0.8; }
        .yourweb-visual-editor__confirm-actions { display: flex; justify-content: flex-end; gap: 8px; }
      `}</style>

      <div className="yourweb-visual-editor__body">
        <div
          className="yourweb-visual-editor__fields"
          ref={contentRef}
          aria-busy={saving}
          onKeyDownCapture={
            saving
              ? (event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }
              : undefined
          }
        >
          <div className="yourweb-visual-editor__inner">
            {access && access.status === 'ready' && renderPermissions !== null ? (
              <fieldset
                className="yourweb-visual-editor__fieldset"
                disabled={saving}
              >
                <EditDepthProvider>
                  <RenderFields
                    fields={target.fields}
                    forceRender
                    parentIndexPath=""
                    parentPath={target.parentPath}
                    parentSchemaPath={target.parentSchemaPath}
                    permissions={renderPermissions as never}
                    readOnly={hasSavePermission === false || saving || publishPrompt}
                  />
                </EditDepthProvider>
              </fieldset>
            ) : (
              <p style={{ margin: 0, opacity: 0.7 }}>
                {access?.status === 'loading'
                  ? 'Loading fields…'
                  : access?.status === 'denied'
                    ? 'You do not have access to these fields.'
                    : 'This block could not be opened.'}
              </p>
            )}
          </div>
        </div>

        <footer className="yourweb-visual-editor__footer">
          <span>
            {'Esc saves a draft · '}
            {hasDrafts
              ? 'Closing saves a draft. Publish explicitly when you are ready.'
              : 'Unsaved changes ask before they are discarded.'}
          </span>
          <span>{target.parentPath}</span>
        </footer>

        {publishPrompt ? (
          <div className="yourweb-visual-editor__confirm" role="presentation">
            <div
              ref={publishRef}
              className="yourweb-visual-editor__confirm-panel"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="yourweb-publish-title"
            >
              <h3 id="yourweb-publish-title">Draft saved</h3>
              <p>Publish this change now, or keep it as a draft?</p>
              <div className="yourweb-visual-editor__confirm-actions">
                <Button
                  buttonStyle="ghost"
                  onClick={() => {
                    setPublishPrompt(false);
                    setSaveStatus('idle');
                  }}
                >
                  Keep editing
                </Button>
                <Button buttonStyle="ghost" onClick={finishClose}>
                  Keep as draft
                </Button>
                <Button
                  buttonStyle="primary"
                  onClick={() => {
                    setPublishPrompt(false);
                    void save('publish');
                  }}
                >
                  Publish now
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {confirmDiscard ? (
          <div className="yourweb-visual-editor__confirm" role="presentation">
            <div
              ref={confirmRef}
              className="yourweb-visual-editor__confirm-panel"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="yourweb-discard-title"
            >
              <h3 id="yourweb-discard-title">Discard your changes?</h3>
              <p>This editor has changes that have not been saved.</p>
              <div className="yourweb-visual-editor__confirm-actions">
                <Button
                  buttonStyle="ghost"
                  onClick={() => {
                    setConfirmDiscard(false);
                  }}
                >
                  Keep editing
                </Button>
                <Button buttonStyle="primary" onClick={finishClose}>
                  Discard changes
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Drawer>
  );
};
