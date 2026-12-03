/**
 * Webhook destination policy.
 *
 * Webhook URLs are supplied by an administrator, but an admin session should
 * not turn the server into an SSRF proxy. Only public HTTPS destinations are
 * accepted, and delivery never follows a redirect.
 */
import { isIP } from 'node:net';
import { lookup as dnsLookup } from 'node:dns/promises';

/** Parse a dotted IPv4 address into octets, or null. */
function ipv4Parts(value: string): number[] | null {
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const octets = parts.map((part) => Number(part));
  return octets.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
    ? octets
    : null;
}

/** Private, loopback, link-local and otherwise non-public IPv4 ranges. */
function blockedIpv4(host: string): boolean {
  const octets = ipv4Parts(host);
  if (!octets) return false;
  const [a, b] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 0 && octets[2] === 2) ||
    (a === 198 && b === 51 && octets[2] === 100) ||
    (a === 203 && b === 0 && octets[2] === 113) ||
    a >= 224
  );
}

/** Private, loopback, link-local and multicast IPv6 ranges. */
function blockedIpv6(host: string): boolean {
  const normalized = host.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (/^fe[89ab]/.test(normalized)) return true;
  if (normalized.startsWith('ff')) return true;
  if (normalized.startsWith('2001:db8')) return true;
  // IPv4-mapped IPv6 can hide a private IPv4 address; public destinations can
  // use an ordinary IPv4 address or DNS instead.
  if (normalized.startsWith('::ffff:')) return true;
  return false;
}

/** A human-readable reason a webhook URL is not allowed, or null when it is. */
export function webhookUrlError(value: unknown): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return 'Enter a webhook URL.';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'Enter a complete HTTPS URL.';
  }
  if (url.protocol !== 'https:') return 'Webhook URLs must use HTTPS.';
  if (url.username || url.password) return 'Webhook URLs cannot contain credentials.';
  if (!url.hostname) return 'Enter a complete HTTPS URL.';

  const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.home.arpa')
  ) {
    return 'Webhook URLs cannot point at a private hostname.';
  }

  const host = hostname.replace(/^\[|\]$/g, '');
  const version = isIP(host);
  if (version === 4 && blockedIpv4(host)) {
    return 'Webhook URLs cannot point at a private or loopback address.';
  }
  if (version === 6 && blockedIpv6(host)) {
    return 'Webhook URLs cannot point at a private or loopback address.';
  }
  // A single-label host is an internal DNS name in practice; public hosts are
  // dotted names or IP literals.
  if (!version && !hostname.includes('.')) {
    return 'Webhook URLs need a public hostname.';
  }
  return null;
}

/** Whether a webhook URL is a public HTTPS destination. */
export function isSafeWebhookUrl(value: unknown): boolean {
  return webhookUrlError(value) === null;
}

/** One address returned by the system resolver. */
export interface ResolvedAddress {
  address: string;
  family: number;
}

/** Resolve a hostname to every address the system resolver returns. */
export type WebhookHostLookup = (hostname: string) => Promise<ResolvedAddress[]>;

const systemLookup: WebhookHostLookup = (hostname) =>
  dnsLookup(hostname, { all: true, verbatim: true });

/** Whether one resolved address is private, loopback or otherwise unsafe. */
function isBlockedAddress(address: string): boolean {
  const host = address.toLowerCase().replace(/^\[|\]$/g, '');
  const version = isIP(host);
  if (version === 4) return blockedIpv4(host);
  if (version === 6) return blockedIpv6(host);
  return true;
}

/**
 * Validate a destination again at delivery time, including its DNS answers.
 *
 * The admin field check cannot see DNS, so a public-looking hostname such as
 * `127.0.0.1.nip.io` could otherwise reach loopback or cloud metadata. The
 * resolver is injectable for tests. This reduces the SSRF surface but cannot
 * eliminate DNS rebinding between this lookup and the subsequent fetch.
 */
export async function webhookUrlResolvedError(
  value: unknown,
  resolveHost: WebhookHostLookup = systemLookup,
): Promise<string | null> {
  const basic = webhookUrlError(value);
  if (basic) return basic;

  const hostname = new URL(String(value).trim()).hostname
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/^\[|\]$/g, '');
  if (isIP(hostname)) return null;

  let addresses: ResolvedAddress[];
  try {
    addresses = await resolveHost(hostname);
  } catch {
    return 'The webhook hostname could not be resolved.';
  }
  if (!addresses.length) return 'The webhook hostname did not resolve to an address.';
  if (addresses.some((entry) => isBlockedAddress(entry.address))) {
    return 'Webhook URLs cannot resolve to a private or loopback address.';
  }
  return null;
}