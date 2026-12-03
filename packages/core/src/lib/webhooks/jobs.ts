/** Delivery job for signed outbound content webhooks. */
import type { Config, Payload, TaskConfig } from 'payload';
import {
  WEBHOOK_DELIVERIES_COLLECTION,
  WEBHOOK_HEADER_DELIVERY,
  WEBHOOK_HEADER_EVENT,
  WEBHOOK_HEADER_SIGNATURE,
  WEBHOOK_MAX_ATTEMPTS,
  WEBHOOK_TASK,
  WEBHOOKS_COLLECTION,
} from './constants.js';
import { signWebhookPayload, webhookSecret } from './signature.js';
import {
  isSafeWebhookUrl,
  webhookUrlResolvedError,
  type WebhookHostLookup,
} from './url.js';

/** The subset of a delivery row the job needs. */
interface DeliveryRow {
  id: string | number;
  webhook?: string | number | { id?: string | number; url?: string; enabled?: boolean; name?: string };
  event?: string;
  status?: string;
  attempts?: number;
  payload?: unknown;
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}...` : value;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function updateDelivery(
  payload: Payload,
  id: string | number,
  data: Record<string, unknown>,
): Promise<void> {
  await payload.update({
    collection: WEBHOOK_DELIVERIES_COLLECTION as any,
    id,
    data,
    overrideAccess: true,
  });
}

async function updateWebhook(
  payload: Payload,
  webhookId: string | number,
  data: Record<string, unknown>,
): Promise<void> {
  await payload.update({
    collection: WEBHOOKS_COLLECTION as any,
    id: webhookId,
    data,
    overrideAccess: true,
  });
}

/** Deliver one queued webhook row, retrying a transient failure in place. */
export async function runWebhookDelivery(
  payload: Payload,
  deliveryId: string | number,
  options: { resolveHost?: WebhookHostLookup } = {},
): Promise<{ status: string }> {
  let delivery: DeliveryRow;
  try {
    delivery = (await payload.findByID({
      collection: WEBHOOK_DELIVERIES_COLLECTION as any,
      id: deliveryId,
      depth: 1,
      overrideAccess: true,
    })) as DeliveryRow;
  } catch {
    return { status: 'missing' };
  }
  if (!delivery) return { status: 'missing' };
  if (delivery.status === 'delivered' || delivery.status === 'failed') {
    return { status: delivery.status };
  }

  const webhook =
    typeof delivery.webhook === 'object' && delivery.webhook ? delivery.webhook : null;
  const webhookId = webhook?.id ?? (delivery.webhook as string | number | undefined);
  if (!webhookId) {
    await updateDelivery(payload, delivery.id, {
      status: 'failed',
      error: 'The webhook destination was deleted.',
    }).catch(() => undefined);
    return { status: 'failed' };
  }
  if (!webhook || webhook.enabled === false) {
    await updateDelivery(payload, delivery.id, {
      status: 'failed',
      error: 'The webhook destination is disabled.',
    }).catch(() => undefined);
    await updateWebhook(payload, webhookId, {
      lastStatus: 'failed',
      lastError: 'Delivery skipped because the webhook is disabled.',
    }).catch(() => undefined);
    return { status: 'failed' };
  }
  if (!webhook.url || !isSafeWebhookUrl(webhook.url)) {
    await updateDelivery(payload, delivery.id, {
      status: 'failed',
      error: 'The webhook destination is not a public HTTPS URL.',
    }).catch(() => undefined);
    await updateWebhook(payload, webhookId, {
      lastStatus: 'failed',
      lastError: 'The destination is not a public HTTPS URL.',
    }).catch(() => undefined);
    return { status: 'failed' };
  }

  const secret = webhookSecret();
  if (!secret) {
    await updateDelivery(payload, delivery.id, {
      status: 'failed',
      error: 'WEBHOOK_SECRET is not configured.',
    }).catch(() => undefined);
    return { status: 'failed' };
  }

  const raw = JSON.stringify(delivery.payload ?? {});
  const signature = signWebhookPayload(raw, secret);
  let attempts = Number(delivery.attempts ?? 0);
  let lastError = 'The endpoint did not accept the delivery.';
  let lastStatus: number | undefined;
  let lastBody = '';

  for (let attempt = attempts + 1; attempt <= WEBHOOK_MAX_ATTEMPTS; attempt += 1) {
    attempts = attempt;
    await updateDelivery(payload, delivery.id, {
      status: 'delivering',
      attempts,
      error: null,
    }).catch(() => undefined);

    // The admin field check cannot see DNS. Re-check the resolved addresses at
    // delivery time so a public-looking hostname cannot reach loopback or cloud
    // metadata; a transient DNS failure is retried with the delivery.
    const destinationError = await webhookUrlResolvedError(webhook.url, options.resolveHost).catch(
      () => 'The webhook hostname could not be checked.',
    );
    if (destinationError) {
      lastStatus = undefined;
      lastBody = '';
      lastError = destinationError;
      if (attempt < WEBHOOK_MAX_ATTEMPTS) await sleep(attempt * 500);
      continue;
    }

    try {
      const response = await fetch(webhook.url, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'YourWeb-Core-Webhooks/1.0',
          [WEBHOOK_HEADER_SIGNATURE]: signature,
          [WEBHOOK_HEADER_EVENT]: String(delivery.event ?? ''),
          [WEBHOOK_HEADER_DELIVERY]: String(delivery.id),
        },
        body: raw,
      });
      lastStatus = response.status;
      lastBody = truncate(await response.text().catch(() => ''), 2000);

      if (response.status >= 200 && response.status < 300) {
        await updateDelivery(payload, delivery.id, {
          status: 'delivered',
          responseStatus: response.status,
          responseBody: lastBody,
          error: null,
        });
        await updateWebhook(payload, webhookId, {
          lastStatus: 'success',
          lastDeliveredAt: new Date().toISOString(),
          lastError: null,
        }).catch(() => undefined);
        return { status: 'delivered' };
      }

      lastError =
        response.status >= 300 && response.status < 400
          ? `The endpoint redirected (${response.status}); redirects are not followed.`
          : `The endpoint returned ${response.status}${lastBody ? `: ${lastBody.slice(0, 300)}` : ''}`;
    } catch (error) {
      lastStatus = undefined;
      lastBody = '';
      lastError = `Could not reach the endpoint: ${
        error instanceof Error ? error.message : 'unknown error'
      }`;
    }

    if (attempt < WEBHOOK_MAX_ATTEMPTS) await sleep(attempt * 500);
  }

  await updateDelivery(payload, delivery.id, {
    status: 'failed',
    responseStatus: lastStatus ?? null,
    responseBody: lastBody,
    error: truncate(lastError, 1000),
  }).catch(() => undefined);
  await updateWebhook(payload, webhookId, {
    lastStatus: 'failed',
    lastError: truncate(lastError, 1000),
  }).catch(() => undefined);
  return { status: 'failed' };
}

/** Payload job definition; registered by `withWebhookJobs`. */
export const webhookDeliverTask: TaskConfig<any> = {
  slug: WEBHOOK_TASK,
  label: 'Deliver a webhook',
  inputSchema: [{ name: 'deliveryId', type: 'text', required: true }],
  handler: async ({ input, req }) => {
    const deliveryId = String((input as { deliveryId?: string }).deliveryId ?? '');
    if (!deliveryId) throw new Error('The webhook delivery id is missing.');
    const result = await runWebhookDelivery(req.payload, deliveryId);
    return { output: { deliveryId, status: result.status } };
  },
};

/** Add the delivery task to a site's job queue without dropping its tasks. */
export function withWebhookJobs(jobs: Config['jobs']): NonNullable<Config['jobs']> {
  const current = jobs ?? {};
  const tasks = [
    ...(current.tasks ?? []).filter((task) => task?.slug !== WEBHOOK_TASK),
    webhookDeliverTask,
  ];
  return {
    ...current,
    tasks,
    autoRun: current.autoRun ?? [
      { cron: '* * * * *', queue: 'default', limit: 10 },
    ],
  };
}