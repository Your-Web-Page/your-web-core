'use client';

/**
 * Social publishing settings.
 *
 * Connections, account pickers, channel switches and email identity live in a
 * hidden global behind this authenticated endpoint. Provider tokens never cross
 * this component's boundary.
 */
import { Button, useConfig } from '@payloadcms/ui';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SOCIAL_CHANNELS } from '../../../lib/social/types.js';

type Provider = 'meta' | 'google' | 'linkedin' | 'email';

type Account = {
  kind:
    | 'facebookPage'
    | 'instagram'
    | 'googleAccount'
    | 'googleLocation'
    | 'linkedinProfile'
    | 'linkedinOrganization';
  remoteId: string;
  name: string;
  username?: string;
  parentId?: string;
  avatarUrl?: string;
};

type Connection = {
  provider: Provider;
  status: 'connected' | 'needs-reconnect' | 'disconnected';
  displayName?: string;
  tokenExpiresAt?: string;
  scopes?: string;
  lastError?: string;
  lastCheckedAt?: string;
  mode: 'oauth' | 'mock';
  accounts: Account[];
  selected: {
    pageId?: string;
    instagramId?: string;
    googleAccountId?: string;
    googleLocationId?: string;
    linkedinUrn?: string;
    linkedinKind?: 'profile' | 'organization';
  };
};

type SocialState = {
  mock: boolean;
  tokenKey?: boolean;
  callbacks: Record<string, string>;
  connections: Connection[];
  providers?: Record<
    'meta' | 'google' | 'linkedin',
    { configured: boolean; missing: string[] }
  >;
  emailReady?: { configured: boolean; missing: string[] };
  channels: Record<string, boolean>;
  email: {
    fromName: string;
    fromAddress: string;
    replyTo: string;
    recipients: string[];
    postalAddress: string;
    brand: string;
  };
  groups: Array<{
    key: string;
    label: string;
    pluralLabel: string;
    globalSlug: string;
    channels: string[];
  }>;
  error?: string;
};

/** The label of every channel one provider publishes to. */
function providerChannels(provider: Provider): string {
  return SOCIAL_CHANNELS.filter((channel) => channel.provider === provider)
    .map((channel) => channel.label)
    .join(' · ');
}

const PROVIDERS: Array<{
  key: Exclude<Provider, 'email'>;
  name: string;
  blurb: string;
  channels: string;
}> = [
  {
    key: 'meta',
    name: 'Meta',
    blurb: 'Facebook Page posts and stories, linked Instagram professional account posts and stories.',
    channels: providerChannels('meta'),
  },
  {
    key: 'google',
    name: 'Google Business Profile',
    blurb: 'Local updates and photos for one verified business location.',
    channels: providerChannels('google'),
  },
  {
    key: 'linkedin',
    name: 'LinkedIn',
    blurb: 'Share as your profile or a company page you administer.',
    channels: providerChannels('linkedin'),
  },
];

const CHANNELS = SOCIAL_CHANNELS.map(({ key, label }) => ({ key, label }));

const cardStyle = {
  border: '1px solid var(--theme-elevation-150)',
  borderRadius: '6px',
  padding: '16px',
  background: 'var(--theme-elevation-0)',
  marginBottom: '14px',
} as const;

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '8px 10px',
  border: '1px solid var(--theme-elevation-200)',
  borderRadius: '4px',
  background: 'var(--theme-elevation-0)',
  color: 'var(--theme-text)',
  font: 'inherit',
  fontSize: '13px',
} as const;

const labelStyle = {
  display: 'block',
  marginBottom: '4px',
  fontSize: '11px',
  fontWeight: 600,
  letterSpacing: '.02em',
} as const;

/** A field with a label and one control. */
function Field({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <label style={{ display: 'block', marginBottom: '10px', flex: '1 1 220px' }}>
      <span style={labelStyle}>{label}</span>
      {children}
      {description ? (
        <span style={{ display: 'block', marginTop: '3px', fontSize: '10px', opacity: 0.65 }}>
          {description}
        </span>
      ) : null}
    </label>
  );
}

/** Copy a callback URL without a clipboard permission prompt failure. */
async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = value;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      return true;
    } catch {
      return false;
    }
  }
}

