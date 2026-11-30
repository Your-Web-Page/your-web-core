/**
 * Validation rules for Payload Form Builder forms.
 *
 * The same rules run in two places, so a form built in the CMS is validated
 * identically whether it is submitted from the page or posted straight to
 * `/api/form-submissions`:
 *
 * - `src/components/forms/PayloadForm.tsx` validates before submitting and
 *   renders the messages next to each field.
 * - `src/payload/plugins/formBuilder.ts` validates again in a
 *   `beforeValidate` hook and rejects the submission with a 400.
 *
 * Keep this module free of React, Payload and browser imports so both sides
 * can share it.
 */

/** The parts of a Form Builder block that validation depends on. */
export type FormFieldConfig = {
  blockType?: string | null;
  label?: string | null;
  maxFiles?: number | null;
  multiple?: boolean | null;
  name?: string | null;
  options?: Array<{ label?: string | null; value?: unknown }> | null;
  required?: boolean | null;
};

/** Submitted values keyed by field name: strings, booleans or file lists. */
export type FormValues = Record<string, unknown>;

/** Pragmatic email shape check: one @, no spaces, a dotted domain. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** `YYYY-MM-DD`, as produced by the date picker and accepted by Payload. */
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** 24-hour `HH:mm`, as produced by the time picker. */
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Upload limit used when a multi-file field has no explicit maximum. */
const DEFAULT_MAX_FILES = 3;

/** Reads a submitted value as trimmed text, ignoring non-text values. */
function textValue(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

/** True when `YYYY-MM-DD` is a real calendar day (not 2026-13-45). */
function isCalendarDate(text: string): boolean {
  if (!DATE_PATTERN.test(text)) return false;
  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
  );
}

/** Counts submitted files for an upload field. */
export function fileCount(value: unknown): number {
  if (Array.isArray(value)) return value.length;
  if (typeof value === 'number') return value;
  return 0;
}

/** Display label for a field, falling back to its name. */
export function formFieldLabel(field: FormFieldConfig): string {
  const label = typeof field.label === 'string' ? field.label.trim() : '';
  return label || field.name || 'This field';
}

/** Number of files a field accepts: 1 unless it is a limited multi-file field. */
export function uploadFileLimit(field: FormFieldConfig): number {
  if (!field.multiple) return 1;
  const configured = Number(field.maxFiles);
  return Number.isFinite(configured) && configured >= 1 ? configured : DEFAULT_MAX_FILES;
}

/**
 * Validates submitted values against the form's field definitions.
 *
 * @param fields - Form Builder blocks in display order.
 * @param values - Submitted values keyed by field name.
 * @returns One message per invalid field, keyed by field name. Empty when valid.
 */
export function validateFormValues(
  fields: FormFieldConfig[],
  values: FormValues,
): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const field of fields) {
    if (!field?.name || field.blockType === 'message') continue;

    const label = formFieldLabel(field);
    const required = Boolean(field.required);
    const value = values[field.name];
    let message = '';

    if (field.blockType === 'upload') {
      const count = fileCount(value);
      const limit = uploadFileLimit(field);
      if (required && count === 0) {
        message = `${label} is required.`;
      } else if (count > limit) {
        message = `${label} allows up to ${limit} ${limit === 1 ? 'file' : 'files'}.`;
      }
    } else if (field.blockType === 'checkbox') {
      if (required && value !== true) message = `${label} is required.`;
    } else {
      const text = textValue(value);

      if (!text) {
        if (required) message = `${label} is required.`;
      } else {
        switch (field.blockType) {
          case 'email':
            if (!EMAIL_PATTERN.test(text)) message = 'Enter a valid email address.';
            break;
          case 'number':
            if (!Number.isFinite(Number(text))) message = 'Enter a number.';
            break;
          case 'date':
            if (!isCalendarDate(text)) message = 'Enter a valid date.';
            break;
          case 'time':
            if (!TIME_PATTERN.test(text)) message = 'Enter a valid time.';
            break;
          case 'select': {
            const allowed = (field.options ?? []).map((option) => String(option?.value ?? ''));
            if (allowed.length > 0 && !allowed.includes(text)) {
              message = 'Choose one of the available options.';
            }
            break;
          }
          default:
            break;
        }
      }
    }

    if (message) errors[field.name] = message;
  }

  return errors;
}

/** Joins field errors into one sentence for an API error response. */
export function formatValidationMessage(errors: Record<string, string>): string {
  const messages = Object.values(errors);
  if (messages.length === 0) return '';
  return messages.length === 1 ? messages[0] : `Please fix the following: ${messages.join(' ')}`;
}
