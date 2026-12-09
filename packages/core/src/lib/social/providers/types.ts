/** Provider adapter contracts and classified errors. */
import type { Payload } from 'payload';
import type {
  SocialChannelKey,
  SocialConnectionAccount,
  SocialConnectionSelection,
  SocialImage,
  SocialPublishResult,
  SocialRenderedContent,
} from '../types.js';

/** One provider invocation. */
export interface SocialProviderContext {
  payload: Payload;
  channel: SocialChannelKey;
  rendered: SocialRenderedContent;
  images: SocialImage[];
  origin: string;
  connection: {
    id: string | number;
    accessToken: string;
    refreshToken?: string;
    expiresAt?: string;
    selected: SocialConnectionSelection;
    accounts: SocialConnectionAccount[];
  };
  /**
   * Addresses an earlier email attempt already delivered. A retry skips them,
   * so one recipient's SMTP failure cannot resend to the others.
   */
  sentRecipients?: string[];
}

/** A provider failure the job can classify without guessing. */
export class SocialProviderError extends Error {
  readonly retryable: boolean;
  readonly unknownOutcome: boolean;
  readonly needsReconnect: boolean;
  readonly status?: number;
  /** The provider cannot publish this media type on this channel. */
  readonly unsupported: boolean;
  /** Recipients this attempt already delivered before it failed. */
  readonly delivered: string[];

  constructor(
    message: string,
    options: {
      retryable?: boolean;
      unknownOutcome?: boolean;
      needsReconnect?: boolean;
      status?: number;
      unsupported?: boolean;
      delivered?: string[];
    } = {},
  ) {
    super(message);
    this.name = 'SocialProviderError';
    this.retryable = options.retryable ?? false;
    this.unknownOutcome = options.unknownOutcome ?? false;
    this.needsReconnect = options.needsReconnect ?? false;
    this.status = options.status;
    this.unsupported = options.unsupported ?? false;
    this.delivered = options.delivered ?? [];
  }
}

/** The adapter signature. */
export type SocialProviderAdapter = (
  context: SocialProviderContext,
) => Promise<SocialPublishResult>;

/** Compose a provider URL with safe query parameters. */
export function withQuery(url: string, params: Record<string, string | undefined>): string {
  const next = new URL(url);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') next.searchParams.set(key, value);
  }
  return next.toString();
}
