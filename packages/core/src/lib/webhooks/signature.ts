/** HMAC signing for outbound webhook payloads. */
import { createHmac, timingSafeEqual } from 'node:crypto';

/** The shared webhook secret, trimmed, or null when not configured. */
export function webhookSecret(): string | null {
  const raw = process.env.WEBHOOK_SECRET?.trim().replace(/^["']|["']$/g, '');
  return raw || null;
}

/** Whether this deployment can deliver webhooks. */
export function webhookConfigured(): boolean {
  return webhookSecret() !== null;
}

/** Sign the exact bytes sent in the request body. */
export function signWebhookPayload(raw: string, secret: string | null = webhookSecret()): string {
  if (!secret) throw new Error('WEBHOOK_SECRET is not configured.');
  return `sha256=${createHmac('sha256', secret).update(raw, 'utf8').digest('hex')}`;
}

/** Constant-time verification of an incoming signature header. */
export function verifyWebhookSignature(
  raw: string,
  signature: string,
  secret: string | null = webhookSecret(),
): boolean {
  if (!secret || typeof signature !== 'string') return false;
  const expected = signWebhookPayload(raw, secret);
  const received = signature.trim();
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  return left.length === right.length && timingSafeEqual(left, right);
}