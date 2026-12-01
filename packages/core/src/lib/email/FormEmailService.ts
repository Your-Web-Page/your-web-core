/** Module for form email service (lib/email/FormEmailService.ts). */
import type { FormattedEmail } from '@payloadcms/plugin-form-builder/types';
import { convertLexicalToHTML } from '@payloadcms/richtext-lexical/html';
import Handlebars from 'handlebars';
import { readFile } from 'node:fs/promises';
import { queryMacroMap } from '../cms/macros.js';
import { resolveMacrosInValue } from '../macros/macros.js';
import { renderEmailMacros, renderEmailMacrosText } from './macros.js';
import { basename } from 'node:path';
import type { Payload, PayloadRequest } from 'payload';
import { formatEmailDate, formatEmailTime } from './format.js';
import { getSiteTimeZone } from '../site/site-timezone.js';

/** SubmissionField type. */
type SubmissionField = { field: string; value: unknown };

/** FormEmailConfig type. */
type FormEmailConfig = {
  bcc?: string | null;
  cc?: string | null;
  emailFrom?: string | null;
  emailTo?: string | null;
  htmlMessage?: string | null;
  includeAttachments?: boolean | null;
  message?: unknown;
  messageType?: 'html' | 'rich_text' | null;
  replyTo?: string | null;
  subject?: string | null;
};

/** UploadedFile type. */
type UploadedFile = {
  data?: Buffer;
  mimetype?: string;
  name?: string;
  tempFilePath?: string;
};

/** UploadReference type. */
type UploadReference = {
  relationTo?: string;
  value?: string | number | { id?: string | number };
};

/** FormSubmission type. */
type FormSubmission = {
  id?: number | string;
  submissionUploads?: Array<{
    field?: string;
    value?: UploadReference | UploadReference[];
  }>;
};

/** FormEmailHookArgs type. */
type FormEmailHookArgs = {
  data?: {
    form?: string | { id?: string };
    submissionData?: SubmissionField[];
  };
  doc?: FormSubmission;
  req?: Partial<PayloadRequest> & {
    files?: Record<string, UploadedFile | UploadedFile[]>;
    payload?: Payload;
  };
};

/** FormattedAttachment type. */
type FormattedAttachment = {
  content: Buffer;
  contentType?: string;
  filename: string;
};

/** EmailWithAttachments type. */
type EmailWithAttachments = FormattedEmail & {
  attachments?: FormattedAttachment[];
};

Handlebars.registerHelper('now', () => {
  const now = new Date();
  const timeZone = getSiteTimeZone();
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(now);
  const time = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(now);
  return `${date} at ${time}`;
});

Handlebars.registerHelper('formatDate', formatEmailDate);
Handlebars.registerHelper('formatTime', formatEmailTime);

/**
 * renderTemplate.
 * @param template - The template parameter.
 * @param fields - The fields parameter.
 */
function renderTemplate(template: string, fields: SubmissionField[]): string {
  if (!template) return '';

  const context = fields.reduce<Record<string, unknown>>((values, { field, value }) => {
    values[field] = value;
    return values;
  }, {});

  try {
    return Handlebars.compile(template)(context);
  } catch (error) {
    console.error('[form-email] template error:', error);
    return '';
  }
}

/** Formats Payload Form Builder notification emails with Handlebars fields, macros, and file attachments. */
export class FormEmailService {
  async build(emailsToSend: FormattedEmail[], params: unknown): Promise<FormattedEmail[]> {
    const { data, doc, req } = (params ?? {}) as FormEmailHookArgs;
    const formRef = data?.form;
    const formId = typeof formRef === 'string' ? formRef : formRef?.id;

    if (!req?.payload || !formId) return emailsToSend;

    let form: { emails?: FormEmailConfig[] | null };
    try {
      form = (await req.payload.findByID({
        collection: 'forms',
        id: formId,
        overrideAccess: true,
        depth: 0,
      })) as { emails?: FormEmailConfig[] | null };
    } catch {
      return emailsToSend;
    }

    const fields = data?.submissionData ?? [];
    const requestAttachments = await this.attachmentsFromRequest(req);
    const attachments = requestAttachments.length
      ? requestAttachments
      : await this.attachmentsFromSubmission({ doc, req, submissionId: doc?.id });
    const macros = await queryMacroMap(req.payload).catch(() => ({}));
    const emails = (form.emails ?? []).map((config) => {
      const rendered = this.render(config, fields, macros);
      const email: EmailWithAttachments = {
        ...rendered,
      };

      return attachments.length && config.includeAttachments === true
        ? { ...email, attachments }
        : email;
    });

    return emails.length ? (emails as FormattedEmail[]) : emailsToSend;
  }