export const SocialSettings: React.FC = () => {
  const { config } = useConfig() as { config?: { routes?: { api?: string; admin?: string } } };
  const api = config?.routes?.api ?? '/api';
  const admin = config?.routes?.admin ?? '/admin';
  const [state, setState] = useState<SocialState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const load = useCallback(async (preserveDraft = false) => {
    try {
      const response = await fetch(`${api}/core/social/state`, {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      const body = (await response.json().catch(() => ({}))) as SocialState;
      if (!response.ok) throw new Error(body.error || `Could not load social settings (${response.status}).`);
      // Account and connection changes refresh the server state, but they must
      // not wipe email fields or switches the editor has typed but not saved.
      setState((current) =>
        preserveDraft && current
          ? { ...body, channels: current.channels, email: current.email }
          : body,
      );
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load social settings.');
    }
  }, [api]);

  useEffect(() => {
    // A provider returns from OAuth with a result in the query string. Show it
    // once, then remove it so a refresh does not repeat the notice.
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('social') === 'connected';
    const failure = params.get('socialError');
    if (connected || failure) {
      const url = new URL(window.location.href);
      url.searchParams.delete('social');
      url.searchParams.delete('socialError');
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
    void load().then(() => {
      if (connected) setSaved('Provider connected.');
      if (failure) setError(failure);
    });
  }, [load]);

  const post = useCallback(
    async (path: string, body: Record<string, unknown>, label: string): Promise<boolean> => {
      setBusy(label);
      setSaved(null);
      setError(null);
      try {
        const response = await fetch(`${api}/core/social/${path}`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(body),
        });
        const result = (await response.json().catch(() => ({}))) as {
          error?: string;
          url?: string;
          mock?: boolean;
        };
        if (!response.ok) throw new Error(result.error || `${label} failed.`);
        if (result.url) {
          window.location.href = result.url;
          return true;
        }
        await load(true);
        setSaved(
          result.mock
            ? `${label} complete in mock mode. No real account was contacted.`
            : `${label} saved.`,
        );
        return true;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : `${label} failed.`);
        return false;
      } finally {
        setBusy(null);
      }
    },
    [api, load],
  );

  const connectionFor = useCallback(
    (provider: Provider) => state?.connections.find((entry) => entry.provider === provider) ?? null,
    [state],
  );

  const toggleChannel = useCallback(
    async (key: string, next: boolean) => {
      if (!state) return;
      const label = `${CHANNELS.find((c) => c.key === key)?.label ?? key} switch`;
      const previous = state.channels;
      setState({ ...state, channels: { ...state.channels, [key]: next } });
      setBusy(label);
      setSaved(null);
      setError(null);
      try {
        const response = await fetch(`${api}/core/social/state`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ channels: { [key]: next } }),
        });
        const body = (await response.json().catch(() => ({}))) as Partial<SocialState> & {
          error?: string;
        };
        if (!response.ok) throw new Error(body.error || `${label} failed.`);
        // Take only the saved switches from the response. A full reload would
        // also reset email fields the editor has typed but not saved yet.
        setState((current) =>
          current
            ? {
                ...current,
                channels: body.channels ?? { ...current.channels, [key]: next },
              }
            : current,
        );
        setSaved(`${label} saved.`);
      } catch (cause) {
        // A failed save must not leave the switch showing a state the server
        // did not store. Revert only this switch so other edits survive.
        setState((current) =>
          current ? { ...current, channels: previous } : current,
        );
        setError(cause instanceof Error ? cause.message : `${label} failed.`);
      } finally {
        setBusy(null);
      }
    },
    [api, state],
  );

  const updateEmail = useCallback(
    (patch: Partial<SocialState['email']>) => {
      if (!state) return;
      setState({ ...state, email: { ...state.email, ...patch } });
    },
    [state],
  );

  const saveEmail = useCallback(async () => {
    if (!state) return;
    await post('state', { email: state.email }, 'Email settings');
  }, [post, state]);

  const callbackList = useMemo(
    () =>
      PROVIDERS.map((provider) => ({
        ...provider,
        url: state?.callbacks?.[provider.key] ?? '',
      })),
    [state],
  );

  if (!state && !error) {
    return <p style={{ fontSize: '12px', opacity: 0.65 }}>Loading social publishing settings…</p>;
  }

  return (
    <div style={{ maxWidth: '960px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '16px',
          marginBottom: '14px',
        }}
      >
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: '20px' }}>Social publishing</h2>
          <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.6, opacity: 0.75 }}>
            Connect the sending accounts, choose which channels are live, and set the email
            identity. Templates and previews live with each content section in the sidebar.
          </p>
        </div>
        <Button buttonStyle="secondary" margin={false} onClick={() => void load()} type="button">
          Refresh status
        </Button>
      </div>

      {state?.mock && (
        <div
          style={{
            ...cardStyle,
            borderLeft: '3px solid var(--theme-warning-500)',
            background: 'var(--theme-warning-50)',
            color: 'var(--theme-warning-850)',
            fontSize: '12px',
            lineHeight: 1.6,
          }}
        >
          <strong>Mock mode.</strong> OAuth, publishing and test emails are validated without
          contacting a provider or sending mail. Set <code>SOCIAL_MODE=live</code> and the
          provider credentials from <code>.env.example</code> to connect real accounts.
          {state.providers?.meta?.configured ||
          state.providers?.google?.configured ||
          state.providers?.linkedin?.configured ? (
            <> This server already has credentials for some providers; switching to live connects those real accounts.</>
          ) : null}
        </div>
      )}
      {state && state.mock === false && (
        <div
          style={{
            ...cardStyle,
            borderLeft: '3px solid var(--theme-success-500)',
            background: 'var(--theme-success-50)',
            color: 'var(--theme-success-850)',
            fontSize: '12px',
            lineHeight: 1.6,
          }}
        >
          <strong>Live publishing.</strong> A published post is sent to its provider, and
          email uses the site's SMTP connection. Scheduled posts run on the normal job queue.
        </div>
      )}
      {error && (
        <div
          style={{
            ...cardStyle,
            borderLeft: '3px solid var(--color-red-500)',
            background: 'var(--theme-error-50)',
            color: 'var(--theme-error-750)',
            fontSize: '12px',
          }}
        >
          {error}
        </div>
      )}
      {saved && (
        <p style={{ margin: '0 0 12px', fontSize: '12px', color: 'var(--theme-success-600)' }}>{saved}</p>
      )}

      {PROVIDERS.map((provider) => {
        const connection = connectionFor(provider.key);
        const accounts = connection?.accounts ?? [];
        const pages = accounts.filter((account) => account.kind === 'facebookPage');
        const instagrams = accounts.filter((account) => account.kind === 'instagram');
        const googleAccounts = accounts.filter((account) => account.kind === 'googleAccount');
        const googleLocations = accounts.filter((account) => account.kind === 'googleLocation');
        const linkedinAccounts = accounts.filter(
          (account) =>
            account.kind === 'linkedinProfile' || account.kind === 'linkedinOrganization',
        );
        const status = connection?.status ?? 'disconnected';
        const selected = connection?.selected ?? {};
        const callbackUrl = state?.callbacks?.[provider.key] ?? '';
        const readiness = state?.providers?.[provider.key];
        const missing = readiness?.missing ?? [];
        // Live publishing cannot start without the provider app credentials;
        // mock mode still connects so the flow can be checked first.
        const liveBlocked =
          state?.mock === false && (state?.tokenKey === false || !readiness?.configured);

        return (
          <section key={provider.key} style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ margin: '0 0 3px', fontSize: '16px' }}>{provider.name}</h3>
                <p style={{ margin: '0 0 3px', fontSize: '12px', lineHeight: 1.55, opacity: 0.75 }}>
                  {provider.blurb}
                </p>
                <p style={{ margin: 0, fontSize: '10px', letterSpacing: '.03em', opacity: 0.55 }}>
                  {provider.channels}
                </p>
                {liveBlocked && missing.length ? (
                  <p
                    style={{
                      margin: '6px 0 0',
                      fontSize: '11px',
                      color: 'var(--theme-warning-650)',
                    }}
                  >
                    Live mode needs {missing.join(' and ')} in the server environment.
                  </p>
                ) : null}
                {state?.mock === false && state?.tokenKey === false ? (
                  <p
                    style={{
                      margin: '6px 0 0',
                      fontSize: '11px',
                      color: 'var(--theme-warning-650)',
                    }}
                  >
                    Live mode needs SOCIAL_TOKEN_KEY to encrypt provider tokens.
                  </p>
                ) : null}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '.06em',
                    color:
                      status === 'connected'
                        ? 'var(--theme-success-600)'
                        : status === 'needs-reconnect'
                          ? 'var(--theme-warning-600)'
                          : 'var(--theme-elevation-500)',
                  }}
                >
                  {status.replace('-', ' ')}
                  {connection?.mode === 'mock' ? ' · mock' : ''}
                </span>
                {connection ? (
                  <>
                    <Button
                      buttonStyle="secondary"
                      disabled={busy !== null || liveBlocked}
                      margin={false}
                      onClick={() => post('connect', { provider: provider.key }, `Reconnect ${provider.name}`)}
                     
                      type="button"
                    >
                      Reconnect
                    </Button>
                    <Button
                      buttonStyle="ghost"
                      disabled={busy !== null}
                      margin={false}
                      onClick={() => post('disconnect', { provider: provider.key }, `Disconnect ${provider.name}`)}
                     
                      type="button"
                    >
                      Disconnect
                    </Button>
                  </>
                ) : (
                  <Button
                    buttonStyle="primary"
                    disabled={busy !== null || liveBlocked}
                    margin={false}
                    onClick={() => post('connect', { provider: provider.key }, `Connect ${provider.name}`)}
                   
                    type="button"
                  >
                    Connect
                  </Button>
                )}
              </div>
            </div>

            <div style={{ marginTop: '10px', fontSize: '11px', lineHeight: 1.6, opacity: 0.75 }}>
              {connection?.displayName ? <div><strong>Account:</strong> {connection.displayName}</div> : null}
              {connection?.tokenExpiresAt ? (
                <div>
                  <strong>Token expires:</strong>{' '}
                  {new Date(connection.tokenExpiresAt).toLocaleString()}
                </div>
              ) : null}
              {connection?.lastError ? (
                <div style={{ color: 'var(--theme-error-600)' }}>
                  <strong>Last error:</strong> {connection.lastError}
                </div>
              ) : null}
            </div>

            {provider.key === 'meta' && connection && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '12px' }}>
                <Field label="Facebook Page">
                  <select
                    style={inputStyle}
                    value={selected.pageId ?? ''}
                    onChange={(event) =>
                      post(
                        'account',
                        {
                          provider: 'meta',
                          selection: { ...selected, pageId: event.target.value },
                        },
                        'Facebook Page',
                      )
                    }
                  >
                    <option value="">Choose a Page</option>
                    {pages.map((page) => (
                      <option key={page.remoteId} value={page.remoteId}>
                        {page.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Instagram professional account">
                  <select
                    style={inputStyle}
                    value={selected.instagramId ?? ''}
                    onChange={(event) =>
                      post(
                        'account',
                        {
                          provider: 'meta',
                          selection: { ...selected, instagramId: event.target.value },
                        },
                        'Instagram account',
                      )
                    }
                  >
                    <option value="">No Instagram account</option>
                    {instagrams.map((account) => (
                      <option key={account.remoteId} value={account.remoteId}>
                        {account.name}{account.username ? ` (@${account.username})` : ''}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            )}

            {provider.key === 'google' && connection && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '12px' }}>
                <Field label="Business account">
                  <select
                    style={inputStyle}
                    value={selected.googleAccountId ?? ''}
                    onChange={(event) => {
                      const accountId = event.target.value;
                      const location = googleLocations.find((entry) => entry.parentId === accountId);
                      post(
                        'account',
                        {
                          provider: 'google',
                          selection: {
                            ...selected,
                            googleAccountId: accountId,
                            googleLocationId: location?.remoteId ?? '',
                          },
                        },
                        'Google account',
                      );
                    }}
                  >
                    <option value="">Choose an account</option>
                    {googleAccounts.map((account) => (
                      <option key={account.remoteId} value={account.remoteId}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Location">
                  <select
                    style={inputStyle}
                    value={selected.googleLocationId ?? ''}
                    onChange={(event) =>
                      post(
                        'account',
                        {
                          provider: 'google',
                          selection: { ...selected, googleLocationId: event.target.value },
                        },
                        'Google location',
                      )
                    }
                  >
                    <option value="">Choose a location</option>
                    {googleLocations
                      .filter(
                        (location) =>
                          !selected.googleAccountId || location.parentId === selected.googleAccountId,
                      )
                      .map((location) => (
                        <option key={location.remoteId} value={location.remoteId}>
                          {location.name}
                        </option>
                      ))}
                  </select>
                </Field>
              </div>
            )}

            {provider.key === 'linkedin' && connection && (
              <div style={{ marginTop: '12px' }}>
                <Field label="Send as">
                  <select
                    style={inputStyle}
                    value={selected.linkedinUrn ?? ''}
                    onChange={(event) => {
                      const account = linkedinAccounts.find((entry) =>
                        event.target.value.endsWith(entry.remoteId),
                      );
                      post(
                        'account',
                        {
                          provider: 'linkedin',
                          selection: {
                            ...selected,
                            linkedinUrn: event.target.value,
                            linkedinKind:
                              account?.kind === 'linkedinOrganization' ? 'organization' : 'profile',
                          },
                        },
                        'LinkedIn account',
                      );
                    }}
                  >
                    <option value="">Choose a profile or page</option>
                    {linkedinAccounts.map((account) => (
                      <option
                        key={account.remoteId}
                        value={`urn:li:${account.kind === 'linkedinOrganization' ? 'organization' : 'person'}:${account.remoteId}`}
                      >
                        {account.name}
                        {account.kind === 'linkedinOrganization' ? ' (company page)' : ' (profile)'}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            )}

            {connection && callbackUrl ? (
              <div style={{ marginTop: '10px' }}>
                <span style={{ ...labelStyle, marginBottom: '3px' }}>Callback URL</span>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <code
                    style={{
                      flex: '1 1 auto',
                      padding: '6px 8px',
                      background: 'var(--theme-elevation-50)',
                      border: '1px solid var(--theme-elevation-150)',
                      borderRadius: '3px',
                      fontSize: '11px',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {callbackUrl}
                  </code>
                  <Button
                    buttonStyle="ghost"
                    margin={false}
                    onClick={async () => {
                      const copied = await copyText(callbackUrl);
                      setSaved(copied ? 'Callback URL copied.' : 'Select the URL and copy it manually.');
                    }}
                   
                    type="button"
                  >
                    Copy
                  </Button>
                </div>
              </div>
            ) : (
              <div style={{ marginTop: '10px', fontSize: '11px', opacity: 0.6 }}>
                Callback URL: {callbackUrl || 'not available'}
              </div>
            )}
          </section>
        );
      })}

      <section style={cardStyle}>
        <h3 style={{ margin: '0 0 4px', fontSize: '16px' }}>Channel switches</h3>
        <p style={{ margin: '0 0 12px', fontSize: '12px', opacity: 0.75 }}>
          A channel publishes only when a section opts in and this switch is on. Switching a
          channel off never deletes its template or history.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: '8px' }}>
          {CHANNELS.map((channel) => {
            const usage = (state?.groups ?? [])
              .filter((group) => group.channels.includes(channel.key))
              .map((group) => group.label);
            return (
              <label
                key={channel.key}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  padding: '8px 10px',
                  border: '1px solid var(--theme-elevation-150)',
                  borderRadius: '4px',
                  fontSize: '12px',
                }}
              >
                <input
                  type="checkbox"
                  checked={state?.channels?.[channel.key] === true}
                  onChange={(event) => toggleChannel(channel.key, event.target.checked)}
                  disabled={busy !== null}
                  style={{ marginTop: '2px' }}
                />
                <span style={{ display: 'grid', gap: '2px' }}>
                  <span>{channel.label}</span>
                  <span style={{ fontSize: '10px', opacity: 0.6 }}>
                    {usage.length ? usage.join(' · ') : 'Not used by any section'}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </section>

      <section style={cardStyle}>
        <h3 style={{ margin: '0 0 4px', fontSize: '16px' }}>Email identity</h3>
        <p style={{ margin: '0 0 12px', fontSize: '12px', opacity: 0.75 }}>
          Used by the Email tab and the CASL footer. The SMTP connection is the site's existing
          email adapter.
        </p>
        {state?.mock === false && state.emailReady && !state.emailReady.configured ? (
          <p
            style={{
              margin: '0 0 12px',
              padding: '8px 10px',
              borderLeft: '3px solid var(--theme-warning-500)',
              background: 'var(--theme-warning-50)',
              color: 'var(--theme-warning-850)',
              fontSize: '12px',
              lineHeight: 1.6,
            }}
          >
            Live email needs {state.emailReady.missing.join(' and ')} in the server environment.
            A custom site email adapter can replace the built-in SMTP connection.
          </p>
        ) : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 14px' }}>
          <Field label="Brand">
            <input
              style={inputStyle}
              value={state?.email.brand ?? ''}
              onChange={(event) => updateEmail({ brand: event.target.value })}
            />
          </Field>
          <Field label="From name">
            <input
              style={inputStyle}
              value={state?.email.fromName ?? ''}
              onChange={(event) => updateEmail({ fromName: event.target.value })}
            />
          </Field>
          <Field label="From address">
            <input
              type="email"
              style={inputStyle}
              value={state?.email.fromAddress ?? ''}
              onChange={(event) => updateEmail({ fromAddress: event.target.value })}
            />
          </Field>
          <Field label="Reply-to">
            <input
              type="email"
              style={inputStyle}
              value={state?.email.replyTo ?? ''}
              onChange={(event) => updateEmail({ replyTo: event.target.value })}
            />
          </Field>
        </div>
        <Field label="Default recipients" description="Comma-separated. Document tokens cannot change recipients.">
          <input
            style={inputStyle}
            value={(state?.email.recipients ?? []).join(', ')}
            onChange={(event) =>
              updateEmail({
                recipients: event.target.value
                  .split(',')
                  .map((value) => value.trim())
                  .filter(Boolean),
              })
            }
          />
        </Field>
        <Field label="Business mailing address" description="Included in the CASL footer.">
          <textarea
            rows={3}
            style={inputStyle}
            value={state?.email.postalAddress ?? ''}
            onChange={(event) => updateEmail({ postalAddress: event.target.value })}
          />
        </Field>
        <Button
          buttonStyle="primary"
          disabled={busy !== null}
          margin={false}
          onClick={saveEmail}
          type="button"
        >
          Save email settings
        </Button>
      </section>

      <section style={cardStyle}>
        <h3 style={{ margin: '0 0 4px', fontSize: '16px' }}>Group templates</h3>
        <p style={{ margin: '0 0 12px', fontSize: '12px', opacity: 0.75 }}>
          A group with no social block gets no templates. Open a group's social global to edit its
          channels, image choice and previews.
        </p>
        {state?.groups.length ? (
          <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12px', lineHeight: 1.9 }}>
            {state.groups.map((group) => (
              <li key={group.key}>
                <a href={`${admin}/globals/${group.globalSlug}`} style={{ textDecoration: 'underline' }}>
                  {group.pluralLabel} social
                </a>
                <span style={{ opacity: 0.65 }}>
                  {' '}
                  — {group.channels.map((channel) => CHANNELS.find((entry) => entry.key === channel)?.label ?? channel).join(', ')}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p style={{ margin: 0, fontSize: '12px', opacity: 0.65 }}>
            No group has social channels enabled yet. Add a <code>social</code> block to a group in
            <code> src/content/groups.ts</code>.
          </p>
        )}
      </section>

      <section style={cardStyle}>
        <h3 style={{ margin: '0 0 4px', fontSize: '16px' }}>Provider callback URLs</h3>
        <p style={{ margin: '0 0 10px', fontSize: '12px', opacity: 0.75 }}>
          Register these exact URLs in each provider app. The callback requires an authenticated
          admin session and a single-use state.
        </p>
        {callbackList.map((provider) => (
          <div key={provider.key} style={{ marginBottom: '8px' }}>
            <span style={{ ...labelStyle, marginBottom: '2px' }}>{provider.name}</span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <code style={{ flex: 1, fontSize: '11px', overflowWrap: 'anywhere' }}>{provider.url}</code>
              <Button
                buttonStyle="ghost"
                margin={false}
                onClick={async () => {
                  const copied = await copyText(provider.url);
                  setSaved(copied ? `${provider.name} callback copied.` : 'Copy the URL manually.');
                }}
                type="button"
              >
                Copy
              </Button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};
