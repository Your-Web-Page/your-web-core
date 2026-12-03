import assert from 'node:assert/strict';
import test from 'node:test';
import {
  contactValues,
  csvCell,
  csvRow,
  exportFilename,
  submissionRow,
  submissionValues,
} from '../src/lib/http/routes/forms.js';
import { handledAtForStatus } from '../src/payload/plugins/formBuilder.js';

test('CSV cells escape quotes, commas, newlines and formulas', () => {
  assert.equal(csvCell('plain'), '"plain"');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hello"'), '"say ""hello"""');
  assert.equal(csvCell('line one\nline two'), '"line one\nline two"');
  assert.equal(csvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  assert.equal(csvCell('+1 902 555 0110'), `"'+1 902 555 0110"`);
  assert.equal(csvRow(['one', 'two']), '"one","two"');
});

test('submission values keep fields but never expose upload paths', () => {
  const values = submissionValues(
    [
      { field: 'name', value: 'Jane Doe' },
      { field: 'email', value: 'jane@example.com' },
      { field: 'resume', value: { url: 'https://media.example/private/resume.pdf' } },
      { field: 'note', value: { nested: 'https://media.example/private/photo.jpg' } },
      { field: 'count', value: 2 },
    ],
    new Set(['resume']),
  );

  assert.equal(values.name, 'Jane Doe');
  assert.equal(values.email, 'jane@example.com');
  assert.equal(values.resume, '[uploaded file]');
  assert.equal(values.note, '[structured value]');
  assert.equal(values.count, 2);
  assert.equal(JSON.stringify(values).includes('media.example'), false);
});

test('contact values use full names and split first/last names', () => {
  assert.deepEqual(
    contactValues({ name: 'Jane Doe', email: 'jane@example.com', phone: '555-0100' }),
    { name: 'Jane Doe', email: 'jane@example.com', phone: '555-0100' },
  );
  assert.equal(
    contactValues({ firstName: 'Jane', lastName: 'Doe', emailAddress: 'jane@example.com' }).name,
    'Jane Doe',
  );
  assert.equal(contactValues({ phoneNumber: '+1 902 555 0100' }).phone, '+1 902 555 0100');
});

test('an export row keeps stable columns and redacts uploaded files', () => {
  const form = {
    id: 4,
    title: 'Contact',
    fields: [
      { name: 'name' },
      { name: 'email', blockType: 'email' },
      { name: 'resume', blockType: 'upload' },
    ],
  };
  const row = submissionRow(
    {
      id: 9,
      createdAt: '2026-12-03T12:00:00.000Z',
      form: 4,
      status: 'read',
      adminNotes: 'Call back',
      submissionData: [
        { field: 'name', value: 'Jane Doe' },
        { field: 'email', value: 'jane@example.com' },
        { field: 'resume', value: { url: 'https://media.example/private/resume.pdf' } },
      ],
    },
    form,
    { uploadFields: new Set(['resume']) },
  );

  assert.equal(row[0], 9);
  assert.equal(row[2], 'Contact');
  assert.equal(row[3], 'read');
  assert.equal(row[4], 'Jane Doe');
  assert.equal(row[8], 'Call back');
  assert.equal(String(row[7]).includes('media.example'), false);
  assert.equal(JSON.parse(String(row[7])).resume, '[uploaded file]');
});

test('handledAt follows the inbox status transitions', () => {
  const now = new Date('2026-12-03T12:00:00.000Z');
  assert.equal(handledAtForStatus({ status: 'new', now }), null);
  assert.equal(handledAtForStatus({ status: 'read', now }), null);
  assert.equal(handledAtForStatus({ status: 'replied', now }), now);
  assert.equal(
    handledAtForStatus({
      status: 'replied',
      previousStatus: 'replied',
      previousHandledAt: now,
      now,
    }),
    undefined,
  );
  assert.equal(
    handledAtForStatus({ status: 'archived', previousStatus: 'replied', now }),
    now,
  );
  assert.equal(handledAtForStatus({ status: 'new', previousStatus: 'replied', now }), null);
});

test('export filename is dated and safe', () => {
  assert.equal(exportFilename(new Date('2026-12-03T23:00:00.000Z')), 'form-submissions-2026-12-03.csv');
});