/** Core implementation for api/socials/meta/[platform]/connect. Mounted by the site's thin Next route binding. */
/** Module for route (app/api/socials/meta/[platform]/connect/route.ts). */
import { getPayloadClient } from '../../cms/client.js';
import { type NextRequest, NextResponse } from 'next/server';
import {
  getSocialBaseUrl,
  setSocialStateCookie,
  socialLoginRedirect,
  socialSettingsRedirect,
} from '../../socials/oauth-route.js';
import {
  buildMetaAuthorizationUrl,
  createMetaOAuthState,
  isMetaPlatform,
  metaCallbackUrl,
  metaStateCookieName,
  metaStateCookiePath,
  META_PLATFORM_LABEL,
} from '../../socials/meta-oauth.js';

/** RouteContext type. */
type RouteContext = {
  params: Promise<{ platform: string }>;
};

/**
 * GET.
 * @param request - The request parameter.
 * @param props - The props parameter.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext,
): Promise<NextResponse> {
  const { platform } = await params;
  const baseUrl = getSocialBaseUrl(request);

  if (!isMetaPlatform(platform)) {
    return NextResponse.json({ error: 'Unsupported social platform.' }, { status: 404 });
  }

  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: request.headers });

  if (!user) return socialLoginRedirect(baseUrl);

  const social = await payload.findGlobal({
    slug: 'social-integration',
    depth: 0,
    overrideAccess: true,
  });
  const meta = social.meta;
  const appId = typeof meta?.appId === 'string' ? meta.appId.trim() : '';
  const appSecret = typeof meta?.appSecret === 'string' ? meta.appSecret.trim() : '';
  const label = META_PLATFORM_LABEL[platform];

  if (meta?.enabled !== true) {
    return socialSettingsRedirect(baseUrl, {
      metaError: 'Enable Meta and save the Social Integration settings before connecting a channel.',
    });
  }

  if (!appId || !appSecret) {
    return socialSettingsRedirect(baseUrl, {
      metaError: `Add the Meta app ID and app secret, then save before connecting ${label}.`,
    });
  }

  if (meta[platform]?.enabled !== true) {
    return socialSettingsRedirect(baseUrl, {
      metaError: `Enable ${label} and save the Social Integration settings before connecting.`,
    });
  }

  const callbackUrl = metaCallbackUrl(baseUrl, platform);
  const state = createMetaOAuthState();
  const authorizationUrl = buildMetaAuthorizationUrl({
    appId,
    callbackUrl,
    platform,
    state,
  });

  return setSocialStateCookie(NextResponse.redirect(authorizationUrl), {
    name: metaStateCookieName(platform),
    path: metaStateCookiePath(platform),
    secure: callbackUrl.startsWith('https://'),
    value: state,
  });
}
