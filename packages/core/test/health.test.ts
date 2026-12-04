/** Unit tests for the public health endpoint's shape and configuration flags. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HEALTH_CACHE_MS,
  HEALTH_TIMEOUT_MS,
  buildHealthReport,
  checkDatabase,
  healthConfiguration,
  healthVersion,
} from '../src/lib/http/routes/health';
import {
  removeLegacyMockConnections,
  resetLegacyMockCleanupState,
} from '../src/lib/social/cleanup';

const NOW = Date.parse('2026-12-03T20:00:00.000Z');

function workingLoader() {
  return async () => ({
    count: async () => ({ totalDocs: 1 }),
  });
}

test('health configuration distinguishes optional integrations from outages', () => {
  const configured = healthConfiguration({
    S3_BUCKET: 'media',
    SMTP_HOST: 'smtp.example.com',
    SOCIAL_TOKEN_KEY: 'a-long-secret',
    WEBHOOK_SECRET: 'a-webhook-secret',
  });
  assert.deepEqual(configured, {
    storage: { ok: true, configured: true },
    email: { ok: true, configured: true },
    social: { ok: true, configured: true },
    webhooks: { ok: true, configured: true },
  });

  const absent = healthConfiguration({});
  assert.deepEqual(absent, {
    storage: { ok: true, configured: false },
    email: { ok: true, configured: false },
    social: { ok: true, configured: false },
    webhooks: { ok: true, configured: false },
  });

  assert.equal(
    healthConfiguration({}).social.configured,
    false,
    'social publishing without a token key is not configured',
  );
  assert.equal(
    healthConfiguration({ SOCIAL_TOKEN_KEY: 'secret' }).social.configured,
    true,
    'the token key alone configures social publishing',
  );
  assert.equal(
    healthConfiguration({ S3_BUCKET: '  ', SMTP_HOST: '\t' }).storage.configured,
    false,
    'whitespace-only values are absent',
  );
});

test('health version uses npm metadata and falls back safely', () => {
  assert.equal(healthVersion({ npm_package_version: '0.31.1' }), '0.31.1');
  // Outside a package script npm_package_version is absent; the endpoint then
  // uses this package's own manifest instead of reporting an empty version.
  assert.match(healthVersion({ npm_package_version: '  ' }), /^\d+\.\d+\.\d+/);
  assert.match(healthVersion({}), /^\d+\.\d+\.\d+/);
});

test('a healthy report has the public shape and no configuration values', async () => {
  const report = await buildHealthReport({
    load: workingLoader(),
    env: {
      npm_package_version: '0.31.1',
      S3_BUCKET: 'private-bucket-name',
      SMTP_HOST: 'smtp.internal.example',
      SOCIAL_TOKEN_KEY: 'never-expose-this-token',
      WEBHOOK_SECRET: 'never-expose-this-secret',
    },
    now: NOW,
    uptimeSeconds: 42.9,
  });

  assert.deepEqual(report, {
    status: 'ok',
    version: '0.31.1',
    uptimeSeconds: 42,
    timestamp: '2026-12-03T20:00:00.000Z',
    checks: {
      database: { ok: true, latencyMs: report.checks.database.latencyMs },
      storage: { ok: true, configured: true },
      email: { ok: true, configured: true },
      social: { ok: true, configured: true },
      webhooks: { ok: true, configured: true },
    },
  });
  assert.equal(typeof report.checks.database.latencyMs, 'number');
  assert.ok(report.checks.database.latencyMs >= 0);
  assert.deepEqual(Object.keys(report.checks.database), ['ok', 'latencyMs']);

  const serialized = JSON.stringify(report);
  for (const value of [
    'private-bucket-name',
    'smtp.internal.example',
    'never-expose-this-token',
    'never-expose-this-secret',
    'smtp.example.com',
  ]) {
    assert.equal(serialized.includes(value), false);
  }
});

test('a failed database check degrades the report without failing the request', async () => {
  const report = await buildHealthReport({
    load: async () => {
      throw new Error('connection string leaked here');
    },
    env: {},
    now: NOW,
    uptimeSeconds: 1,
  });

  assert.equal(report.status, 'degraded');
  assert.equal(report.checks.database.ok, false);
  assert.equal(report.checks.storage.ok, true);
  assert.equal(report.checks.storage.configured, false);
  assert.equal(report.checks.email.ok, true);
  assert.equal(report.checks.social.ok, true);
  assert.equal(JSON.stringify(report).includes('connection string leaked here'), false);
});

test('a failed mock cleanup degrades the health report', async () => {
  await removeLegacyMockConnections({
    db: {},
    logger: { error: () => {} },
  } as never);
  const report = await buildHealthReport({
    load: workingLoader(),
    env: { SOCIAL_TOKEN_KEY: 'secret' },
    now: NOW,
    uptimeSeconds: 1,
  });

  assert.equal(report.status, 'degraded');
  assert.equal(report.checks.social.ok, false);
  assert.equal(report.checks.social.configured, true);
  assert.equal(report.checks.database.ok, true);
  resetLegacyMockCleanupState();
});

test('a rejected count degrades the database check', async () => {
  const result = await checkDatabase(async () => ({
    count: async () => {
      throw new Error('database offline');
    },
  }));
  assert.equal(result.ok, false);
  assert.ok(result.latencyMs >= 0);
});

test('the database probe is bounded even when the driver never answers', async () => {
  const result = await checkDatabase(
    async () => ({
      count: () => new Promise(() => undefined),
    }),
    15,
  );
  assert.equal(result.ok, false);
  assert.ok(result.latencyMs <= 100);
});

test('the cache and probe limits stay at their documented values', () => {
  assert.equal(HEALTH_CACHE_MS, 30_000);
  assert.equal(HEALTH_TIMEOUT_MS, 3_000);
});
