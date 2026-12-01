/** Authenticated composer preview for a Post or Project. */
import { getPayloadClient } from '../../cms/client.js';
import { getServerSideURL, isAllowedRequestOrigin } from '../../http/get-url.js';
import { getSiteCollectionDefinition } from '../../../payload/site-collection-registry.js';
import { buildPublishingPreview } from '../../publishing/plan.js';
import { getCollectionPublishingPolicy } from '../../publishing/registry.js';
import { SocialPublishError } from '../../socials/publish-request.js';

/** Return the current policy plan and rendered email without publishing. */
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

  let body: { collection?: unknown; id?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: 'Invalid preview request.' }, { status: 400 });
  }

  const { collection, id } = body;
  if (
    typeof collection !== 'string' ||
    (collection !== 'posts' &&
      collection !== 'projects' &&
      !getSiteCollectionDefinition(collection)) ||
    (typeof id !== 'string' && typeof id !== 'number')
  ) {
    return Response.json({ message: 'Invalid preview request.' }, { status: 400 });
  }

  try {
    const preview = await buildPublishingPreview({
      base,
      collection,
      id,
      payload,
      policy:
        getCollectionPublishingPolicy(collection) ??
        getSiteCollectionDefinition(collection)?.publishing,
    });
    return Response.json(preview);
  } catch (error) {
    if (error instanceof SocialPublishError) {
      return Response.json({ message: error.message }, { status: error.status });
    }
    payload.logger.error({ err: error, msg: 'Publishing preview failed.' });
    return Response.json(
      {
        message:
          error instanceof Error ? error.message : 'Could not build the publishing preview.',
      },
      { status: 502 },
    );
  }
}
