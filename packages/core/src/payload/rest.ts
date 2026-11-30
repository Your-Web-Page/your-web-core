/**
 * Generic Payload REST handlers.
 *
 * A site mounts the combined REST + GraphQL set through
 * `createPayloadApiHandlers` in `app/(payload)/api/[[...slug]]/route.ts`:
 *
 * ```ts
 * const routes = createPayloadRestRoutes(config);
 * export const GET = routes.GET;
 * ```
 */
import {
  REST_DELETE,
  REST_GET,
  REST_OPTIONS,
  REST_PATCH,
  REST_POST,
  REST_PUT,
} from '@payloadcms/next/routes';
import type { SanitizedConfig } from 'payload';

/** The config promise Payload's Next adapters expect. */
export type PayloadConfig = Promise<SanitizedConfig>;

/** Build the REST route handlers for one site's config. */
export function createPayloadRestRoutes(config: PayloadConfig) {
  return {
    GET: REST_GET(config),
    POST: REST_POST(config),
    DELETE: REST_DELETE(config),
    PATCH: REST_PATCH(config),
    PUT: REST_PUT(config),
    OPTIONS: REST_OPTIONS(config),
  };
}
