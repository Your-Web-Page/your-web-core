'use client';

/**
 * Live social preview.
 *
 * Reads the unsaved channel fields from the form, sends them to the render
 * endpoint with the chosen document, and shows the final resolved text,
 * images, counts and validation. Email also gets an HTML iframe, desktop and
 * mobile widths, and a mock-safe test-send button.
 */
import { Button, useConfig, useFormFields } from '@payloadcms/ui';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

type PreviewImage = {
  url: string;
  providerUrl?: string;
  alt?: string;
  source?: string;
  sourcePath?: string;
};

type PreviewResponse = {
  rendered?: Record<string, unknown>;
  images?: PreviewImage[];
  imageSource?: string;
  counts?: Record<string, number>;
  warnings?: string[];
  errors?: string[];
  itemTitle?: string;
  error?: string;
};

type Props = {
  path?: string;
  groupKey?: string;
  channel?: string;
  field?: {
    admin?: { custom?: { groupKey?: string; channel?: string } };
  };
};

/** Set a nested value from a Payload field path. */
function setNested(target: Record<string, unknown>, path: string[], value: unknown): void {
  let cursor = target;
  for (let index = 0; index < path.length - 1; index += 1) {
    const key = path[index];
    // Payload flattens array rows into numeric path segments. Recreate arrays
    // rather than objects, or the server sees image.fallbacks as a non-array.
    const nextIsIndex = /^\d+$/.test(path[index + 1] ?? '');
    if (!cursor[key] || typeof cursor[key] !== 'object') {
      cursor[key] = nextIsIndex ? [] : {};
    }
    cursor = cursor[key] as Record<string, unknown>;
  }
  cursor[path[path.length - 1]] = value;
}

/** Pull one named tab's fields into the template object sent to the server. */
function templateFromFields(
  fields: Record<string, { value?: unknown } | undefined>,
  channel: string,
): { template: Record<string, unknown>; itemId?: string | number } {
  const prefix = `${channel}.`;
  const template: Record<string, unknown> = {};
  let itemId: string | number | undefined;
  const allPaths = Object.keys(fields);
  // Container values (groups and arrays) are aggregates: an array's value is
  // its row count, not its rows. Write only leaves so the child paths build
  // the real object and arrays, in any iteration order.
  const containers = new Set<string>();
  for (const path of allPaths) {
    const parts = path.split('.');
    for (let index = 1; index < parts.length; index += 1) {
      containers.add(parts.slice(0, index).join('.'));
    }
  }

  for (const [path, state] of Object.entries(fields)) {
    if (!path.startsWith(prefix)) continue;
    if (containers.has(path)) continue;
    const relative = path.slice(prefix.length).split('.');
    if (!relative.length) continue;
    if (relative[0] === 'preview') continue;
    if (relative[0] === 'previewItem') {
      const value = state?.value as { id?: string | number } | string | number | undefined;
      if (value && typeof value === 'object') itemId = value.id;
      else if (typeof value === 'string' || typeof value === 'number') itemId = value;
      continue;
    }
    if (state?.value !== undefined) setNested(template, relative, state.value);
  }
  return { template, itemId };
}

/** Readable text for the rendered content. */
function displayText(rendered: Record<string, unknown>): string {
  const parts = [
    rendered.heading,
    rendered.body,
    rendered.caption,
    rendered.hashtags,
    rendered.commentary,
    rendered.summary,
    rendered.text,
  ].filter((value): value is string => typeof value === 'string' && Boolean(value.trim()));
  return parts.join('\n\n');
}

const badge = (label: string, value: string | number, danger = false) => (
  <span
    key={label}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '6px',
      padding: '3px 8px',
      border: `1px solid ${danger ? 'var(--color-red-400)' : 'var(--theme-elevation-150)'}`,
      borderRadius: '999px',
      fontSize: '11px',
      color: danger ? 'var(--color-red-500)' : 'var(--theme-elevation-650)',
      background: 'var(--theme-elevation-0)',
    }}
  >
    <span style={{ opacity: 0.7 }}>{label}</span>
    <strong>{value}</strong>
  </span>
);

