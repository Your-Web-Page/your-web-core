/**
 * Helpers for resolving the public server URL and allowed CORS/CSRF origins.
 */
/** Trim whitespace and trailing slashes from a URL string. */
const cleanUrl = (value?: string): string => value?.trim().replace(/\/+$/, '') || '';

/** Return the configured public server URL without a trailing slash. */
export const getServerSideURL = (): string =>
  cleanUrl(process.env.NEXT_PUBLIC_SERVER_URL);

/** Return the allowed CORS/CSRF origins for Payload admin and API requests. */
export const getAllowedOrigins = (): string[] => {
  const origins = new Set<string>();
  const serverURL = getServerSideURL();

  if (serverURL) {
    origins.add(serverURL);
    try {
      origins.add(new URL(serverURL).origin);
    } catch {
      // Ignore a malformed URL so it cannot break the config.
    }
  }

  // `next dev` runs on a loopback origin, while NEXT_PUBLIC_SERVER_URL may
  // still point at the public site. Payload uses this list for CSRF checks, so
  // without the local origins an authenticated admin POST is treated as
  // unauthenticated in development.
  if (process.env.NODE_ENV !== 'production') {
    const ports = new Set(['3001']);
    const configuredPort = process.env.PORT?.trim();
    if (configuredPort && configuredPort !== '0') ports.add(configuredPort);

    for (const host of ['localhost', '127.0.0.1', '[::1]']) {
      for (const port of ports) origins.add(`http://${host}:${port}`);
    }
  }

  return [...origins];
};

/**
 * True when a mutating request comes from an allowed admin origin.
 *
 * The site URL is always allowed. In development the loopback admin origins
 * are allowed too, so the same composer works when the admin is opened at
 * `localhost` instead of the public domain. Production still accepts only the
 * configured site URL.
 */
export const isAllowedRequestOrigin = (request: Request): boolean => {
  const origin = request.headers.get('origin');
  return Boolean(origin && getServerSideURL() && getAllowedOrigins().includes(origin));
};
