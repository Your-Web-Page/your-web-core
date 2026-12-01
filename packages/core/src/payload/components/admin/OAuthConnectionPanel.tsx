'use client';

/**
 * Shared OAuth connection panel for the Social Integration settings (Facebook, Instagram,
 * LinkedIn, Google Business Profile). It mirrors the Facebook panel: callback
 * URL with copy, connection status, account picker, connect/disconnect, and a
 * silent verification call that re-reads the connected account from the provider.
 */

import {
  Banner,
  Button,
  CopyToClipboard,
  FieldDescription,
  FieldLabel,
  Select,
  useConfig,
  useForm,
  useFormFields,
  useFormModified,
} from '@payloadcms/ui';
import { useEffect, useRef, useState } from 'react';

/** Account type. */
type Account = {
  accessToken?: string;
  id: string;
  name: string;
};

const SAVE_TIMEOUT_MS = 15_000;

/**
 * withTimeout.
 * @param promise - The promise parameter.
 * @param ms - The ms parameter.
 */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('SAVE_TIMEOUT')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** readAccounts. */
function readAccounts(value: unknown): Account[] {
  let raw = value;

  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(raw)) return [];

  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];

    const account = entry as Record<string, unknown>;
    const id = typeof account.id === 'string' ? account.id : '';
    const name = typeof account.name === 'string' ? account.name : '';
    const accessToken =
      typeof account.accessToken === 'string' ? account.accessToken : undefined;

    if (!id || !name) return [];

    return [{ id, name, accessToken }];
  });
}

/** OAuthConnectionPanelProps interface. */
export interface OAuthConnectionPanelProps {
  /** Human label used in banners and buttons, e.g. `LinkedIn`. */
  label: string;
  /** Social group path, e.g. `meta.facebook`, `linkedin`, `googleProfile`. */
  fieldPrefix: string;
  /** Absolute callback path, e.g. `/api/core/socials/linkedin/callback`. */
  callbackPath: string;
  /** Provider-specific hint under the callback URL. */
  callbackHint: string;
  /** Hint under the account picker. */
  accountHint: string;
  connectPath: string;
  disconnectPath: string;
  /** POST endpoint that re-reads the account from the provider. */
  verifyPath: string;
  /** Whether the group stores a selectable list in `availableAccounts`. */
  withAccounts?: boolean;
  /** Extra form fields cleared on disconnect, e.g. a refresh token. */
  extraClearFields?: string[];
  /** Hint shown under the buttons while connected, e.g. how to switch accounts. */
  reconnectHint?: string;
}

