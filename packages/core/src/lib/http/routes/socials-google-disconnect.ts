/** Handler for `api/core/socials/google/disconnect`, called by the universal API dispatcher. */
import { getPayloadClient } from '../../cms/client.js';
import { type NextRequest, NextResponse } from 'next/server';
import {
  getSocialBaseUrl,
  socialRequestOriginAllowed,
} from '../../socials/oauth-route.js';
import { revokeGoogleToken } from '../../socials/google-oauth.js';

/** POST. */
export async function POST(request: NextRequest): Promise<NextResponse> {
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

  const googleProfile = social.googleProfile;
  const refreshToken =
    typeof googleProfile?.refreshToken === 'string' ? googleProfile.refreshToken.trim() : '';
  const accessToken =
    typeof googleProfile?.accessToken === 'string' ? googleProfile.accessToken.trim() : '';

  // Revoke before clearing the local copy. Clearing only our record leaves the
  // app in the Google account's connected apps and lets the next consent
  // silently reuse the same account, which looks like "disconnect did nothing".
  const revoked = await revokeGoogleToken(refreshToken || accessToken);
  if (!revoked && (refreshToken || accessToken)) {
    payload.logger.warn({
      msg: 'Google token revocation failed; the local connection was cleared anyway.',
    });
  }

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

  return NextResponse.json({ ok: true, revoked });
}
