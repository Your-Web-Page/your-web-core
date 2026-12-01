'use client';

/** Module for publishing panel (payload/components/admin/PublishingPanel.tsx). */

import {
  Banner,
  Button,
  ConfirmationModal,
  FieldDescription,
  FieldLabel,
  useDocumentInfo,
  useField,
  useForm,
  useFormModified,
  useModal,
} from '@payloadcms/ui';
import { useEffect, useRef, useState } from 'react';

/** PublishChannel type. */
type PublishChannel = 'email' | 'facebook' | 'instagram' | 'googleProfile' | 'linkedin';
/** PublishingMode type. */
type PublishingMode = 'post' | 'project';

/** ChannelStatus type. */
type ChannelStatus = {
  accountName: string;
  connected: boolean;
  enabled: boolean;
};

/** SocialStatus type. */
type SocialStatus = {
  email: { configured: boolean; enabled: boolean };
  facebook: ChannelStatus;
  instagram: ChannelStatus;
  googleProfile: ChannelStatus;
  linkedin: ChannelStatus;
};

/** Notice type. */
type Notice = {
  text: string;
  type: 'danger' | 'success' | 'warning';
};

const PUBLISH_TIMEOUT_MS = 120_000;

/** formatWhen. */
function formatWhen(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/** channelLabel. */
function channelLabel(channel: PublishChannel): string {
  if (channel === 'facebook') return 'Facebook';
  if (channel === 'instagram') return 'Instagram';
  if (channel === 'linkedin') return 'LinkedIn';
  if (channel === 'googleProfile') return 'Google Profile';
  return 'email';
}

/** joinChannels. */
function joinChannels(channels: string[]): string {
  if (channels.length <= 1) return channels[0] || '';
  if (channels.length === 2) return `${channels[0]} and ${channels[1]}`;
  return `${channels.slice(0, -1).join(', ')}, and ${channels.at(-1)}`;
}

/** PublishingPanel. */
export function PublishingPanel() {
  return <PublishingPanelFor mode="post" />;
}

/** ProjectPublishingPanel. */
export function ProjectPublishingPanel() {
  return <PublishingPanelFor mode="project" />;
}

/** PublishingPanelFor. */
function PublishingPanelFor({ mode }: { mode: PublishingMode }) {
  const { hasPublishedDoc, id, unpublishedVersionCount } = useDocumentInfo();
  const { dispatchFields, setModified } = useForm();
  const modified = useFormModified();
  const { closeModal, openModal } = useModal();
  const { value: title } = useField<string>({ path: 'title' });
  const { value: lastSentAt } = useField<string>({ path: 'lastSentAt' });
  const { value: facebookPublishedAt } = useField<string>({
    path: 'facebookPublishedAt',
  });
  const { value: instagramPublishedAt } = useField<string>({
    path: 'instagramPublishedAt',
  });
  const { value: googleProfilePublishedAt } = useField<string>({
    path: 'googleProfilePublishedAt',
  });
  const { value: linkedinPublishedAt } = useField<string>({
    path: 'linkedinPublishedAt',
  });
  const [status, setStatus] = useState<SocialStatus | null>(null);
  const [statusError, setStatusError] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busyChannel, setBusyChannel] = useState<PublishChannel | null>(null);
  const publishingRef = useRef(false);

  const isProject = mode === 'project';
  const noun = isProject ? 'project' : 'post';
  const sendTarget = isProject ? 'sharing it to social' : 'sending it to email or social';
  const endpoint = isProject ? '/api/core/socials/publish' : '/api/core/posts/publish';

  useEffect(() => {
    let cancelled = false;

    async function loadStatus() {
      try {
        const response = await fetch('/api/core/socials/status', { cache: 'no-store' });
        if (!response.ok) throw new Error('status-request-failed');
        const result = (await response.json()) as SocialStatus;
        if (!cancelled) setStatus(result);
      } catch {
        if (!cancelled) setStatusError('Could not load the Social connection status.');
      }
    }

    void loadStatus();

    return () => {
      cancelled = true;
    };
  }, []);

  const hasUnpublishedChanges = Boolean(id) && (modified || unpublishedVersionCount > 0);
  const canPublish = Boolean(id && hasPublishedDoc && !hasUnpublishedChanges);
  const emailConfigured =
    status?.email?.configured === true && status.email.enabled !== false;
  const facebookConnected = status?.facebook?.connected === true;
  const instagramConnected = status?.instagram?.connected === true;
  const googleProfileConnected = status?.googleProfile?.connected === true;
  const linkedinConnected = status?.linkedin?.connected === true;
  const disconnectedChannels = [
    status?.facebook?.enabled === true && !facebookConnected ? 'Facebook' : '',
    status?.instagram?.enabled === true && !instagramConnected ? 'Instagram' : '',
    status?.linkedin?.enabled === true && !linkedinConnected ? 'LinkedIn' : '',
    status?.googleProfile?.enabled === true && !googleProfileConnected ? 'Google Profile' : '',
  ].filter(Boolean);
  const availableChannels = [
    !isProject && emailConfigured ? 'email subscribers' : '',
    facebookConnected ? 'Facebook' : '',
    instagramConnected ? 'Instagram' : '',
    linkedinConnected ? 'LinkedIn' : '',
    googleProfileConnected ? 'Google Profile' : '',
  ].filter(Boolean);

  function requestPublish(channel: PublishChannel) {
    if (!id) {
      setNotice({ type: 'danger', text: `Save this ${noun} before publishing it.` });
      return;
    }
    if (!hasPublishedDoc) {
      setNotice({
        type: 'danger',
        text: `Publish this ${noun} before ${sendTarget}.`,
      });
      return;
    }
    if (hasUnpublishedChanges) {
      setNotice({
        type: 'danger',
        text: `Publish the latest changes before ${sendTarget}.`,
      });
      return;
    }
    if (channel === 'email' && !emailConfigured) {
      setNotice({
        type: 'danger',
        text: status?.email?.enabled === false
          ? 'Enable email in Social Integration settings before sending.'
          : 'Configure SMTP_HOST before sending email.',
      });
      return;
    }
    if (channel === 'facebook' && !facebookConnected) {
      setNotice({
        type: 'danger',
        text: 'Connect Facebook in the Social Integration settings before publishing.',
      });
      return;
    }
    if (channel === 'instagram' && !instagramConnected) {
      setNotice({
        type: 'danger',
        text: 'Connect Instagram in the Social Integration settings before publishing.',
      });
      return;
    }
    if (channel === 'linkedin' && !linkedinConnected) {
      setNotice({
        type: 'danger',
        text: 'Connect LinkedIn in the Social Integration settings before publishing.',
      });
      return;
    }
    if (channel === 'googleProfile' && !googleProfileConnected) {
      setNotice({
        type: 'danger',
        text: 'Connect Google Profile in the Social Integration settings before publishing.',
      });
      return;
    }
    setNotice(null);
    openModal(`publishing-${channel}`);
  }

  async function postJson(url: string, body: Record<string, unknown>) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PUBLISH_TIMEOUT_MS),
    });
    const result = (await response.json().catch(() => ({}))) as {
      message?: unknown;
      lastSentAt?: unknown;
      postId?: unknown;
      publishedAt?: unknown;
      warning?: unknown;
    };

    return { response, result };
  }

  async function publish(channel: PublishChannel) {
    if (!id || publishingRef.current) return;

    publishingRef.current = true;
    setBusyChannel(channel);
    setNotice(null);

    try {
      if (channel === 'email') {
        const { response, result } = await postJson('/api/core/posts/send', { id });
        const message =
          typeof result.message === 'string'
            ? result.message
            : 'The email request finished.';
        setNotice({
          type: !response.ok
            ? 'danger'
            : response.status === 207 || result.warning === true
              ? 'warning'
              : 'success',
          text: message,
        });

        if (typeof result.lastSentAt === 'string') {
          dispatchFields({
            type: 'UPDATE',
            path: 'lastSentAt',
            value: result.lastSentAt,
            initialValue: result.lastSentAt,
          });
        }
        setModified(false);
        return;
      }

      const { response, result } = await postJson(endpoint, {
        ...(isProject ? { collection: 'projects' } : {}),
        channel,
        id,
      });
      const message =
        typeof result.message === 'string'
          ? result.message
          : `Could not publish to ${channelLabel(channel)}.`;

      if (!response.ok) {
        setNotice({ type: 'danger', text: message });
        return;
      }

      setNotice({
        type: result.warning === true ? 'warning' : 'success',
        text: message,
      });

      if (typeof result.publishedAt === 'string') {
        const atPath =
          channel === 'facebook'
            ? 'facebookPublishedAt'
            : channel === 'instagram'
              ? 'instagramPublishedAt'
              : channel === 'linkedin'
                ? 'linkedinPublishedAt'
                : 'googleProfilePublishedAt';
        dispatchFields({
          type: 'UPDATE',
          path: atPath,
          value: result.publishedAt,
          initialValue: result.publishedAt,
        });
      }

      if (typeof result.postId === 'string') {
        const idPath =
          channel === 'facebook'
            ? 'facebookPostId'
            : channel === 'instagram'
              ? 'instagramPostId'
              : channel === 'linkedin'
                ? 'linkedinPostId'
                : 'googleProfilePostId';
        dispatchFields({
          type: 'UPDATE',
          path: idPath,
          value: result.postId,
          initialValue: result.postId,
        });
      }

      setModified(false);
    } catch (error) {
      setNotice({
        type: 'danger',
        text:
          error instanceof Error && error.name === 'TimeoutError'
            ? 'Publishing timed out. Check the social account before retrying.'
            : 'The publishing request failed. Check the social account before retrying.',
      });
    } finally {
      publishingRef.current = false;
      setBusyChannel(null);
      closeModal(`publishing-${channel}`);
    }
  }

  return (
    <div className="field-type">
      <FieldLabel as="h3" label={`Publish this ${noun}`} />
      <FieldDescription
        description={
          availableChannels.length
            ? `Send ${title ? `“${title}”` : `this ${noun}`} to ${joinChannels(availableChannels)}.`
            : `Send this ${noun} to its available publishing channels.`
        }
        path="publishing"
      />

      {statusError ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="danger">{statusError}</Banner>
        </div>
      ) : null}

      {status && disconnectedChannels.length ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="warning">
            {joinChannels(disconnectedChannels)}{' '}
            {disconnectedChannels.length === 1 ? 'is' : 'are'} enabled but not connected, so{' '}
            {disconnectedChannels.length === 1 ? 'it is' : 'they are'} not offered here. Connect{' '}
            {disconnectedChannels.length === 1 ? 'it' : 'them'} in the Social Integration settings,
            then publish this {noun} again.
          </Banner>
        </div>
      ) : null}

      {!id ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="warning">
            Save this {noun} before {sendTarget}.
          </Banner>
        </div>
      ) : !hasPublishedDoc ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="warning">
            Publish this {noun} before {sendTarget}.
          </Banner>
        </div>
      ) : hasUnpublishedChanges ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="warning">
            Publish the latest changes before {sendTarget}.
          </Banner>
        </div>
      ) : null}

      {notice ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type={notice.type}>{notice.text}</Banner>
        </div>
      ) : null}

      {!isProject && emailConfigured ? (
        <section style={{ marginTop: '22px' }}>
          <FieldLabel as="h3" label="Email" />
          <Banner type={lastSentAt ? 'success' : 'default'}>
            {lastSentAt
              ? `Last sent for email ${formatWhen(lastSentAt)}.`
              : 'Email has not been sent yet.'}
          </Banner>
          <div style={{ marginTop: '10px' }}>
            <Button
              buttonStyle="secondary"
              disabled={!canPublish || busyChannel !== null}
              loading={busyChannel === 'email'}
              onClick={() => requestPublish('email')}
              type="button"
            >
              Publish to email
            </Button>
          </div>
        </section>
      ) : null}

      {facebookConnected ? (
        <section style={{ marginTop: '22px' }}>
          <FieldLabel as="h3" label="Facebook" />
          <Banner type={facebookPublishedAt ? 'success' : 'default'}>
            {facebookPublishedAt
              ? `${isProject ? 'Last published to' : 'Last sent for'} Facebook ${formatWhen(facebookPublishedAt)}.`
              : `Facebook has not been ${isProject ? 'published' : 'sent'} yet.`}
          </Banner>
          <div style={{ marginTop: '10px' }}>
            <Button
              buttonStyle="secondary"
              disabled={!canPublish || busyChannel !== null}
              loading={busyChannel === 'facebook'}
              onClick={() => requestPublish('facebook')}
              type="button"
            >
              Publish to Facebook
            </Button>
          </div>
        </section>
      ) : null}

      {instagramConnected ? (
        <section style={{ marginTop: '22px' }}>
          <FieldLabel as="h3" label="Instagram" />
          <Banner type={instagramPublishedAt ? 'success' : 'default'}>
            {instagramPublishedAt
              ? `${isProject ? 'Last published to' : 'Last sent for'} Instagram ${formatWhen(instagramPublishedAt)}.`
              : `Instagram has not been ${isProject ? 'published' : 'sent'} yet.`}
          </Banner>
          <div style={{ marginTop: '10px' }}>
            <Button
              buttonStyle="secondary"
              disabled={!canPublish || busyChannel !== null}
              loading={busyChannel === 'instagram'}
              onClick={() => requestPublish('instagram')}
              type="button"
            >
              Publish to Instagram
            </Button>
          </div>
        </section>
      ) : null}
      {linkedinConnected ? (
        <section style={{ marginTop: '22px' }}>
          <FieldLabel as="h3" label="LinkedIn" />
          <Banner type={linkedinPublishedAt ? 'success' : 'default'}>
            {linkedinPublishedAt
              ? `${isProject ? 'Last published to' : 'Last sent for'} LinkedIn ${formatWhen(linkedinPublishedAt)}.`
              : `LinkedIn has not been ${isProject ? 'published' : 'sent'} yet.`}
          </Banner>
          <div style={{ marginTop: '10px' }}>
            <Button
              buttonStyle="secondary"
              disabled={!canPublish || busyChannel !== null}
              loading={busyChannel === 'linkedin'}
              onClick={() => requestPublish('linkedin')}
              type="button"
            >
              Publish to LinkedIn
            </Button>
          </div>
        </section>
      ) : null}
      {googleProfileConnected ? (
        <section style={{ marginTop: '22px' }}>
          <FieldLabel as="h3" label="Google Profile" />
          <Banner type={googleProfilePublishedAt ? 'success' : 'default'}>
            {googleProfilePublishedAt
              ? `${isProject ? 'Last published to' : 'Last sent for'} Google Profile ${formatWhen(googleProfilePublishedAt)}.`
              : `Google Profile has not been ${isProject ? 'published' : 'sent'} yet.`}
          </Banner>
          <div style={{ marginTop: '10px' }}>
            <Button
              buttonStyle="secondary"
              disabled={!canPublish || busyChannel !== null}
              loading={busyChannel === 'googleProfile'}
              onClick={() => requestPublish('googleProfile')}
              type="button"
            >
              Publish to Google Profile
            </Button>
          </div>
        </section>
      ) : null}

      {status &&
      (isProject
        ? !facebookConnected &&
          !instagramConnected &&
          !linkedinConnected &&
          !googleProfileConnected
        : !emailConfigured &&
          !facebookConnected &&
          !instagramConnected &&
          !linkedinConnected &&
          !googleProfileConnected) ? (
        <div style={{ marginTop: '22px' }}>
          <Banner type="default">
            {isProject
              ? 'No publishing channels are available. Connect Facebook, Instagram, LinkedIn or Google Profile in the Social Integration settings.'
              : 'No publishing channels are available. Configure email or connect a social account in the Social Integration settings.'}
          </Banner>
        </div>
      ) : null}

      {!isProject ? (
        <ConfirmationModal
          modalSlug="publishing-email"
          heading={lastSentAt ? 'Send this post again?' : 'Send this post?'}
          body={
            lastSentAt
              ? `It was sent on ${formatWhen(lastSentAt)}. Sending again emails every subscriber a second time, and it cannot be recalled.`
              : 'This sends the published post to every subscriber. It cannot be recalled once it is sent.'
          }
          confirmLabel={lastSentAt ? 'Send again' : 'Send to subscribers'}
          confirmingLabel="Sending…"
          cancelLabel="Cancel"
          onCancel={() => closeModal('publishing-email')}
          onConfirm={() => publish('email')}
        />
      ) : null}

      <ConfirmationModal
        modalSlug="publishing-facebook"
        heading="Publish to Facebook?"
        body={
          facebookPublishedAt
            ? `This ${noun} was already published on ${formatWhen(facebookPublishedAt)}. Publishing again creates a new Facebook post.`
            : 'This creates a post on the connected Facebook Page.'
        }
        confirmLabel={facebookPublishedAt ? 'Publish again' : 'Publish to Facebook'}
        confirmingLabel="Publishing…"
        cancelLabel="Cancel"
        onCancel={() => closeModal('publishing-facebook')}
        onConfirm={() => publish('facebook')}
      />

      <ConfirmationModal
        modalSlug="publishing-instagram"
        heading="Publish to Instagram?"
        body={
          instagramPublishedAt
            ? `This ${noun} was already published on ${formatWhen(instagramPublishedAt)}. Publishing again creates a new Instagram post.`
            : 'This creates a post on the connected Instagram account using the selected image.'
        }
        confirmLabel={instagramPublishedAt ? 'Publish again' : 'Publish to Instagram'}
        confirmingLabel="Publishing…"
        cancelLabel="Cancel"
        onCancel={() => closeModal('publishing-instagram')}
        onConfirm={() => publish('instagram')}
      />
      <ConfirmationModal
        modalSlug="publishing-linkedin"
        heading="Publish to LinkedIn?"
        body={
          linkedinPublishedAt
            ? `This ${noun} was already published on ${formatWhen(linkedinPublishedAt)}. Publishing again creates a new LinkedIn post.`
            : 'This creates a post on the connected LinkedIn company page.'
        }
        confirmLabel={linkedinPublishedAt ? 'Publish again' : 'Publish to LinkedIn'}
        confirmingLabel="Publishing…"
        cancelLabel="Cancel"
        onCancel={() => closeModal('publishing-linkedin')}
        onConfirm={() => publish('linkedin')}
      />
      <ConfirmationModal
        modalSlug="publishing-googleProfile"
        heading="Publish to Google Profile?"
        body={
          googleProfilePublishedAt
            ? `This ${noun} was already published on ${formatWhen(googleProfilePublishedAt)}. Publishing again creates another Google Business Profile update.`
            : 'This creates a post on the connected Google Business Profile using the selected image.'
        }
        confirmLabel={googleProfilePublishedAt ? 'Publish again' : 'Publish to Google Profile'}
        confirmingLabel="Publishing…"
        cancelLabel="Cancel"
        onCancel={() => closeModal('publishing-googleProfile')}
        onConfirm={() => publish('googleProfile')}
      />
    </div>
  );
}
