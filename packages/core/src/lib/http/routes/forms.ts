/**
 * Authenticated form-submission export.
 *
 * This is deliberately a download, not a public API: it requires the same
 * Payload admin session as the collection and refuses browser cross-site
 * requests. Upload values are reduced to a placeholder so file paths and
 * storage URLs never leave the admin panel in a spreadsheet.
 */
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getPayloadClient } from '../../cms/client.js';
import { getRequestOrigin } from '../request-origin.js';

interface SubmissionEntry {
  field?: string;
  value?: unknown;
}

interface FormField {
  name?: string;
  blockType?: string;
  label?: string;
}

interface FormDocument {
  id?: string | number;
  title?: string;
  fields?: FormField[] | null;
}

interface SubmissionDocument {
  id: string | number;
  createdAt?: string;
  form?: string | number | FormDocument;
  status?: string;
  adminNotes?: string;
  submissionData?: SubmissionEntry[] | null;
}

const noStoreHeaders = {
  'Cache-Control': 'no-store',
  Vary: 'Cookie',
};

/** Normalize a field name for contact matching. */
function fieldKey(value: unknown): string {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Render one CSV cell, with Excel formula injection disabled. */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** Render one CSV row. */
export function csvRow(values: unknown[]): string {
  return values.map(csvCell).join(',');
}

/** Convert a submission value to a spreadsheet-safe scalar/array. */
function safeSubmissionValue(value: unknown): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) return value.map(safeSubmissionValue);
  // Uploads and relationship objects can carry URLs, filenames or paths. Do
  // not leak their structure into an export.
  if (value && typeof value === 'object') return '[structured value]';
  return '';
}

/** Build one stable submission object, omitting upload file details. */
export function submissionValues(
  entries: SubmissionEntry[] | null | undefined,
  uploadFields: ReadonlySet<string> = new Set(),
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const entry of entries ?? []) {
    const name = String(entry?.field ?? '').trim();
    if (!name) continue;
    values[name] = uploadFields.has(name) ? '[uploaded file]' : safeSubmissionValue(entry.value);
  }
  return values;
}

/** Find a contact field by exact key first, then by a narrow substring match. */
function contactValue(
  values: Record<string, unknown>,
  exact: string[],
  includes: string,
): string {
  for (const key of exact) {
    const value = values[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  for (const [key, value] of Object.entries(values)) {
    if (key.includes(includes) && typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

/** The human-facing contact values in one submission. */
export function contactValues(values: Record<string, unknown>): {
  name: string;
  email: string;
  phone: string;
} {
  const normalized = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [fieldKey(key), value]),
  );
  const firstName = contactValue(normalized, ['firstname', 'givenname'], 'firstname');
  const lastName = contactValue(normalized, ['lastname', 'surname', 'familyname'], 'lastname');
  const combined = [firstName, lastName].filter(Boolean).join(' ').trim();
  // `contactValue`'s loose `name` match also sees firstname/lastname, so give
  // the explicit full-name keys and the combined pair priority.
  const exactName = ['name', 'fullname', 'yourname', 'contactname']
    .map((key) => normalized[key])
    .find((value) => typeof value === 'string' && value.trim());
  return {
    name: typeof exactName === 'string' ? exactName.trim() : combined,
    email: contactValue(normalized, ['email', 'emailaddress'], 'email'),
    phone: contactValue(normalized, ['phone', 'phonenumber', 'telephone', 'tel'], 'phone'),
  };
}

/** Build the spreadsheet row for one submission. */
export function submissionRow(
  submission: SubmissionDocument,
  form?: FormDocument | null,
  options: { uploadFields?: ReadonlySet<string> } = {},
): unknown[] {
  const uploadFields = options.uploadFields ?? new Set<string>();
  const values = submissionValues(submission.submissionData, uploadFields);
  const contact = contactValues(values);
  return [
    submission.id,
    submission.createdAt ?? '',
    form?.title ?? String(submission.form && typeof submission.form === 'object' ? submission.form.id ?? '' : submission.form ?? ''),
    submission.status ?? 'new',
    contact.name,
    contact.email,
    contact.phone,
    JSON.stringify(values),
    submission.adminNotes ?? '',
  ];
}

/** The export's stable column order. */
export const FORM_EXPORT_COLUMNS = [
  'id',
  'createdAt',
  'form',
  'status',
  'name',
  'email',
  'phone',
  'submission',
  'adminNotes',
] as const;

/** A filename safe for Content-Disposition. */
export function exportFilename(now = new Date()): string {
  return `form-submissions-${now.toISOString().slice(0, 10)}.csv`;
}

/** Same-origin check for a download initiated by the admin. */
function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (origin && origin !== getRequestOrigin(request)) return false;
  const fetchSite = request.headers.get('sec-fetch-site');
  return !fetchSite || fetchSite === 'same-origin' || fetchSite === 'none';
}

/** GET `/forms/export` — download up to 5000 submissions as CSV. */
export async function exportSubmissions(request: NextRequest): Promise<Response> {
  const payload = await getPayloadClient();
  let user: unknown;
  try {
    ({ user } = await payload.auth({ headers: request.headers }));
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStoreHeaders });
  }
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStoreHeaders });
  }
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: noStoreHeaders });
  }

  const [submissions, forms] = await Promise.all([
    payload.find({
      collection: 'form-submissions',
      depth: 0,
      limit: 5000,
      sort: 'createdAt',
      overrideAccess: true,
    }),
    payload.find({
      collection: 'forms',
      depth: 0,
      limit: 5000,
      overrideAccess: true,
    }),
  ]);

  const formsById = new Map(
    (forms.docs as FormDocument[]).map((form) => [String(form.id), form]),
  );
  const lines = [csvRow([...FORM_EXPORT_COLUMNS])];
  for (const submission of submissions.docs as SubmissionDocument[]) {
    const formRef = submission.form;
    const form =
      formRef && typeof formRef === 'object'
        ? formRef
        : formsById.get(String(formRef ?? '')) ?? null;
    const uploadFields = new Set(
      (form?.fields ?? [])
        .filter((field) => field?.name && field.blockType === 'upload')
        .map((field) => String(field.name)),
    );
    lines.push(csvRow(submissionRow(submission, form, { uploadFields })));
  }

  return new Response(lines.join('\r\n'), {
    headers: {
      ...noStoreHeaders,
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${exportFilename()}"`,
      'X-Content-Type-Options': 'nosniff',
      ...(submissions.totalDocs > submissions.docs.length
        ? { 'X-Export-Truncated': 'true' }
        : {}),
    },
  });
}