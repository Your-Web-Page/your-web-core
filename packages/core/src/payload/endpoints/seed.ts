/** Module for seed (payload/endpoints/seed.ts). */
import type { Endpoint } from 'payload';
import { revalidateAllCmsCaches } from '../../lib/cache/cms-cache.js';
import {
  getPayloadSeedStatus,
  seedAllPayloadData,
  verifySeedPack,
} from '../seed/index.js';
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
          const report = await seedAllPayloadData(req.payload, String(req.user.id), pack);
          const { status, mismatches } = await verifySeedPack(req.payload, pack);
          revalidateAllCmsCaches(req.payload);

          if (mismatches.length > 0) {
            return Response.json(
              {
                ok: false,
                error: `Seed completed but its content is incomplete: ${mismatches.join('; ')}`,
                report,
                status,
              },
              { status: 500 },
            );
          }

          return Response.json({ ok: true, report, status });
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
