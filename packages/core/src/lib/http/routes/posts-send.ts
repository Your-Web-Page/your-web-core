/** Handler for `api/core/posts/send`, called by the universal API dispatcher. */
import { getPayloadClient } from '../../cms/client.js';
import { getServerSideURL, isAllowedRequestOrigin } from '../../http/get-url.js';
import { isValidEmailAddress } from '../../email/settings.js';
import { PostMailer, type PostEmailOverride } from '../../posts/PostMailer.js';
import { loadGroupPublishingPolicy } from '../../publishing/defaults.js';
import { isPostEmailPlacementEnabled } from '../../publishing/post-email-policy.js';

/** Human-readable subscriber count for the send response. */
function subscriberCount(count: number): string {
  return `${count} subscriber${count === 1 ? '' : 's'}`;
}

/** Read the editable email values a send may carry. */
function parseEmailOverride(value: unknown): PostEmailOverride | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const input = value as Record<string, unknown>;
  const text = (name: string) =>
    typeof input[name] === 'string' ? input[name].trim() : undefined;
  return {
    ...(text('fromEmail') !== undefined ? { fromEmail: text('fromEmail') } : {}),
    ...(text('fromName') !== undefined ? { fromName: text('fromName') } : {}),
    ...(text('subject') !== undefined ? { subject: text('subject') } : {}),
    ...(text('template') !== undefined ? { template: text('template') } : {}),
    ...(typeof input.enabled === 'boolean' ? { enabled: input.enabled } : {}),
  };
}

/** POST. */
export async function POST(request: Request) {
  const base = getServerSideURL();
  if (!base || !isAllowedRequestOrigin(request)) {
    return Response.json(
      { message: 'Invalid request origin or site URL configuration.' },
      { status: 403 },
    );
  }

  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: request.headers });
  if (!user) {
    return Response.json({ message: 'Authentication required.' }, { status: 401 });
  }

  const social = await payload.findGlobal({
    slug: 'social-integration',
    depth: 0,
    overrideAccess: true,
  });
  if ((social as { email?: { enabled?: boolean | null } }).email?.enabled === false) {
    return Response.json(
      { message: 'Email publishing is disabled in Social Integration settings.' },
      { status: 409 },
    );
  }

  if (!process.env.SMTP_HOST) {
    return Response.json(
      { message: 'Configure SMTP_HOST before sending posts.' },
      { status: 503 },
    );
  }

  let id: unknown;
  let email: PostEmailOverride | undefined;
  try {
    const body = (await request.json()) as { email?: unknown; id?: unknown };
    id = body.id;
    email = parseEmailOverride(body.email);
  } catch {
    return Response.json({ message: 'Invalid post.' }, { status: 400 });
  }

  if (typeof id !== 'string' && typeof id !== 'number') {
    return Response.json({ message: 'Invalid post.' }, { status: 400 });
  }

  if (email?.fromEmail && !isValidEmailAddress(email.fromEmail)) {
    return Response.json(
      { message: 'The From email address is not valid.' },
      { status: 400 },
    );
  }

  try {
    const posts = await payload.findByID({
      collection: 'posts',
      id,
      draft: false,
      overrideAccess: false,
      depth: 2,
    });

    if (!posts || posts._status !== 'published') {
      return Response.json(
        { message: 'Publish the post before sending.' },
        { status: 400 },
      );
    }

    // Use the same saved group policy as PostMailer. The compiled policy may
    // differ from what the editor enabled on the Posts publishing page.
    const groupPolicy = await loadGroupPublishingPolicy(payload, 'posts');
    if (!isPostEmailPlacementEnabled(posts, groupPolicy)) {
      return Response.json(
        {
          message: 'Email is not enabled for this post in the publishing policy.',
        },
        { status: 409 },
      );
    }

    const result = await new PostMailer(payload, base).send(posts, email);

    const lastSentAt = result.sent > 0 ? new Date().toISOString() : null;
    let statusSaved = true;

    if (lastSentAt) {
      try {
        await payload.update({
          collection: 'posts',
          id: posts.id,
          data: { lastSentAt },
          overrideAccess: true,
          depth: 0,
        });
      } catch (error) {
        statusSaved = false;
        payload.logger.error({
          err: error,
          msg: 'Post was emailed, but its last-sent date could not be saved.',
        });
      }
    }

    let message = result.failed
      ? `Sent to ${subscriberCount(result.sent)}; ${result.failed} deliver${result.failed === 1 ? 'y' : 'ies'} failed. Sending again will resend to everyone who already received it.`
      : `Sent to ${subscriberCount(result.sent)}.`;

    if (!statusSaved) {
      message = `${message} The email was sent, but its last-sent date could not be saved. Check subscriber delivery before retrying.`;
    }

    return Response.json(
      {
        message,
        lastSentAt,
        sent: result.sent,
        failed: result.failed,
        ...(statusSaved ? {} : { warning: true }),
      },
      { status: result.failed ? 207 : 200 },
    );
  } catch (error) {
    payload.logger.error({ err: error, msg: 'Post send failed.' });
    return Response.json(
      {
        message:
          'Unable to send the post. Check delivery before retrying to avoid duplicates.',
      },
      { status: 500 },
    );
  }
}
