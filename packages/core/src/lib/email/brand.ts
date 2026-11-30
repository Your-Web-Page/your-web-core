/** Brand typography and wordmark rendering helpers for HTML emails. */

/** Cursive font stack used for the script wordmark in HTML emails. */
export const EMAIL_ALEX_BRUSH_STACK =
  "'Alex Brush', 'Brush Script MT', 'Segoe Script', 'Comic Sans MS', cursive";

/** Google Fonts import for the script wordmark. Email clients that strip
 * webfonts fall back to the cursive stack above rather than Arial. */
export const EMAIL_FONT_STYLE =
  "<style>@import url('https://fonts.googleapis.com/css2?family=Alex+Brush&display=swap');</style>";

/** Options for rendering the email wordmark HTML. */
type EmailWordmarkOptions = {
  brand: string;
  href: string;
  tagline?: string;
  ink?: string;
  muted?: string;
};

/** A text wordmark instead of an image, so the logo still renders when images
 * are blocked. Pass already-escaped brand and href values. */
export function emailWordmarkHtml({
  brand,
  href,
  tagline = 'Tailoring & Embroidery',
  ink = '#a3124a',
  muted = '#6f0d31',
}: EmailWordmarkOptions): string {
  return `<a href="${href}" style="display:inline-block;text-decoration:none;"><span style="display:block;color:${ink};font-family:${EMAIL_ALEX_BRUSH_STACK};font-size:48px;font-weight:400;line-height:0.95;letter-spacing:0.01em;">${brand}</span><span style="display:block;width:34px;height:1px;margin:13px auto 10px;background:${muted};opacity:0.55;"></span><span style="display:block;color:${muted};font-family:'Courier New',monospace;font-size:9px;font-weight:700;letter-spacing:0.28em;line-height:1.4;text-transform:uppercase;">${tagline}</span></a>`;
}