  private async attachmentsFromSubmission({
    doc,
    req,
    submissionId,
  }: {
    doc?: FormSubmission;
    req?: FormEmailHookArgs['req'];
    submissionId?: FormSubmission['id'];
  }): Promise<FormattedAttachment[]> {
    const payload = req?.payload;
    if (!payload || !submissionId) return [];

    let submissionUploads = doc?.submissionUploads;
    if (!submissionUploads?.length) {
      try {
        const submission = (await payload.findByID({
          collection: 'form-submissions',
          id: submissionId,
          depth: 0,
          overrideAccess: true,
        })) as FormSubmission;
        submissionUploads = submission.submissionUploads;
      } catch {
        return [];
      }
    }

    if (!submissionUploads?.length) return [];

    const ids = new Set<string>();
    for (const field of submissionUploads) {
      const refs = Array.isArray(field.value) ? field.value : [field.value];
      for (const ref of refs) {
        if (
          ref &&
          typeof ref === 'object' &&
          ref.relationTo &&
          ref.relationTo !== 'form-uploads'
        ) {
          continue;
        }

        const rawValue = ref && typeof ref === 'object' ? ref.value : ref;
        const id =
          rawValue && typeof rawValue === 'object' ? rawValue.id : rawValue;
        if (id !== undefined && id !== null) ids.add(String(id));
      }
    }

    const collection = payload.collections['form-uploads'];
    const handler =
      collection && typeof collection.config.upload === 'object'
        ? collection.config.upload.handlers?.[0]
        : undefined;
    if (!handler) return [];

    const attachments = await Promise.all(
      [...ids].map(async (id): Promise<FormattedAttachment | null> => {
        try {
          const upload = await payload.findByID({
            collection: 'form-uploads',
            id,
            depth: 0,
            overrideAccess: true,
          });
          if (!('filename' in upload) || !upload.filename) return null;

          const response = await handler(req as PayloadRequest, {
            doc: upload,
            headers: new Headers(),
            params: {
              collection: 'form-uploads',
              filename: upload.filename,
              isOriginal: true,
              operation: 'read',
            },
          });
          if (!response?.ok) return null;

          const content = Buffer.from(await response.arrayBuffer());
          if (!content.length) return null;

          return {
            content,
            contentType: upload.mimeType || undefined,
            filename: basename(upload.filename),
          };
        } catch {
          return null;
        }
      }),
    );

    return attachments.filter((attachment): attachment is FormattedAttachment =>
      Boolean(attachment),
    );
  }

  private async attachmentsFromRequest(
    req?: FormEmailHookArgs['req'],
  ): Promise<FormattedAttachment[]> {
    const files = Object.values(req?.files ?? {}).flatMap((file) =>
      Array.isArray(file) ? file : [file],
    );

    const attachments = await Promise.all(
      files.map(async (file): Promise<FormattedAttachment | null> => {
        if (!file?.name) return null;

        let content = file.data;
        if ((!content || content.length === 0) && file.tempFilePath) {
          try {
            content = await readFile(file.tempFilePath);
          } catch {
            return null;
          }
        }

        if (!content?.length) return null;

        return {
          content,
          contentType: file.mimetype,
          filename: basename(file.name),
        };
      }),
    );

    return attachments.filter((attachment): attachment is FormattedAttachment =>
      Boolean(attachment),
    );
  }

  private render(
    config: FormEmailConfig,
    fields: SubmissionField[],
    macros: Awaited<ReturnType<typeof queryMacroMap>>,
  ): FormattedEmail {
    const text = (value: unknown) =>
      renderTemplate(renderEmailMacrosText(String(value ?? ''), macros), fields);

    return {
      to: text(config.emailTo),
      subject: text(config.subject),
      from: text(config.emailFrom),
      cc: text(config.cc),
      bcc: text(config.bcc),
      replyTo: text(config.replyTo),
      html: renderTemplate(
        renderEmailMacros(this.messageContent(config, macros), macros),
        fields,
      ),
    };
  }

  private messageContent(
    config: FormEmailConfig,
    macros: Awaited<ReturnType<typeof queryMacroMap>>,
  ): string {
    if (config.messageType === 'html') return String(config.htmlMessage ?? '');

    if (typeof config.message === 'string') return config.message;

    if (config.message && typeof config.message === 'object') {
      try {
        return convertLexicalToHTML({
          data: resolveMacrosInValue(config.message, macros) as never,
        });
      } catch {
        return '';
      }
    }

    return '';
  }
}

/** Singleton `FormEmailService` instance used by the Form Builder plugin hooks. */
export const formEmailService = new FormEmailService();
