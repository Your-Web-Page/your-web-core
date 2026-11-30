/** Module for email (payload/plugins/email.ts). */
import { nodemailerAdapter } from '@payloadcms/email-nodemailer';
import { requireEnv } from '../../lib/http/env.js';

/** createEmailAdapter. */
export async function createEmailAdapter() {
  const smtpConfigured = Boolean(process.env.SMTP_HOST);

  return nodemailerAdapter({
    defaultFromAddress: requireEnv('EMAIL_FROM'),
    defaultFromName: requireEnv('EMAIL_FROM_NAME'),
    transportOptions: smtpConfigured
      ? {
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || '587'),
          secure: process.env.SMTP_SECURE === 'true',
          auth:
            process.env.SMTP_USER && process.env.SMTP_PASS
              ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
              : undefined,
        }
      : undefined,
    skipVerify: true,
  });
}
