/**
 * Admin sidebar shortcuts for downloading the private audience exports.
 *
 * Both download endpoints check the Payload session and same-origin request
 * before returning a CSV, so these links are safe to place in the authenticated
 * admin chrome.
 */

/** One CSV download link. */
function ExportLink({ href, id, label }: { href: string; id: string; label: string }) {
  return (
    <a className="nav__link" href={href} id={id} style={{ marginTop: '2px' }}>
      <span
        className="nav__link-label"
        style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', width: '100%' }}
      >
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex',
            width: '14px',
            height: '14px',
            flexShrink: 0,
            opacity: 0.85,
          }}
        >
          <svg
            fill="none"
            height="16"
            viewBox="0 0 24 24"
            width="16"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v2a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        </span>
        {label}
      </span>
    </a>
  );
}

/** Sidebar links to the authenticated CSV exports. */
export function ExportSubmissions() {
  return (
    <div className="nav__link-wrapper" style={{ paddingInline: 'var(--spacer-1, 4px)' }}>
      <ExportLink
        href="/api/core/forms/export"
        id="nav-export-submissions"
        label="Export form submissions"
      />
      <ExportLink
        href="/api/core/newsletter/export"
        id="nav-export-subscribers"
        label="Export newsletter subscribers"
      />
    </div>
  );
}

export default ExportSubmissions;