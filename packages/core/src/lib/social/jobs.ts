/**
 * Social publishing job.
 *
 * Each channel is its own log row and its own job, so one provider failure
 * cannot block the others. Retryable failures are re-queued with backoff;
 * timeouts whose outcome is unknown are marked `needs-check` instead of being
 * retried blindly.
 */
import type { Payload, TaskConfig } from 'payload';
import { SOCIAL_POSTS_COLLECTION } from './constants.js';
import {
  connectionAccessToken,
  connectionRefreshToken,
  decryptAccounts,
  findConnection,
  isLegacyMockConnection,
  recordConnectionError,
} from './connections.js';
import { findSocialPost, updateSocialPost, type SocialPostRecord } from './posts.js';
import { publishSocial, type SocialProviderContext } from './providers/index.js';
import { SocialProviderError } from './providers/types.js';
import {
  channelOffMessage,
  socialChannelEnabled,
  SocialChannelOffError,
} from './settings.js';
import { SOCIAL_CHANNEL_BY_KEY, type SocialProvider } from './types.js';

/** Queue (or schedule) one post's publish job. */
export async function queueSocialPost(
  payload: Payload,
  postId: string | number,
  when?: Date | string | null,
): Promise<{ post: SocialPostRecord; jobId?: string }> {
  // Queueing is where a manual, scheduled or retried post starts, so a switch
  // turned off after the draft was created stops here, not at the provider.
  const current = await findSocialPost(payload, postId);
  if (!current) throw new Error('That post no longer exists.');
  if (!(await socialChannelEnabled(payload, current.groupKey, current.channel))) {
    throw new SocialChannelOffError(current.channel);
  }

  const scheduledAt =
    when instanceof Date
      ? when.toISOString()
      : typeof when === 'string' && when.trim()
        ? new Date(when).toISOString()
        : null;
  const post = await updateSocialPost(payload, postId, {
    status: scheduledAt ? 'scheduled' : 'queued',
    // Always write the field so "publish now" clears a previous schedule.
    scheduledAt,
    error: null,
    lockedAt: null,
  });

  try {
    const job = (await payload.jobs.queue({
      task: 'social-publish',
      input: { postId: String(postId) },
      queue: 'default',
      ...(scheduledAt ? { waitUntil: new Date(scheduledAt) } : {}),
      overrideAccess: true,
    })) as { id?: string | number } | undefined;
    const jobId = job?.id !== undefined ? String(job.id) : undefined;
    if (jobId) {
      return {
        post: await updateSocialPost(payload, postId, { jobId }),
        jobId,
      };
    }
    return { post };
  } catch (error) {
    await updateSocialPost(payload, postId, {
      status: 'failed',
      error: `Could not queue the publish job: ${error instanceof Error ? error.message : 'unknown error'}`,
    });
    throw error;
  }
}

/**
 * Recover rows whose publish job disappeared, failed permanently, or died with
 * the process that queued it.
 *
 * Payload deletes completed jobs and keeps only a failed job's error, so a row
 * left `queued` (or a due `scheduled` row) has nothing left that will ever run
 * it. This sweep runs at boot and re-queues those rows; a row left `publishing`
 * past its lock is not retried because the provider may already have accepted
 * it, so it becomes `needs-check` for a deliberate decision.
 */
export async function reconcileSocialPosts(
  payload: Payload,
  now: number = Date.now(),
): Promise<{ requeued: number; needsCheck: number }> {
  const queuedBefore = new Date(now - 10 * 60_000).toISOString();
  const dueBefore = new Date(now - 2 * 60_000).toISOString();
  const lockedBefore = new Date(now - 30 * 60_000).toISOString();

  const result = await payload
    .find({
      collection: SOCIAL_POSTS_COLLECTION as any,
      where: {
        or: [
          { status: { equals: 'queued' }, updatedAt: { less_than: queuedBefore } },
          { status: { equals: 'scheduled' }, scheduledAt: { less_than_equal: dueBefore } },
          {
          status: { equals: 'publishing' },
          // A row left mid-publish with no lock at all is also a dead job.
          or: [{ lockedAt: { exists: false } }, { lockedAt: { less_than: lockedBefore } }],
        },
        ],
      },
      limit: 100,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    })
    .catch(() => null);
  const rows = (result?.docs ?? []) as SocialPostRecord[];

  let requeued = 0;
  let needsCheck = 0;
  for (const post of rows) {
    if (post.status === 'publishing') {
      await updateSocialPost(payload, post.id, {
        status: 'needs-check',
        error:
          'The publish job stopped before it reported a result. Check the provider before retrying so the post is not published twice.',
        lockedAt: null,
      });
      needsCheck += 1;
      continue;
    }
    try {
      await queueSocialPost(payload, post.id, post.status === 'scheduled' ? post.scheduledAt : null);
      requeued += 1;
    } catch (error) {
      if (error instanceof SocialChannelOffError) {
        // Do not retry a disabled channel on every boot; record why it stopped.
        await updateSocialPost(payload, post.id, {
          status: 'skipped',
          error: error.message,
          scheduledAt: null,
          lockedAt: null,
        });
      }
      // queueSocialPost marks the row failed when the queue itself rejects it.
    }
  }

  return { requeued, needsCheck };
}

