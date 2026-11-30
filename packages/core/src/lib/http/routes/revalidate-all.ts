/** Core implementation for api/revalidate-all. Mounted by the site's thin Next route binding. */
/** Module for route (app/api/revalidate-all/route.ts). */
import { NextRequest, NextResponse } from 'next/server';
import { getPayloadClient } from '../../cms/client.js';
import { revalidateAllCmsCaches } from '../../cache/cms-cache.js';

/**
 * POST /api/revalidate-all
 *
 * Busts every Next.js cache tag used by the CMS:
 *  - All collection tags (collection-{slug})
 *  - All global tags (global-{slug})
 *  - Sitemap + redirects
 *  - Layout paths
 *
 * Requires either an authenticated Payload session (cookie-based) or the
 * server-only Payload secret used by scheduled jobs.
 */
export async function POST(request: NextRequest) {
  try {
    const payload = await getPayloadClient();

    const secret = process.env.PAYLOAD_SECRET;
    const internalRequest =
      Boolean(secret) && request.headers.get('authorization') === `Bearer ${secret}`;

    if (!internalRequest) {
      const { user } = await payload.auth({ headers: request.headers });
      if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
    }

    const { collections, globals } = revalidateAllCmsCaches(payload);

    return NextResponse.json({
      ok: true,
      revalidated: true,
      message: 'All cache tags cleared successfully.',
      collections,
      globals,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[revalidate-all]', err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Revalidation failed.' },
      { status: 500 },
    );
  }
}
