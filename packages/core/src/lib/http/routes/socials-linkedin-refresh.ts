/** Core implementation for api/socials/linkedin/refresh. Mounted by the site's thin Next route binding. */
/** Module for LinkedIn verification route (app/api/socials/linkedin/refresh/route.ts). */
import { getPayloadClient } from '../../cms/client.js';
import { type NextRequest, NextResponse } from 'next/server';
import {
  getSocialBaseUrl,
  socialRequestOriginAllowed,
} from '../../socials/oauth-route.js';
import { fetchLinkedInOrganizations } from '../../socials/linkedin.js';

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

  const linkedin = social.linkedin;
  const token = typeof linkedin?.accessToken === 'string' ? linkedin.accessToken.trim() : '';

  if (linkedin?.enabled !== true || !token) {
    return NextResponse.json({ error: 'LinkedIn is not connected.' }, { status: 400 });
  }

  try {
    const organizations = await fetchLinkedInOrganizations(token);
    const selected =
      organizations.find((organization) => organization.id === linkedin.accountId) ??
      organizations[0];

    if (!selected) {
      throw new Error(
        'No LinkedIn company pages you administer were found. Reconnect LinkedIn after the app has r_organization_admin and w_organization_social.',
      );
    }

    await payload.updateGlobal({
      slug: 'social-integration',
      data: {
        linkedin: {
          ...linkedin,
          accountId: selected.id,
          accountName: selected.name,
          availableAccounts: organizations,
        },
      },
      depth: 0,
      overrideAccess: true,
    });

    const response = NextResponse.json({
      account: { id: selected.id, name: selected.name },
      accounts: organizations,
    });
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (error) {
    payload.logger.error({ err: error, msg: 'LinkedIn verification failed.' });

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Could not verify the LinkedIn connection.',
      },
      { status: 502 },
    );
  }
}
