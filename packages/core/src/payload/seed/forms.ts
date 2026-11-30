/** Module for forms (payload/seed/forms.ts). */
import type { Payload } from 'payload';
import { COMPANY } from './company.js';
import { getSocialLinks } from '../../lib/site/social-links.js';
import {
  EMAIL_THEME,
  emailButton,
  emailDocument,
  emailFooter,
  emailHeader,
  emailLabel,
  emailSocialLinks,
} from '../../lib/email/layout.js';

const fieldRow = (label: string, value: string) =>
  `<tr><td class="email-field-label" width="150" style="width:150px;padding:15px 18px 15px 0;border-bottom:1px solid ${EMAIL_THEME.rule};font-family:${EMAIL_THEME.mono};font-size:10px;font-weight:700;letter-spacing:0.14em;line-height:1.5;text-transform:uppercase;color:${EMAIL_THEME.muted};vertical-align:top;">${label}</td><td class="email-field-value" style="padding:15px 0;border-bottom:1px solid ${EMAIL_THEME.rule};font-family:${EMAIL_THEME.sans};font-size:16px;line-height:1.6;color:${EMAIL_THEME.ink};vertical-align:top;">${value}</td></tr>`;

const fieldTable = (rows: string) =>
  `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;">${rows}</table>`;

const messagePanel = (value: string) =>
  `<div style="background:${EMAIL_THEME.card};border:1px solid ${EMAIL_THEME.rule};border-left:2px solid ${EMAIL_THEME.primary};padding:20px 22px;color:${EMAIL_THEME.body};font-family:${EMAIL_THEME.sans};font-size:16px;line-height:1.75;white-space:pre-wrap;">${value}</div>`;

const sectionTitle = (text: string) =>
  `<h2 style="margin:34px 0 14px;color:${EMAIL_THEME.primaryStrong};font-family:${EMAIL_THEME.serif};font-size:26px;font-weight:400;line-height:1.25;">${text}</h2>`;

const socialHtml = emailSocialLinks(getSocialLinks(COMPANY.social));

const footer = (note: string) =>
  emailFooter({
    brand: COMPANY.brand,
    location: COMPANY.location.summary,
    socialHtml,
    note,
  });

