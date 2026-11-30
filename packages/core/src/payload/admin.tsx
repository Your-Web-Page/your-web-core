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
 */
import { handleServerFunctions, RootLayout } from '@payloadcms/next/layouts';
import { generatePageMetadata, RootPage } from '@payloadcms/next/views';
import type { Metadata } from 'next';
import type { ImportMap, SanitizedConfig, ServerFunctionClient } from 'payload';
import React from 'react';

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

/** Render Payload's admin shell, including its server-function bridge. */
export function createPayloadAdminLayout({ config, importMap }: PayloadAdminMount) {
  const serverFunction: ServerFunctionClient = async function (args) {
    'use server';
    return handleServerFunctions({
      ...args,
      config,
      importMap,
    });
  };

  return function PayloadAdminLayout({ children }: { children: React.ReactNode }) {
    return (
      <RootLayout config={config} importMap={importMap} serverFunction={serverFunction}>
        {children}
      </RootLayout>
    );
  };
}
