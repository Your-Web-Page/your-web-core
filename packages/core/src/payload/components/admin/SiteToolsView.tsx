/**
 * The Site tools dashboard, without any Payload hooks, so its links can be
 * rendered and checked on their own. `SiteTools.tsx` supplies the configured
 * admin and API routes.
 */

export type SiteToolRoutes = {
  /** Payload's admin base path. Defaults to `/admin`. */
  admin?: string;
};

/** The site mounts core's dispatcher at a fixed path, independent of Payload's API route. */
export const CORE_API_BASE = '/api/core';

const withoutTrailingSlash = (value: string): string => value.replace(/\/+$/, '');

/** Build every dashboard destination from the site's configured admin route. */
export function siteToolLinks({ admin = '/admin' }: SiteToolRoutes = {}) {
  const adminBase = withoutTrailingSlash(admin);

  return {
    inbox: `${adminBase}/collections/form-submissions`,
    inboxExport: `${CORE_API_BASE}/forms/export`,
    subscribers: `${adminBase}/collections/newsletter-subscribers`,
    subscribersExport: `${CORE_API_BASE}/newsletter/export`,
    webhooks: `${adminBase}/collections/webhooks`,
    deliveries: `${adminBase}/collections/webhook-deliveries`,
    settings: `${adminBase}/globals/settings`,
    health: `${CORE_API_BASE}/health`,
  } as const;
}

export type SiteToolLinks = ReturnType<typeof siteToolLinks>;
type SiteToolLinkKey = keyof SiteToolLinks;

export type SiteToolGroup = {
  title: string;
  body: string;
  links: ReadonlyArray<{
    key: SiteToolLinkKey;
    label: string;
    newTab?: boolean;
  }>;
};

/** One descriptor per card keeps the dashboard and its tests in step. */
export const SITE_TOOL_GROUPS: ReadonlyArray<SiteToolGroup> = [
  {
    title: 'Contact inbox',
    body: 'Read enquiries, set a status, keep internal notes and export the inbox.',
    links: [
      { key: 'inbox', label: 'Open form submissions' },
      { key: 'inboxExport', label: 'Download inbox CSV' },
    ],
  },
  {
    title: 'Newsletter',
    body: 'Confirmed subscribers only. The public form uses double opt-in.',
    links: [
      { key: 'subscribers', label: 'Open subscribers' },
      { key: 'subscribersExport', label: 'Download confirmed subscribers' },
    ],
  },
  {
    title: 'Webhooks',
    body: 'Send signed content events to other apps and inspect every delivery attempt.',
    links: [
      { key: 'webhooks', label: 'Open destinations' },
      { key: 'deliveries', label: 'Open delivery log' },
    ],
  },
  {
    title: 'Settings and health',
    body: 'Edit the announcement bar in Settings. Health is a public read-only JSON report.',
    links: [
      { key: 'settings', label: 'Open Settings' },
      { key: 'health', label: 'Open health check', newTab: true },
    ],
  },
];

const cardStyle = {
  display: 'grid',
  gap: '8px',
  alignContent: 'start',
  padding: '18px',
  border: '1px solid var(--theme-elevation-150, #e3e3e3)',
  borderRadius: '4px',
  background: 'var(--theme-elevation-50, #fafafa)',
} as const;

const headingStyle = {
  margin: '0 0 2px',
  color: 'var(--theme-text, #111)',
  fontSize: '14px',
  lineHeight: 1.35,
} as const;

const bodyStyle = {
  margin: 0,
  color: 'var(--theme-elevation-800, #4a4a4a)',
  fontSize: '12px',
  lineHeight: 1.55,
} as const;

const linkStyle = {
  color: 'var(--theme-success-500, #1f6f43)',
  fontSize: '13px',
  fontWeight: 600,
  lineHeight: 1.5,
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
} as const;

/** Render the dashboard for a given set of resolved links. */
export function SiteToolsView({ links }: { links: SiteToolLinks }) {
  return (
    <div style={{ display: 'grid', gap: '18px', marginBottom: '28px' }}>
      <p style={{ ...bodyStyle, maxWidth: '72ch' }}>
        One place for the features that work behind the public site. Nothing here adds another
        sidebar group, so your existing admin navigation stays as it is.
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '14px',
        }}
      >
        {SITE_TOOL_GROUPS.map((group) => (
          <section key={group.title} style={cardStyle}>
            <h2 style={headingStyle}>{group.title}</h2>
            <p style={bodyStyle}>{group.body}</p>
            {group.links.map((link) => (
              <a
                key={link.key}
                href={links[link.key]}
                rel={link.newTab ? 'noopener noreferrer' : undefined}
                style={linkStyle}
                target={link.newTab ? '_blank' : undefined}
              >
                {link.label}
              </a>
            ))}
          </section>
        ))}
      </div>

      <p style={bodyStyle}>
        Webhooks need <code>WEBHOOK_SECRET</code> in the server environment before deliveries are
        created. Health reports whether it is configured without exposing the value.
      </p>
    </div>
  );
}

export default SiteToolsView;
