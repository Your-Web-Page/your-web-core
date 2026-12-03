/** Module for form builder (payload/plugins/formBuilder.ts). */
import { formBuilderPlugin } from '@payloadcms/plugin-form-builder';
import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeValidateHook,
  type Field,
} from 'payload';
import { formEmailService } from '../../lib/email/FormEmailService.js';
import { coreAdminComponents } from '../components/paths.js';
import { getSiteRuntime } from '../site-runtime.js';
import {
  formatValidationMessage,
  validateFormValues,
  type FormFieldConfig,
  type FormValues,
} from '../../lib/forms/validation.js';

/** MutableBlock type. */
type MutableBlock = {
  fields?: MutableField[];
  slug?: string;
  [key: string]: unknown;
};

/** MutableField type. */
type MutableField = {
  admin?: Record<string, unknown>;
  blocks?: MutableBlock[];
  fields?: MutableField[];
  name?: string;
  [key: string]: unknown;
};

const emailsDescription =
  "Send custom emails when the form submits. Use comma separated lists to send the same email to multiple recipients. To reference a value from this form, wrap that field's name with double curly brackets, i.e. {{firstName}}. Handlebars expressions are supported.";

/** Statuses that mean an editor has handled the enquiry. */
const HANDLED_STATUSES = new Set(['replied', 'archived']);

/**
 * Stamp when an editor moves an enquiry into a handled state and clear the
 * stamp when it moves back into the inbox. Kept as a small exported helper so
 * the behaviour is testable without booting Payload.
 */
export function handledAtForStatus(args: {
  status: unknown;
  previousStatus?: unknown;
  previousHandledAt?: unknown;
  now?: Date;
}): Date | null | undefined {
  const status = typeof args.status === 'string' ? args.status : '';
  const previous = typeof args.previousStatus === 'string' ? args.previousStatus : '';
  if (!status) return undefined;
  if (!HANDLED_STATUSES.has(status)) return null;
  if (
    HANDLED_STATUSES.has(previous) &&
    previous === status &&
    args.previousHandledAt
  ) {
    return undefined;
  }
  return args.now ?? new Date();
}

/** Stamp/clear the handled timestamp before writing a form submission. */
export const stampFormSubmissionHandledAt = (({ data, originalDoc }) => {
  const status = data?.status ?? originalDoc?.status ?? 'new';
  // Submissions created before the inbox existed have no status. Give them a
  // valid default when an editor first opens and saves one.
  if (!data.status) data.status = status;
  const handledAt = handledAtForStatus({
    status,
    previousStatus: originalDoc?.status,
    previousHandledAt: originalDoc?.handledAt,
  });
  if (handledAt !== undefined) {
    data.handledAt = handledAt;
  }
  return data;
}) satisfies CollectionBeforeChangeHook;

/**
 * The form builder ships a date block but no time block. Add the matching
 * block so a form can collect an optional appointment time.
 */
const TIME_BLOCK: MutableBlock = {
  slug: 'time',
  labels: { singular: 'Time', plural: 'Times' },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', label: 'Name', required: true, admin: { width: '50%' } },
        { name: 'label', type: 'text', label: 'Label', localized: true, admin: { width: '50%' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'width', type: 'number', label: 'Field Width', admin: { width: '50%' } },
        { name: 'required', type: 'checkbox', label: 'Required', admin: { width: '50%' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'placeholder', type: 'text', label: 'Placeholder', admin: { width: '50%' } },
        { name: 'defaultValue', type: 'text', label: 'Default Value', admin: { width: '50%' } },
      ],
    },
  ],
};

/** extendUploadField. */
function extendUploadField(field: MutableField): MutableField {
  if (field.name !== 'fields' || !Array.isArray(field.blocks)) return field;

  return {
    ...field,
    blocks: field.blocks.map((block) => {
      if (block.slug !== 'upload') return block;
      if (block.fields?.some((child) => child.name === 'maxFiles')) return block;

      return {
        ...block,
        fields: [
          ...(block.fields ?? []),
          {
            name: 'dropzoneTitle',
            type: 'text',
            label: 'Upload box title',
            admin: {
              width: '50%',
            },
          },
          {
            name: 'maxFiles',
            type: 'number',
            label: 'Maximum files',
            min: 1,
            admin: {
              condition: (_: unknown, siblingData: { multiple?: boolean }) =>
                Boolean(siblingData?.multiple),
              width: '50%',
            },
          },
        ],
      };
    }),
  };
}

/** extendEmailsField. */
function extendEmailsField(field: MutableField): MutableField {
  if (field.name !== 'emails') return field;

  return {
    ...field,
    admin: { ...(field.admin ?? {}), description: emailsDescription },
    fields: (field.fields ?? []).flatMap((child) => {
      if (child.name !== 'message') return [child];

      return [
        {
  name: 'includeAttachments',
  type: 'checkbox',
  label: 'Attach uploaded files',
  defaultValue: false,
  admin: {
    description:
      'Include files uploaded with the submission as attachments on this email.',
  },
},
{
          name: 'messageType',
          type: 'select',
          required: true,
          options: [
            { label: 'Rich Text', value: 'rich_text' },
            { label: 'Custom HTML', value: 'html' },
          ],
        },
        {
          ...child,
          admin: {
            ...(child.admin ?? {}),
            condition: (_: unknown, siblingData: { messageType?: string }) =>
              siblingData?.messageType !== 'html',
          },
        },
        {
          type: 'collapsible',
          label: 'HTML Message',
          admin: {
            condition: (_: unknown, siblingData: { messageType?: string }) =>
              siblingData?.messageType === 'html',
            initCollapsed: true,
          },
          fields: [
            {
              name: 'htmlMessage',
              type: 'code',
              label: 'HTML',
              admin: {
                language: 'html',
              },
            },
            {
              name: 'htmlMessagePreview',
              type: 'ui',
              admin: {
                components: {
                  Field: coreAdminComponents.htmlRenderer,
                },
              },
            },
          ],
        },
      ];
    }),
  };
}

