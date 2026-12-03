'use client';

/**
 * Document-level social action.
 *
 * This is deliberately small: the templates live in the group's social global,
 * while the log holds every attempt. The action creates one draft per enabled
 * channel and then opens the filtered log.
 */
import { Button, useConfig, useDocumentInfo, useFormFields } from '@payloadcms/ui';
import React, { useCallback, useState } from 'react';

type Props = {
  groupKey?: string;
  globalSlug?: string;
};

export const SocialDocumentAction: React.FC<Props> = ({ groupKey, globalSlug }) => {
  const { config } = useConfig() as {
    config?: { routes?: { api?: string; admin?: string } };
  };
  const api = config?.routes?.api ?? '/api';
  const admin = config?.routes?.admin ?? '/admin';
  const { id, collectionSlug } = useDocumentInfo();
  const fields = useFormFields(([all]) => all) as Record<
    string,
    { value?: unknown } | undefined
  >;
  const status = String(fields._status?.value ?? 'published');
  const title = ['title', 'question', 'name', 'label']
    .map((key) => fields[key]?.value)
    .find((value): value is string => typeof value === 'string' && Boolean(value.trim()));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const logHref = id
    ? `${admin}/collections/social-posts?${new URLSearchParams({
        'where[documentId][equals]': String(id),
      }).toString()}`
    : `${admin}/collections/social-posts`;

  const openLog = useCallback(() => {
    if (!id) return;
    window.location.href = logHref;
  }, [id, logHref]);

  const create = useCallback(async () => {
    if (!id || !groupKey) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`${api}/core/social/posts`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ group: groupKey, documentId: String(id) }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        posts?: Array<{ id: string | number }>;
        skipped?: string[];
      };
      if (!response.ok) throw new Error(body.error || 'Could not create social posts.');
      const count = body.posts?.length ?? 0;
      const skipped = body.skipped?.length ?? 0;
      setMessage(
        `${count} draft${count === 1 ? '' : 's'} ready${skipped ? `; ${skipped} channel${skipped === 1 ? '' : 's'} skipped` : ''}.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create social posts.');
    } finally {
      setBusy(false);
    }
  }, [api, groupKey, id]);

  if (!groupKey) return null;
  const isDraft = status === 'draft';

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '8px',
        marginRight: '10px',
      }}
    >
      <Button
        buttonStyle="secondary"
        disabled={!id || isDraft || busy}
        margin={false}
        onClick={create}
       
        tooltip={
          !id
            ? 'Save this document first.'
            : isDraft
              ? 'Publish this document before creating social posts.'
              : 'Create a draft for each enabled channel'
        }
        type="button"
      >
        {busy ? 'Creating…' : 'Create social posts'}
      </Button>
      <a
        href={`${admin}/globals/${globalSlug ?? `${groupKey}-social`}`}
        style={{ fontSize: '12px', textDecoration: 'underline' }}
      >
        Templates
      </a>
      {id ? (
        <a href={logHref} style={{ fontSize: '12px', textDecoration: 'underline' }}>
          Posts
        </a>
      ) : null}
      {message && <span style={{ fontSize: '11px', opacity: 0.75 }}>{message}</span>}
      {error && <span style={{ fontSize: '11px', color: 'var(--color-red-500)' }}>{error}</span>}
      {isDraft && (
        <span style={{ fontSize: '11px', opacity: 0.65 }}>
          Publish {title ? `“${title}”` : 'this document'} to enable social posts.
        </span>
      )}
      {!collectionSlug && null}
      {id && message ? (
        <Button buttonStyle="ghost" margin={false} onClick={openLog} type="button">
          Open log
        </Button>
      ) : null}
    </div>
  );
};
