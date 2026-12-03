/** Stable idempotency helpers for social posts. */
import { createHash } from 'node:crypto';

/** Stringify an object with sorted keys so equal templates hash equally. */
export function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(',')}}`;
}

/** A short hash used in an idempotency key. */
export function templateHash(template: unknown): string {
  return createHash('sha256').update(stableStringify(template)).digest('hex').slice(0, 20);
}

/**
 * One deterministic key per group/document/channel/template version.
 *
 * Re-clicking create with the same document and template returns the existing
 * row; changing the template deliberately creates a new draft.
 */
export function manualIdempotencyKey(args: {
  groupKey: string;
  documentId: string | number;
  channel: string;
  template: unknown;
  documentUpdatedAt?: string;
}): string {
  return [
    'manual',
    args.groupKey,
    String(args.documentId),
    args.channel,
    templateHash(args.template),
    args.documentUpdatedAt ?? '',
  ].join(':');
}

/** Auto-publish keys are permanent for a document, so a re-save never reposts. */
export function autoIdempotencyKey(args: {
  groupKey: string;
  documentId: string | number;
  channel: string;
}): string {
  return ['auto', args.groupKey, String(args.documentId), args.channel].join(':');
}
