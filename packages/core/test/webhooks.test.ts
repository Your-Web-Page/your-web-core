import assert from 'node:assert/strict';
import test from 'node:test';
import type { CollectionConfig, Config, Payload } from 'payload';
import {
  buildWebhookPayload,
  webhookEventForChange,
  webhookEventForDelete,
  webhookSubscribes,
} from '../src/lib/webhooks/events';
import {
  signWebhookPayload,
  verifyWebhookSignature,
} from '../src/lib/webhooks/signature';
import {
  isSafeWebhookUrl,
  webhookUrlError,
  webhookUrlResolvedError,
} from '../src/lib/webhooks/url';
import { withWebhookHooks, withWebhookGlobalHooks, resetWebhookWarnings } from '../src/lib/webhooks/hooks';
import { runWebhookDelivery, withWebhookJobs } from '../src/lib/webhooks/jobs';

test('webhook signatures cover the exact body and reject tampering', () => {
  const raw = JSON.stringify({ event: 'entry.published', id: 'e1', data: { title: 'Coat' } });
  const signature = signWebhookPayload(raw, 'a-long-test-secret');
  assert.match(signature, /^sha256=[a-f0-9]{64}$/);
  assert.equal(verifyWebhookSignature(raw, signature, 'a-long-test-secret'), true);
  assert.equal(verifyWebhookSignature(`${raw} `, signature, 'a-long-test-secret'), false);
  const tampered = `${signature.slice(0, -1)}${signature.endsWith('0') ? '1' : '0'}`;
  assert.equal(verifyWebhookSignature(raw, tampered, 'a-long-test-secret'), false);
  assert.equal(verifyWebhookSignature(raw, signature, null), false);
  assert.equal(verifyWebhookSignature(raw, 'sha256=bad', 'a-long-test-secret'), false);
});

test('content changes map to the expected events without draft noise', () => {
  assert.equal(
    webhookEventForChange({ operation: 'create', doc: { id: '1', _status: 'draft' } }),
    'entry.created',
  );
  assert.equal(
    webhookEventForChange({
      operation: 'update',
      doc: { id: '1', _status: 'draft' },
      previousDoc: { id: '1', _status: 'draft' },
    }),
    null,
  );
  assert.equal(
    webhookEventForChange({
      operation: 'update',
      doc: { id: '1', _status: 'published' },
      previousDoc: { id: '1', _status: 'draft' },
    }),
    'entry.published',
  );
  assert.equal(
    webhookEventForChange({
      operation: 'update',
      doc: { id: '1', publishedAt: '2026-12-03T12:00:00.000Z' },
      previousDoc: { id: '1' },
    }),
    'entry.published',
  );
  assert.equal(
    webhookEventForChange({
      operation: 'update',
      doc: { id: '1', publishedAt: '2026-12-03T12:00:00.000Z' },
      previousDoc: { id: '1', publishedAt: '2026-12-01T12:00:00.000Z' },
    }),
    'entry.updated',
  );
  assert.equal(webhookEventForDelete(), 'entry.deleted');
  assert.equal(
    webhookSubscribes({ enabled: true, events: ['entry.published'] }, 'entry.published'),
    true,
  );
  assert.equal(
    webhookSubscribes({ enabled: false, events: ['entry.published'] }, 'entry.published'),
    false,
  );
});

test('webhook destinations allow only public HTTPS URLs', () => {
  assert.equal(isSafeWebhookUrl('https://hooks.example.com/content'), true);
  assert.equal(isSafeWebhookUrl('https://93.184.216.34/hook'), true);
  assert.equal(isSafeWebhookUrl('http://hooks.example.com/content'), false);
  assert.equal(isSafeWebhookUrl('https://localhost/hook'), false);
  assert.equal(isSafeWebhookUrl('https://hooks.local/hook'), false);
  assert.equal(isSafeWebhookUrl('https://hooks.internal/hook'), false);
  assert.equal(isSafeWebhookUrl('https://127.0.0.1/hook'), false);
  assert.equal(isSafeWebhookUrl('https://10.0.0.4/hook'), false);
  assert.equal(isSafeWebhookUrl('https://169.254.169.254/latest'), false);
  assert.equal(isSafeWebhookUrl('https://172.20.0.1/hook'), false);
  assert.equal(isSafeWebhookUrl('https://192.168.1.4/hook'), false);
  assert.equal(isSafeWebhookUrl('https://[::1]/hook'), false);
  assert.equal(isSafeWebhookUrl('https://[fc00::1]/hook'), false);
  assert.equal(isSafeWebhookUrl('https://[::ffff:127.0.0.1]/hook'), false);
  assert.equal(isSafeWebhookUrl('https://single-label/hook'), false);
  assert.match(webhookUrlError('http://example.com') ?? '', /HTTPS/);
  assert.match(webhookUrlError('https://user:pass@example.com') ?? '', /credentials/);
});

test('the delivery envelope carries identity, event and document data', () => {
  const payload = buildWebhookPayload({
    id: 'event-1',
    event: 'entry.published',
    collection: 'posts',
    documentId: 'post-1',
    createdAt: '2026-12-03T12:00:00.000Z',
    data: { id: 'post-1', title: 'A coat' },
  });
  assert.deepEqual(payload, {
    id: 'event-1',
    event: 'entry.published',
    createdAt: '2026-12-03T12:00:00.000Z',
    collection: 'posts',
    documentId: 'post-1',
    data: { id: 'post-1', title: 'A coat' },
  });
  assert.equal('global' in payload, false);
});

