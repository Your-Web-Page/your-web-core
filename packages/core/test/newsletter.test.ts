/** Newsletter token, state and export tests. No database or network is used. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NEWSLETTER_CONFIRMATION_TTL_MS,
  createConfirmationToken,
  createUnsubscribeToken,
  isNewsletterEmail,
  normalizeEmail,
  verifyConfirmationToken,
  verifyUnsubscribeToken,
} from '../src/lib/newsletter/tokens';
import {
  allowNewsletterAttempt,
  confirmationEmail,
  csvCell,
  recordSignup,
  resetNewsletterRateLimit,
  signupAction,
  subscribersCsv,
} from '../src/lib/newsletter/subscription';
import type { Payload } from 'payload';
import { hasNewsletterCollection } from '../src/lib/http/routes/newsletter';

process.env.PAYLOAD_SECRET = 'newsletter-test-secret-that-is-long-enough';

test('a site that filters the newsletter collection out does not mount it', () => {
  // your-web-page runs its own newsletter and filters this collection out, so
  // core's routes must answer 404 there instead of a 503.
  assert.equal(hasNewsletterCollection({ 'newsletter-subscribers': {} }), true);
  assert.equal(hasNewsletterCollection({ users: {}, posts: {} }), false);
  assert.equal(hasNewsletterCollection(undefined), false);
});

test('addresses are normalized and checked before storage', () => {
  assert.equal(normalizeEmail('  Person@Example.COM '), 'person@example.com');
  assert.equal(normalizeEmail(undefined), '');
  assert.equal(isNewsletterEmail('person@example.com'), true);
  assert.equal(isNewsletterEmail('person+tag@example.co.uk'), true);
  assert.equal(isNewsletterEmail('not-an-email'), false);
  assert.equal(isNewsletterEmail('a@b'), false);
  assert.equal(isNewsletterEmail('a@b.c'), true);
  assert.equal(isNewsletterEmail('a @b.com'), false);
});

test('confirmation tokens are signed, bound to the address and expire', () => {
  const issued = Date.UTC(2026, 11, 1, 12, 0, 0);
  const token = createConfirmationToken('Person@Example.com', issued);
  assert.deepEqual(verifyConfirmationToken(token, issued + 1000), {
    email: 'person@example.com',
  });
  assert.deepEqual(
    verifyConfirmationToken(token, issued + NEWSLETTER_CONFIRMATION_TTL_MS),
    { email: 'person@example.com' },
  );
  assert.equal(
    verifyConfirmationToken(token, issued + NEWSLETTER_CONFIRMATION_TTL_MS + 1),
    null,
  );
  const tampered = token.split('.');
  tampered[3] = `${tampered[3].slice(0, -1)}${tampered[3].endsWith('A') ? 'B' : 'A'}`;
  assert.equal(verifyConfirmationToken(tampered.join('.'), issued), null);
  assert.equal(verifyConfirmationToken(createUnsubscribeToken('person@example.com'), issued), null);
  assert.equal(verifyConfirmationToken(null, issued), null);
});

test('a confirmation token cannot come from the future beyond clock skew', () => {
  const issued = Date.UTC(2026, 11, 1, 12, 0, 0);
  const token = createConfirmationToken('person@example.com', issued);
  assert.ok(verifyConfirmationToken(token, issued - 5 * 60 * 1000));
  assert.equal(verifyConfirmationToken(token, issued - 5 * 60 * 1000 - 1), null);
});

test('unsubscribe tokens never expire and reject tampering', () => {
  const token = createUnsubscribeToken('Person@Example.com');
  assert.deepEqual(verifyUnsubscribeToken(token), { email: 'person@example.com' });
  const tampered = token.split('.');
  tampered[2] = `${tampered[2].slice(0, -1)}${tampered[2].endsWith('A') ? 'B' : 'A'}`;
  assert.equal(verifyUnsubscribeToken(tampered.join('.')), null);
  assert.equal(verifyUnsubscribeToken(createConfirmationToken('person@example.com')), null);
  assert.equal(verifyUnsubscribeToken(''), null);
});

test('only a confirmed subscriber skips the double opt-in step', () => {
  assert.equal(signupAction(undefined), 'pending');
  assert.equal(signupAction('pending'), 'pending');
  assert.equal(signupAction('unsubscribed'), 'pending');
  assert.equal(signupAction('subscribed'), 'subscribed');
});

test('an unsubscribed address restarts at pending and a subscriber is left alone', async () => {
  const rows: any[] = [
    { id: '1', email: 'old@example.com', status: 'unsubscribed', confirmedAt: '2026-01-01' },
    { id: '2', email: 'member@example.com', status: 'subscribed', confirmedAt: '2026-02-01' },
  ];
  let updates = 0;
  let creates = 0;
  const payload = {
    find: async ({ where }: any) => ({
      docs: rows.filter((row) => row.email === where.email.equals),
    }),
    update: async ({ id, data }: any) => {
      updates += 1;
      const row = rows.find((entry) => String(entry.id) === String(id));
      Object.assign(row, data);
      return row;
    },
    create: async ({ data }: any) => {
      creates += 1;
      const row = { id: String(rows.length + 1), ...data };
      rows.push(row);
      return row;
    },
  } as unknown as Payload;

  const restarted = await recordSignup(payload, {
    email: 'OLD@example.com ',
    name: 'Returning reader',
    source: 'footer',
  });
  assert.equal(restarted.action, 'pending');
  assert.equal(restarted.subscriber.status, 'pending');
  assert.equal(restarted.subscriber.confirmedAt, null);
  assert.ok(restarted.subscriber.consentAt);
  assert.equal(updates, 1);

  const member = await recordSignup(payload, { email: 'member@example.com' });
  assert.equal(member.action, 'subscribed');
  assert.equal(member.subscriber.status, 'subscribed');
  assert.equal(updates, 1);

  const fresh = await recordSignup(payload, { email: 'new@example.com', source: 'footer' });
  assert.equal(fresh.action, 'pending');
  assert.equal(fresh.subscriber.status, 'pending');
  assert.equal(fresh.subscriber.email, 'new@example.com');
  assert.equal(creates, 1);
});

test('subscribe attempts are limited per key and reset after a minute', () => {
  resetNewsletterRateLimit();
  const now = 1_000_000;
  for (let index = 0; index < 5; index += 1) {
    assert.equal(allowNewsletterAttempt('client-a', now), true);
  }
  assert.equal(allowNewsletterAttempt('client-a', now), false);
  assert.equal(allowNewsletterAttempt('client-b', now), true);
  assert.equal(allowNewsletterAttempt('client-a', now + 60_000), true);
});

test('CSV cells quote commas, quotes and newlines and block formulas', () => {
  assert.equal(csvCell('plain'), '"plain"');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell('a\nb'), '"a\nb"');
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('+1'), `"'+1"`);
  const csv = subscribersCsv([
    {
      email: 'person@example.com',
      name: 'A, "Person"',
      source: 'footer',
      confirmedAt: '2026-12-01T00:00:00.000Z',
    },
  ]);
  assert.match(csv, /^"email","name","source","confirmedAt"/);
  assert.match(csv, /"A, ""Person"""/);
  assert.match(csv, /\r\n$/);
});

test('the confirmation email escapes the brand and carries both signed links', () => {
  const message = confirmationEmail({
    brand: '<b>Your Seamstress</b>',
    email: 'person@example.com',
    confirmUrl: 'https://example.com/api/core/newsletter/confirm?token=a&b=1',
    unsubscribeUrl: 'https://example.com/api/core/newsletter/unsubscribe?token=u',
  });
  assert.match(message.subject, /Confirm your subscription/);
  assert.match(message.html, /&lt;b&gt;Your Seamstress&lt;\/b&gt;/);
  assert.match(message.html, /token=a&amp;b=1/);
  assert.match(message.html, /newsletter\/unsubscribe/);
  assert.match(message.text, /Unsubscribe:/);
  assert.match(message.text, /expires in seven days/i);
});