import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { confirm, confirmPost } from '../src/lib/http/routes/newsletter';
import { createConfirmationToken } from '../src/lib/newsletter/tokens';

process.env.PAYLOAD_SECRET = 'newsletter-confirm-test-secret-that-is-long-enough';

const ORIGIN = 'http://127.0.0.1:3010';

function request(path: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  return new NextRequest(`${ORIGIN}/api/core/newsletter/confirm${path}`, init);
}

test('confirmation GET shows a POST form and does not consume consent', async () => {
  const token = createConfirmationToken('nobody@example.com');
  const response = await confirm(request(`?token=${encodeURIComponent(token)}`));
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Confirm subscription/);
  assert.match(html, /method="post" action="\/api\/core\/newsletter\/confirm"/);
  assert.match(html, new RegExp(`name="token" value="${token.replace('.', '\.')}"`));
});

test('the confirmation page takes its list name from the site, not core copy', async () => {
  const token = createConfirmationToken('nobody@example.com');
  const response = await confirm(request(`?token=${encodeURIComponent(token)}`));
  assert.equal(response.status, 200);
  const html = await response.text();
  // The feed section's Settings label names the list ("Threads" here), so the
  // page must not fall back to a hardcoded word of its own.
  assert.doesNotMatch(html, /Newsletter/);
});

test('confirmation POST requires a same-origin request', async () => {
  const body = new URLSearchParams({ token: 'bad-token' }).toString();
  const same = await confirmPost(
    request('', {
      method: 'POST',
      headers: {
        host: '127.0.0.1:3010',
        origin: ORIGIN,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body,
    }),
  );
  assert.equal(same.status, 400, 'an invalid token reaches token validation');

  const cross = await confirmPost(
    request('', {
      method: 'POST',
      headers: {
        host: '127.0.0.1:3010',
        origin: 'https://evil.example',
        'sec-fetch-site': 'cross-site',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body,
    }),
  );
  assert.equal(cross.status, 403, 'a cross-site request is blocked before parsing');
});
