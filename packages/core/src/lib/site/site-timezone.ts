/**
 * The site's display/publication timezone.
 *
 * This is not an email detail: post publication dates, feeds, article
 * structured data and form-email timestamps all use the same site timezone.
 * Sites set it through `SiteDefinition.timeZone`; core defaults to UTC.
 */

let siteTimeZone = 'UTC';

/** Apply the timezone supplied by the site, ignoring an invalid IANA name. */
export function configureSiteTimeZone(value?: string | null): void {
  const candidate = typeof value === 'string' ? value.trim() : '';
  if (!candidate) {
    siteTimeZone = 'UTC';
    return;
  }

  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(new Date());
    siteTimeZone = candidate;
  } catch {
    siteTimeZone = 'UTC';
  }
}

/** The IANA timezone used by the current site. */
export function getSiteTimeZone(): string {
  return siteTimeZone;
}
