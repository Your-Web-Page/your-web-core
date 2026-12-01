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
type PublishingMode = 'post' | 'project' | 'group';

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

/** One rendered placement returned by the preview endpoint. */
type PreviewPlacement = {
  enabled: boolean;
  imageId?: string | number;
  imageRequired: boolean;
  imageUrl: string | null;
  label: string;
  placement: string;
  text: string;
};

/** The complete server-rendered preview. */
type Preview = {
  email?: {
    enabled: boolean;
    error?: string;
    from?: string;
    html?: string;
    subject?: string;
  };
  fields: { key: string; label: string; value: string }[];
  placements: PreviewPlacement[];
  policyEnforced?: boolean;
  title: string;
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

/** The placement a legacy channel previews. */
function placementForChannel(
  channel: PublishChannel,
  isProject: boolean,
): string | null {
  if (channel === 'email') return 'email-feed';
  if (channel === 'googleProfile') {
    return isProject ? 'google-photos' : 'google-updates';
  }
  if (channel === 'facebook') return 'facebook-feed';
  if (channel === 'instagram') return 'instagram-feed';
  return 'linkedin-feed';
}

/** The preview body shared by every channel confirmation. */
function PreviewBody({
  caption,
  channel,
  isProject,
  noun,
  onCaptionChange,
  preview,
  repeatWarning,
}: {
  caption?: string;
  channel: PublishChannel;
  isProject: boolean;
  noun: string;
  onCaptionChange?: (value: string) => void;
  preview: Preview | null;
  repeatWarning?: string;
}) {
  if (!preview) {
    return <p>Loading the generated preview…</p>;
  }

  if (channel === 'email') {
    if (preview.email?.error) {
      return <Banner type="danger">{preview.email.error}</Banner>;
    }
    if (!preview.email?.html) {
      return (
        <Banner type="warning">
          Email is not enabled for this entry in the group publishing policy.
        </Banner>
      );
    }

    return (
      <div>
        <p style={{ margin: '0 0 8px' }}>
          <strong>Subject:</strong> {preview.email.subject}
        </p>
        {preview.email.from ? (
          <p style={{ margin: '0 0 14px' }}>
            <strong>From:</strong> {preview.email.from}
          </p>
        ) : null}
        <iframe
          sandbox=""
          srcDoc={preview.email.html}
          style={{
            background: '#fff',
            border: '1px solid var(--theme-elevation-150)',
            borderRadius: 4,
            height: 420,
            width: '100%',
          }}
          title={`${preview.title} email preview`}
        />
        {repeatWarning ? (
          <p style={{ margin: '12px 0 0', opacity: 0.75 }}>{repeatWarning}</p>
        ) : null}
        <p style={{ margin: '12px 0 0', opacity: 0.75 }}>
          This is the exact HTML each subscriber receives. Send it only after checking
          the copy and image.
        </p>
      </div>
    );
  }

  const placementId = placementForChannel(channel, isProject);
  const placement = preview.placements.find((item) => item.placement === placementId);

  if (!placement) {
    return (
      <Banner type="warning">
        This channel is not enabled for the {noun} group. Enable its placement in the
        publishing policy before publishing.
      </Banner>
    );
  }

  if (!placement.enabled) {
    return (
      <Banner type="warning">
        {placement.label} is disabled for this entry. Enable it in the Publishing
        overrides before publishing.
      </Banner>
    );
  }

  return (
    <div>
      <dl style={{ display: 'grid', gap: 6, gridTemplateColumns: 'auto 1fr', margin: '0 0 16px' }}>
        {preview.fields.map((field) => (
          <div key={field.key} style={{ display: 'contents' }}>
            <dt style={{ fontWeight: 600 }}>{field.label}</dt>
            <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{field.value}</dd>
          </div>
        ))}
      </dl>
      {onCaptionChange ? (
        <label style={{ display: 'block' }}>
          <span style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
            Post text (generated, editable)
          </span>
          <textarea
            onChange={(event) => onCaptionChange(event.target.value)}
            rows={Math.min(12, Math.max(4, (caption ?? placement.text).split('\n').length))}
            style={{
              border: '1px solid var(--theme-elevation-150)',
              borderRadius: 4,
              font: 'inherit',
              padding: 12,
              resize: 'vertical',
              width: '100%',
            }}
            value={caption ?? placement.text}
          />
        </label>
      ) : (
        <div
          style={{
            border: '1px solid var(--theme-elevation-150)',
            borderRadius: 4,
            padding: 14,
            whiteSpace: 'pre-line',
          }}
        >
          {placement.text}
        </div>
      )}
      {placement.imageUrl ? (
        <img
          alt={`${preview.title} preview`}
          src={placement.imageUrl}
          style={{ borderRadius: 4, marginTop: 14, maxHeight: 260, maxWidth: '100%' }}
        />
      ) : placement.imageRequired ? (
        <Banner type="warning">
          This placement needs an image. Choose a custom image, an entry image, a group
          default, or a Settings image before publishing.
        </Banner>
      ) : null}
      {repeatWarning ? (
        <p style={{ margin: '14px 0 0', opacity: 0.75 }}>{repeatWarning}</p>
      ) : null}
    </div>
  );
}

/** PublishingPanel. */
export function PublishingPanel() {
  return <PublishingPanelFor mode="post" />;
}

/** ProjectPublishingPanel. */
export function ProjectPublishingPanel() {
  return <PublishingPanelFor mode="project" />;
}

/** Publishing panel for a site-generated group collection. */
export function GroupPublishingPanel() {
  const { collectionSlug } = useDocumentInfo();
  if (!collectionSlug) {
    return (
      <Banner type="danger">
        The publishing panel could not identify this collection. Reload the document.
      </Banner>
    );
  }
  return <PublishingPanelFor mode="group" collection={collectionSlug} />;
}

/** PublishingPanelFor. */
function PublishingPanelFor({
  collection,
  mode,
}: {
  collection?: string;
  mode: PublishingMode;
}) {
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
  const [preview, setPreview] = useState<Preview | null>(null);
  const [caption, setCaption] = useState('');
  const [previewing, setPreviewing] = useState<PublishChannel | null>(null);
  const publishingRef = useRef(false);

  const isGroup = mode === 'group';
  const isProject = mode === 'project';
  const effectiveCollection = collection ?? (isProject ? 'projects' : 'posts');
  const noun = isGroup ? 'entry' : isProject ? 'project' : 'post';
  const sendTarget = isProject || isGroup ? 'sharing it to social' : 'sending it to email or social';
  const endpoint =
    isProject || isGroup ? '/api/core/socials/publish' : '/api/core/posts/publish';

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
  const canPublish = isGroup
    ? Boolean(id) && !modified
    : Boolean(id && hasPublishedDoc && !hasUnpublishedChanges);
  const busy = busyChannel !== null || previewing !== null;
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
    !isProject && !isGroup && emailConfigured ? 'email subscribers' : '',
    facebookConnected ? 'Facebook' : '',
    instagramConnected ? 'Instagram' : '',
    linkedinConnected ? 'LinkedIn' : '',
    googleProfileConnected ? 'Google Profile' : '',
  ].filter(Boolean);

  async function requestPublish(channel: PublishChannel) {
    if (!id) {
      setNotice({ type: 'danger', text: `Save this ${noun} before publishing it.` });
      return;
    }
    if (!isGroup && !hasPublishedDoc) {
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
    setPreviewing(channel);

    try {
      const response = await fetch('/api/core/publishing/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collection: effectiveCollection,
          id,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as Preview & {
        message?: unknown;
      };

      if (!response.ok) {
        setNotice({
          type: 'danger',
          text:
            typeof result.message === 'string'
              ? result.message
              : 'Could not build the publishing preview.',
        });
        return;
      }

      setPreview(result);
      const requestedPlacement = result.placements.find(
        (item) => item.placement === placementForChannel(channel, isProject),
      );
      setCaption(channel === 'email' ? '' : (requestedPlacement?.text ?? ''));
      openModal(`publishing-${channel}`);
    } catch {
      setNotice({
        type: 'danger',
        text: 'Could not build the publishing preview. Check the connection and try again.',
      });
    } finally {
      setPreviewing(null);
    }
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

    if (channel === 'email') {
      if (preview?.policyEnforced && preview.email?.enabled !== true) {
        setNotice({
          type: 'danger',
          text: 'Email is not enabled for this entry in the publishing policy.',
        });
        closeModal(`publishing-${channel}`);
        return;
      }
      if (preview?.email?.error) {
        setNotice({ type: 'danger', text: preview.email.error });
        closeModal(`publishing-${channel}`);
        return;
      }
    } else {
      const selectedPlacement = preview?.placements.find(
        (item) => item.placement === placementForChannel(channel, isProject),
      );
      if (preview?.policyEnforced && selectedPlacement && !selectedPlacement.enabled) {
        setNotice({
          type: 'danger',
          text: `${selectedPlacement.label} is disabled for this entry in the publishing policy.`,
        });
        closeModal(`publishing-${channel}`);
        return;
      }
      if (selectedPlacement?.imageRequired && !selectedPlacement.imageUrl) {
        setNotice({
          type: 'danger',
          text: `${selectedPlacement.label} needs an image before it can publish.`,
        });
        closeModal(`publishing-${channel}`);
        return;
      }
    }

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

      const previewPlacement = preview?.placements.find(
        (item) => item.placement === placementForChannel(channel, isProject),
      );
      const { response, result } = await postJson(endpoint, {
        ...(isProject || isGroup ? { collection: effectiveCollection } : {}),
        ...((caption.trim() || previewPlacement?.text)
          ? { caption: caption.trim() || previewPlacement?.text }
          : {}),
        ...(previewPlacement?.imageId !== undefined
          ? { imageId: previewPlacement.imageId }
          : {}),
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
      ) : !isGroup && !hasPublishedDoc ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="warning">
            Publish this {noun} before {sendTarget}.
          </Banner>
        </div>
      ) : !isGroup && hasUnpublishedChanges ? (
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

      {!isProject && !isGroup && emailConfigured ? (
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
              disabled={!canPublish || busy}
              loading={busyChannel === 'email' || previewing === 'email'}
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
              disabled={!canPublish || busy}
              loading={busyChannel === 'facebook' || previewing === 'facebook'}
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
              disabled={!canPublish || busy}
              loading={busyChannel === 'instagram' || previewing === 'instagram'}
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
              disabled={!canPublish || busy}
              loading={busyChannel === 'linkedin' || previewing === 'linkedin'}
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
              disabled={!canPublish || busy}
              loading={busyChannel === 'googleProfile' || previewing === 'googleProfile'}
              onClick={() => requestPublish('googleProfile')}
              type="button"
            >
              Publish to Google Profile
            </Button>
          </div>
        </section>
      ) : null}

      {status &&
      (isProject || isGroup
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
            {isProject || isGroup
              ? 'No publishing channels are available. Connect Facebook, Instagram, LinkedIn or Google Profile in the Social Integration settings.'
              : 'No publishing channels are available. Configure email or connect a social account in the Social Integration settings.'}
          </Banner>
        </div>
      ) : null}

      {!isProject && !isGroup ? (
        <ConfirmationModal
          modalSlug="publishing-email"
          heading={lastSentAt ? 'Send this post again?' : 'Send this post?'}
          body={
            <PreviewBody
              channel="email"
              isProject={isProject}
              noun={noun}
              preview={preview}
              repeatWarning={
                lastSentAt
                  ? `It was sent on ${formatWhen(lastSentAt)}. Sending again emails every subscriber a second time, and it cannot be recalled.`
                  : 'This sends the published post to every subscriber. It cannot be recalled once it is sent.'
              }
            />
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
          <PreviewBody
            caption={caption}
            onCaptionChange={setCaption}
            channel="facebook"
            isProject={isProject}
            noun={noun}
            preview={preview}
            repeatWarning={
              facebookPublishedAt
                ? `This ${noun} was already published on ${formatWhen(facebookPublishedAt)}. Publishing again creates a new Facebook post.`
                : 'This creates a post on the connected Facebook Page.'
            }
          />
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
          <PreviewBody
            caption={caption}
            onCaptionChange={setCaption}
            channel="instagram"
            isProject={isProject}
            noun={noun}
            preview={preview}
            repeatWarning={
              instagramPublishedAt
                ? `This ${noun} was already published on ${formatWhen(instagramPublishedAt)}. Publishing again creates a new Instagram post.`
                : 'This creates a post on the connected Instagram account using the selected image.'
            }
          />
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
          <PreviewBody
            caption={caption}
            onCaptionChange={setCaption}
            channel="linkedin"
            isProject={isProject}
            noun={noun}
            preview={preview}
            repeatWarning={
              linkedinPublishedAt
                ? `This ${noun} was already published on ${formatWhen(linkedinPublishedAt)}. Publishing again creates a new LinkedIn post.`
                : 'This creates a post on the connected LinkedIn company page.'
            }
          />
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
          <PreviewBody
            caption={caption}
            onCaptionChange={setCaption}
            channel="googleProfile"
            isProject={isProject}
            noun={noun}
            preview={preview}
            repeatWarning={
              googleProfilePublishedAt
                ? `This ${noun} was already published on ${formatWhen(googleProfilePublishedAt)}. Publishing again creates another Google Business Profile update.`
                : 'This creates a post on the connected Google Business Profile using the selected image.'
            }
          />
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
