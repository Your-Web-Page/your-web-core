/** Core implementation for api/socials/linkedin/connect. Mounted by the site's thin Next route binding. */
/** Module for LinkedIn OAuth connect route (app/api/socials/linkedin/connect/route.ts). */
import { getPayloadClient } from '../../cms/client.js';
import { type NextRequest, NextResponse } from 'next/server';
import {
  getSocialBaseUrl,
  setSocialStateCookie,
  socialLoginRedirect,
  socialSettingsRedirect,
} from '../../socials/oauth-route.js';
import {
  buildLinkedInAuthorizationUrl,
  createLinkedInOAuthState,
  linkedinCallbackUrl,
  linkedinStateCookieName,
  linkedinStateCookiePath,
} from '../../socials/linkedin.js';

/** GET. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const baseUrl = getSocialBaseUrl(request);

  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: request.headers });

  if (!user) return socialLoginRedirect(baseUrl);

  const social = await payload.findGlobal({
    slug: 'social-integration',
    depth: 0,
    overrideAccess: true,
  });

  const linkedin = social.linkedin;
  const clientId =
    typeof linkedin?.clientId === 'string' ? linkedin.clientId.trim() : '';
  const clientSecret =
    typeof linkedin?.clientSecret === 'string' ? linkedin.clientSecret.trim() : '';

  if (linkedin?.enabled !== true) {
    return socialSettingsRedirect(baseUrl, {
      linkedinError: 'Enable LinkedIn and save the Social Integration settings before connecting.',
    });
  }

  if (!clientId || !clientSecret) {
    return socialSettingsRedirect(baseUrl, {
      linkedinError: 'Add your LinkedIn Client ID and Client Secret, then save before connecting.',
    });
  }

  const callbackUrl = linkedinCallbackUrl(baseUrl);
  const state = createLinkedInOAuthState();
  const authorizationUrl = buildLinkedInAuthorizationUrl({ clientId, callbackUrl, state });

  return setSocialStateCookie(NextResponse.redirect(authorizationUrl), {
    name: linkedinStateCookieName(),
    path: linkedinStateCookiePath(),
    secure: callbackUrl.startsWith('https://'),
    value: state,
  });
}
