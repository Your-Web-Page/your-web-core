/** Handler for `api/core/posts/send`, called by the universal API dispatcher. */
import { getPayloadClient } from '../../cms/client.js';
import { getServerSideURL } from '../../http/get-url.js';
import { PostMailer } from '../../posts/PostMailer.js';
import {
  resolvePublishingPolicy,
  type EntryPublishingPolicy,
} from '../../publishing/policy.js';
import { getCollectionPublishingPolicy } from '../../publishing/registry.js';

/** POST. */
export async function POST(request: Request) {
  const base = getServerSideURL();
  if (!base || request.headers.get('origin') !== base) {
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
  try {
    id = (await request.json()).id;
  } catch {
    return Response.json({ message: 'Invalid post.' }, { status: 400 });
  }

  if (typeof id !== 'string' && typeof id !== 'number') {
    return Response.json({ message: 'Invalid post.' }, { status: 400 });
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

    const policy = getCollectionPublishingPolicy('posts');
    if (policy) {
      const plan = resolvePublishingPolicy({
        content: { title: posts.title },
        entry:
          (posts as { publishingOverrides?: EntryPublishingPolicy | null })
            .publishingOverrides ?? null,
        group: policy,
      });
      const email = plan.placements.find(
        (placement) => placement.placement === 'email-feed',
      );
      if (!email?.enabled) {
        return Response.json(
          {
            message:
              'Email is not enabled for this post in the publishing policy.',
          },
          { status: 409 },
        );
      }
    }

    const result = await new PostMailer(payload, base).send(posts);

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
      ? `Sent to ${result.sent} subscribers; ${result.failed} deliveries failed. Sending again will resend to everyone who already received it.`
      : `Sent to ${result.sent} subscribers.`;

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
