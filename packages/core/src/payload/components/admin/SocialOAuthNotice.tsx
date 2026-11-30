'use client';

/** Module for social oauth notice (payload/components/admin/SocialOAuthNotice.tsx). */

import { Banner } from '@payloadcms/ui';
import { useEffect, useState } from 'react';

const LABELS: Record<string, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  google: 'Google Business Profile',
  linkedin: 'LinkedIn',
};

/** Notice type. */
type Notice = {
  message: string;
  type: 'danger' | 'success';
};

/** SocialOAuthNotice. */
export function SocialOAuthNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const connected = url.searchParams.get('metaConnected');
    const error = url.searchParams.get('metaError');
    const linkedinConnected = url.searchParams.get('linkedinConnected');
    const linkedinError = url.searchParams.get('linkedinError');
    const googleConnected = url.searchParams.get('googleConnected');
    const googleError = url.searchParams.get('googleError');

    const nextNotice: Notice | null = connected
      ? { message: `${LABELS[connected] ?? 'Channel'} connected.`, type: 'success' }
      : error
        ? { message: error, type: 'danger' }
        : linkedinConnected
          ? { message: 'LinkedIn connected.', type: 'success' }
          : linkedinError
            ? { message: linkedinError, type: 'danger' }
            : googleConnected
              ? { message: `${LABELS.google} connected.`, type: 'success' }
              : googleError
                ? { message: googleError, type: 'danger' }
                : null;

    if (!nextNotice) return;

    url.searchParams.delete('metaConnected');
    url.searchParams.delete('metaError');
    url.searchParams.delete('linkedinConnected');
    url.searchParams.delete('linkedinError');
    url.searchParams.delete('googleConnected');
    url.searchParams.delete('googleError');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);

    const timer = window.setTimeout(() => setNotice(nextNotice), 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (!notice) return null;

  return (
    <div style={{ marginBottom: '20px' }}>
      <Banner type={notice.type}>{notice.message}</Banner>
    </div>
  );
}
