/** Shared spreadsheet-safe CSV primitives for authenticated downloads. */

/**
 * Render one CSV cell.
 *
 * Values beginning with a formula marker are prefixed with an apostrophe so a
 * spreadsheet treats them as text. Quoting alone does not prevent formula
 * execution. Leading whitespace is included in the check because some
 * spreadsheets trim it before evaluating a cell.
 */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** Render one CSV row. */
export function csvRow(values: unknown[]): string {
  return values.map(csvCell).join(',');
}
