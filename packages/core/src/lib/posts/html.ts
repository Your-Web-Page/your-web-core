/** HTML escaping and URL sanitization helpers for post email rendering. */

/** Map of reserved HTML characters to their entity equivalents. */
const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escape HTML special characters in a value for safe attribute or text interpolation. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => entities[character] || character);
}

/**
 * Resolve a URL against `base`, allowing only http(s), mailto, and tel schemes.
 * @param value - Raw URL string to validate.
 * @param base - Fallback base URL for relative paths or invalid values.
 */
export function safeUrl(value: unknown, base: string): string {
  const raw = String(value || '');
  if (!raw.trim()) return base;
  if (/^(mailto:|tel:)/i.test(raw)) return raw;

  try {
    const url = new URL(raw, base);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : base;
  } catch {
    return base;
  }
}
