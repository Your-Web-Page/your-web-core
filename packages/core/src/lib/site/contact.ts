/** Module for contact (lib/site/contact.ts). */
import type { MacroMap } from '../macros/macros.js';

/** Trim and lowercase an email address, returning `''` for non-strings. */
export function normalizeEmailAddress(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/** Convert a human-readable phone number into a `tel:` href. Handles North American numbers with
 * country code, dots, dashes, spaces, and parentheses. */
export function telHref(value: string): string {
  const digits = value.replace(/\D/g, '');
  const national = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  return national.length === 10 ? `tel:+1${national}` : `tel:${digits}`;
}

/** ResolvedContact interface. */
export interface ResolvedContact {
  email: string;
  phone: string;
  phoneHref: string;
  schemaTelephone: string;
  address: string;
  hours: string;
}

/** Build a display address from the structured Settings location group. */
export function formatPostalAddress(location: unknown): string {
  if (!location || typeof location !== 'object' || Array.isArray(location)) return '';
  const value = location as Record<string, unknown>;
  const text = (input: unknown) => (typeof input === 'string' ? input.trim() : '');

  const street = [text(value.streetNumber), text(value.streetAddress) || text(value.street)]
    .filter(Boolean)
    .join(' ');
  const region = [
    text(value.provinceCode) || text(value.province),
    text(value.postalCode),
  ]
    .filter(Boolean)
    .join(' ');
  const cityLine = [text(value.city), region].filter(Boolean).join(', ');

  return [street, cityLine].filter(Boolean).join(', ');
}

/**
 * Contact details are content: the seeded phone, email, address and hours
 * macros are the only source. The structured Settings address is used when
 * the address macro has not been filled in.
 */
export function resolveContact(macros: MacroMap, location?: unknown): ResolvedContact {
  const email = normalizeEmailAddress(macros.email?.value);
  const phone = macros.phone?.value?.trim() ?? '';
  const address = macros.address?.value?.trim() || formatPostalAddress(location);
  const hours = macros.hours?.value?.trim() ?? '';
  const macroPhoneHref = macros.phone?.url?.trim();
  const phoneHref =
    macroPhoneHref && /^tel:/i.test(macroPhoneHref)
      ? macroPhoneHref
      : phone
        ? telHref(phone)
        : '';
  const schemaTelephone = phone ? telHref(phone).replace(/^tel:/i, '') : '';

  return { email, phone, phoneHref, schemaTelephone, address, hours };
}
