'use client';

/**
 * Central admin entry point for the audience, inbox, webhook and health tools.
 *
 * These features deliberately do not add links or groups to the sidebar: one
 * global holds every entry point, so a site's existing navigation stays stable.
 */

import type { ReactNode } from 'react';

/** Stable destinations so the dashboard and tests cannot drift. */
export const SITE_TOOL_LINKS = {
  inbox: '/admin/collections/form-submissions',
  inboxExport: '/api/core/forms/export',
  subscribers: '/admin/collections/newsletter-subscribers',
  subscribersExport: '/api/core/newsletter/export',
  webhooks: '/admin/collections/webhooks',
  deliveries: '/admin/collections/webhook-deliveries',
  settings: '/admin/globals/settings',
  health: '/api/core/health',
} as const;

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

function ToolLink({
  children,
  href,
  newTab = false,
}: {
  children: ReactNode;
  href: string;
  newTab?: boolean;
}) {
  return (
    <a
      href={href}
      rel={newTab ? 'noopener noreferrer' : undefined}
      style={linkStyle}
      target={newTab ? '_blank' : undefined}
    >
      {children}
    </a>
  );
}

/** The UI field rendered inside the Site tools global. */
export function SiteTools() {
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
        <section style={cardStyle}>
          <h2 style={headingStyle}>Contact inbox</h2>
          <p style={bodyStyle}>
            Read enquiries, set a status, keep internal notes and export the inbox.
          </p>
          <ToolLink href={SITE_TOOL_LINKS.inbox}>Open form submissions</ToolLink>
          <ToolLink href={SITE_TOOL_LINKS.inboxExport}>Download inbox CSV</ToolLink>
        </section>

        <section style={cardStyle}>
          <h2 style={headingStyle}>Newsletter</h2>
          <p style={bodyStyle}>
            Confirmed subscribers only. The public form uses double opt-in.
          </p>
          <ToolLink href={SITE_TOOL_LINKS.subscribers}>Open subscribers</ToolLink>
          <ToolLink href={SITE_TOOL_LINKS.subscribersExport}>
            Download confirmed subscribers
          </ToolLink>
        </section>

        <section style={cardStyle}>
          <h2 style={headingStyle}>Webhooks</h2>
          <p style={bodyStyle}>
            Send signed content events to other apps and inspect every delivery attempt.
          </p>
          <ToolLink href={SITE_TOOL_LINKS.webhooks}>Open destinations</ToolLink>
          <ToolLink href={SITE_TOOL_LINKS.deliveries}>Open delivery log</ToolLink>
        </section>

        <section style={cardStyle}>
          <h2 style={headingStyle}>Announcement and health</h2>
          <p style={bodyStyle}>
            The announcement bar is edited in Settings. Health is a public read-only JSON report.
          </p>
          <ToolLink href={SITE_TOOL_LINKS.settings}>Edit announcement settings</ToolLink>
          <ToolLink href={SITE_TOOL_LINKS.health} newTab>
            Open health check
          </ToolLink>
        </section>
      </div>

      <p style={bodyStyle}>
        Webhooks need <code>WEBHOOK_SECRET</code> in the server environment before deliveries are
        created. Health reports whether it is configured without exposing the value.
      </p>
    </div>
  );
}

export default SiteTools;
