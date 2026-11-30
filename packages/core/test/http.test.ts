import assert from 'node:assert/strict';
import test from 'node:test';
import { requireEnv } from '../src/lib/http/env.js';
import { getAllowedOrigins, getServerSideURL } from '../src/lib/http/get-url.js';
import { getRequestOrigin } from '../src/lib/http/request-origin.js';
import {
  isValidEmail,
  isValidOptionalUrl,
  validateContactPayload,
  validateStartProjectPayload,
} from '../src/lib/http/validation.js';

/** Run a test body with selected environment values, restoring them afterwards. */
function withEnv<T>(values: Record<string, string | undefined>, run: () => T): T {
  const previous = new Map<string, string | undefined>();
  for (const [name, value] of Object.entries(values)) {
    previous.set(name, process.env[name]);
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    return run();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

function requestWith(headers: Record<string, string>, origin = 'https://yourseamstress.ca') {
  return {
    headers: new Headers(headers),
    nextUrl: { origin, protocol: 'https:' },
  } as never;
}

test('requireEnv returns trimmed values and rejects missing variables', () =>
  withEnv({ TEST_REQUIRED_VALUE: '  configured  ' }, () => {
    assert.equal(requireEnv('TEST_REQUIRED_VALUE'), 'configured');

    delete process.env.TEST_REQUIRED_VALUE;
    assert.throws(() => requireEnv('TEST_REQUIRED_VALUE'), /is required/);

    process.env.TEST_REQUIRED_VALUE = '   ';
    assert.throws(() => requireEnv('TEST_REQUIRED_VALUE'), /is required/);
  }));

test('server URL comes only from NEXT_PUBLIC_SERVER_URL', () =>
  withEnv({ NODE_ENV: 'production', NEXT_PUBLIC_SERVER_URL: 'https://yourseamstress.ca/' }, () => {
    assert.equal(getServerSideURL(), 'https://yourseamstress.ca');
    assert.ok(getAllowedOrigins().includes('https://yourseamstress.ca'));

    delete process.env.NEXT_PUBLIC_SERVER_URL;
    assert.equal(getServerSideURL(), '');
    assert.deepEqual(getAllowedOrigins(), []);
  }));

test('development origins allow the local admin and API requests', () =>
  withEnv({ NODE_ENV: 'development', PORT: '4567', NEXT_PUBLIC_SERVER_URL: undefined }, () => {
    const origins = getAllowedOrigins();
    assert.ok(origins.includes('http://localhost:3001'));
    assert.ok(origins.includes('http://127.0.0.1:3001'));
    assert.ok(origins.includes('http://localhost:4567'));
  }));

test('production origins exclude loopback hosts', () =>
  withEnv({ NODE_ENV: 'production', PORT: '4567', NEXT_PUBLIC_SERVER_URL: 'https://yourseamstress.ca' }, () => {
    const origins = getAllowedOrigins();
    assert.ok(origins.includes('https://yourseamstress.ca'));
    assert.equal(origins.includes('http://localhost:3001'), false);
    assert.equal(origins.includes('http://localhost:4567'), false);
  }));

test('request origins use allow-listed forwarded hosts', () =>
  withEnv({ NODE_ENV: 'production', NEXT_PUBLIC_SERVER_URL: 'https://yourseamstress.ca' }, () => {
    assert.equal(
      getRequestOrigin(
        requestWith({
          host: 'internal:3001',
          'x-forwarded-host': 'yourseamstress.ca, proxy.internal',
          'x-forwarded-proto': 'https',
        }),
      ),
      'https://yourseamstress.ca',
    );

    assert.equal(
      getRequestOrigin(requestWith({ host: 'evil.example.com', 'x-forwarded-proto': 'https' })),
      'https://yourseamstress.ca',
    );

    assert.equal(
      getRequestOrigin(requestWith({ host: 'localhost:3001', 'x-forwarded-proto': 'http' }, 'http://localhost:3001')),
      'https://yourseamstress.ca',
    );
  }));

test('request origins keep the loopback host in development', () =>
  withEnv({ NODE_ENV: 'development', NEXT_PUBLIC_SERVER_URL: 'https://yourseamstress.ca' }, () => {
    assert.equal(
      getRequestOrigin(requestWith({ host: 'localhost:3001', 'x-forwarded-proto': 'http' })),
      'http://localhost:3001',
    );
  }));

test('request origins fall back to the request origin without a site URL', () =>
  withEnv({ NODE_ENV: 'production', NEXT_PUBLIC_SERVER_URL: undefined }, () => {
    assert.equal(
      getRequestOrigin(requestWith({ host: 'unknown.example.com' }, 'http://127.0.0.1:3001')),
      'http://127.0.0.1:3001',
    );
  }));

test('email and optional URL validation reject unsafe values', () => {
  assert.equal(isValidEmail(' ada@example.ca '), true);
  assert.equal(isValidEmail('ada@example'), false);
  assert.equal(isValidEmail('ada @example.ca'), false);
  assert.equal(isValidOptionalUrl(''), true);
  assert.equal(isValidOptionalUrl('   '), true);
  assert.equal(isValidOptionalUrl('https://example.ca'), true);
  assert.equal(isValidOptionalUrl('http://example.ca'), true);
  assert.equal(isValidOptionalUrl('ftp://example.ca'), false);
  assert.equal(isValidOptionalUrl('example.ca'), false);
});

test('contact payloads trim values, flag the honeypot and report field errors', () => {
  const valid = validateContactPayload({
    name: '  Ada  ',
    email: ' ADA@Example.CA ',
    type: 'alterations',
    message: '  Hem please  ',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.honeypotTriggered, false);
  assert.deepEqual(valid.errors, {});
  assert.equal(valid.sanitized.name, 'Ada');
  assert.equal(valid.sanitized.email, 'ADA@Example.CA');
  assert.equal(valid.sanitized.message, 'Hem please');
  assert.equal(valid.sanitized.company_website, '');

  const honeypot = validateContactPayload({ name: 'Ada', company_website: 'https://spam.example' });
  assert.equal(honeypot.honeypotTriggered, true);
  assert.equal(honeypot.valid, true);

  const invalid = validateContactPayload({ email: 'not-an-email' });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.errors.name, 'Please fill in this field.');
  assert.equal(invalid.errors.email, 'Please enter a valid email address.');
  assert.equal(invalid.errors.type, 'Please fill in this field.');
  assert.equal(invalid.errors.message, 'Please fill in this field.');
});

test('start-project payloads validate the optional site URL and list fields', () => {
  const valid = validateStartProjectPayload({
    biz: ' Shop ',
    yname: ' Ada ',
    email: 'ada@example.ca',
    site: 'https://shop.example.ca',
    goals: ' More bookings ',
    pages: [' Home ', '', 'About'],
    features: 'not-a-list' as never,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.sanitized.biz, 'Shop');
  assert.deepEqual(valid.sanitized.pages, ['Home', 'About']);
  assert.deepEqual(valid.sanitized.features, []);
  assert.equal(valid.sanitized.goals, 'More bookings');

  const badSite = validateStartProjectPayload({
    biz: 'Shop',
    yname: 'Ada',
    email: 'ada@example.ca',
    site: 'shop.example.ca',
    goals: 'More bookings',
  });
  assert.equal(badSite.valid, false);
  assert.equal(badSite.errors.site, 'Please include https:// or http:// for your website URL.');

  const honeypot = validateStartProjectPayload({ company_website: 'https://spam.example' });
  assert.equal(honeypot.honeypotTriggered, true);
  assert.equal(honeypot.valid, true);
});