export const SocialPreview: React.FC<Props> = ({ path = '', field, groupKey: groupProp, channel: channelProp }) => {
  const { config } = useConfig() as { config?: { routes?: { api?: string } } };
  const api = config?.routes?.api ?? '/api';
  const custom = field?.admin?.custom;
  const groupKey = groupProp ?? custom?.groupKey ?? '';
  const channel = channelProp ?? custom?.channel ?? path.split('.')[0] ?? '';
  const fields = useFormFields(([all]) => all) as Record<
    string,
    { value?: unknown } | undefined
  >;
  const { template, itemId } = useMemo(
    () => templateFromFields(fields, channel),
    [fields, channel],
  );
  const templateKey = useMemo(() => JSON.stringify(template), [template]);
  const [result, setResult] = useState<PreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [width, setWidth] = useState<'desktop' | 'mobile'>('desktop');
  const [sendStatus, setSendStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!groupKey || !channel) return;
    let active = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      fetch(`${api}/core/social/preview`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ group: groupKey, channel, itemId, template }),
      })
        .then(async (response) => {
          const body = (await response.json().catch(() => ({}))) as PreviewResponse;
          if (!response.ok) throw new Error(body.error || `Preview failed (${response.status}).`);
          return body;
        })
        .then((body) => {
          if (active) {
            setResult(body);
            setSendStatus(null);
          }
        })
        .catch((error) => {
          if (active) setResult({ error: error instanceof Error ? error.message : 'Preview failed.' });
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 450);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [api, channel, groupKey, itemId, templateKey]);

  const sendTest = useCallback(async () => {
    setSendStatus('Sending…');
    try {
      const response = await fetch(`${api}/core/social/test-email`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ group: groupKey, channel: 'email', itemId, template }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        mock?: boolean;
        to?: string;
      };
      if (!response.ok) throw new Error(body.error || 'The test could not be sent.');
      setSendStatus(
        body.mock
          ? `Mock mode: validated a test for ${body.to ?? 'you'}; no email was sent.`
          : `Test sent to ${body.to ?? 'you'}.`,
      );
    } catch (error) {
      setSendStatus(error instanceof Error ? error.message : 'The test could not be sent.');
    }
  }, [api, groupKey, itemId, template]);

  if (!result && loading) {
    return <p style={{ fontSize: '12px', color: 'var(--theme-elevation-500)' }}>Rendering preview…</p>;
  }
  if (result?.error) {
    return (
      <p style={{ fontSize: '12px', color: 'var(--color-red-500)' }}>{result.error}</p>
    );
  }
  if (!result) return null;

  const rendered = result.rendered ?? {};
  const text = displayText(rendered);
  const html = typeof rendered.html === 'string' ? rendered.html : '';
  const images = result.images ?? [];
  const counts = Object.entries(result.counts ?? {});
  const errors = result.errors ?? [];
  const warnings = result.warnings ?? [];
  const subject = typeof rendered.subject === 'string' ? rendered.subject : '';
  const recipients = Array.isArray(rendered.recipients)
    ? (rendered.recipients as string[])
    : [];

  return (
    <div
      className="field-type"
      style={{
        marginTop: '10px',
        padding: '14px',
        border: '1px solid var(--theme-elevation-150)',
        borderRadius: '6px',
        background: 'var(--theme-elevation-0)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          marginBottom: '10px',
        }}
      >
        <div>
          <strong style={{ fontSize: '13px' }}>Resolved preview</strong>
          <span style={{ marginLeft: '8px', fontSize: '11px', color: 'var(--theme-elevation-500)' }}>
            {loading ? 'updating…' : result.itemTitle ? `using ${result.itemTitle}` : 'no item yet'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {counts.map(([label, value]) => badge(label, value))}
          {result.imageSource ? badge('image', result.imageSource) : null}
        </div>
      </div>

      {errors.length > 0 && (
        <div
          style={{
            marginBottom: '10px',
            padding: '9px 11px',
            borderLeft: '3px solid var(--color-red-500)',
            background: 'var(--theme-error-50)',
            color: 'var(--theme-error-750)',
            fontSize: '12px',
            lineHeight: 1.5,
          }}
        >
          {errors.map((error) => (
            <div key={error}>{error}</div>
          ))}
        </div>
      )}
      {warnings.length > 0 && (
        <div
          style={{
            marginBottom: '10px',
            padding: '9px 11px',
            borderLeft: '3px solid var(--theme-warning-500)',
            background: 'var(--theme-warning-50)',
            color: 'var(--theme-warning-800)',
            fontSize: '12px',
            lineHeight: 1.5,
          }}
        >
          {warnings.map((warning) => (
            <div key={warning}>{warning}</div>
          ))}
        </div>
      )}

      {channel === 'email' && html ? (
        <div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '9px' }}>
            <Button
              buttonStyle={width === 'desktop' ? 'primary' : 'secondary'}
              margin={false}
              onClick={() => setWidth('desktop')}
              type="button"
            >
              Desktop
            </Button>
            <Button
              buttonStyle={width === 'mobile' ? 'primary' : 'secondary'}
              margin={false}
              onClick={() => setWidth('mobile')}
              type="button"
            >
              Mobile
            </Button>
            <Button buttonStyle="secondary" margin={false} onClick={sendTest} type="button">
              Send test to me
            </Button>
            {sendStatus && (
              <span style={{ fontSize: '11px', color: 'var(--theme-elevation-600)' }}>{sendStatus}</span>
            )}
          </div>
          <div style={{ marginBottom: '9px', fontSize: '12px', lineHeight: 1.6 }}>
            <div>
              <strong>Subject:</strong> {subject || '—'}
            </div>
            <div>
              <strong>To:</strong> {recipients.join(', ') || '—'}
            </div>
            {typeof rendered.previewText === 'string' && rendered.previewText ? (
              <div style={{ color: 'var(--theme-elevation-600)' }}>
                <strong>Preview:</strong> {rendered.previewText}
              </div>
            ) : null}
          </div>
          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
              background: 'var(--theme-elevation-50)',
              padding: '10px',
              overflow: 'auto',
            }}
          >
            <iframe
              title="Resolved email preview"
              srcDoc={html}
              sandbox=""
              style={{
                width: width === 'mobile' ? '375px' : '100%',
                maxWidth: '100%',
                height: '620px',
                border: '1px solid var(--theme-elevation-150)',
                background: '#fff',
              }}
            />
          </div>
        </div>
      ) : (
        <div
          style={{
            padding: '14px',
            border: '1px solid var(--theme-elevation-150)',
            borderRadius: '4px',
            background: 'var(--theme-elevation-50)',
          }}
        >
          {text ? (
            <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '13px', lineHeight: 1.65 }}>
              {text}
            </p>
          ) : (
            <p style={{ margin: 0, color: 'var(--theme-elevation-500)', fontSize: '12px' }}>
              No text yet.
            </p>
          )}
          {typeof rendered.link === 'string' && rendered.link ? (
            <p style={{ margin: '10px 0 0', fontSize: '12px', wordBreak: 'break-all' }}>
              <strong>Link:</strong> {rendered.link}
            </p>
          ) : null}
        </div>
      )}

      {images.length > 0 && (
        <div
          style={{
            display: 'flex',
            gap: '8px',
            flexWrap: 'wrap',
            marginTop: '12px',
          }}
        >
          {images.map((image, index) => (
            <figure key={`${image.url}-${index}`} style={{ margin: 0, width: '120px' }}>
              <img
                src={image.url}
                alt={image.alt ?? ''}
                style={{
                  display: 'block',
                  width: '120px',
                  height: '90px',
                  objectFit: 'cover',
                  borderRadius: '4px',
                  border: '1px solid var(--theme-elevation-150)',
                }}
              />
              <figcaption style={{ fontSize: '10px', color: 'var(--theme-elevation-500)' }}>
                {image.source ?? 'image'}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
};
