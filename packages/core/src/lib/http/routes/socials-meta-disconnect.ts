/** Core implementation for api/socials/meta/[platform]/disconnect. Mounted by the site's thin Next route binding. */
/** Module for route (app/api/socials/meta/[platform]/disconnect/route.ts). */
import { getPayloadClient } from '../../cms/client.js';
import { type NextRequest, NextResponse } from 'next/server';
import {
  getSocialBaseUrl,
  socialRequestOriginAllowed,
} from '../../socials/oauth-route.js';
import { isMetaPlatform, META_PLATFORM_LABEL } from '../../socials/meta-oauth.js';

/** RouteContext type. */
type RouteContext = {
  params: Promise<{ platform: string }>;
};

/**
 * POST.
 * @param request - The request parameter.
 * @param props - The props parameter.
 */
export async function POST(
  request: NextRequest,
  { params }: RouteContext,
): Promise<NextResponse> {
  const { platform } = await params;

  if (!isMetaPlatform(platform)) {
    return NextResponse.json({ error: 'Unsupported social platform.' }, { status: 404 });
  }

  if (!socialRequestOriginAllowed(request, getSocialBaseUrl(request))) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }

  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: request.headers });

  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const social = await payload.findGlobal({
    slug: 'social-integration',
    depth: 0,
    overrideAccess: true,
    showHiddenFields: true,
  });
  const meta = social.meta;
  const channel = meta?.[platform];

  if (!meta || !channel) {
    return NextResponse.json(
      { error: `${META_PLATFORM_LABEL[platform]} is not configured.` },
      { status: 400 },
    );
  }

  await payload.updateGlobal({
    slug: 'social-integration',
    data: {
      meta: {
        ...meta,
        [platform]: {
          ...channel,
          accessToken: '',
          accountId: '',
          accountName: '',
          availableAccounts: [],
        },
      },
    },
    depth: 0,
    overrideAccess: true,
  });

  const response = NextResponse.json({ ok: true, platform });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
