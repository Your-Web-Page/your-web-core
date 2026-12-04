/**
 * Public health/readiness endpoint.
 *
 * This route answers whether the site can serve requests and whether its
 * optional integrations are configured. It deliberately exposes only booleans
 * and a latency number: never connection strings, counts, environment values,
 * provider errors or stack traces.
 */
import { type NextRequest, NextResponse } from 'next/server';
import { createRequire } from 'node:module';
import { getPayloadClient } from '../../cms/client.js';
import { legacyMockCleanupFailed } from '../../social/cleanup.js';
import { socialSecret } from '../../social/secrets.js';

/** How long a healthy report is reused before the database is probed again. */
export const HEALTH_CACHE_MS = 30_000;
/** The database probe is capped so a hung connection cannot hang a monitor. */
export const HEALTH_TIMEOUT_MS = 3_000;

type Env = Record<string, string | undefined>;

export type HealthConfigurationCheck = {
  ok: boolean;
  configured: boolean;
};

export type HealthReport = {
  status: 'ok' | 'degraded';
  version: string;
  uptimeSeconds: number;
  timestamp: string;
  checks: {
    database: { ok: boolean; latencyMs: number };
    storage: HealthConfigurationCheck;
    email: HealthConfigurationCheck;
    social: HealthConfigurationCheck;
    webhooks: HealthConfigurationCheck;
  };
};

type PayloadLoader = () => Promise<{
  count: (args: {
    collection: 'users';
    overrideAccess: true;
  }) => Promise<unknown>;
}>;

/** Read a trimmed environment value without interpreting it. */
function envValue(env: Env, name: string): string {
  const value = env[name];
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * The package version if npm provides it at runtime. Reading package.json from
 * a built ESM package is brittle across bundlers, so an unknown version is
 * preferable to a build-time import that breaks consumers.
 */
export function healthVersion(env: Env = process.env): string {
  const fromEnv = envValue(env, 'npm_package_version');
  if (fromEnv) return fromEnv;
  try {
    const manifest = createRequire(import.meta.url)('../../../../package.json') as {
      version?: unknown;
    };
    return typeof manifest.version === 'string' && manifest.version.trim()
      ? manifest.version.trim()
      : 'unknown';
  } catch {
    return 'unknown';
  }
}

/**
 * Report optional integrations.
 *
 * `ok` means "operational or deliberately absent". Missing object storage,
 * SMTP or social publishing credentials is a configuration choice, not an
 * outage, so only the database can make the overall status degraded.
 */
export function healthConfiguration(env: Env = process.env): {
  storage: HealthConfigurationCheck;
  email: HealthConfigurationCheck;
  social: HealthConfigurationCheck;
  webhooks: HealthConfigurationCheck;
} {
  return {
    storage: {
      ok: true,
      configured: Boolean(envValue(env, 'S3_BUCKET')),
    },
    email: {
      ok: true,
      configured: Boolean(envValue(env, 'SMTP_HOST')),
    },
    social: {
      // Configuration only: whether the one-time cleanup succeeded is runtime
      // state, applied in `buildHealthReport`.
      ok: true,
      // The token key is what lets the site store a provider token, whether it
      // comes from the deployment environment or from Social publishing. Each
      // provider still needs its own app credentials before it can connect.
      configured: Boolean(envValue(env, 'SOCIAL_TOKEN_KEY')) || Boolean(socialSecret('SOCIAL_TOKEN_KEY')),
    },
    webhooks: {
      ok: true,
      configured: Boolean(envValue(env, 'WEBHOOK_SECRET')),
    },
  };
}

/** Run a promise against a hard timeout without leaking the timeout timer. */
async function withTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Health check timed out.')), timeoutMs);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Probe the database with one cheap count.
 *
 * Never throws: a failed or timed-out query is a degraded check, so the route
 * can still answer with a useful 503 instead of a framework error page.
 */
export async function checkDatabase(
  load: PayloadLoader = async () => getPayloadClient(),
  timeoutMs = HEALTH_TIMEOUT_MS,
): Promise<{ ok: boolean; latencyMs: number }> {
  const startedAt = Date.now();
  try {
    const payload = await load();
    await withTimeout(
      payload.count({ collection: 'users', overrideAccess: true }),
      timeoutMs,
    );
    return { ok: true, latencyMs: Math.max(0, Date.now() - startedAt) };
  } catch {
    return {
      ok: false,
      latencyMs: Math.max(0, Math.min(Date.now() - startedAt, timeoutMs)),
    };
  }
}

/** Build one report. Pure apart from the injected database loader and clock. */
export async function buildHealthReport(args: {
  load?: PayloadLoader;
  env?: Env;
  now?: number;
  uptimeSeconds?: number;
} = {}): Promise<HealthReport> {
  const database = await checkDatabase(args.load);
  const checks = healthConfiguration(args.env);
  // A failed mock-mode cleanup keeps social reads closed on purpose, so
  // monitoring must see the degraded state instead of a configured site.
  checks.social = { ...checks.social, ok: !legacyMockCleanupFailed() };
  const healthy = database.ok && Object.values(checks).every((check) => check.ok);
  return {
    status: healthy ? 'ok' : 'degraded',
    version: healthVersion(args.env),
    uptimeSeconds: Math.max(0, Math.floor(args.uptimeSeconds ?? process.uptime())),
    timestamp: new Date(args.now ?? Date.now()).toISOString(),
    checks: {
      database,
      ...checks,
    },
  };
}

// A healthy report is cheap to reuse for a few seconds. Failures are never
// cached, so a recovering database is visible on the next request.
let cachedReport: { at: number; report: HealthReport } | null = null;
let inFlight: Promise<HealthReport> | null = null;

/** Return a cached healthy report or probe once, sharing a concurrent probe. */
export async function getHealthReport(): Promise<HealthReport> {
  if (cachedReport && Date.now() - cachedReport.at < HEALTH_CACHE_MS) {
    return cachedReport.report;
  }
  if (inFlight) return inFlight;

  inFlight = buildHealthReport()
    .then((report) => {
      cachedReport = report.status === 'ok' ? { at: Date.now(), report } : null;
      return report;
    })
    .catch(() => {
      cachedReport = null;
      return buildHealthReport({
        load: async () => {
          throw new Error('Health check unavailable.');
        },
      });
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

/** Test-only reset for the module cache. */
export function resetHealthCache(): void {
  cachedReport = null;
  inFlight = null;
}

/** GET `/api/core/health`. */
export async function GET(_request: NextRequest): Promise<Response> {
  const report = await getHealthReport();
  return NextResponse.json(report, {
    status: report.status === 'ok' ? 200 : 503,
    headers: {
      'Cache-Control': 'no-store, max-age=0',
      Vary: 'Cookie',
    },
  });
}
