/**
 * Generic Payload GraphQL handlers.
 *
 * A site normally mounts the combined REST + GraphQL set through
 * `createPayloadApiHandlers`; standalone mounts still work:
 *
 * ```ts
 * const routes = createPayloadGraphQLRoutes(config);
 * export const POST = routes.POST;
 * ```
 */
import { GRAPHQL_POST, REST_OPTIONS } from '@payloadcms/next/routes';
import type { PayloadConfig } from './rest.js';

/** Build the GraphQL route handlers for one site's config. */
export function createPayloadGraphQLRoutes(config: PayloadConfig) {
  return {
    POST: GRAPHQL_POST(config),
    OPTIONS: REST_OPTIONS(config),
  };
}