/** extendTimeField. */
function extendTimeField(field: MutableField): MutableField {
  if (field.name !== 'fields' || !Array.isArray(field.blocks)) return field;
  if (field.blocks.some((block) => block.slug === 'time')) return field;

  return { ...field, blocks: [...field.blocks, TIME_BLOCK] };
}

/**
 * Validates a submission against the form's current field definitions.
 *
 * The form builder only ships an upload-count check, so required text, email,
 * select, date and time values were previously enforced in the browser alone
 * and a direct POST could store an empty enquiry. This runs the same shared
 * rules as the form component, so both paths reject the same submissions.
 */
const validateSubmissionValues: CollectionBeforeValidateHook = async ({ data, operation, req }) => {
  if (operation !== 'create') return data;

  const formRef = data?.form;
  const formId = typeof formRef === 'string' ? formRef : formRef?.id;
  if (!formId) return data;

  let form: { fields?: FormFieldConfig[] | null };
  try {
    form = (await req.payload.findByID({
      collection: 'forms',
      id: formId,
      depth: 0,
      overrideAccess: true,
      req,
    })) as { fields?: FormFieldConfig[] | null };
  } catch {
    return data;
  }

  const fields = (form.fields ?? []).filter(
    (field) => field?.name && field.blockType !== 'message',
  );
  const submitted = new Map<string, unknown>();
  for (const entry of (data?.submissionData ?? []) as Array<{ field?: unknown; value?: unknown }>) {
    if (typeof entry?.field === 'string') submitted.set(entry.field, entry.value);
  }

  const files = (req.files ?? {}) as Record<string, unknown>;
  const values: FormValues = {};
  for (const field of fields) {
    if (!field.name) continue;
    if (field.blockType === 'upload') {
      const uploaded = files[field.name];
      values[field.name] = Array.isArray(uploaded) ? uploaded : uploaded ? [uploaded] : [];
    } else {
      values[field.name] = submitted.get(field.name);
    }
  }

  const errors = validateFormValues(fields, values);
  if (Object.keys(errors).length > 0) {
    throw new APIError(formatValidationMessage(errors), 400);
  }

  return data;
};

/** createFormBuilderPlugin. */
/** Build the form builder plugin, using the site's configured notification address. */
export function createFormBuilderPlugin(defaultToEmail?: string) {
  return formBuilderPlugin({
    ...(defaultToEmail ? { defaultToEmail } : {}),
    redirectRelationships: [getSiteRuntime().pageSlug],
    uploadCollections: ['form-uploads'],
    fields: {
      payment: false,
      state: false,
      country: true,
      date: true,
      upload: true,
    },
    formSubmissionOverrides: {
      admin: {
        group: 'Forms & Audience',
        defaultColumns: ['status', 'form', 'createdAt'],
        description:
          'Read enquiries, mark them read, replied or archived, keep internal notes, and export the inbox as CSV.',
      },
      access: {
        read: ({ req }) => Boolean(req.user),
        create: () => true,
        update: ({ req }) => Boolean(req.user),
        delete: ({ req }) => Boolean(req.user),
      },
      fields: ({ defaultFields }) => [
        ...defaultFields,
        {
          name: 'status',
          type: 'select',
          label: 'Inbox status',
          required: true,
          defaultValue: 'new',
          index: true,
          // Public submissions may omit this field, but must never choose
          // their own inbox state. The default still applies on create.
          access: {
            create: ({ req }) => Boolean(req.user),
            update: ({ req }) => Boolean(req.user),
          },
          options: [
            { label: 'New', value: 'new' },
            { label: 'Read', value: 'read' },
            { label: 'Replied', value: 'replied' },
            { label: 'Archived', value: 'archived' },
          ],
          admin: {
            position: 'sidebar',
            description: 'Track whether this enquiry has been read, answered or archived.',
          },
        },
        {
          name: 'adminNotes',
          type: 'textarea',
          label: 'Internal notes',
          access: {
            create: ({ req }) => Boolean(req.user),
            update: ({ req }) => Boolean(req.user),
          },
          admin: {
            description: 'Only visible in the admin panel. Never included in customer email.',
          },
        },
        {
          name: 'handledAt',
          type: 'date',
          label: 'Handled at',
          access: {
            create: ({ req }) => Boolean(req.user),
            update: ({ req }) => Boolean(req.user),
          },
          admin: {
            position: 'sidebar',
            readOnly: true,
            description: 'Set automatically when the status becomes replied or archived.',
            date: { pickerAppearance: 'dayAndTime' },
          },
        },
      ],
      hooks: {
        beforeValidate: [validateSubmissionValues],
        beforeChange: [stampFormSubmissionHandledAt],
      },
    },
    beforeEmail: (emails, params) => formEmailService.build(emails, params),
    formOverrides: {
      admin: { group: 'Forms & Audience' },
      fields: ({ defaultFields }) =>
        (defaultFields as unknown as MutableField[])
          .map(extendUploadField)
          .map(extendTimeField)
          .map(extendEmailsField) as unknown as Field[],
    },
  });
}
