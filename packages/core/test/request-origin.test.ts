import assert from 'node:assert/strict';
import test from 'node:test';
import { isAllowedRequestOrigin } from '../src/lib/http/get-url.js';

function request(origin: string): Request {
  return new Request('https://example.com/api/core/publishing/preview', {
    headers: { origin },
    method: 'POST',
  });
}

test('the publishing origin check accepts only configured origins', () => {
  const env = process.env as Record<string, string | undefined>;
  const previousUrl = env.NEXT_PUBLIC_SERVER_URL;
  const previousNodeEnv = env.NODE_ENV;

  try {
    env.NEXT_PUBLIC_SERVER_URL = 'https://example.com';

    env.NODE_ENV = 'production';
    assert.equal(isAllowedRequestOrigin(request('https://example.com')), true);
    assert.equal(isAllowedRequestOrigin(request('http://127.0.0.1:3001')), false);
    assert.equal(isAllowedRequestOrigin(request('https://evil.example')), false);

    // The local admin runs on a loopback port while the site URL stays public.
    env.NODE_ENV = 'development';
    assert.equal(isAllowedRequestOrigin(request('http://127.0.0.1:3001')), true);
    assert.equal(isAllowedRequestOrigin(request('http://localhost:3001')), true);
    assert.equal(isAllowedRequestOrigin(request('https://evil.example')), false);
  } finally {
    if (previousUrl === undefined) delete env.NEXT_PUBLIC_SERVER_URL;
    else env.NEXT_PUBLIC_SERVER_URL = previousUrl;
    if (previousNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = previousNodeEnv;
  }
});
