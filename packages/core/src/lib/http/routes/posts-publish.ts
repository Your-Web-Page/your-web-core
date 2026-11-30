/** Core implementation for api/posts/publish. Mounted by the site's thin Next route binding. */
/** Module for route (app/api/posts/publish/route.ts). */
import { getPayloadClient } from '../../cms/client.js';
import { handleSocialPublishRequest } from '../../socials/publish-request.js';

/** POST. */
export async function POST(request: Request): Promise<Response> {
  const payload = await getPayloadClient();

  return handleSocialPublishRequest({
    collection: 'posts',
    payload,
    request,
  });
}
