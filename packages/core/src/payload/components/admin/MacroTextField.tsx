'use client';

/**
 * Macro-aware text and textarea field.
 *
 * The stored value always stays the token (`{{macros-key}}`), so the editor can
 * see and change the source. The field's label row carries two controls:
 * an eye that reveals the whole field with every macro resolved, and Payload's
 * select that inserts a macro at the caret. Both are shared by the text and the
 * textarea rendering of the field.
 */
import {
  Button,
  EyeIcon,
  FieldLabel,
  ReactSelect,
  TextareaInput,
  TextInput,
  useConfig,
  useField,
} from '@payloadcms/ui';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type MacroOption = {
  id: string | number;
  key: string;
  title?: string;
  value?: string;
};

type MacroFieldProps = {
  path: string;
  field: {
    type?: string;
    label?: unknown;
    required?: boolean;
    admin?: { description?: string; placeholder?: string };
  };
  readOnly?: boolean;
};

const TOKEN_PATTERN = /\{\{\s*macros-([a-z0-9][a-z0-9_-]*)\s*\}\}/gi;
const API_LIMIT = 200;

/** Deduplicate an in-flight list request; never cache an old macro list. */
let macroRequest: Promise<MacroOption[]> | null = null;

/** Read the macro list when the select opens so a new macro is available. */
function loadMacros(api: string): Promise<MacroOption[]> {
  if (macroRequest) return macroRequest;

  macroRequest = fetch(`${api}/macros?limit=${API_LIMIT}&depth=0&sort=title`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
    .then(async (response) => {
      if (!response.ok) return [];
      const body = (await response.json()) as { docs?: MacroOption[] };
      const docs = Array.isArray(body.docs) ? body.docs : [];
      return docs
        .filter((macro) => typeof macro.key === 'string' && macro.key.trim())
        .map((macro) => ({ ...macro, key: macro.key.trim().toLowerCase() }));
    })
    .catch(() => [])
    .finally(() => {
      macroRequest = null;
    });

  return macroRequest;
}

/** Replace every known token with its value, leaving unknown tokens visible. */
function resolveMacros(value: string, byKey: Map<string, MacroOption>): string {
  return value.replace(TOKEN_PATTERN, (token, key: string) => {
    const macro = byKey.get(key.toLowerCase());
    return macro ? (macro.value ?? '') : token;
  });
}

/** The tokens in the field that no macro answers to. */
function unknownKeys(value: string, byKey: Map<string, MacroOption>): string[] {
  const keys = new Set<string>();
  for (const match of value.matchAll(TOKEN_PATTERN)) {
    const key = match[1].toLowerCase();
    if (!byKey.has(key)) keys.add(key);
  }
  return [...keys];
}

export const MacroTextField: React.FC<MacroFieldProps> = ({ path, field, readOnly }) => {
  const { value, setValue, showError } = useField<string>({ path });
  const { config } = useConfig() as { config?: { routes?: { api?: string } } };
  const api = config?.routes?.api ?? '/api';

  const [macros, setMacros] = useState<MacroOption[]>([]);
  const [pendingCaret, setPendingCaret] = useState<number | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  // Remounting the select after an insert returns it to the placeholder, so it
  // keeps reading as an action instead of showing the macro just inserted.
  const [pickerKey, setPickerKey] = useState(0);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const text = typeof value === 'string' ? value : '';
  const label = field.label as string | undefined;
  const isTextarea = field.type === 'textarea';
  const disabled = Boolean(readOnly);
  const previewId = `macro-preview-${path.replace(/\./g, '-')}`;

  const refreshMacros = useCallback(() => {
    void loadMacros(api).then(setMacros);
  }, [api]);

  useEffect(() => {
    refreshMacros();
  }, [refreshMacros]);

  /** The actual input/textarea Payload rendered, including for textareas. */
  const fieldElement = useCallback(
    () =>
      wrapperRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        'input, textarea',
      ) ?? null,
    [],
  );

  const insert = useCallback(
    (macro: MacroOption) => {
      const input = fieldElement();
      const start = input?.selectionStart ?? text.length;
      const end = input?.selectionEnd ?? start;
      const token = `{{macros-${macro.key}}}`;
      setValue(`${text.slice(0, start)}${token}${text.slice(end)}`);
      // Apply the caret after React commits the new value. A frame callback
      // can run before that commit and restore the caret against the old text.
      setPendingCaret(start + token.length);
      setPickerKey((current) => current + 1);
    },
    [fieldElement, setValue, text],
  );

  useEffect(() => {
    if (pendingCaret === null) return;
    const target = fieldElement();
    if (!target) return;
    target.focus();
    target.setSelectionRange(pendingCaret, pendingCaret);
    setPendingCaret(null);
  }, [fieldElement, pendingCaret, text]);

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setValue(event.target.value);
    },
    [setValue],
  );

  const byKey = useMemo(() => new Map(macros.map((macro) => [macro.key, macro])), [macros]);

  const options = useMemo(
    () =>
      macros.map((macro) => ({
        label: macro.title || macro.key,
        token: `{{macros-${macro.key}}}`,
        value: String(macro.id),
      })),
    [macros],
  );

  const preview = useMemo(() => resolveMacros(text, byKey), [byKey, text]);
  const missing = useMemo(() => unknownKeys(text, byKey), [byKey, text]);

  const labelRow = (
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
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <Button
          aria-controls={previewId}
          aria-expanded={previewOpen}
          aria-label="Preview the field with macros resolved"
          buttonStyle="ghost"
          icon={<EyeIcon active={previewOpen} size={16} />}
          margin={false}
          onClick={() => setPreviewOpen((current) => !current)}
          tooltip={previewOpen ? 'Hide preview' : 'Preview'}
          type="button"
        />
        {!disabled && (
          <div style={{ flex: '0 0 190px', minWidth: 0 }}>
            <ReactSelect
              key={pickerKey}
              aria-label="Insert macro"
              formatOptionLabel={(option) => (
                <span>
                  <span style={{ display: 'block', fontSize: '13px' }}>
                    {String(option.label)}
                  </span>
                  <span
                    style={{
                      display: 'block',
                      fontSize: '11px',
                      color: 'var(--color-text-tertiary)',
                    }}
                  >
                    {String(option.token)}
                  </span>
                </span>
              )}
              isClearable={false}
              isSearchable
              menuPortalTarget={typeof document === 'undefined' ? undefined : document.body}
              menuPosition="fixed"
              onChange={(selected) => {
                if (!selected || Array.isArray(selected)) return;
                const macro = macros.find((entry) => String(entry.id) === String(selected.value));
                if (macro) insert(macro);
              }}
              onMenuOpen={refreshMacros}
              options={options}
              placeholder="Insert macro"
              styles={{
                control: (base) => ({ ...base, fontSize: '12px', minHeight: '32px' }),
                singleValue: (base) => ({ ...base, fontSize: '12px' }),
              }}
            />
          </div>
        )}
      </div>
    </div>
  );

  const inputProps = {
    path,
    Label: labelRow,
    required: field.required,
    readOnly: disabled,
    showError,
    value: text,
    onChange: handleChange,
    placeholder: field.admin?.placeholder,
  };

  return (
    // Payload gives every field its bottom spacing and positioning through the
    // `field-type` class; a bare wrapper lost the form's field spacing.
    <div ref={wrapperRef} className={isTextarea ? 'field-type textarea' : 'field-type text'}>
      {isTextarea ? (
        <TextareaInput
          {...inputProps}
          description={field.admin?.description}
          rows={4}
        />
      ) : (
        <TextInput {...inputProps} description={field.admin?.description} />
      )}

      {previewOpen && (
        <div
          id={previewId}
          role="region"
          aria-label="Field preview with macros resolved"
          style={{
            marginTop: '6px',
            padding: '8px 10px',
            maxHeight: '220px',
            overflowY: 'auto',
            border: '1px solid var(--color-border)',
            borderRadius: '4px',
            background: 'var(--color-bg-elevated)',
            color: 'var(--color-text)',
            fontSize: '13px',
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {preview.trim() ? (
            preview
          ) : (
            <span style={{ color: 'var(--color-text-tertiary)' }}>
              Nothing to preview yet.
            </span>
          )}
          {missing.length > 0 && (
            <div
              style={{
                marginTop: '6px',
                fontSize: '11px',
                color: 'var(--color-text-danger)',
              }}
            >
              {`Unknown macros: ${missing.map((key) => `{{macros-${key}}}`).join(', ')}`}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