/** contactAdminHtml. */
export const contactAdminHtml = emailDocument({
  title: 'New enquiry',
  preheader: 'New enquiry from {{name}}.',
  content: `${emailHeader({ brand: COMPANY.brand, href: COMPANY.url })}
      <tr><td class="email-pad" style="padding:46px 36px 0;">
        ${emailLabel('New enquiry')}
        <h1 class="email-title" style="margin:0 0 12px;color:${EMAIL_THEME.primaryStrong};font-family:${EMAIL_THEME.serif};font-size:44px;font-weight:400;letter-spacing:-0.02em;line-height:1.05;">{{name}}</h1>
        <p style="margin:0;color:${EMAIL_THEME.muted};font-family:${EMAIL_THEME.sans};font-size:12px;line-height:1.6;">Received {{now}} &middot; yourseamstress.ca</p>
      </td></tr>
      <tr><td class="email-pad" style="padding:32px 36px 0;">
        <div style="border-top:1px solid ${EMAIL_THEME.rule};padding-top:4px;">
          ${fieldTable(`
            ${fieldRow('Email', `<a href="mailto:{{email}}" style="color:${EMAIL_THEME.primaryStrong};text-decoration:none;">{{email}}</a>`)}
            {{#if phone}}${fieldRow('Phone', `<a href="tel:{{phone}}" style="color:${EMAIL_THEME.primaryStrong};text-decoration:none;">{{phone}}</a>`)}{{/if}}
            ${fieldRow('Service', '{{type}}')}
            {{#if preferredDate}}${fieldRow('Preferred date', '{{formatDate preferredDate}}')}{{/if}}
            {{#if preferredTime}}${fieldRow('Preferred time', '{{formatTime preferredTime}}')}{{/if}}
          `)}
        </div>
        ${sectionTitle('The message')}
        ${messagePanel('{{message}}')}
        ${emailButton('mailto:{{email}}', 'Reply to {{name}}')}
      </td></tr>
      ${footer(`Sent from the contact form at <a href="${COMPANY.url}" style="color:${EMAIL_THEME.rose};text-decoration:underline;">${COMPANY.domain}</a>.`)}`,
});

/** contactCustomerHtml. */
export const contactCustomerHtml = emailDocument({
  title: 'Thanks for getting in touch',
  preheader: 'We have your message and will reply within one business day.',
  content: `${emailHeader({ brand: COMPANY.brand, href: COMPANY.url })}
      <tr><td class="email-pad" style="padding:46px 36px 0;">
        ${emailLabel('Message received')}
        <h1 class="email-title" style="margin:0 0 18px;color:${EMAIL_THEME.primaryStrong};font-family:${EMAIL_THEME.serif};font-size:42px;font-weight:400;letter-spacing:-0.02em;line-height:1.06;">Thank you, {{name}}.</h1>
        <p style="margin:0;color:${EMAIL_THEME.body};font-family:${EMAIL_THEME.sans};font-size:16px;line-height:1.75;">We have your message and will reply within one business day. If anything changes in the meantime, just reply to this email and it will reach us directly.</p>
      </td></tr>
      <tr><td class="email-pad" style="padding:34px 36px 0;">
        <div style="background:${EMAIL_THEME.blush};padding:22px 24px;">
          <p style="margin:0 0 2px;color:${EMAIL_THEME.primary};font-family:${EMAIL_THEME.mono};font-size:10px;font-weight:700;letter-spacing:0.18em;line-height:1.5;text-transform:uppercase;">Your request</p>
          ${fieldTable(`
            ${fieldRow('Service', '{{type}}')}
            {{#if preferredDate}}${fieldRow('Preferred date', '{{formatDate preferredDate}}')}{{/if}}
            {{#if preferredTime}}${fieldRow('Preferred time', '{{formatTime preferredTime}}')}{{/if}}
            {{#if phone}}${fieldRow('Phone', `<a href="tel:{{phone}}" style="color:${EMAIL_THEME.primaryStrong};text-decoration:none;">{{phone}}</a>`)}{{/if}}
          `)}
        </div>
        ${sectionTitle('Your message')}
        ${messagePanel('{{message}}')}
        <p style="margin:26px 0 0;color:${EMAIL_THEME.body};font-family:${EMAIL_THEME.sans};font-size:16px;line-height:1.75;">You can also call us on <a href="tel:{{macros-phone}}" style="color:${EMAIL_THEME.primaryStrong};">{{macros-phone}}</a> or email <a href="mailto:{{macros-email}}" style="color:${EMAIL_THEME.primaryStrong};">{{macros-email}}</a>.</p>
        <p style="margin:30px 0 0;color:${EMAIL_THEME.primaryStrong};font-family:${EMAIL_THEME.serif};font-size:21px;line-height:1.5;">With care,<br />${COMPANY.brand}</p>
      </td></tr>
      ${footer(`This is an automated confirmation. Replies go to <a href="mailto:{{macros-email}}" style="color:${EMAIL_THEME.rose};text-decoration:underline;">{{macros-email}}</a>.`)}`,
});

const inboxMailbox = `"${COMPANY.brand}" <${process.env.EMAIL_TO || COMPANY.email}>`;

const FORM_DEFINITIONS = [
  {
    title: 'Contact',
    buttonLabel: 'Send message',
    fields: [
      { name: 'name', label: 'Your name', blockType: 'text', required: true, width: 50 },
      { name: 'email', label: 'Email', blockType: 'email', required: true, width: 50 },
      { name: 'phone', label: 'Phone (optional)', blockType: 'text', required: false, width: 50 },
      { name: 'type', label: 'What can we help with?', blockType: 'select', required: true, width: 50, options: [{ label: 'Alterations', value: 'Alterations' }, { label: 'Special occasion', value: 'Special occasion' }, { label: 'Custom sewing', value: 'Custom sewing' }, { label: 'Embroidery', value: 'Embroidery' }, { label: 'Upholstery', value: 'Upholstery' }, { label: 'Not sure yet', value: 'Not sure yet' }] },
      { name: 'preferredDate', label: 'Preferred date (optional)', blockType: 'date', required: false, width: 50 },
      { name: 'preferredTime', label: 'Preferred time (optional)', blockType: 'time', required: false, width: 50 },
      { name: 'message', label: 'Message', blockType: 'textarea', required: true, width: 100 },
      {
        name: 'references',
        label: 'Reference files — images, PDFs, embroidery files (optional)',
        blockType: 'upload',
        uploadCollection: 'form-uploads',
        maxFileSize: 10 * 1024 * 1024,
        maxFiles: 3,
        dropzoneTitle: 'Add images, PDFs, embroidery files or any file',
        multiple: true,
        required: false,
        width: 100,
      },
    ],
  },
];

/** FORM_COUNT. */
export const FORM_COUNT = FORM_DEFINITIONS.length;

/** seedForms. */
export async function seedForms(
  payload: Payload,
): Promise<{ contactFormId: string | number | null; count: number }> {
  let contactFormId: string | number | null = null;
  let count = 0;

  for (const form of FORM_DEFINITIONS) {
    const data: any = {
      title: form.title,
      submitButtonLabel: form.buttonLabel,
      confirmationType: 'message',
      confirmationMessage: {
        root: {
          type: 'root',
          format: '',
          indent: 0,
          version: 1,
          direction: 'ltr',
          children: [{
            type: 'paragraph',
            version: 1,
            children: [{
              type: 'text',
              text: 'Thanks. We will reply within one business day.',
              version: 1,
            }],
          }],
        },
      },
      fields: form.fields,
      emails: [
        {
          emailTo: inboxMailbox,
          replyTo: '"{{name}}" <{{email}}>',
          emailFrom: `${COMPANY.brand} <${COMPANY.email}>`,
          subject: 'New enquiry from {{name}}',
          includeAttachments: true,
          messageType: 'html',
          htmlMessage: contactAdminHtml,
        },
        {
          emailTo: '"{{name}}" <{{email}}>',
          replyTo: inboxMailbox,
          emailFrom: `${COMPANY.brand} <${COMPANY.email}>`,
          subject: `Thanks for getting in touch with ${COMPANY.brand}`,
          includeAttachments: false,
          messageType: 'html',
          htmlMessage: contactCustomerHtml,
        },
      ],
    };
    const created = await payload.create({ collection: 'forms', data, overrideAccess: true });
    count += 1;
    if (form.title === 'Contact') contactFormId = created.id;
  }

  return { contactFormId, count };
}
