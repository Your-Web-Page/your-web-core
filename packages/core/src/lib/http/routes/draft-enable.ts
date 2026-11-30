/** Core implementation for api/draft/enable. Mounted by the site's thin Next route binding. */
/** Module for route (app/api/draft/enable/route.ts). */

import { getPayloadClient } from '../../cms/client.js';
import { draftMode } from 'next/headers';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getPreviewSecret } from '../../preview/live-preview.js';
import { getRequestOrigin } from '../../http/request-origin.js';

/** GET. */
export async function GET(request: NextRequest): Promise<Response> {
  const { searchParams } = request.nextUrl;
  const path = searchParams.get('path');

  if (searchParams.get('previewSecret') !== getPreviewSecret()) {
    return new Response('You are not allowed to preview this page.', {
      status: 403,
    });
  }

  if (!path || !path.startsWith('/') || path.startsWith('//')) {
    return new Response('A valid preview path is required.', {
      status: 400,
    });
  }

  // Keep the preview on the same origin as the request so the admin session
  // cookie and CSRF checks match, regardless of localhost vs. 127.0.0.1.
  const destination = new URL(path, getRequestOrigin(request));

  const payload = await getPayloadClient();
  const { user } = await payload.auth({
    headers: request.headers,
  });

  if (!user) {
    return new Response('You are not allowed to preview this page.', {
      status: 403,
    });
  }

  (await draftMode()).enable();
  return NextResponse.redirect(destination);
}
