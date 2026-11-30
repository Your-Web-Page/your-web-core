/** Core implementation for api/socials/meta/[platform]/callback. Mounted by the site's thin Next route binding. */
/** Module for route (app/api/socials/meta/[platform]/callback/route.ts). */
import { getPayloadClient } from '../../cms/client.js';
import { type NextRequest, NextResponse } from 'next/server';
import {
  clearSocialStateCookie,
  getSocialBaseUrl,
  socialSettingsRedirect,
} from '../../socials/oauth-route.js';
import {
  completeMetaOAuth,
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

  const secure = baseUrl.startsWith('https://');
  const stateCookie = {
    name: metaStateCookieName(platform),
    path: metaStateCookiePath(platform),
    secure,
  };
  const state = request.nextUrl.searchParams.get('state');
  const expectedState = request.cookies.get(stateCookie.name)?.value;
  const providerError =
    request.nextUrl.searchParams.get('error_description') ||
    request.nextUrl.searchParams.get('error_message') ||
    request.nextUrl.searchParams.get('error');

  if (providerError) {
    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, { metaError: providerError }),
      stateCookie,
    );
  }

  if (!state || !expectedState || state !== expectedState) {
    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, {
        metaError: 'The connection request expired or could not be verified. Try connecting again.',
      }),
      stateCookie,
    );
  }

  const code = request.nextUrl.searchParams.get('code');
  if (!code) {
    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, {
        metaError: 'Meta did not return an authorization code. Try connecting again.',
      }),
      stateCookie,
    );
  }

  const label = META_PLATFORM_LABEL[platform];

  try {
    const payload = await getPayloadClient();
    const social = await payload.findGlobal({
      slug: 'social-integration',
      depth: 0,
      overrideAccess: true,
      showHiddenFields: true,
    });
    const meta = social.meta;
    const appId = typeof meta?.appId === 'string' ? meta.appId.trim() : '';
    const appSecret = typeof meta?.appSecret === 'string' ? meta.appSecret.trim() : '';

    if (meta?.enabled !== true || !appId || !appSecret) {
      throw new Error('Meta is no longer enabled with valid app credentials.');
    }

    const channel = meta[platform];
    if (channel?.enabled !== true) {
      throw new Error(`Enable ${label} and save the Social Integration settings before connecting.`);
    }

    const redirectUri = metaCallbackUrl(baseUrl, platform);
    const connection = await completeMetaOAuth({
      appId,
      appSecret,
      code,
      platform,
      preferredAccountId:
        typeof channel.accountId === 'string' ? channel.accountId : undefined,
      redirectUri,
    });

    await payload.updateGlobal({
      slug: 'social-integration',
      data: {
        meta: {
          ...meta,
          [platform]: {
            ...channel,
            accessToken: connection.accessToken,
            accountId: connection.accountId,
            accountName: connection.accountName,
            availableAccounts: connection.accounts,
          },
        },
      },
      depth: 0,
      overrideAccess: true,
    });

    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, { metaConnected: platform }),
      stateCookie,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The connection could not be completed.';
    const payload = await getPayloadClient();
    payload.logger.error({
      err: error,
      msg: `${label} OAuth callback failed.`,
    });

    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, { metaError: message }),
      stateCookie,
    );
  }
}
