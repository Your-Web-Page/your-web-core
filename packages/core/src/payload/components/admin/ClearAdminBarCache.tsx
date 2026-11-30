'use client';

/** Module for clear admin bar cache (payload/components/admin/ClearAdminBarCache.tsx). */

import { useEffect } from 'react';
import { forgetAnonymousAdminSession } from '../../../lib/cache/admin-bar-cache.js';

/**
 * Rendered in the admin sidebar, which only exists for an authenticated user.
 * Loading any CMS page therefore clears the "signed out" cache written by the
 * public toolbar probe, so the toolbar comes back on the public site.
 */
export function ClearAdminBarCache(): null {
  useEffect(() => {
    forgetAnonymousAdminSession();
  }, []);

  return null;
}
