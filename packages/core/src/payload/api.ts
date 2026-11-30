/**
 * One Payload API dispatcher for the site's `(payload)/api/[[...slug]]` route.
 *
 * Payload needs REST and GraphQL adapters, but the site should not keep a
 * separate route file for each. This dispatcher keeps both behind one thin
 * catch-all binding.
 */
import type { NextRequest } from 'next/server';
import { createPayloadGraphQLRoutes } from './graphql.js';
import { createPayloadRestRoutes, type PayloadConfig } from './rest.js';

type PayloadApiContext = { params: Promise<{ slug?: string[] }> };
type PayloadApiHandler = (request: NextRequest, context: PayloadApiContext) => Promise<Response>;

/** Return the full Payload REST/GraphQL method set for one config. */
export function createPayloadApiHandlers(config: PayloadConfig) {
  const rest = createPayloadRestRoutes(config);
  const graphql = createPayloadGraphQLRoutes(config);

  const isGraphql = async (context: PayloadApiContext) =>
    (await context.params).slug?.join('/') === 'graphql';

  return {
    GET: rest.GET,
    POST: (async (request: NextRequest, context: PayloadApiContext) =>
      (await isGraphql(context))
        ? graphql.POST(request)
        : rest.POST(request, context)) as PayloadApiHandler,
    DELETE: rest.DELETE,
    PATCH: rest.PATCH,
    PUT: rest.PUT,
    OPTIONS: (async (request: NextRequest, context: PayloadApiContext) =>
      (await isGraphql(context))
        ? graphql.OPTIONS(request, context)
        : rest.OPTIONS(request, context)) as PayloadApiHandler,
  };
}
