/** Core implementation for api/socials/status. Mounted by the site's thin Next route binding. */
/** Module for route (app/api/socials/status/route.ts). */
import { getPayloadClient } from '../../cms/client.js';
import { type NextRequest, NextResponse } from 'next/server';
import { buildSocialStatus } from '../../socials/status.js';

/** GET. */
export async function GET(request: NextRequest): Promise<NextResponse> {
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

  const response = NextResponse.json(
    buildSocialStatus(social, Boolean(process.env.SMTP_HOST)),
  );
  response.headers.set('Cache-Control', 'no-store');

  return response;
}
