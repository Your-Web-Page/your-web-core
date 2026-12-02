'use client';

/**
 * Macro-aware text and textarea field.
 *
 * The stored value always stays the token (`{{macros-key}}`) or the Lexical
 * inline block, so the editor can see and change the source. Typing `/` opens a
 * macro picker; the token chips below the input show the resolved preview on
 * hover so nobody has to leave the field to check it.
 */
import {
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

/** Read the macro list at open time so a new macro is available immediately. */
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

/** Whether the caret sits inside a URL where `/` is a normal character. */
function insideUrl(beforeCaret: string): boolean {
  return /(?:https?:\/\/|mailto:|tel:)\S*$/i.test(beforeCaret);
}

/** Whether the slash is being typed right after an escape character. */
function afterEscape(beforeCaret: string): boolean {
  return beforeCaret.endsWith('\\');
}

/** The tokens currently stored in the field. */
function tokenKeys(value: string): string[] {
  const keys = new Set<string>();
  for (const match of value.matchAll(TOKEN_PATTERN)) {
    keys.add(match[1].toLowerCase());
  }
  return [...keys];
}

export const MacroTextField: React.FC<MacroFieldProps> = ({ path, field, readOnly }) => {
  const { value, setValue, showError } = useField<string>({ path });
  const { config } = useConfig() as { config?: { routes?: { api?: string } } };
  const api = config?.routes?.api ?? '/api';

  const [macros, setMacros] = useState<MacroOption[]>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [pendingCaret, setPendingCaret] = useState<number | null>(null);
  const selectionRef = useRef<{ start: number; end: number } | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const text = typeof value === 'string' ? value : '';
  const label = field.label as string | undefined;
  const isTextarea = field.type === 'textarea';
  const disabled = Boolean(readOnly);

  useEffect(() => {
    void loadMacros(api).then(setMacros);
  }, [api]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const filtered = useMemo(() => {
    const needle = query.toLowerCase();
    if (!needle) return macros;
    return macros.filter((macro) =>
      [macro.key, macro.title, macro.value]
        .filter((part): part is string => typeof part === 'string')
        .some((part) => part.toLowerCase().includes(needle)),
    );
  }, [macros, query]);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    selectionRef.current = null;
  }, []);

  /** The actual input/textarea Payload rendered, including for textareas. */
  const fieldElement = useCallback(
    () =>
      wrapperRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        'input, textarea',
      ) ?? null,
    [],
  );

  const openPicker = useCallback(async () => {
    // Always read at open time: a macro created after this form mounted must
    // appear without reloading the admin. An empty result still opens the
    // picker so the editor gets an explanation instead of a dead slash key.
    const list = await loadMacros(api);
    setMacros(list);
    setQuery('');
    setOpen(true);
  }, [api]);

  /**
   * Write a literal slash and drop the backslash that escaped the picker, so
   * `\/` stores `/` instead of leaving a stray backslash in the copy.
   */
  const insertLiteralSlash = useCallback(
    (input: HTMLInputElement | HTMLTextAreaElement | null) => {
      const start = input?.selectionStart ?? text.length;
      const end = input?.selectionEnd ?? start;
      const from = text.slice(0, start).endsWith('\\') ? start - 1 : start;
      setValue(`${text.slice(0, from)}/${text.slice(end)}`);
      // Applied after React commits the new value, like the macro insert.
      setPendingCaret(from + 1);
    },
    [setValue, text],
  );

  const insert = useCallback(
    (macro: MacroOption) => {
      const input = fieldElement();
      const selection = selectionRef.current;
      const start = selection?.start ?? input?.selectionStart ?? text.length;
      const end = selection?.end ?? input?.selectionEnd ?? text.length;
      const token = `{{macros-${macro.key}}}`;
      const next = `${text.slice(0, start)}${token}${text.slice(end)}`;
      setValue(next);
      close();
      // Apply the caret after React commits the new textarea value. A frame
      // callback can run before that commit and restore the caret against the
      // old value, so wait for the controlled value instead.
      setPendingCaret(start + token.length);
    },
    [close, fieldElement, setValue, text],
  );

  useEffect(() => {
    if (pendingCaret === null) return;
    const target = fieldElement();
    if (!target) return;
    target.focus();
    target.setSelectionRange(pendingCaret, pendingCaret);
    setPendingCaret(null);
  }, [fieldElement, pendingCaret, text]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (disabled) return;

      if (open) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setActive((current) => Math.min(current + 1, Math.max(filtered.length - 1, 0)));
          return;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setActive((current) => Math.max(current - 1, 0));
          return;
        }
        if (event.key === 'Enter') {
          event.preventDefault();
          if (filtered[active]) insert(filtered[active]);
          return;
        }
        if (event.key === 'Escape' || event.key === 'Tab') {
          event.preventDefault();
          close();
          return;
        }
        if (event.key === 'Backspace') {
          event.preventDefault();
          if (query) setQuery((current) => current.slice(0, -1));
          else close();
          return;
        }
        if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
          event.preventDefault();
          setQuery((current) => `${current}${event.key}`);
          return;
        }
        return;
      }

      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;

      const input = fieldElement();
      const caret = input?.selectionStart ?? text.length;
      const before = text.slice(0, caret);

      // `\/` types a literal slash: the picker stays closed and the escape
      // backslash is consumed rather than stored.
      if (afterEscape(before)) {
        event.preventDefault();
        insertLiteralSlash(input);
        return;
      }

      // A slash inside a URL is ordinary text and needs no escape.
      if (insideUrl(before)) return;

      selectionRef.current = {
        start: input?.selectionStart ?? caret,
        end: input?.selectionEnd ?? caret,
      };
      event.preventDefault();
      void openPicker();
    },
    [
      active,
      close,
      disabled,
      fieldElement,
      filtered,
      insert,
      insertLiteralSlash,
      open,
      openPicker,
      query,
      text,
    ],
  );

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setValue(event.target.value);
      if (open) close();
    },
    [close, open, setValue],
  );

  const tokens = tokenKeys(text);
  const byKey = useMemo(() => new Map(macros.map((macro) => [macro.key, macro])), [macros]);

  const inputProps = {
    path,
    label,
    required: field.required,
    readOnly: disabled,
    showError,
    value: text,
    onChange: handleChange,
    placeholder: field.admin?.placeholder,
  };

  return (
    <div
      ref={wrapperRef}
      style={{ position: 'relative' }}
      // Capture at the wrapper: Payload's TextareaInput does not forward its
      // ref or onKeyDown to the native textarea, so listening there misses the
      // slash picker entirely.
      onKeyDownCapture={handleKeyDown}
    >
      {isTextarea ? (
        <TextareaInput
          {...inputProps}
          description={field.admin?.description}
          rows={4}
        />
      ) : (
        <TextInput {...inputProps} description={field.admin?.description} />
      )}

      {!disabled && (
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => void openPicker()}
          style={{
            marginTop: '6px',
            padding: '3px 8px',
            border: '1px solid var(--color-border-control)',
            borderRadius: '4px',
            background: 'var(--color-bg-secondary)',
            color: 'var(--color-text)',
            cursor: 'pointer',
            fontSize: '12px',
          }}
        >
          Insert macro
        </button>
      )}


      {tokens.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '4px',
            marginTop: '6px',
          }}
        >
          {tokens.map((key) => {
            const macro = byKey.get(key);
            const preview = macro
              ? `${macro.title ?? key}: ${macro.value ?? ''}`.trim()
              : `Macro not found: macros-${key}`;
            return (
              <span
                key={key}
                title={preview}
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: '4px',
                  padding: '2px 6px',
                  fontSize: '11px',
                  color: macro ? 'var(--color-text-secondary)' : 'var(--color-text-danger)',
                  background: 'var(--color-bg-secondary)',
                  cursor: 'help',
                }}
              >
                {`{{macros-${key}}}`}
              </span>
            );
          })}
        </div>
      )}

      {open && (
        <div
          role="listbox"
          aria-label="Macros"
          style={{
            position: 'absolute',
            zIndex: 20,
            top: '100%',
            left: 0,
            right: 0,
            marginTop: '4px',
            maxHeight: '240px',
            overflowY: 'auto',
            background: 'var(--color-bg-elevated)',
            border: '1px solid var(--color-border)',
            borderRadius: '4px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)',
          }}
        >
          {filtered.length === 0 ? (
            <div style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
              {query ? `No macros match “${query}”.` : 'No macros yet.'}
            </div>
          ) : (
            filtered.map((macro, index) => (
              <button
                key={String(macro.id)}
                type="button"
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => {
                  event.preventDefault();
                  insert(macro);
                }}
                onMouseEnter={() => setActive(index)}
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  padding: '8px 12px',
                  border: 0,
                  cursor: 'pointer',
                  color: 'var(--color-text)',
                  background:
                    index === active ? 'var(--color-bg-secondary)' : 'transparent',
                }}
              >
                <span style={{ display: 'block', fontSize: '13px', fontWeight: 600 }}>
                  {macro.title || macro.key}
                </span>
                <span
                  style={{
                    display: 'block',
                    fontSize: '11px',
                    color: 'var(--color-text-tertiary)',
                  }}
                >
                  {`{{macros-${macro.key}}}`}
                  {macro.value ? ` — ${macro.value}` : ''}
                </span>
              </button>
            ))
          )}
          <div
            style={{
              padding: '6px 12px',
              borderTop: '1px solid var(--color-border)',
              fontSize: '11px',
              color: 'var(--color-text-tertiary)',
            }}
          >
            {'Esc to close · type \\/ for a literal slash'}
          </div>
        </div>
      )}
    </div>
  );
};
