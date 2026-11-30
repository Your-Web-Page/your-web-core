/** Core implementation for api/socials/linkedin/callback. Mounted by the site's thin Next route binding. */
/** Module for LinkedIn OAuth callback route (app/api/socials/linkedin/callback/route.ts). */
import { getPayloadClient } from '../../cms/client.js';
import { type NextRequest, NextResponse } from 'next/server';
import {
  clearSocialStateCookie,
  getSocialBaseUrl,
  socialSettingsRedirect,
} from '../../socials/oauth-route.js';
import {
  exchangeLinkedInCode,
  fetchLinkedInOrganizations,
  linkedinCallbackUrl,
  linkedinStateCookieName,
  linkedinStateCookiePath,
} from '../../socials/linkedin.js';

/** GET. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const baseUrl = getSocialBaseUrl(request);
  const secure = baseUrl.startsWith('https://');
  const stateCookie = {
    name: linkedinStateCookieName(),
    path: linkedinStateCookiePath(),
    secure,
  };

  const state = request.nextUrl.searchParams.get('state');
  const expectedState = request.cookies.get(stateCookie.name)?.value;
  const providerError =
    request.nextUrl.searchParams.get('error_description') ||
    request.nextUrl.searchParams.get('error');

  if (providerError) {
    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, { linkedinError: providerError }),
      stateCookie,
    );
  }

  if (!state || !expectedState || state !== expectedState) {
    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, {
        linkedinError:
          'The connection request expired or could not be verified. Try connecting again.',
      }),
      stateCookie,
    );
  }

  const code = request.nextUrl.searchParams.get('code');
  if (!code) {
    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, {
        linkedinError: 'LinkedIn did not return an authorization code. Try connecting again.',
      }),
      stateCookie,
    );
  }

  try {
    const payload = await getPayloadClient();
    const social = await payload.findGlobal({
      slug: 'social-integration',
      depth: 0,
      overrideAccess: true,
      showHiddenFields: true,
    });

    const linkedin = social.linkedin;
    const clientId =
      typeof linkedin?.clientId === 'string' ? linkedin.clientId.trim() : '';
    const clientSecret =
      typeof linkedin?.clientSecret === 'string' ? linkedin.clientSecret.trim() : '';

    if (linkedin?.enabled !== true || !clientId || !clientSecret) {
      throw new Error('LinkedIn is no longer enabled with valid app credentials.');
    }

    const redirectUri = linkedinCallbackUrl(baseUrl);
    const { accessToken } = await exchangeLinkedInCode({
      clientId,
      clientSecret,
      code,
      redirectUri,
    });

    const organizations = await fetchLinkedInOrganizations(accessToken);
    const selected = organizations[0];

    if (!selected) {
      throw new Error(
        'No LinkedIn company pages you administer were found. Make sure the LinkedIn app has the r_organization_admin and w_organization_social products approved.',
      );
    }

    await payload.updateGlobal({
      slug: 'social-integration',
      data: {
        linkedin: {
          ...linkedin,
          accessToken,
          accountId: selected.id,
          accountName: selected.name,
          availableAccounts: organizations,
        },
      },
      depth: 0,
      overrideAccess: true,
    });

    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, { linkedinConnected: 'true' }),
      stateCookie,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'The LinkedIn connection could not be completed.';
    const payload = await getPayloadClient();
    payload.logger.error({ err: error, msg: 'LinkedIn OAuth callback failed.' });

    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, { linkedinError: message }),
      stateCookie,
    );
  }
}
