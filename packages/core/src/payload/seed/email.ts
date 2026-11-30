/**
 * Seeded HTML for the Posts subscriber email.
 *
 * The complete email design lives here in the seed data. Post values use
 * tokens, and the footer contact details and social profiles use the site macro
 * tokens (`{{macros-key}}` for the name, `{{macros-key.url}}` for its link).
 */
export const SUBSCRIBER_EMAIL_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light only">
  <title>{{title}}</title>
  <style>@import url('https://fonts.googleapis.com/css2?family=Alex+Brush&display=swap');</style>
  <style>
    @media only screen and (max-width:620px) {
      .email-pad { padding-left: 22px !important; padding-right: 22px !important; }
      .email-title { font-size: 34px !important; line-height: 1.08 !important; }
      .email-header { padding: 28px 18px 24px !important; }
      .email-footer { padding: 30px 20px 32px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#f4e3ea;color:#2b0a18;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">{{excerpt}}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background:#f4e3ea;">
    <tr>
      <td align="center" style="padding:30px 12px 46px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:640px;border-collapse:separate;border-spacing:0;background:#fffbf8;border:1px solid rgba(111,13,49,0.16);border-radius:6px;overflow:hidden;">
          <tr>
            <td class="email-header" style="background:#4a0b23;padding:36px 24px 30px;text-align:center;">
              <a href="https://yourseamstress.ca" style="display:inline-block;text-decoration:none;">
                <span style="display:block;color:#f4e3ea;font-family:'Alex Brush','Brush Script MT','Segoe Script','Comic Sans MS',cursive;font-size:48px;font-weight:400;line-height:0.95;letter-spacing:0.01em;">Your Seamstress</span>
                <span style="display:block;width:34px;height:1px;margin:13px auto 10px;background:#e6aec2;opacity:0.55;"></span>
                <span style="display:block;color:#e6aec2;font-family:'Courier New',monospace;font-size:9px;font-weight:700;letter-spacing:0.28em;line-height:1.4;text-transform:uppercase;">Tailoring &amp; Embroidery</span>
              </a>
            </td>
          </tr>
          <tr>
            <td style="height:4px;background:#a3124a;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td class="email-pad" style="padding:46px 36px 0;">
              <p style="margin:0 0 18px;color:#a3124a;font-family:'Courier New',monospace;font-size:10px;font-weight:700;letter-spacing:0.22em;line-height:1.5;text-transform:uppercase;">
                <span style="display:inline-block;width:22px;height:1px;background:#a3124a;vertical-align:middle;margin-right:10px;"></span>{{post-display-name}} / {{publishDate}}
              </p>
              <h1 class="email-title" style="margin:0 0 20px;color:#6f0d31;font-family:'Iowan Old Style',Baskerville,'Palatino Linotype',Georgia,serif;font-size:46px;font-weight:400;letter-spacing:-0.025em;line-height:1.04;">{{title}}</h1>
              <p style="margin:0;color:#4b2a39;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:17px;line-height:1.7;">{{excerpt}}</p>
            </td>
          </tr>
          <tr>
            <td class="email-pad" style="padding:38px 36px 0;">
              <div style="border-top:1px solid rgba(111,13,49,0.16);font-size:0;line-height:0;">&nbsp;</div>
            </td>
          </tr>
          <tr>
            <td class="email-pad" style="padding:30px 36px 8px;color:#4b2a39;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.78;">
              {{content}}
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:30px 0 0;">
                <tr>
                  <td style="background:#4a0b23;border-radius:2px;">
                    <a href="{{articleUrl}}" style="display:inline-block;color:#fffbf8;font-family:'Courier New',monospace;font-size:11px;font-weight:700;letter-spacing:0.16em;line-height:1.2;text-decoration:none;text-transform:uppercase;padding:17px 28px;">Read the full {{post-singular}}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="email-footer" style="background:#35081b;padding:36px 24px 38px;">
              <p style="margin:0;text-align:center;color:#f4e3ea;font-family:'Iowan Old Style',Baskerville,'Palatino Linotype',Georgia,serif;font-size:25px;line-height:1.25;">Your Seamstress</p>
              <p style="margin:8px 0 0;text-align:center;color:#d5a8b9;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.7;">{{macros-address}}</p>
              <p style="margin:8px 0 0;text-align:center;color:#d5a8b9;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.7;">
                <a href="tel:{{macros-phone}}" style="color:#e6aec2;text-decoration:none;">{{macros-phone}}</a>
                <span style="color:#9c7185;"> &middot; </span>
                <a href="mailto:{{macros-email}}" style="color:#e6aec2;text-decoration:none;">{{macros-email}}</a>
              </p>
              <p style="margin:8px 0 0;text-align:center;color:#d5a8b9;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.7;">Open {{macros-hours}}</p>
              <p style="margin:8px 0 0;text-align:center;color:#d5a8b9;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.7;">Questions? Visit the {{macros-contact-page}} to book a fitting.</p>
              <p style="margin:14px 0 0;text-align:center;color:#d5a8b9;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.7;"><a href="{{macros-facebook.url}}" style="color:#e6aec2;text-decoration:none;">{{macros-facebook}}</a><span style="color:#9c7185;"> &middot; </span><a href="{{macros-instagram.url}}" style="color:#e6aec2;text-decoration:none;">{{macros-instagram}}</a><span style="color:#9c7185;"> &middot; </span><a href="{{macros-yelp.url}}" style="color:#e6aec2;text-decoration:none;">{{macros-yelp}}</a><span style="color:#9c7185;"> &middot; </span><a href="{{macros-google.url}}" style="color:#e6aec2;text-decoration:none;">{{macros-google}}</a></p>
              <div style="width:34px;height:1px;background:#e6aec2;opacity:0.5;margin:22px auto 0;font-size:0;line-height:0;">&nbsp;</div>
              <p style="margin:18px 0 0;text-align:center;">
                <a href="{{unsubscribeUrl}}" style="color:#d5a8b9;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;text-decoration:underline;">Unsubscribe</a>
              </p>
              <p style="margin:12px 0 0;text-align:center;color:#b98da0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.7;">You are receiving this because you subscribed to {{post-plural}}.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
