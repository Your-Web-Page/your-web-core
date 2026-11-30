/** Core implementation for api/socials/linkedin/disconnect. Mounted by the site's thin Next route binding. */
/** Module for LinkedIn disconnect route (app/api/socials/linkedin/disconnect/route.ts). */
import { getPayloadClient } from '../../cms/client.js';
import { type NextRequest, NextResponse } from 'next/server';
import {
  getSocialBaseUrl,
  socialRequestOriginAllowed,
} from '../../socials/oauth-route.js';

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

  await payload.updateGlobal({
    slug: 'social-integration',
    data: {
      linkedin: {
        ...social.linkedin,
        accessToken: '',
        accountId: '',
        accountName: '',
      },
    },
    depth: 0,
    overrideAccess: true,
  });

  return NextResponse.json({ ok: true });
}
