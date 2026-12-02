'use client';

/**
 * Admin-side Visual Editor Bridge mounted in `beforeDocumentControls`.
 *
 * Connects the Payload document Form + LivePreviewProvider to the previewed
 * frontend via `postMessage`, rendering native Payload field UI inside a
 * Drawer when an editor clicks a field on the live page, and executing block
 * add/move/duplicate/remove actions directly against Payload's form state.
 */
import {
  Button,
  Drawer,
  RenderFields,
  useConfig,
  useDocumentDrawer,
  useDocumentInfo,
  useForm,
  useLivePreviewContext,
  useLocale,
  useModal,
} from '@payloadcms/ui';
import type { ClientField, SanitizedFieldPermissions } from 'payload';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  isAllowedPveOrigin,
  isPveMessage,
  PVE_MESSAGE_SOURCE,
  type PveAdminMessage,
  type PveBlockMeta,
} from '../../../lib/visual-editor/protocol.js';

const FIELD_DRAWER_SLUG = 'yourweb-pve-field-drawer';
const CROSS_DOC_DRAWER_SLUG = 'yourweb-pve-cross-doc-drawer';

interface ResolvedFieldTarget {
  field: ClientField;
  parentPath: string;
  parentSchemaPath: string;
  label: string;
}

interface CrossDocTarget {
  collectionSlug: string;
  docId?: string | number;
  label?: string;
}

function formatSlugLabel(slug: string): string {
  return slug
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function fieldLabelText(field: ClientField, fallback: string): string {
  const label = (field as { label?: unknown }).label;
  if (typeof label === 'string' && label.trim()) return label.trim();
  const name = (field as { name?: unknown }).name;
  if (typeof name === 'string' && name.trim()) return formatSlugLabel(name);
  return fallback;
}

/** Collect all `blocks` fields and their block metadata for the add-block menu. */
function collectBlocksMetadata(
  fields: ClientField[],
  prefix = '',
): Record<string, PveBlockMeta[]> {
  const result: Record<string, PveBlockMeta[]> = {};

  for (const field of fields) {
    const f = field as any;
    if (f.type === 'tabs' && Array.isArray(f.tabs)) {
      for (const tab of f.tabs) {
        const nextPrefix = tab.name ? (prefix ? `${prefix}.${tab.name}` : tab.name) : prefix;
        Object.assign(result, collectBlocksMetadata(tab.fields ?? [], nextPrefix));
      }
      continue;
    }
    if ((f.type === 'collapsible' || f.type === 'row') && Array.isArray(f.fields)) {
      Object.assign(result, collectBlocksMetadata(f.fields, prefix));
      continue;
    }
    if (f.type === 'group' && Array.isArray(f.fields)) {
      const nextPrefix = f.name ? (prefix ? `${prefix}.${f.name}` : f.name) : prefix;
      Object.assign(result, collectBlocksMetadata(f.fields, nextPrefix));
      continue;
    }
    if (f.type === 'blocks' && f.name && Array.isArray(f.blocks)) {
      const path = prefix ? `${prefix}.${f.name}` : f.name;
      result[path] = f.blocks.map((block: any) => ({
        slug: block.slug,
        label:
          typeof block.labels?.singular === 'string'
            ? block.labels.singular
            : formatSlugLabel(block.slug),
      }));
    }
  }

  return result;
}

/**
 * Resolve a dot-path (e.g. `layout.0.title`) to its `ClientField` definition
 * and parent paths so `<RenderFields>` can render the native Payload input.
 */
function resolveFieldByPath(
  fields: ClientField[],
  dotPath: string,
  getDataByPath: <T = unknown>(path: string) => T,
  schemaRoot: string,
): ResolvedFieldTarget | null {
  const segments = dotPath.split('.').filter(Boolean);
  if (!segments.length) return null;

  let currentFields: ClientField[] = fields;
  let parentPath = '';
  let parentSchemaPath = schemaRoot;

  const findNamedField = (
    list: ClientField[],
    name: string,
  ): { field: ClientField; schemaPrefix: string } | null => {
    for (const item of list) {
      const f = item as any;
      if (f.name === name) {
        return { field: item, schemaPrefix: parentSchemaPath };
      }
      if (f.type === 'tabs' && Array.isArray(f.tabs)) {
        for (const tab of f.tabs) {
          if (tab.name === name) {
            return { field: tab, schemaPrefix: parentSchemaPath };
          }
          if (!tab.name && Array.isArray(tab.fields)) {
            const nested = findNamedField(tab.fields, name);
            if (nested) return nested;
          }
        }
      }
      if ((f.type === 'collapsible' || f.type === 'row') && Array.isArray(f.fields)) {
        const nested = findNamedField(f.fields, name);
        if (nested) return nested;
      }
    }
    return null;
  };

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const match = findNamedField(currentFields, seg);
    if (!match) return null;

    const matched = match.field as any;
    const isLast = i === segments.length - 1;

    if (isLast) {
      return {
        field: match.field,
        parentPath,
        parentSchemaPath: match.schemaPrefix,
        label: fieldLabelText(match.field, seg),
      };
    }

    const nextPath = parentPath ? `${parentPath}.${seg}` : seg;

    if (matched.type === 'group' && Array.isArray(matched.fields)) {
      parentPath = nextPath;
      parentSchemaPath = `${parentSchemaPath}.${seg}`;
      currentFields = matched.fields;
      continue;
    }

    if (matched.type === 'array' && Array.isArray(matched.fields)) {
      const indexSeg = segments[i + 1];
      if (indexSeg === undefined) return null;
      parentPath = `${nextPath}.${indexSeg}`;
      parentSchemaPath = `${parentSchemaPath}.${seg}`;
      currentFields = matched.fields;
      i += 1;
      continue;
    }

    if (matched.type === 'blocks' && Array.isArray(matched.blocks)) {
      const indexSeg = segments[i + 1];
      if (indexSeg === undefined) return null;
      const rowPath = `${nextPath}.${indexSeg}`;
      const rowData = getDataByPath<{ blockType?: string }>(rowPath);
      const blockSlug = rowData?.blockType;
      const blockDef = matched.blocks.find((b: any) => b.slug === blockSlug);
      if (!blockDef) return null;
      parentPath = rowPath;
      parentSchemaPath = `${parentSchemaPath}.${seg}.${blockSlug}`;
      currentFields = blockDef.fields ?? [];
      i += 1;
      continue;
    }

    if (Array.isArray(matched.fields)) {
      parentPath = nextPath;
      parentSchemaPath = `${parentSchemaPath}.${seg}`;
      currentFields = matched.fields;
      continue;
    }

    return null;
  }

  return null;
}

