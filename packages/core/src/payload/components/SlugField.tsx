'use client';

/**
 * Slug field with an explicit mode instead of an implied one.
 *
 *   Auto    — the slug is generated from the source field (the title by default)
 *             and follows it while it changes. The input is read-only.
 *   Locked  — the slug keeps its current value and cannot be edited.
 *   Manual  — the slug is edited by hand and never follows the source field.
 *
 * Auto and Locked are both read-only; the difference is only whether the slug
 * tracks the title. Unlocking always drops to Manual, so typing is never
 * fighting an automatic write.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  FieldLabel,
  LockIcon,
  LockOpenIcon,
  RefreshIcon,
  TextInput,
  useField,
  useFormFields,
} from '@payloadcms/ui';

/** toSlug. */
function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** SlugFieldProps type. */
type SlugFieldProps = {
  path: string;
  fieldType?: string;
  label?: string;
  watchField?: string;
  readOnly?: boolean;
  required?: boolean;
  allowNested?: boolean;
};

type SlugMode = 'auto' | 'locked' | 'manual';

/** SlugField. */
export const SlugField: React.FC<SlugFieldProps> = ({
  path,
  label = 'Slug',
  watchField = 'title',
  readOnly = false,
  required,
  allowNested = false,
}) => {
  const { value, setValue, showError } = useField<string>({ path });
  // An existing slug is kept as it is; a new document starts from the title.
  const [mode, setMode] = useState<SlugMode>(() => (value ? 'locked' : 'auto'));

  const sourceField = useFormFields(([fields]) => fields[watchField]);
  const sourceValue = (sourceField?.value as string) || '';

  const generatedSlug = useMemo(() => {
    if (!sourceValue.trim()) return '';
    return allowNested
      ? sourceValue.trim().replace(/^\/+|\/+$/g, '').split('/').map(toSlug).join('/')
      : toSlug(sourceValue);
  }, [allowNested, sourceValue]);

  // Auto is the only mode that writes: it keeps the slug equal to the title.
  useEffect(() => {
    if (mode !== 'auto' || !generatedSlug) return;
    if (generatedSlug !== value) setValue(generatedSlug);
  }, [generatedSlug, mode, setValue, value]);

  const startAuto = useCallback(() => {
    setMode('auto');
    if (generatedSlug) setValue(generatedSlug);
  }, [generatedSlug, setValue]);

  const lock = useCallback(() => setMode('locked'), []);
  const unlock = useCallback(() => setMode('manual'), []);

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setValue(event.target.value);
      // Typing implies a manual slug, so it must never be overwritten.
      setMode('manual');
    },
    [setValue],
  );

  // Auto is read-only once it has something to write; before a title exists the
  // editor can still type a slug, which switches the field to Manual.
  const editingDisabled = readOnly || mode === 'locked' || (mode === 'auto' && Boolean(generatedSlug));

  const hint = (() => {
    if (mode === 'auto') {
      return sourceValue
        ? `Following the ${watchField}. The slug updates while you edit it.`
        : `Add a ${watchField} to generate the slug.`;
    }
    if (mode === 'locked') {
      return 'Locked. The slug cannot be edited or changed by the title.';
    }
    return `Manual. The slug will not follow the ${watchField}.`;
  })();

  return (
    <div className="field-type text">
      <FieldLabel htmlFor={`field-${path}`} label={label} required={required} />

      <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <TextInput
            path={path}
            onChange={handleChange}
            value={value ?? ''}
            showError={showError}
            readOnly={editingDisabled}
          />
        </div>

        {!readOnly && (
          <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
            <Button
              aria-pressed={mode === 'auto'}
              buttonStyle={mode === 'auto' ? 'primary' : 'secondary'}
              disabled={!generatedSlug}
              icon={<RefreshIcon size={16} />}
              onClick={startAuto}
              size="medium"
              tooltip={
                generatedSlug
                  ? `Use the ${watchField} and keep the slug in sync`
                  : `Add a ${watchField} first`
              }
              type="button"
            >
              Auto
            </Button>

            <Button
              aria-pressed={mode !== 'manual'}
              buttonStyle="secondary"
              icon={
                mode === 'manual' ? <LockIcon size={16} /> : <LockOpenIcon size={16} />
              }
              onClick={mode === 'manual' ? lock : unlock}
              size="medium"
              tooltip={
                mode === 'manual'
                  ? 'Freeze this slug so it cannot be edited'
                  : 'Unlock this slug to edit it by hand'
              }
              type="button"
            >
              {mode === 'manual' ? 'Lock' : 'Unlock'}
            </Button>
          </div>
        )}
      </div>

      <p
        style={{
          marginTop: '4px',
          fontSize: '12px',
          color: 'var(--color-text-tertiary)',
        }}
      >
        {hint}
        {mode === 'auto' && generatedSlug ? (
          <>
            {' '}
            Current: <code>{generatedSlug}</code>
          </>
        ) : null}
      </p>

      {allowNested && (
        <p
          style={{
            marginTop: '2px',
            fontSize: '12px',
            color: 'var(--color-text-tertiary)',
          }}
        >
          For nested pages, enter a path such as <code>test/more</code>.
        </p>
      )}
    </div>
  );
};
