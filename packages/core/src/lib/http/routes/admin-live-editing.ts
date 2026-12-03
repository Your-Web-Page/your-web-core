/**
 * Handler for `api/core/admin/live-editing`, the toolbar's live-editing
 * switches. The settings live on the site's `visual-editor` global, so this is
 * a thin, authenticated read/write of that global rather than a second store.
 */
import { type NextRequest, NextResponse } from 'next/server';
import { getPayloadClient } from '../../cms/client.js';
import { getRequestOrigin } from '../request-origin.js';

const noStoreHeaders = {
  'Cache-Control': 'no-store',
  Vary: 'Cookie',
};

/** The global this endpoint reads and writes. */
export const LIVE_EDITING_GLOBAL = 'visual-editor' as const;

/** Read a stored setting, treating a missing global as enabled. */
export function liveEditingState(doc: unknown): { enabled: boolean } {
  const value = (doc ?? {}) as { enabled?: unknown };
  return { enabled: value.enabled !== false };
}

/** GET: the current switches. */
export async function GET(request: NextRequest): Promise<Response> {
  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: request.headers });

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStoreHeaders });
  }

  const doc = await payload
    .findGlobal({ slug: LIVE_EDITING_GLOBAL, depth: 0, overrideAccess: true })
    .catch(() => null);
  return NextResponse.json(liveEditingState(doc), { headers: noStoreHeaders });
}

/** POST: turn live editing on or off. */
export async function POST(request: NextRequest): Promise<Response> {
  const payload = await getPayloadClient();
  const { user } = await payload.auth({ headers: request.headers });

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStoreHeaders });
  }
  // A browser sends Origin on this JSON POST; a foreign page must not be able
  // to flip the switches with the editor's cookie attached.
  const requestOrigin = request.headers.get('origin');
  if (requestOrigin && requestOrigin !== getRequestOrigin(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: noStoreHeaders });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid body.' }, { status: 400, headers: noStoreHeaders });
  }

  const input = (body ?? {}) as Record<string, unknown>;
  if (typeof input.enabled !== 'boolean') {
    return NextResponse.json(
      { error: 'Send enabled as a boolean.' },
      { status: 400, headers: noStoreHeaders },
    );
  }

  try {
    const doc = await payload.updateGlobal({
      slug: LIVE_EDITING_GLOBAL,
      data: { enabled: input.enabled },
      depth: 0,
    });
    return NextResponse.json(liveEditingState(doc), { headers: noStoreHeaders });
  } catch (cause) {
    return NextResponse.json(
      { error: cause instanceof Error ? cause.message : 'Could not save the setting.' },
      { status: 400, headers: noStoreHeaders },
    );
  }
}
