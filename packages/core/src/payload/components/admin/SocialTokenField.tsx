'use client';

/**
 * Social template field.
 *
 * The stored value is the template source. A picker lists every token derived
 * from the group collection, with a sample from a real document, and inserts
 * the correct Handlebars expression at the caret.
 */
import {
  Button,
  FieldLabel,
  ReactSelect,
  TextareaInput,
  TextInput,
  useConfig,
  useField,
} from '@payloadcms/ui';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type SocialToken = {
  path: string;
  label: string;
  kind: string;
  handlebars: string;
  sample?: string;
};

type TokenFieldProps = {
  path: string;
  field: {
    type?: string;
    label?: unknown;
    required?: boolean;
    admin?: {
      description?: string;
      placeholder?: string;
      custom?: { groupKey?: string; channel?: string; target?: string };
      rows?: number;
    };
  };
  readOnly?: boolean;
};

const TOKEN_DOC = /\{\{\s*(?:#each\s+)?doc\.([A-Za-z0-9_.]+)/g;

/** Insert at the caret, or append when the field has not been focused. */
function insertAtCaret(
  input: HTMLInputElement | HTMLTextAreaElement | null,
  current: string,
  token: string,
): { value: string; caret: number } {
  const start = input?.selectionStart ?? current.length;
  const end = input?.selectionEnd ?? start;
  const value = `${current.slice(0, start)}${token}${current.slice(end)}`;
  return { value, caret: start + token.length };
}

export const SocialTokenField: React.FC<TokenFieldProps> = ({ path, field, readOnly }) => {
  const { value, setValue, showError } = useField<string>({ path });
  const { config } = useConfig() as { config?: { routes?: { api?: string } } };
  const api = config?.routes?.api ?? '/api';
  const custom = field.admin?.custom;
  const groupKey = custom?.groupKey ?? '';
  const channel = custom?.channel ?? '';

  const [tokens, setTokens] = useState<SocialToken[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pickerKey, setPickerKey] = useState(0);
  const [pendingCaret, setPendingCaret] = useState<number | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const text = typeof value === 'string' ? value : '';
  const isTextarea = field.type === 'textarea';
  const disabled = Boolean(readOnly);
  const label =
    typeof field.label === 'string'
      ? field.label
      : (field.label as { en?: string } | undefined)?.en ?? 'Template';

  useEffect(() => {
    if (!groupKey) return;
    let active = true;
    fetch(`${api}/core/social/tokens?group=${encodeURIComponent(groupKey)}`, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Could not load tokens (${response.status}).`);
        return response.json() as Promise<{ tokens?: SocialToken[] }>;
      })
      .then((body) => {
        if (active) {
          setTokens(Array.isArray(body.tokens) ? body.tokens : []);
          setError(null);
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load tokens.');
      });
    return () => {
      active = false;
    };
  }, [api, groupKey]);

  const inputElement = useCallback(
    () =>
      wrapperRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        'input, textarea',
      ) ?? null,
    [],
  );

  const insert = useCallback(
    (token: SocialToken) => {
      const next = insertAtCaret(inputElement(), text, token.handlebars);
      setValue(next.value);
      setPendingCaret(next.caret);
      setPickerKey((current) => current + 1);
    },
    [inputElement, setValue, text],
  );

  useEffect(() => {
    if (pendingCaret === null) return;
    const input = inputElement();
    if (!input) return;
    input.focus();
    input.setSelectionRange(pendingCaret, pendingCaret);
    setPendingCaret(null);
  }, [inputElement, pendingCaret, text]);

  const unknown = useMemo(() => {
    const known = new Set(tokens.map((token) => token.path));
    const imagePaths = new Set(
      tokens
        .filter((token) => token.kind === 'imageUrl' || token.kind === 'imageAlt')
        .map((token) => token.path),
    );
    const found = new Set<string>();
    for (const match of text.matchAll(TOKEN_DOC)) {
      const path = match[1].replace(/\.(url|alt)$/, '');
      if (!known.has(match[1]) && !known.has(path) && !imagePaths.has(path)) {
        found.add(match[1]);
      }
    }
    return [...found];
  }, [text, tokens]);

  const options = useMemo(
    () =>
      tokens.map((token) => ({
        label: token.label,
        value: token.handlebars,
        token,
      })),
    [tokens],
  );

  const inputProps = {
    path,
    Label: (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          width: '100%',
        }}
      >
        <FieldLabel htmlFor={`field-${path}`} label={label} required={field.required} />
        {!disabled && (
          <div style={{ flex: '0 0 260px', minWidth: 0 }}>
            <ReactSelect
              key={pickerKey}
              aria-label="Insert social token"
              formatOptionLabel={(option: any) => {
                const token = option.token as SocialToken;
                return (
                  <span>
                    <span style={{ display: 'block', fontSize: '13px' }}>{token.label}</span>
                    <span
                      style={{
                        display: 'block',
                        fontSize: '11px',
                        color: 'var(--color-text-tertiary)',
                      }}
                    >
                      {token.sample ? `${token.handlebars} · ${token.sample}` : token.handlebars}
                    </span>
                  </span>
                );
              }}
              isClearable={false}
              isSearchable
              menuPortalTarget={typeof document === 'undefined' ? undefined : document.body}
              menuPosition="fixed"
              onChange={(selected) => {
                if (!selected || Array.isArray(selected)) return;
                const entry = options.find((option) => option.value === selected.value);
                if (entry) insert(entry.token);
              }}
              options={options}
              placeholder={error ? 'Tokens unavailable' : 'Insert token'}
              styles={{
                control: (base) => ({ ...base, fontSize: '12px', minHeight: '32px' }),
                singleValue: (base) => ({ ...base, fontSize: '12px' }),
                menu: (base) => ({ ...base, width: '420px' }),
              }}
            />
          </div>
        )}
      </div>
    ),
    required: field.required,
    readOnly: disabled,
    showError,
    value: text,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValue(event.target.value),
    placeholder: field.admin?.placeholder,
  };

  return (
    <div
      ref={wrapperRef}
      className={isTextarea ? 'field-type textarea' : 'field-type text'}
      data-social-channel={channel}
    >
      {isTextarea ? (
        <TextareaInput
          {...inputProps}
          description={field.admin?.description}
          rows={field.admin?.rows ?? (field.admin?.custom as any)?.rows ?? 6}
        />
      ) : (
        <TextInput {...inputProps} description={field.admin?.description} />
      )}

      {error && (
        <p style={{ margin: '6px 0 0', color: 'var(--color-text-danger)', fontSize: '11px' }}>
          {error}
        </p>
      )}
      {unknown.length > 0 && (
        <p style={{ margin: '6px 0 0', color: 'var(--color-text-danger)', fontSize: '11px' }}>
          {`Unknown token${unknown.length === 1 ? '' : 's'}: ${unknown
            .map((pathName) => `{{doc.${pathName}}}`)
            .join(', ')}`}
        </p>
      )}
      <p
        style={{
          margin: '6px 0 0',
          color: 'var(--color-text-tertiary)',
          fontSize: '11px',
          lineHeight: 1.5,
        }}
      >
        Insert a token at the caret. {'{{macros-key}}'} macros also work. Use{' '}
        {'{{#if doc.field}}…{{/if}}'} for conditionals and {'{{#each doc.list}}…{{/each}}'} for
        lists.
      </p>
    </div>
  );
};
