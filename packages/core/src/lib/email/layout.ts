/** Shared HTML email layout primitives, theme tokens, and section builders. */

import { EMAIL_FONT_STYLE, emailWordmarkHtml } from './brand.js';

/**
 * The email palette mirrors the site: pale rose paper, warm ivory card, wine
 * ink and the magenta stitch accent. Keep values inline because email clients
 * do not load the site stylesheet.
 */
export const EMAIL_THEME = {
  page: '#f4e3ea',
  card: '#fffbf8',
  ink: '#2b0a18',
  body: '#4b2a39',
  muted: '#7c5565',
  primary: '#a3124a',
  primaryStrong: '#6f0d31',
  wine: '#4a0b23',
  footer: '#35081b',
  blush: '#faeaef',
  rose: '#e6aec2',
  rule: 'rgba(111, 13, 49, 0.16)',
  sans: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  serif: "'Iowan Old Style', Baskerville, 'Palatino Linotype', Georgia, serif",
  mono: "'Courier New', Courier, monospace",
} as const;

/** Arguments for wrapping email content in the outer HTML document. */
type EmailDocumentArgs = {
  title: string;
  preheader?: string;
  content: string;
};

/** A warm ivory email card framed by a thin wine rule on rose paper. */
export function emailDocument({ title, preheader = '', content }: EmailDocumentArgs): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${title}</title>${EMAIL_FONT_STYLE}<style>@media only screen and (max-width:620px){.email-pad{padding-left:22px!important;padding-right:22px!important}.email-title{font-size:34px!important;line-height:1.08!important}.email-header{padding:28px 18px 24px!important}.email-footer{padding:30px 20px 32px!important}.email-field-label{display:block!important;width:auto!important;padding:14px 0 0!important;border-bottom:0!important}.email-field-value{display:block!important;padding:2px 0 14px!important}}</style></head>
<body style="margin:0;padding:0;background:${EMAIL_THEME.page};color:${EMAIL_THEME.ink};font-family:${EMAIL_THEME.sans};-webkit-text-size-adjust:100%;">
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>` : ''}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background:${EMAIL_THEME.page};"><tr><td align="center" style="padding:30px 12px 46px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:640px;border-collapse:separate;border-spacing:0;background:${EMAIL_THEME.card};border:1px solid ${EMAIL_THEME.rule};border-radius:6px;overflow:hidden;">
      ${content}
    </table>
  </td></tr></table>
</body></html>`;
}

/** Arguments for rendering the email masthead header. */
type EmailHeaderArgs = {
  brand: string;
  href: string;
  tagline?: string;
};

/** Deep wine masthead with the script wordmark and a thin raspberry edge. */
export function emailHeader({ brand, href, tagline }: EmailHeaderArgs): string {
  return `<tr><td class="email-header" style="background:${EMAIL_THEME.wine};padding:36px 24px 30px;text-align:center;">${emailWordmarkHtml({
    brand,
    href,
    tagline,
    ink: EMAIL_THEME.page,
    muted: EMAIL_THEME.rose,
  })}</td></tr>
      <tr><td style="height:4px;background:${EMAIL_THEME.primary};font-size:0;line-height:0;">&nbsp;</td></tr>`;
}

/** Arguments for rendering the email footer band. */
type EmailFooterArgs = {
  brand: string;
  location?: string;
  socialHtml?: string;
  unsubscribeUrl?: string;
  note?: string;
};

/** A dark wine close with the brand, contact line, social links and opt-out. */
export function emailFooter({
  brand,
  location = '',
  socialHtml = '',
  unsubscribeUrl = '',
  note = '',
}: EmailFooterArgs): string {
  return `<tr><td class="email-footer" style="background:${EMAIL_THEME.footer};padding:36px 24px 38px;">
        <p style="margin:0;text-align:center;color:${EMAIL_THEME.page};font-family:${EMAIL_THEME.serif};font-size:25px;line-height:1.25;">${brand}</p>
        ${location ? `<p style="margin:8px 0 0;text-align:center;color:#d5a8b9;font-family:${EMAIL_THEME.sans};font-size:12px;line-height:1.7;">${location}</p>` : ''}
        ${socialHtml ? `<p style="margin:14px 0 0;text-align:center;color:#d5a8b9;font-family:${EMAIL_THEME.sans};font-size:12px;line-height:1.7;">${socialHtml}</p>` : ''}
        <div style="width:34px;height:1px;background:${EMAIL_THEME.rose};opacity:0.5;margin:22px auto 0;font-size:0;line-height:0;">&nbsp;</div>
        ${unsubscribeUrl ? `<p style="margin:18px 0 0;text-align:center;"><a href="${unsubscribeUrl}" style="color:#d5a8b9;font-family:${EMAIL_THEME.sans};font-size:11px;line-height:1.6;text-decoration:underline;">Unsubscribe</a></p>` : ''}
        ${note ? `<p style="margin:12px 0 0;text-align:center;color:#b98da0;font-family:${EMAIL_THEME.sans};font-size:11px;line-height:1.7;">${note}</p>` : ''}
      </td></tr>`;
}

/** Social links sized for the dark footer band. */
export function emailSocialLinks(links: { label: string; href: string }[]): string {
  return links
    .map(
      ({ label, href }, index) =>
        `${index ? `<span style="color:#9c7185;"> &middot; </span>` : ''}<a href="${href}" style="color:${EMAIL_THEME.rose};text-decoration:none;">${label}</a>`,
    )
    .join('');
}

/** Render an uppercase monospace section eyebrow label with a leading horizontal rule for emails. */
export function emailLabel(text: string): string {
  return `<p style="margin:0 0 18px;color:${EMAIL_THEME.primary};font-family:${EMAIL_THEME.mono};font-size:10px;font-weight:700;letter-spacing:0.22em;line-height:1.5;text-transform:uppercase;"><span style="display:inline-block;width:22px;height:1px;background:${EMAIL_THEME.primary};vertical-align:middle;margin-right:10px;"></span>${text}</p>`;
}

/**
 * Render a wine-coloured CTA button table for HTML emails.
 * @param href - Destination URL for the button link.
 * @param label - Visible button text.
 */
export function emailButton(href: string, label: string): string {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:30px 0 0;"><tr><td style="background:${EMAIL_THEME.wine};border-radius:2px;"><a href="${href}" style="display:inline-block;color:${EMAIL_THEME.card};font-family:${EMAIL_THEME.mono};font-size:11px;font-weight:700;letter-spacing:0.16em;line-height:1.2;text-decoration:none;text-transform:uppercase;padding:17px 28px;">${label}</a></td></tr></table>`;
}
