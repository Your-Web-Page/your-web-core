/** Handler for `api/core/posts/publish`, called by the universal API dispatcher. */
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
