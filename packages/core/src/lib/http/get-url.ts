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