/** Backoff used by the retry policy, in milliseconds. */
export function retryDelay(attempt: number): number {
  if (attempt <= 1) return 60_000;
  if (attempt === 2) return 5 * 60_000;
  return 15 * 60_000;
}

/** Addresses a previous email attempt already delivered. */
function storedSentRecipients(post: SocialPostRecord): string[] {
  const stored = post.providerResponse as Record<string, unknown> | null | undefined;
  return Array.isArray(stored?.sentRecipients)
    ? stored.sentRecipients.filter((value): value is string => typeof value === 'string')
    : [];
}

/** Load the connection for a provider, or a dummy for email. */
async function providerContext(
  payload: Payload,
  post: SocialPostRecord,
  origin: string,
): Promise<SocialProviderContext> {
  const provider = SOCIAL_CHANNEL_BY_KEY[post.channel].provider;
  if (provider === 'email') {
    const sentRecipients = storedSentRecipients(post);
    return {
      payload,
      channel: post.channel,
      rendered: post.rendered,
      images: post.images ?? [],
      origin,
      connection: {
        id: 'email',
        accessToken: '',
        selected: {},
        accounts: [],
      },
      ...(sentRecipients.length ? { sentRecipients } : {}),
    };
  }

  const connection = await findConnection(payload, provider as Exclude<SocialProvider, 'email'>);
  if (!connection) {
    throw new SocialProviderError(
      `Connect ${provider} in Settings before publishing this post.`,
      { retryable: false },
    );
  }
  // Connections saved by the removed mock mode hold fake tokens. Publishing
  // stops here and asks for a real connect instead of failing at the provider.
  if (isLegacyMockConnection(connection)) {
    throw new SocialProviderError(
      `Reconnect ${provider} in Settings. That saved connection was made in mock mode and cannot publish.`,
      { retryable: false, needsReconnect: true },
    );
  }
  if (connection.status === 'needs-reconnect') {
    throw new SocialProviderError(
      `The ${provider} connection needs to be reconnected in Settings.`,
      { retryable: false, needsReconnect: true },
    );
  }

  return {
    payload,
    channel: post.channel,
    rendered: post.rendered,
    images: post.images ?? [],
    origin,
    connection: {
      id: connection.id,
      accessToken: connectionAccessToken(connection),
      ...(connection.refreshToken
        ? { refreshToken: connectionRefreshToken(connection) }
        : {}),
      ...(connection.tokenExpiresAt ? { expiresAt: connection.tokenExpiresAt } : {}),
      selected: connection.selected ?? {},
      accounts: decryptAccounts(connection.accounts),
    },
  };
}

