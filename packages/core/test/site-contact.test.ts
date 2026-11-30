import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatPostalAddress,
  normalizeEmailAddress,
  resolveContact,
  telHref,
} from '../src/lib/site/contact.js';

test('phone hrefs normalise North American numbers', () => {
  assert.equal(telHref('902.315.3691'), 'tel:+19023153691');
  assert.equal(telHref('+1 902-315-3691'), 'tel:+19023153691');
  assert.equal(telHref('1 902 315 3691'), 'tel:+19023153691');
  assert.equal(telHref('(902) 315-3691'), 'tel:+19023153691');
  assert.equal(telHref('555-0100'), 'tel:5550100');
  assert.equal(telHref(''), 'tel:');
});

test('normalizeEmailAddress lowercases and trims only strings', () => {
  assert.equal(normalizeEmailAddress('  ADA@Example.CA '), 'ada@example.ca');
  assert.equal(normalizeEmailAddress(null), '');
  assert.equal(normalizeEmailAddress(123), '');
});

test('postal addresses use structured Settings fields with fallbacks', () => {
  assert.equal(
    formatPostalAddress({
      streetNumber: '44',
      streetAddress: 'Beach Grove Rd #3',
      city: 'Charlottetown',
      province: 'Prince Edward Island',
      provinceCode: 'PE',
      postalCode: 'C1E 1Y5',
    }),
    '44 Beach Grove Rd #3, Charlottetown, PE C1E 1Y5',
  );
  assert.equal(
    formatPostalAddress({ streetAddress: '1 Main St', city: 'Charlottetown' }),
    '1 Main St, Charlottetown',
  );
  assert.equal(
    formatPostalAddress({ street: 'Legacy Street', city: 'Charlottetown' }),
    'Legacy Street, Charlottetown',
  );
  assert.equal(
    formatPostalAddress({ city: 'Charlottetown', province: 'Prince Edward Island' }),
    'Charlottetown, Prince Edward Island',
  );
  assert.equal(formatPostalAddress(null), '');
  assert.equal(formatPostalAddress([]), '');
  assert.equal(formatPostalAddress('44 Beach Grove Rd'), '');
});

test('contact details come from macros and seeded location only', () => {
  const contact = resolveContact(
    {
      email: { key: 'email', value: ' HELLO@EXAMPLE.CA ' },
      phone: { key: 'phone', value: '902-555-0100', url: 'tel:+19025550100' },
      address: { key: 'address', value: ' 44 Beach Grove Road ' },
      hours: { key: 'hours', value: ' By appointment ' },
    },
    { city: 'Ignored' },
  );

  assert.deepEqual(contact, {
    email: 'hello@example.ca',
    phone: '902-555-0100',
    phoneHref: 'tel:+19025550100',
    schemaTelephone: '+19025550100',
    address: '44 Beach Grove Road',
    hours: 'By appointment',
  });
});

test('contact details derive a tel href and fall back to the Settings address', () => {
  const fallback = resolveContact(
    { phone: { key: 'phone', value: '902 555 0100' } },
    {
      streetNumber: '44',
      streetAddress: 'Beach Grove Rd #3',
      city: 'Charlottetown',
      provinceCode: 'PE',
      postalCode: 'C1E 1Y5',
    },
  );

  assert.equal(fallback.phoneHref, 'tel:+19025550100');
  assert.equal(fallback.schemaTelephone, '+19025550100');
  assert.equal(fallback.address, '44 Beach Grove Rd #3, Charlottetown, PE C1E 1Y5');
  assert.equal(fallback.email, '');
  assert.equal(fallback.hours, '');
});

test('a non-tel macro URL does not become the phone href', () => {
  const contact = resolveContact({
    phone: { key: 'phone', value: '902-555-0100', url: 'https://example.ca/call' },
    email: { key: 'email', value: 'info@example.ca', url: 'mailto:info@example.ca' },
  });

  assert.equal(contact.phoneHref, 'tel:+19025550100');
  assert.equal(contact.email, 'info@example.ca');
  assert.equal(contact.address, '');
});

test('empty macros resolve to empty contact details', () => {
  assert.deepEqual(resolveContact({}), {
    email: '',
    phone: '',
    phoneHref: '',
    schemaTelephone: '',
    address: '',
    hours: '',
  });
});
