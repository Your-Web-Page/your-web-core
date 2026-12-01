'use client';

/** Settings tools for seeding CMS data and clearing the site cache. */

import { Button } from '@payloadcms/ui';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Payload endpoint replies (`/api/seed`, `/api/core/revalidate-all`). */
interface ActionResponse {
  error?: string;
  message?: string;
  ok?: boolean;
}

const SEED_WARNING =
  'Replaces seeded pages, section landing content, navigation and footer, Settings, posts, projects, services, FAQs, testimonials and forms. It clears form submissions and resets publishing and email switches to the seeded defaults; users and subscribers are kept.';

/** Status line shared by both actions. */
type Status = {
  text: string;
  type: 'error' | 'success';
};

/**
 * Settings tools: seed the CMS with the site content, and clear every Next.js
 * cache tag so the public pages pick up the latest content.
 */
export const SeedBanner = () => {
  const router = useRouter();
  const [seeding, setSeeding] = useState(false);
  const [busting, setBusting] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  const busy = seeding || busting;

  async function handleSeed() {
    if (!window.confirm(`${SEED_WARNING}\n\nContinue?`)) return;
    setSeeding(true);
    setStatus(null);
    try {
      const response = await fetch('/api/seed', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = (await response.json()) as ActionResponse;

      if (!response.ok || !data.ok) {
        setStatus({ text: data.error || 'Could not seed Payload CMS data.', type: 'error' });
        return;
      }

      setStatus({ text: data.message || 'Site content seeded.', type: 'success' });
      router.refresh();
    } catch {
      setStatus({ text: 'Network error while running seed.', type: 'error' });
    } finally {
      setSeeding(false);
    }
  }

  async function handleBust() {
    setBusting(true);
    setStatus(null);
    try {
      const response = await fetch('/api/core/revalidate-all', {
        method: 'POST',
        credentials: 'include',
      });
      const data = (await response.json()) as ActionResponse;

      if (!response.ok || !data.ok) {
        setStatus({ text: data.error || 'Cache clear failed.', type: 'error' });
        return;
      }

      setStatus({
        text: data.message || 'All cache tags cleared successfully!',
        type: 'success',
      });
      router.refresh();
    } catch {
      setStatus({ text: 'Network error. Could not reach /api/core/revalidate-all.', type: 'error' });
    } finally {
      setBusting(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: '12px', marginBottom: '28px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
        <Button
          onClick={handleSeed}
          disabled={busy}
          buttonStyle="primary"
          size="medium"
        >
          {seeding ? 'Seeding…' : 'Seed site content'}
        </Button>
        <Button
          onClick={handleBust}
          disabled={busy}
          buttonStyle="secondary"
          size="medium"
        >
          {busting ? 'Clearing cache…' : 'Clear all cache'}
        </Button>
      </div>

      <p
        style={{
          margin: 0,
          color: 'var(--color-text-secondary)',
          fontSize: '12px',
          lineHeight: 1.5,
        }}
      >
        {SEED_WARNING}
      </p>

      {status ? (
        <p
          role={status.type === 'error' ? 'alert' : 'status'}
          style={{
            margin: 0,
            padding: '10px 12px',
            borderLeft: `4px solid ${
              status.type === 'error' ? 'var(--color-text-danger)' : 'var(--color-text-success)'
            }`,
            background: 'var(--color-bg-secondary)',
            color: 'var(--color-text)',
            fontSize: '13px',
          }}
        >
          {status.text}
        </p>
      ) : null}
    </div>
  );
};