/** Publish one post and advance its log row. */
export async function runSocialPublish(
  payload: Payload,
  postId: string | number,
  origin: string,
): Promise<{ status: string; skipped?: boolean }> {
  const post = await findSocialPost(payload, postId);
  if (!post) return { status: 'missing' };
  if (['published', 'cancelled', 'skipped', 'needs-check', 'failed', 'draft'].includes(post.status)) {
    return { status: post.status, skipped: true };
  }

  const lockedAt = post.lockedAt ? Date.parse(post.lockedAt) : 0;
  if (post.status === 'publishing' && lockedAt && Date.now() - lockedAt < 20 * 60_000) {
    return { status: 'publishing', skipped: true };
  }
  // The switch can be turned off between drafting/scheduling and this run.
  // Nothing is sent, and the row explains why so it can be published later.
  if (!(await socialChannelEnabled(payload, post.groupKey, post.channel))) {
    await updateSocialPost(payload, post.id, {
      status: 'skipped',
      error: channelOffMessage(post.channel),
      scheduledAt: null,
      lockedAt: null,
    });
    return { status: 'skipped' };
  }
  if (post.status === 'scheduled' && post.scheduledAt && Date.parse(post.scheduledAt) > Date.now() + 30_000) {
    await queueSocialPost(payload, post.id, post.scheduledAt);
    return { status: 'scheduled', skipped: true };
  }

  const attempts = (post.attempts ?? 0) + 1;
  const publishing = await updateSocialPost(payload, post.id, {
    status: 'publishing',
    attempts,
    lockedAt: new Date().toISOString(),
    error: null,
  });

  try {
    const context = await providerContext(payload, publishing, origin);
    const result = await publishSocial(context);
    await updateSocialPost(payload, post.id, {
      status: 'published',
      remoteId: result.remoteId,
      ...(result.remoteUrl ? { remoteUrl: result.remoteUrl } : {}),
      ...(result.response ? { providerResponse: result.response } : {}),
      publishedAt: new Date().toISOString(),
      scheduledAt: null,
      lockedAt: null,
      error: null,
    });
    return { status: 'published' };
  } catch (error) {
    const failure =
      error instanceof SocialProviderError
        ? error
        : new SocialProviderError(
            error instanceof Error ? error.message : 'The provider failed.',
            { retryable: false },
          );

    // Record what an email attempt already delivered before it failed, so the
    // retry skips those addresses instead of sending twice.
    if (failure.delivered.length) {
      const prior = storedSentRecipients(post);
      await updateSocialPost(payload, post.id, {
        providerResponse: {
          ...(post.providerResponse ?? {}),
          sentRecipients: [...new Set([...prior, ...failure.delivered])],
        },
      });
    }

    if (failure.needsReconnect) {
      await recordConnectionError(
        payload,
        SOCIAL_CHANNEL_BY_KEY[post.channel].provider,
        failure.message,
        true,
      );
    }

    if (failure.unknownOutcome) {
      await updateSocialPost(payload, post.id, {
        status: 'needs-check',
        error: failure.message,
        scheduledAt: null,
        lockedAt: null,
      });
      return { status: 'needs-check' };
    }

    // Three retries after the first attempt, at 1, 5 and 15 minutes.
    if (failure.retryable && attempts < 4) {
      const retryAt = new Date(Date.now() + retryDelay(attempts));
      await updateSocialPost(payload, post.id, {
        status: 'queued',
        error: `${failure.message} Retrying at ${retryAt.toISOString()}.`,
        scheduledAt: retryAt.toISOString(),
        lockedAt: null,
      });
      try {
        await queueSocialPost(payload, post.id, retryAt);
      } catch (error) {
        if (error instanceof SocialChannelOffError) {
          await updateSocialPost(payload, post.id, {
            status: 'skipped',
            error: error.message,
            scheduledAt: null,
            lockedAt: null,
          });
          return { status: 'skipped' };
        }
        // queueSocialPost already marks the row failed when the queue rejects.
      }
      return { status: 'queued' };
    }

    await updateSocialPost(payload, post.id, {
      status: 'failed',
      error: failure.message,
      scheduledAt: null,
      lockedAt: null,
    });
    return { status: 'failed' };
  }
}

/** The Payload task registered in the site's jobs config. */
export const socialPublishTask: TaskConfig<any> = {
  slug: 'social-publish',
  label: 'Publish a social post',
  inputSchema: [{ name: 'postId', type: 'text', required: true }],
  // One post cannot be published twice concurrently. The row status remains
  // the final guard if a job is replayed after completion.
  concurrency: {
    key: ({ input }: { input: { postId?: string } }) => String(input?.postId ?? 'unknown'),
    exclusive: true,
  },
  handler: async ({ input, req }) => {
    const postId = String((input as { postId?: string }).postId ?? '');
    if (!postId) throw new Error('The social post id is missing.');
    const origin =
      process.env.NEXT_PUBLIC_SERVER_URL?.trim().replace(/\/+$/, '') || 'http://localhost:3001';
    const result = await runSocialPublish(req.payload, postId, origin);
    return { output: { postId, status: result.status } };
  },
};

/** The collection slug is exported for tests and route handlers. */
export { SOCIAL_POSTS_COLLECTION };
