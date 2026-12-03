'use client';

/**
 * Publish controls for one Social post.
 *
 * Drafts can be published now or scheduled; failed rows can be re-queued, and
 * an unknown provider outcome requires an explicit confirmation. The log row
 * is the source of truth, so the simplest reliable refresh is a reload.
 */
import { Button, useConfig, useDocumentInfo, useFormFields } from '@payloadcms/ui';
import React, { useCallback, useState } from 'react';

type Props = {
  field?: { admin?: { custom?: Record<string, unknown> } };
};

type PostFields = Record<string, { value?: unknown } | undefined>;

function stringField(fields: PostFields, name: string): string {
  const value = fields[name]?.value;
  return typeof value === 'string' ? value : '';
}

export const SocialPostActions: React.FC<Props> = () => {
  const { config } = useConfig() as { config?: { routes?: { api?: string } } };
  const api = config?.routes?.api ?? '/api';
  const { id } = useDocumentInfo();
  const fields = useFormFields(([all]) => all) as PostFields;
  const status = stringField(fields, 'status');
  const error = stringField(fields, 'error');
  const remoteUrl = stringField(fields, 'remoteUrl');
  const publishedAt = stringField(fields, 'publishedAt');
  const scheduledAt = stringField(fields, 'scheduledAt');
  const [schedule, setSchedule] = useState('');
  const [confirmRetry, setConfirmRetry] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const request = useCallback(
    async (path: string, body: Record<string, unknown>) => {
      const response = await fetch(`${api}/core/social/${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error || `The request failed (${response.status}).`);
      return result;
    },
    [api],
  );

  const publishNow = useCallback(async () => {
    if (!id) return;
    setBusy(true);
    setFailure(null);
    try {
      await request('posts/publish', { id });
      window.location.reload();
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : 'The post could not be queued.');
      setBusy(false);
    }
  }, [id, request]);

  const schedulePost = useCallback(async () => {
    if (!id) return;
    if (!schedule) {
      setFailure('Choose a date and time.');
      return;
    }
    const when = new Date(schedule);
    if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() + 60_000) {
      setFailure('Choose a time at least a minute in the future.');
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      await request('posts/publish', { id, when: when.toISOString() });
      window.location.reload();
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : 'The post could not be scheduled.');
      setBusy(false);
    }
  }, [id, request, schedule]);

  const retry = useCallback(async () => {
    if (!id) return;
    setBusy(true);
    setFailure(null);
    try {
      await request('posts/retry', {
        id,
        ...(status === 'needs-check' ? { confirm: confirmRetry } : {}),
      });
      window.location.reload();
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : 'The post could not be retried.');
      setBusy(false);
    }
  }, [confirmRetry, id, request, status]);

  if (!id) {
    return <p style={{ fontSize: 12, color: 'var(--theme-elevation-500)' }}>Save the post first.</p>;
  }

  // A needs-check row must go through Retry with its confirmation checkbox;
  // re-queueing it through Publish now would skip that safety step.
  const canPublish = [
    'draft',
    'failed',
    'scheduled',
    'queued',
    'publishing',
    'skipped',
  ].includes(status);
  const canRetry = status === 'failed' || status === 'needs-check';
  const waiting = status === 'queued' || status === 'scheduled' || status === 'publishing';
  const publishLabel =
    status === 'scheduled'
      ? 'Publish now instead'
      : status === 'queued' || status === 'publishing'
        ? 'Re-queue'
        : 'Publish now';

  return (
    <div
      className="field-type"
      style={{
        marginBottom: 18,
        padding: 14,
        border: '1px solid var(--theme-elevation-150)',
        borderRadius: 6,
        background: 'var(--theme-elevation-0)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13 }}>Publishing</strong>
        <span style={{ fontSize: 12, color: 'var(--theme-elevation-600)' }}>
          Status: {status || 'unknown'}
          {publishedAt ? ` · published ${new Date(publishedAt).toLocaleString()}` : ''}
          {scheduledAt ? ` · scheduled ${new Date(scheduledAt).toLocaleString()}` : ''}
        </span>
      </div>

      {error ? (
        <p
          style={{
            margin: '10px 0 0',
            padding: '8px 10px',
            borderLeft: '3px solid var(--color-red-500)',
            color: 'var(--theme-error-750)',
            background: 'var(--theme-error-50)',
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          {error}
        </p>
      ) : null}

      {status === 'needs-check' ? (
        <p style={{ margin: '10px 0 0', fontSize: 12, lineHeight: 1.5 }}>
          The provider may have accepted this post before the request timed out. Check the provider
          before retrying so it is not published twice.
        </p>
      ) : null}

      {canPublish ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginTop: 12 }}>
          <Button buttonStyle="primary" margin={false} onClick={publishNow} disabled={busy} type="button">
            {publishLabel}
          </Button>
          <label style={{ display: 'grid', gap: 4, fontSize: 11 }}>
            <span style={{ color: 'var(--theme-elevation-600)' }}>Or schedule</span>
            <input
              type="datetime-local"
              value={schedule}
              onChange={(event) => setSchedule(event.target.value)}
              style={{
                minHeight: 34,
                padding: '6px 8px',
                border: '1px solid var(--theme-elevation-200)',
                borderRadius: 4,
                background: 'var(--theme-elevation-0)',
                color: 'var(--theme-text)',
              }}
            />
          </label>
          <Button
            buttonStyle="secondary"
            margin={false}
            onClick={schedulePost}
            disabled={busy || !schedule}
            type="button"
          >
            Schedule
          </Button>
        </div>
      ) : null}

      {canRetry ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
          {status === 'needs-check' ? (
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12 }}>
              <input
                type="checkbox"
                checked={confirmRetry}
                onChange={(event) => setConfirmRetry(event.target.checked)}
              />
              I checked the provider and the post is not there
            </label>
          ) : null}
          <Button
            buttonStyle="secondary"
            margin={false}
            onClick={retry}
            disabled={busy || (status === 'needs-check' && !confirmRetry)}
            type="button"
          >
            {busy ? 'Queueing…' : 'Retry'}
          </Button>
        </div>
      ) : null}

      {waiting ? (
        <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--theme-elevation-600)' }}>
          The publish job is waiting or running. Reload this page to see the result. If this
          stays {status === 'scheduled' ? 'scheduled past its time' : 'queued or publishing'},
          the job may have stopped; use {publishLabel} to queue it again.
        </p>
      ) : null}

      {publishedAt && remoteUrl ? (
        <p style={{ margin: '10px 0 0', fontSize: 12 }}>
          <a href={remoteUrl} target="_blank" rel="noreferrer">
            Open the published post
          </a>
        </p>
      ) : null}

      {failure ? (
        <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--color-red-500)' }}>{failure}</p>
      ) : null}
    </div>
  );
};
