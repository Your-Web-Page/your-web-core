/** Handler for `api/core/socials/google/callback`, called by the universal API dispatcher. */
import { getPayloadClient } from '../../cms/client.js';
import { type NextRequest, NextResponse } from 'next/server';
import {
  clearSocialStateCookie,
  getSocialBaseUrl,
  socialSettingsRedirect,
} from '../../socials/oauth-route.js';
import {
  exchangeGoogleCode,
  googleCallbackUrl,
  googleStateCookieName,
  googleStateCookiePath,
  listGoogleLocations,
} from '../../socials/google-oauth.js';

/** GET. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const baseUrl = getSocialBaseUrl(request);
  const secure = baseUrl.startsWith('https://');
  const stateCookie = {
    name: googleStateCookieName(),
    path: googleStateCookiePath(),
    secure,
  };

  const state = request.nextUrl.searchParams.get('state');
  const expectedState = request.cookies.get(stateCookie.name)?.value;
  const providerError =
    request.nextUrl.searchParams.get('error_description') ||
    request.nextUrl.searchParams.get('error');

  if (providerError) {
    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, { googleError: providerError }),
      stateCookie,
    );
  }

  if (!state || !expectedState || state !== expectedState) {
    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, {
        googleError:
          'The connection request expired or could not be verified. Try connecting again.',
      }),
      stateCookie,
    );
  }

  const code = request.nextUrl.searchParams.get('code');
  if (!code) {
    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, {
        googleError: 'Google did not return an authorization code. Try connecting again.',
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

    const googleProfile = social.googleProfile;
    const clientId =
      typeof googleProfile?.clientId === 'string' ? googleProfile.clientId.trim() : '';
    const clientSecret =
      typeof googleProfile?.clientSecret === 'string'
        ? googleProfile.clientSecret.trim()
        : '';

    if (googleProfile?.enabled !== true || !clientId || !clientSecret) {
      throw new Error('Google Profile is no longer enabled with valid OAuth credentials.');
    }

    const { accessToken, refreshToken } = await exchangeGoogleCode({
      clientId,
      clientSecret,
      code,
      redirectUri: googleCallbackUrl(baseUrl),
    });

    const locations = await listGoogleLocations(accessToken);
    const selected = locations[0];

    // An account without a location cannot publish, and saving empty tokens
    // would report "connected" in the settings while Posts and Projects never
    // offer Google. Clear any previous connection and say what is missing.
    if (!selected) {
      await payload.updateGlobal({
        slug: 'social-integration',
        data: {
          googleProfile: {
            ...googleProfile,
            accessToken: '',
            accountId: '',
            accountName: '',
            availableAccounts: [],
            refreshToken: '',
          },
        },
        depth: 0,
        overrideAccess: true,
      });

      return clearSocialStateCookie(
        socialSettingsRedirect(baseUrl, {
          googleError:
            'That Google account has no Business Profile location, so there is nothing to publish to. Use an account that manages a verified Business Profile, and enable the Business Profile APIs in the Google Cloud project.',
        }),
        stateCookie,
      );
    }

    await payload.updateGlobal({
      slug: 'social-integration',
      data: {
        googleProfile: {
          ...googleProfile,
          accessToken,
          accountId: selected.id,
          accountName: selected.name,
          availableAccounts: locations,
          refreshToken:
            refreshToken ||
            (typeof googleProfile?.refreshToken === 'string'
              ? googleProfile.refreshToken
              : ''),
        },
      },
      depth: 0,
      overrideAccess: true,
    });

    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, { googleConnected: 'true' }),
      stateCookie,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'The Google connection could not be completed.';
    const payload = await getPayloadClient();
    payload.logger.error({ err: error, msg: 'Google OAuth callback failed.' });

    return clearSocialStateCookie(
      socialSettingsRedirect(baseUrl, { googleError: message }),
      stateCookie,
    );
  }
}