function CrossDocumentEditor({
  target,
  onClose,
}: {
  target: CrossDocTarget;
  onClose: () => void;
}) {
  const [DocumentDrawer, , drawerState] = useDocumentDrawer({
    collectionSlug: target.collectionSlug,
    id: target.docId ?? null,
    drawerSlug: CROSS_DOC_DRAWER_SLUG,
  });

  useEffect(() => {
    drawerState.openDrawer();
  }, [drawerState]);

  return (
    <DocumentDrawer
      onSave={() => {
        drawerState.closeDrawer();
        onClose();
      }}
    />
  );
}

export const VisualEditorBridge: React.FC = () => {
  const { config } = useConfig();
  const { id, collectionSlug, globalSlug, docConfig, docPermissions } = useDocumentInfo();
  const {
    iframeRef,
    popupRef,
    isLivePreviewEnabled,
    url,
    lastReadyAt,
  } = useLivePreviewContext();
  const {
    addFieldRow,
    dispatchFields,
    getDataByPath,
    moveFieldRow,
    removeFieldRow,
    setModified,
    submit,
  } = useForm();
  const locale = useLocale();
  const { openModal, closeModal } = useModal();

  const [editMode, setEditMode] = useState(true);
  const [selectedTarget, setSelectedTarget] = useState<ResolvedFieldTarget | null>(null);
  const [selectedLabel, setSelectedLabel] = useState<string>('');
  const [crossDocTarget, setCrossDocTarget] = useState<CrossDocTarget | null>(null);

  const schemaRoot = collectionSlug || globalSlug || '';
  const clientFields = useMemo(
    () => ((docConfig as { fields?: ClientField[] } | undefined)?.fields ?? []),
    [docConfig],
  );
  const blocksMetadata = useMemo(
    () => collectBlocksMetadata(clientFields),
    [clientFields],
  );

  const postToPreview = useCallback(
    (msg: PveAdminMessage) => {
      const targetOrigin = (() => {
        if (!url || typeof window === 'undefined') return window?.location?.origin ?? '';
        try {
          return new URL(url, window.location.origin).origin;
        } catch {
          return window.location.origin;
        }
      })();
      if (!targetOrigin) return;

      if (iframeRef.current?.contentWindow) {
        iframeRef.current.contentWindow.postMessage(msg, targetOrigin);
      }
      if (popupRef?.current && !popupRef.current.closed) {
        popupRef.current.postMessage(msg, targetOrigin);
      }
    },
    [iframeRef, popupRef, url],
  );

  // Re-send PVE_INIT whenever the preview signals ready or metadata changes.
  useEffect(() => {
    if (!isLivePreviewEnabled) return;
    postToPreview({
      source: PVE_MESSAGE_SOURCE,
      type: 'PVE_INIT',
      collectionSlug,
      globalSlug,
      docId: id,
      locale: locale?.code,
      editMode,
      blocks: blocksMetadata,
    });
  }, [
    isLivePreviewEnabled,
    collectionSlug,
    globalSlug,
    id,
    locale?.code,
    editMode,
    blocksMetadata,
    lastReadyAt,
    postToPreview,
  ]);

  // Listen for messages from the preview iframe/popup.
  useEffect(() => {
    if (!isLivePreviewEnabled || typeof window === 'undefined') return;

    const handleMessage = (event: MessageEvent) => {
      const serverURL = (config as { serverURL?: string } | undefined)?.serverURL;
      if (!isAllowedPveOrigin(event.origin, url || serverURL)) return;
      if (!isPveMessage(event.data)) return;

      switch (event.data.type) {
        case 'PVE_READY': {
          postToPreview({
            source: PVE_MESSAGE_SOURCE,
            type: 'PVE_INIT',
            collectionSlug,
            globalSlug,
            docId: id,
            locale: locale?.code,
            editMode,
            blocks: blocksMetadata,
          });
          break;
        }
        case 'PVE_SET_EDIT_MODE': {
          setEditMode(event.data.editMode);
          break;
        }
        case 'PVE_SAVE': {
          void submit();
          break;
        }
        case 'PVE_UPDATE_FIELD': {
          dispatchFields({
            type: 'UPDATE',
            path: event.data.path,
            value: event.data.value,
          });
          setModified(true);
          break;
        }
        case 'PVE_BLOCK_ACTION': {
          const { action, path, rowIndex, toIndex, blockType } = event.data;
          if (action === 'move' && typeof toIndex === 'number') {
            moveFieldRow({ path, moveFromIndex: rowIndex, moveToIndex: toIndex });
            setModified(true);
          } else if (action === 'duplicate') {
            dispatchFields({ type: 'DUPLICATE_ROW', path, rowIndex });
            setModified(true);
          } else if (action === 'remove') {
            removeFieldRow({ path, rowIndex });
            setModified(true);
          } else if (action === 'add' && blockType) {
            addFieldRow({
              path,
              rowIndex,
              blockType,
              schemaPath: schemaRoot ? `${schemaRoot}.${path}` : path,
            });
            setModified(true);
          }
          break;
        }
        case 'PVE_SELECT_FIELD': {
          const {
            path,
            label,
            collectionSlug: targetCol,
            docId: targetId,
          } = event.data;

          if (targetCol && (targetCol !== collectionSlug || (targetId !== undefined && targetId !== id))) {
            setCrossDocTarget({
              collectionSlug: targetCol,
              docId: targetId,
              label,
            });
            break;
          }

          const resolved = resolveFieldByPath(clientFields, path, getDataByPath, schemaRoot);
          if (!resolved) break;

          setSelectedTarget(resolved);
          setSelectedLabel(label || resolved.label);
          postToPreview({
            source: PVE_MESSAGE_SOURCE,
            type: 'PVE_ACTIVE_FIELD',
            path,
          });
          openModal(FIELD_DRAWER_SLUG);
          break;
        }
        default:
          break;
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [
    isLivePreviewEnabled,
    config,
    url,
    postToPreview,
    collectionSlug,
    globalSlug,
    id,
    locale?.code,
    editMode,
    blocksMetadata,
    submit,
    dispatchFields,
    setModified,
    moveFieldRow,
    removeFieldRow,
    addFieldRow,
    schemaRoot,
    clientFields,
    getDataByPath,
    openModal,
  ]);

  if (!isLivePreviewEnabled) return null;

  const toggleEditMode = () => {
    const next = !editMode;
    setEditMode(next);
    postToPreview({
      source: PVE_MESSAGE_SOURCE,
      type: 'PVE_TOGGLE_EDIT',
      editMode: next,
    });
  };

  const permissions = (docPermissions?.fields ?? {}) as {
    [fieldName: string]: SanitizedFieldPermissions;
  };

  return (
    <>
      <Button
        buttonStyle={editMode ? 'primary' : 'secondary'}
        onClick={toggleEditMode}
        size="medium"
        type="button"
      >
        {editMode ? 'Visual Edit: ON' : 'Visual Edit: OFF'}
      </Button>

      <Drawer
        slug={FIELD_DRAWER_SLUG}
        title={selectedLabel ? `Edit ${selectedLabel}` : 'Edit Field'}
      >
        {selectedTarget && (
          <div style={{ padding: '1rem 0' }}>
            <RenderFields
              fields={[selectedTarget.field]}
              parentIndexPath=""
              parentPath={selectedTarget.parentPath}
              parentSchemaPath={selectedTarget.parentSchemaPath}
              permissions={permissions}
            />
            <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.5rem' }}>
              <Button
                buttonStyle="primary"
                onClick={() => {
                  closeModal(FIELD_DRAWER_SLUG);
                  postToPreview({
                    source: PVE_MESSAGE_SOURCE,
                    type: 'PVE_ACTIVE_FIELD',
                    path: null,
                  });
                }}
                size="medium"
                type="button"
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </Drawer>

      {crossDocTarget && (
        <CrossDocumentEditor
          target={crossDocTarget}
          onClose={() => setCrossDocTarget(null)}
        />
      )}
    </>
  );
};
