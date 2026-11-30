/**
 * Generic Payload admin mounting.
 *
 * Sites keep tiny files under `app/(payload)` and bind their own config and
 * generated import map:
 *
 * ```tsx
 * export const generateMetadata = createPayloadAdminMetadata({ config });
 * export default createPayloadAdminPage({ config, importMap });
 * ```
 *
 * The admin *layout* stays in the site: its `serverFunction` must be a server
 * action compiled in the app, so a package cannot create it.
 */
import { generatePageMetadata, NotFoundPage, RootPage } from '@payloadcms/next/views';
import type { Metadata } from 'next';
import type { ImportMap, SanitizedConfig } from 'payload';

/** What every admin mount needs from the site. */
export interface PayloadAdminMount {
  config: Promise<SanitizedConfig>;
  importMap: ImportMap;
}

type AdminPageArgs = {
  params: Promise<{
    segments: string[];
  }>;
  searchParams: Promise<{
    [key: string]: string | string[];
  }>;
};

/** Render the Payload admin root page. */
export function createPayloadAdminPage({ config, importMap }: PayloadAdminMount) {
  return function PayloadAdminPage({ params, searchParams }: AdminPageArgs) {
    return RootPage({ config, importMap, params, searchParams });
  };
}

/** Generate the admin page metadata from the site's config. */
export function createPayloadAdminMetadata({ config }: Pick<PayloadAdminMount, 'config'>) {
  return function generateMetadata({ params, searchParams }: AdminPageArgs): Promise<Metadata> {
    return generatePageMetadata({ config, params, searchParams });
  };
}

/** Render Payload's admin not-found page. */
export function createPayloadAdminNotFound({ config, importMap }: PayloadAdminMount) {
  return function PayloadAdminNotFound({ params, searchParams }: AdminPageArgs) {
    return NotFoundPage({ config, params, searchParams, importMap });
  };
}
