/** Module for seed (payload/endpoints/seed.ts). */
import type { Endpoint } from 'payload';
import { revalidateAllCmsCaches } from '../../lib/cache/cms-cache.js';
import { getPayloadSeedStatus, seedAllPayloadData } from '../seed/index.js';
import type { SeedPack } from '../seed/index.js';

/** Build the authenticated seed endpoints for one site's content pack. */
export function seedEndpoints(pack: SeedPack): Endpoint[] {
  return [
    {
      path: '/seed',
      method: 'get',
      handler: async (req) => {
        if (!req.user) {
          return Response.json({ error: 'Authentication required.' }, { status: 401 });
        }
        return Response.json(await getPayloadSeedStatus(req.payload, pack.totals));
      },
    },
    {
      path: '/seed',
      method: 'post',
      handler: async (req) => {
        if (!req.user) {
          return Response.json({ error: 'Authentication required.' }, { status: 401 });
        }

        try {
          const report = await seedAllPayloadData(req.payload, req.user.id, pack);
          revalidateAllCmsCaches(req.payload);
          return Response.json({
            ok: true,
            report,
            status: await getPayloadSeedStatus(req.payload, pack.totals),
          });
        } catch (error) {
          return Response.json(
            { ok: false, error: error instanceof Error ? error.message : 'Seed failed.' },
            { status: 500 },
          );
        }
      },
    },
  ];
}