/** OAuthConnectionPanel. */
export function OAuthConnectionPanel({
  label,
  fieldPrefix,
  callbackPath,
  callbackHint,
  accountHint,
  connectPath,
  disconnectPath,
  verifyPath,
  withAccounts = false,
  extraClearFields = [],
  reconnectHint,
}: OAuthConnectionPanelProps) {
  const { config } = useConfig();
  const { dispatchFields, setModified, submit } = useForm();
  const modified = useFormModified();
  const [actionError, setActionError] = useState('');
  const [pendingAccount, setPendingAccount] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const refreshAttempted = useRef(false);

  const values = useFormFields<{
    accountId: string;
    accountName: string;
    availableAccounts: unknown;
    token: string;
  }>(([fields]) => {
    const rawToken = fields[`${fieldPrefix}.accessToken`]?.value;
    const rawAccountId = fields[`${fieldPrefix}.accountId`]?.value;
    const rawAccountName = fields[`${fieldPrefix}.accountName`]?.value;

    return {
      accountId: typeof rawAccountId === 'string' ? rawAccountId : '',
      accountName: typeof rawAccountName === 'string' ? rawAccountName : '',
      availableAccounts: fields[`${fieldPrefix}.availableAccounts`]?.value,
      token: typeof rawToken === 'string' ? rawToken : '',
    };
  });

  const hasToken = Boolean(values.token);
  const accounts = readAccounts(values.availableAccounts);
  const selectedId = values.accountId || accounts[0]?.id || '';
  const selectedName =
    values.accountName || accounts.find((account) => account.id === selectedId)?.name || '';
  const callbackUrl = `${config.serverURL.replace(/\/+$/, '')}${callbackPath}`;

  useEffect(() => {
    if (!modified) setPendingAccount('');
  }, [modified]);

  useEffect(() => {
    if (
      refreshAttempted.current ||
      !hasToken ||
      accounts.length > 0 ||
      Boolean(values.accountName)
    ) {
      return;
    }

    refreshAttempted.current = true;
    const token = values.token;
    let cancelled = false;

    async function verifyConnection() {
      try {
        const response = await fetch(verifyPath, {
          method: 'POST',
          signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
        });

        if (!response.ok) return;

        const result = (await response.json()) as {
          accessToken?: unknown;
          account?: { id?: unknown; name?: unknown };
          accounts?: unknown;
        };
        const id = typeof result.account?.id === 'string' ? result.account.id : '';
        const name = typeof result.account?.name === 'string' ? result.account.name : '';
        const nextToken =
          typeof result.accessToken === 'string' && result.accessToken
            ? result.accessToken
            : token;
        const nextAccounts = withAccounts
          ? readAccounts(result.accounts).map((account) => ({ ...account, accessToken: nextToken }))
          : [];

        if (cancelled || !id || !name) return;

        dispatchFields({
          type: 'UPDATE',
          path: `${fieldPrefix}.accessToken`,
          value: nextToken,
          initialValue: nextToken,
        });
        dispatchFields({
          type: 'UPDATE',
          path: `${fieldPrefix}.accountId`,
          value: id,
          initialValue: id,
        });
        dispatchFields({
          type: 'UPDATE',
          path: `${fieldPrefix}.accountName`,
          value: name,
          initialValue: name,
        });

        if (withAccounts) {
          const list = nextAccounts.length ? nextAccounts : [{ id, name, accessToken: nextToken }];
          dispatchFields({
            type: 'UPDATE',
            path: `${fieldPrefix}.availableAccounts`,
            value: list,
            initialValue: list,
          });
        }
      } catch {
        // A reconnect remains available if the stored token has expired.
      }
    }

    void verifyConnection();

    return () => {
      cancelled = true;
    };
  }, [
    accounts.length,
    dispatchFields,
    fieldPrefix,
    hasToken,
    values.accountName,
    values.token,
    verifyPath,
    withAccounts,
  ]);

  function selectAccount(nextId: string) {
    const account = accounts.find((candidate) => candidate.id === nextId);

    // No initialValue here: that stays the value the page loaded with, so the
    // form has something to be dirty against.
    dispatchFields({
      type: 'UPDATE',
      path: `${fieldPrefix}.accountId`,
      value: nextId,
    });
    dispatchFields({
      type: 'UPDATE',
      path: `${fieldPrefix}.accountName`,
      value: account?.name ?? '',
    });

    if (account?.accessToken) {
      dispatchFields({
        type: 'UPDATE',
        path: `${fieldPrefix}.accessToken`,
        value: account.accessToken,
      });
    }

    // dispatchFields alone only changes field state. Payload marks the whole
    // form dirty (Save enabled, leave-without-saving prompt) from setModified,
    // which is what a normal field's setValue calls. Without it, picking
    // another account, or another business, was silently discarded.
    setModified(true);
    setPendingAccount(account?.name || nextId);
  }

  function clearConnectionFields() {
    dispatchFields({
      type: 'UPDATE',
      path: `${fieldPrefix}.accessToken`,
      value: '',
      initialValue: '',
    });
    dispatchFields({
      type: 'UPDATE',
      path: `${fieldPrefix}.accountId`,
      value: '',
      initialValue: '',
    });
    dispatchFields({
      type: 'UPDATE',
      path: `${fieldPrefix}.accountName`,
      value: '',
      initialValue: '',
    });

    if (withAccounts) {
      dispatchFields({
        type: 'UPDATE',
        path: `${fieldPrefix}.availableAccounts`,
        value: null,
        initialValue: null,
      });
    }

    for (const path of extraClearFields) {
      dispatchFields({ type: 'UPDATE', path, value: '', initialValue: '' });
    }
  }

  async function connect() {
    setActionError('');
    setConnecting(true);

    try {
      // The connect route reads the persisted global, so save the form first.
      const result = await withTimeout(
        submit({ disableSuccessStatus: true }),
        SAVE_TIMEOUT_MS,
      );
      if (!result || !result.res.ok) {
        setActionError('Save the Social Integration settings before connecting.');
        setConnecting(false);
        return;
      }

      window.location.href = new URL(connectPath, window.location.origin).toString();
    } catch (error) {
      setActionError(
        error instanceof Error && error.message === 'SAVE_TIMEOUT'
          ? 'Saving the Social Integration settings timed out. Try again.'
          : 'The Social Integration settings could not be saved. Try again.',
      );
      setConnecting(false);
    }
  }

  async function disconnect() {
    setActionError('');
    setDisconnecting(true);

    try {
      const response = await fetch(disconnectPath, {
        method: 'POST',
        signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new Error('disconnect-failed');
      }

      // The route has already cleared the stored connection. Reload so every
      // panel reads the persisted state, but first drop the connection fields
      // from the form so the reload cannot offer to restore them: clicking
      // "leave" on Payload's unsaved-changes prompt would save the old tokens
      // back over the disconnect. Unsaved edits elsewhere in the form stay.
      if (modified) clearConnectionFields();
      window.location.reload();
    } catch (error) {
      setActionError(
        error instanceof Error && error.name === 'TimeoutError'
          ? 'Disconnecting timed out. Try again.'
          : 'Could not disconnect. Try again.',
      );
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <div className="field-type" style={{ marginTop: '8px' }}>
      <div style={{ marginBottom: '16px' }}>
        <FieldLabel as="span" label={`${label} callback URL`} />
        <div style={{ alignItems: 'center', display: 'flex', gap: '8px' }}>
          <code
            style={{
              background: 'var(--theme-elevation-100)',
              border: '1px solid var(--theme-elevation-150)',
              borderRadius: '3px',
              flex: 1,
              fontSize: '12px',
              overflowWrap: 'anywhere',
              padding: '8px 10px',
            }}
          >
            <a href={callbackUrl} rel="noopener noreferrer" target="_blank">
              {callbackUrl}
            </a>
          </code>
          <CopyToClipboard value={callbackUrl} />
        </div>
        <FieldDescription description={callbackHint} path={`${fieldPrefix}.connection`} />
      </div>

      {hasToken ? (
        <Banner type="success">
          {selectedName ? `Connected as ${selectedName}.` : 'Connected.'}
        </Banner>
      ) : (
        <Banner type="default">Not connected yet.</Banner>
      )}

      {withAccounts && accounts.length ? (
        <div style={{ marginTop: '16px', maxWidth: '420px' }}>
          <FieldLabel
            as="label"
            htmlFor={`default-account-${fieldPrefix}`}
            label="Connected account"
          />
          <Select
            inputId={`default-account-${fieldPrefix}`}
            isClearable={false}
            isSearchable={false}
            onChange={(option) => {
              const next = Array.isArray(option) ? option[0] : option;
              if (next) selectAccount(String(next.value));
            }}
            options={accounts.map((account) => ({
              label: account.name,
              value: account.id,
            }))}
            placeholder="Select default account"
            value={accounts
              .filter((account) => account.id === selectedId)
              .map((account) => ({ label: account.name, value: account.id }))}
          />
          <FieldDescription
            description={accountHint}
            path={`${fieldPrefix}.accountId`}
          />
        </div>
      ) : selectedName ? (
        <div style={{ marginTop: '16px' }}>
          <FieldLabel as="span" label="Connected account" />
          <p style={{ margin: 0 }}>{selectedName}</p>
        </div>
      ) : null}

      {pendingAccount ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="warning">
            {`Save the settings to publish as ${pendingAccount}.`}
          </Banner>
        </div>
      ) : null}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' }}>
        {hasToken ? (
          <>
            <Button
              buttonStyle="secondary"
              loading={connecting}
              onClick={connect}
              type="button"
            >
              Reconnect
            </Button>
            <Button
              buttonStyle="destructive"
              loading={disconnecting}
              onClick={disconnect}
              type="button"
            >
              Disconnect {label}
            </Button>
          </>
        ) : (
          <Button
            buttonStyle="secondary"
            loading={connecting}
            onClick={connect}
            type="button"
          >
            Connect {label}
          </Button>
        )}
      </div>

      {hasToken && reconnectHint ? (
        <div style={{ marginTop: '10px' }}>
          <FieldDescription description={reconnectHint} path={`${fieldPrefix}.reconnect`} />
        </div>
      ) : null}

      {actionError ? (
        <div style={{ marginTop: '12px' }}>
          <Banner type="danger">{actionError}</Banner>
        </div>
      ) : null}
    </div>
  );
}
