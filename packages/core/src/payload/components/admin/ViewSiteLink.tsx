/**
 * Payload admin sidebar link back to the public site.
 *
 * Core appends it to `beforeNavLinks` by default, directly under the site's
 * brand wordmark, so the site is one click away from every admin screen. It
 * opens in a new tab so the dashboard stays open. A site can set
 * `useCoreAdminDefaults: false` to supply its own complete nav instead.
 */

/** Sidebar link to the public site, styled like Payload's own nav links. */
export function ViewSiteLink() {
  return (
    <div className="nav__link-wrapper" style={{ paddingInline: 'var(--spacer-1, 4px)' }}>
      <a
        id="nav-view-site"
        className="nav__link"
        href="/"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span
          className="nav__link-label"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            width: '100%',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              width: '14px',
              height: '14px',
              flexShrink: 0,
              opacity: 0.85,
            }}
          >
            <svg
              aria-hidden="true"
              fill="none"
              height="16"
              viewBox="0 0 24 24"
              width="16"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M14 4h6v6M20 4l-8 8"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
              <path
                d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
          </span>
          View site
        </span>
      </a>
    </div>
  );
}