test('delivery re-checks DNS and refuses a public-looking private address', async () => {
  const privateLookup = async () => [{ address: '127.0.0.1', family: 4 }];
  assert.match(
    (await webhookUrlResolvedError('https://127.0.0.1.nip.io/hook', privateLookup)) ?? '',
    /private or loopback/,
  );
  assert.equal(
    await webhookUrlResolvedError('https://hooks.example.com/content', async () => [
      { address: '93.184.216.34', family: 4 },
    ]),
    null,
  );
  assert.match(
    (await webhookUrlResolvedError('https://hooks.example.com/content', async () => {
      throw new Error('ENOTFOUND');
    })) ?? '',
    /could not be resolved/,
  );
});

test('content hooks queue one delivery and never break a save without a secret', async (t) => {
  const originalSecret = process.env.WEBHOOK_SECRET;
  t.after(() => {
    if (originalSecret === undefined) delete process.env.WEBHOOK_SECRET;
    else process.env.WEBHOOK_SECRET = originalSecret;
    resetWebhookWarnings();
  });

  const created: any[] = [];
  const queued: any[] = [];
  const payload = {
    find: async () => ({
      docs: [
        {
          id: 'wh-1',
          name: 'Automation',
          url: 'https://hooks.example.com/content',
          enabled: true,
          events: ['entry.published'],
        },
      ],
    }),
    create: async ({ data }: any) => {
      created.push(data);
      return { id: 'delivery-1', ...data };
    },
    update: async () => ({}),
    jobs: {
      queue: async (args: any) => {
        queued.push(args);
        return { id: 'job-1' };
      },
    },
    logger: { warn: () => undefined, error: () => undefined },
  } as unknown as Payload;
  const collection = { slug: 'posts', fields: [], hooks: {} } as CollectionConfig;
  const wrapped = withWebhookHooks([collection], ['posts'])[0];
  const afterChange = wrapped.hooks?.afterChange?.[0] as any;
  assert.equal(typeof afterChange, 'function');

  delete process.env.WEBHOOK_SECRET;
  resetWebhookWarnings();
  const saved = await afterChange({
    operation: 'update',
    doc: { id: 'post-1', title: 'Coat', _status: 'published' },
    previousDoc: { id: 'post-1', _status: 'draft' },
    req: { payload },
  });
  assert.equal(saved.title, 'Coat');
  assert.equal(created.length, 0);

  process.env.WEBHOOK_SECRET = 'test-webhook-secret';
  await afterChange({
    operation: 'update',
    doc: { id: 'post-1', title: 'Coat', _status: 'published' },
    previousDoc: { id: 'post-1', _status: 'draft' },
    req: { payload },
  });
  assert.equal(created.length, 1);
  assert.equal(created[0].event, 'entry.published');
  assert.equal(created[0].collectionSlug, 'posts');
  assert.equal(created[0].payload.collection, 'posts');
  assert.equal(created[0].payload.documentId, 'post-1');
  assert.equal(created[0].payload.data.title, 'Coat');
  assert.equal(queued[0].task, 'webhook-deliver');
  assert.equal(queued[0].input.deliveryId, 'delivery-1');
});

test('webhook jobs keep existing tasks and globals can emit updated events', () => {
  const jobs = withWebhookJobs({
    tasks: [{ slug: 'existing-task' } as any],
  } as Config['jobs']);
  assert.deepEqual(
    jobs.tasks?.map((task) => task?.slug).sort(),
    ['existing-task', 'webhook-deliver'],
  );

  const global = {
    slug: 'settings',
    fields: [],
    hooks: { afterChange: [] },
  } as any;
  const wrapped = withWebhookGlobalHooks([global], ['settings'])[0];
  assert.equal(wrapped.hooks?.afterChange?.length, 1);
});

test('a successful delivery signs the exact body and records the result', async (t) => {
  const originalSecret = process.env.WEBHOOK_SECRET;
  const originalFetch = globalThis.fetch;
  process.env.WEBHOOK_SECRET = 'delivery-secret';
  t.after(() => {
    if (originalSecret === undefined) delete process.env.WEBHOOK_SECRET;
    else process.env.WEBHOOK_SECRET = originalSecret;
    globalThis.fetch = originalFetch;
  });

  const updates: Array<{ collection: string; id: unknown; data: any }> = [];
  const requests: Array<{ url: string; body: string; headers: Record<string, string> }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({
      url: String(input),
      body: String(init?.body ?? ''),
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    return new Response(null, { status: 204 });
  }) as typeof fetch;

  const payload = {
    findByID: async () => ({
      id: 'delivery-1',
      webhook: { id: 'webhook-1', url: 'https://hooks.example.com/content', enabled: true },
      event: 'entry.published',
      status: 'queued',
      attempts: 0,
      payload: { id: 'event-1', event: 'entry.published' },
    }),
    update: async ({ collection, id, data }: any) => {
      updates.push({ collection, id, data });
      return {};
    },
  } as unknown as Payload;

  const result = await runWebhookDelivery(payload, 'delivery-1', {
    resolveHost: async () => [{ address: '93.184.216.34', family: 4 }],
  });
  assert.equal(result.status, 'delivered');
  const request = requests[0];
  assert.equal(request?.url, 'https://hooks.example.com/content');
  assert.equal(request?.headers['X-YourWeb-Event'], 'entry.published');
  assert.equal(request?.headers['X-YourWeb-Delivery'], 'delivery-1');
  assert.equal(
    verifyWebhookSignature(
      request?.body ?? '',
      request?.headers['X-YourWeb-Signature'] ?? '',
      'delivery-secret',
    ),
    true,
  );
  assert.ok(
    updates.some(
      (update) => update.collection === 'webhook-deliveries' && update.data.status === 'delivered',
    ),
  );
  assert.ok(
    updates.some(
      (update) => update.collection === 'webhooks' && update.data.lastStatus === 'success',
    ),
  );
});