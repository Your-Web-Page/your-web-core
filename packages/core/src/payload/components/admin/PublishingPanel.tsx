'use client';

/**
 * Per-placement publishing controls.
 *
 * Social Integration owns the site-wide switches and account connections. This
 * panel gives each placement its own section, preview and button; group
 * defaults live on the generated `publishing-{collection}` page.
 */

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
import {
  isPublishingPlacementAvailable,
  publishingPlacementUnavailableReason,
  type PublishingPlacement,
} from '../../../lib/publishing/placements.js';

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
  channel: string;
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
    fromEmail?: string;
    fromName?: string;
    html?: string;
    subject?: string;
    subjectTemplate?: string;
    template?: string;
  };
  fields: { key: string; label: string; value: string }[];
  placements: PreviewPlacement[];
  title: string;
};

/** The editable values for one email send. */
type EmailDraft = {
  fromEmail: string;
  fromName: string;
  subject: string;
  template: string;
};

const PUBLISH_TIMEOUT_MS = 120_000;
const MODAL = 'publishing-placement';

/** formatWhen. */
function formatWhen(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/** channelLabel. */
function channelLabel(channel: string): string {
  if (channel === 'facebook') return 'Facebook';
  if (channel === 'instagram') return 'Instagram';
  if (channel === 'linkedin') return 'LinkedIn';
  if (channel === 'google') return 'Google Profile';
  return 'Email';
}

/** The channel name the publish endpoint expects. */
function apiChannel(channel: string): string {
  return channel === 'google' ? 'googleProfile' : channel;
}

/** The status connection a placement's channel uses. */
function statusChannel(channel: string): keyof Omit<SocialStatus, 'email'> | 'email' {
  if (channel === 'google') return 'googleProfile';
  if (channel === 'facebook' || channel === 'instagram' || channel === 'linkedin') {
    return channel;
  }
  return 'email';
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
  const { value: facebookStoryPublishedAt } = useField<string>({
    path: 'facebookStoryPublishedAt',
  });
  const { value: instagramPublishedAt } = useField<string>({
    path: 'instagramPublishedAt',
  });
  const { value: instagramStoryPublishedAt } = useField<string>({
    path: 'instagramStoryPublishedAt',
  });
  const { value: googleProfilePublishedAt } = useField<string>({
    path: 'googleProfilePublishedAt',
  });
  const { value: googleUpdatesPublishedAt } = useField<string>({
    path: 'googleUpdatesPublishedAt',
  });
  const { value: googlePhotosPublishedAt } = useField<string>({
    path: 'googlePhotosPublishedAt',
  });
  const { value: linkedinPublishedAt } = useField<string>({
    path: 'linkedinPublishedAt',
  });
  const [status, setStatus] = useState<SocialStatus | null>(null);
  const [statusError, setStatusError] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [publishingId, setPublishingId] = useState('');
  const [active, setActive] = useState<PreviewPlacement | null>(null);
  const [caption, setCaption] = useState('');
  const [emailDraft, setEmailDraft] = useState<EmailDraft>({
    fromEmail: '',
    fromName: '',
    subject: '',
    template: '',
  });
  const publishingRef = useRef(false);

  const isGroup = mode === 'group';
  const isProject = mode === 'project';
  const effectiveCollection = collection ?? (isProject ? 'projects' : 'posts');
  const noun = isGroup ? 'entry' : isProject ? 'project' : 'post';
  const defaultsHref = `/admin/globals/publishing-${effectiveCollection}`;
  const endpoint =
    isProject || isGroup ? '/api/core/socials/publish' : '/api/core/posts/publish';
  const hasUnpublishedChanges = Boolean(id) && (modified || unpublishedVersionCount > 0);
  const canPublish = isGroup
    ? Boolean(id) && !hasUnpublishedChanges
    : Boolean(id && hasPublishedDoc && !hasUnpublishedChanges);
  const emailConfigured =
    status?.email?.configured === true && status.email.enabled !== false;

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

  useEffect(() => {
    if (!id || (!isGroup && (!hasPublishedDoc || hasUnpublishedChanges))) return;
    let cancelled = false;

    async function loadPreview() {
      setLoadingPreview(true);
      setPreviewError('');
      try {
        const response = await fetch('/api/core/publishing/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ collection: effectiveCollection, id }),
        });
        const result = (await response.json().catch(() => ({}))) as Preview & {
          message?: unknown;
        };
        if (!response.ok) {
          if (!cancelled) {
            setPreviewError(
              typeof result.message === 'string'
                ? result.message
                : 'Could not build the publishing preview.',
            );
          }
          return;
        }
        if (!cancelled) setPreview(result);
      } catch {
        if (!cancelled) {
          setPreviewError(
            'Could not build the publishing preview. Check the connection and try again.',
          );
        }
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    }

    void loadPreview();

    return () => {
      cancelled = true;
    };
  }, [effectiveCollection, hasPublishedDoc, hasUnpublishedChanges, id, isGroup]);

  function channelConnected(channel: string): boolean {
    const key = statusChannel(channel);
    if (key === 'email') return false;
    return status?.[key]?.connected === true;
  }

  function previousFor(placement: PreviewPlacement): string {
    if (placement.channel === 'email') return lastSentAt ?? '';
    if (placement.channel === 'facebook') {
      return (placement.placement === 'facebook-story'
        ? facebookStoryPublishedAt
        : facebookPublishedAt) ?? '';
    }
    if (placement.channel === 'instagram') {
      return (placement.placement === 'instagram-story'
        ? instagramStoryPublishedAt
        : instagramPublishedAt) ?? '';
    }
    if (placement.channel === 'linkedin') return linkedinPublishedAt ?? '';
    return (
      (placement.placement === 'google-updates'
        ? googleUpdatesPublishedAt
        : googlePhotosPublishedAt) ||
      googleProfilePublishedAt ||
      ''
    );
  }

  function blockedReason(placement: PreviewPlacement): string {
    if (!placement.enabled) {
      return 'Off in the group defaults or this entry’s publishing overrides.';
    }
    if (placement.channel === 'email') {
      if (!emailConfigured) {
        return status?.email?.enabled === false
          ? 'Email is disabled in Social Integration settings.'
          : 'Configure SMTP_HOST before sending email.';
      }
      if (preview?.email?.error) return preview.email.error;
      if (!preview?.email?.enabled) {
        return 'Email is disabled for this group in its publishing defaults.';
      }
      return '';
    }
    const placementId = placement.placement as PublishingPlacement;
    if (!isPublishingPlacementAvailable(effectiveCollection, placementId)) {
      return (
        publishingPlacementUnavailableReason(effectiveCollection, placementId) ||
        'No provider adapter is connected for this placement yet.'
      );
    }
    if (!channelConnected(placement.channel)) {
      return `Connect ${channelLabel(placement.channel)} in the Social Integration settings.`;
    }
    if (placement.imageRequired && !placement.imageUrl) {
      return 'This placement needs an image. Choose a custom image, an entry image, a group default, or a Settings image.';
    }
    return '';
  }

  function openPlacement(placement: PreviewPlacement) {
    setActive(placement);
    setCaption(placement.text);
    if (placement.channel === 'email' && preview?.email) {
      setEmailDraft({
        fromEmail: preview.email.fromEmail ?? '',
        fromName: preview.email.fromName ?? '',
        subject: preview.email.subjectTemplate ?? preview.email.subject ?? '{{title}}',
        template: preview.email.template ?? '',
      });
    }
    openModal(MODAL);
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

  function dispatchPublishedAt(placement: PreviewPlacement, value: string) {
    const path =
      placement.channel === 'facebook'
        ? placement.placement === 'facebook-story'
          ? 'facebookStoryPublishedAt'
          : 'facebookPublishedAt'
        : placement.channel === 'instagram'
          ? placement.placement === 'instagram-story'
            ? 'instagramStoryPublishedAt'
            : 'instagramPublishedAt'
          : placement.channel === 'linkedin'
            ? 'linkedinPublishedAt'
            : placement.placement === 'google-updates'
              ? 'googleUpdatesPublishedAt'
              : 'googlePhotosPublishedAt';
    dispatchFields({ type: 'UPDATE', path, value, initialValue: value });
  }

  function dispatchPostId(placement: PreviewPlacement, value: string) {
    const path =
      placement.channel === 'facebook'
        ? placement.placement === 'facebook-story'
          ? 'facebookStoryPostId'
          : 'facebookPostId'
        : placement.channel === 'instagram'
          ? placement.placement === 'instagram-story'
            ? 'instagramStoryPostId'
            : 'instagramPostId'
          : placement.channel === 'linkedin'
            ? 'linkedinPostId'
            : placement.placement === 'google-updates'
              ? 'googleUpdatesPostId'
              : 'googlePhotosPostId';
    dispatchFields({ type: 'UPDATE', path, value, initialValue: value });
  }

  async function publishActive() {
    if (!id || !active || publishingRef.current) return;
    const reason = blockedReason(active);
    if (reason) {
      closeModal(MODAL);
      setNotice({ type: 'danger', text: reason });
      return;
    }

    publishingRef.current = true;
    setPublishingId(active.placement);
    setNotice(null);
    try {
      if (active.channel === 'email') {
        const { response, result } = await postJson('/api/core/posts/send', {
          email: {
            fromEmail: emailDraft.fromEmail,
            fromName: emailDraft.fromName,
            subject: emailDraft.subject,
            template: emailDraft.template,
          },
          id,
        });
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
        if (response.ok) setModified(false);
        return;
      }

      const { response, result } = await postJson(endpoint, {
        ...(isProject || isGroup ? { collection: effectiveCollection } : {}),
        ...(active.placement.endsWith('-story')
          ? {}
          : { caption: caption.trim() || active.text }),
        ...(active.imageId !== undefined ? { imageId: active.imageId } : {}),
        channel: apiChannel(active.channel),
        id,
        placement: active.placement,
      });
      const message =
        typeof result.message === 'string'
          ? result.message
          : `Could not publish to ${active.label}.`;
      setNotice({
        type: !response.ok
          ? 'danger'
          : result.warning === true
            ? 'warning'
            : 'success',
        text: message,
      });
      if (!response.ok) return;
      if (typeof result.publishedAt === 'string') {
        dispatchPublishedAt(active, result.publishedAt);
      }
      if (typeof result.postId === 'string') {
        dispatchPostId(active, result.postId);
      }
      setModified(false);
    } catch (error) {
      setNotice({
        type: 'danger',
        text:
          error instanceof Error && error.name === 'TimeoutError'
            ? `${active.label} timed out. Check the account before retrying.`
            : `${active.label} failed. Check the account before retrying.`,
      });
    } finally {
      publishingRef.current = false;
      setPublishingId('');
      closeModal(MODAL);
    }
  }

  return (
    <div className="field-type">
      <FieldLabel as="h3" label={`Publish this ${noun}`} />
      <FieldDescription
        description={`Each placement has its own preview and button. Group defaults are on the ${effectiveCollection} publishing page.`}
        path="publishing"
      />

      <p style={{ margin: '8px 0 18px' }}>
        <a href={defaultsHref}>Edit {effectiveCollection} publishing defaults</a>
      </p>

      {statusError ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="danger">{statusError}</Banner>
        </div>
      ) : null}

      {!id ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="warning">Save this {noun} before publishing it.</Banner>
        </div>
      ) : !isGroup && !hasPublishedDoc ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="warning">Publish this {noun} before sharing it.</Banner>
        </div>
      ) : !isGroup && hasUnpublishedChanges ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="warning">
            Publish the latest changes before sharing this {noun}.
          </Banner>
        </div>
      ) : null}

      {notice ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type={notice.type}>{notice.text}</Banner>
        </div>
      ) : null}

      {previewError ? (
        <div style={{ marginTop: '16px' }}>
          <Banner type="danger">{previewError}</Banner>
        </div>
      ) : null}

      {loadingPreview && !preview ? (
        <p style={{ marginTop: '16px', opacity: 0.7 }}>Loading publishing options…</p>
      ) : null}

      <div style={{ display: 'grid', gap: 18, marginTop: 18 }}>
        {(preview?.placements ?? [])
          .filter(
            (placement) =>
              placement.channel !== 'email' || effectiveCollection === 'posts',
          )
          .map((placement) => {
          const reason = blockedReason(placement);
          const previous = previousFor(placement);
          return (
            <section
              key={placement.placement}
              style={{
                border: '1px solid var(--theme-elevation-150)',
                borderRadius: 4,
                padding: 16,
              }}
            >
              <div
                style={{
                  alignItems: 'center',
                  display: 'flex',
                  gap: 10,
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <FieldLabel as="span" label={placement.label} />
                  <p style={{ margin: '2px 0 0', opacity: 0.65 }}>
                    {channelLabel(placement.channel)}
                  </p>
                </div>
                <Button
                  buttonStyle="secondary"
                  disabled={!canPublish || Boolean(reason) || publishingId !== ''}
                  loading={publishingId === placement.placement}
                  onClick={() => openPlacement(placement)}
                  type="button"
                >
                  {placement.channel === 'email' ? 'Edit and send' : 'Preview and publish'}
                </Button>
              </div>
              <p style={{ margin: '10px 0 0', opacity: 0.75 }}>
                {reason
                  ? reason
                  : previous
                    ? placement.channel === 'email'
                      ? `Last sent ${formatWhen(previous)}. Sending again emails every active subscriber again.`
                      : `Last published ${formatWhen(previous)}. Publishing again creates another post.`
                    : placement.channel === 'email'
                      ? 'Sends to every active subscriber. It cannot be recalled.'
                      : 'Ready to publish.'}
              </p>
            </section>
          );
          })}
      </div>

      {preview && !preview.placements.length ? (
        <div style={{ marginTop: 16 }}>
          <Banner type="warning">
            No placements are configured for this {noun}. Enable them on the publishing
            defaults page.
          </Banner>
        </div>
      ) : null}

      <ConfirmationModal
        modalSlug={MODAL}
        heading={
          active
            ? active.channel === 'email'
              ? 'Send this email?'
              : `Publish to ${active.label}?`
            : 'Publish?'
        }
        body={
          active && preview ? (
            <div>
              <dl
                style={{
                  display: 'grid',
                  gap: 6,
                  gridTemplateColumns: 'auto 1fr',
                  margin: '0 0 18px',
                }}
              >
                {preview.fields.map((field) => (
                  <div key={field.key} style={{ display: 'contents' }}>
                    <dt style={{ fontWeight: 600 }}>{field.label}</dt>
                    <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{field.value}</dd>
                  </div>
                ))}
              </dl>

              {active.channel === 'email' ? (
                <div>
                  <Banner type="warning">
                    This sends to every active subscriber and cannot be recalled.
                  </Banner>
                  <p style={{ margin: '12px 0' }}>
                    <strong>To:</strong> all active subscribers
                  </p>
                  <label style={{ display: 'block', marginTop: 12 }}>
                    <span style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
                      Subject
                    </span>
                    <input
                      onChange={(event) =>
                        setEmailDraft((current) => ({
                          ...current,
                          subject: event.target.value,
                        }))
                      }
                      style={{
                        border: '1px solid var(--theme-elevation-150)',
                        borderRadius: 4,
                        font: 'inherit',
                        padding: 10,
                        width: '100%',
                      }}
                      type="text"
                      value={emailDraft.subject}
                    />
                  </label>
                  <div style={{ display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' }}>
                    <label style={{ display: 'block', marginTop: 12 }}>
                      <span style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
                        From name
                      </span>
                      <input
                        onChange={(event) =>
                          setEmailDraft((current) => ({
                            ...current,
                            fromName: event.target.value,
                          }))
                        }
                        style={{
                          border: '1px solid var(--theme-elevation-150)',
                          borderRadius: 4,
                          font: 'inherit',
                          padding: 10,
                          width: '100%',
                        }}
                        type="text"
                        value={emailDraft.fromName}
                      />
                    </label>
                    <label style={{ display: 'block', marginTop: 12 }}>
                      <span style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
                        From email
                      </span>
                      <input
                        onChange={(event) =>
                          setEmailDraft((current) => ({
                            ...current,
                            fromEmail: event.target.value,
                          }))
                        }
                        style={{
                          border: '1px solid var(--theme-elevation-150)',
                          borderRadius: 4,
                          font: 'inherit',
                          padding: 10,
                          width: '100%',
                        }}
                        type="email"
                        value={emailDraft.fromEmail}
                      />
                    </label>
                  </div>
                  <label style={{ display: 'block', marginTop: 14 }}>
                    <span style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
                      Email HTML
                    </span>
                    <textarea
                      onChange={(event) =>
                        setEmailDraft((current) => ({
                          ...current,
                          template: event.target.value,
                        }))
                      }
                      rows={12}
                      style={{
                        border: '1px solid var(--theme-elevation-150)',
                        borderRadius: 4,
                        fontFamily: 'monospace',
                        fontSize: 12,
                        padding: 10,
                        resize: 'vertical',
                        width: '100%',
                      }}
                      value={emailDraft.template}
                    />
                  </label>
                  <p style={{ margin: '6px 0 0', opacity: 0.65 }}>
                    Subject and HTML accept {'{{title}}'}, {'{{excerpt}}'},{' '}
                    {'{{publishDate}}'} and {'{{macros-key}}'}. HTML also accepts the
                    subscriber tokens such as {'{{content}}'} and {'{{articleUrl}}'}.
                  </p>
                  {preview.email?.html ? (
                    <details style={{ marginTop: 12 }}>
                      <summary style={{ cursor: 'pointer' }}>
                        Preview the group default HTML
                      </summary>
                      <iframe
                        sandbox=""
                        srcDoc={preview.email.html}
                        style={{
                          background: '#fff',
                          border: '1px solid var(--theme-elevation-150)',
                          borderRadius: 4,
                          height: 360,
                          marginTop: 10,
                          width: '100%',
                        }}
                        title={`${preview.title} email preview`}
                      />
                    </details>
                  ) : null}
                </div>
              ) : active.placement.endsWith('-story') ? (
                <div>
                  <Banner type="warning">
                    Facebook and Instagram stories publish the image only. Caption text
                    is not used on a story.
                  </Banner>
                  {active.imageUrl ? (
                    <img
                      alt={`${preview.title} ${active.label} preview`}
                      src={active.imageUrl}
                      style={{
                        borderRadius: 4,
                        marginTop: 14,
                        maxHeight: 260,
                        maxWidth: '100%',
                      }}
                    />
                  ) : null}
                </div>
              ) : (
                <div>
                  <label style={{ display: 'block' }}>
                    <span style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
                      Placement text (generated, editable)
                    </span>
                    <textarea
                      onChange={(event) => setCaption(event.target.value)}
                      rows={Math.min(12, Math.max(4, caption.split('\n').length))}
                      style={{
                        border: '1px solid var(--theme-elevation-150)',
                        borderRadius: 4,
                        font: 'inherit',
                        padding: 12,
                        resize: 'vertical',
                        width: '100%',
                      }}
                      value={caption}
                    />
                  </label>
                  {active.imageUrl ? (
                    <img
                      alt={`${preview.title} ${active.label} preview`}
                      src={active.imageUrl}
                      style={{
                        borderRadius: 4,
                        marginTop: 14,
                        maxHeight: 260,
                        maxWidth: '100%',
                      }}
                    />
                  ) : null}
                </div>
              )}
            </div>
          ) : null
        }
        confirmLabel={active?.channel === 'email' ? 'Send to subscribers' : 'Publish'}
        confirmingLabel={active?.channel === 'email' ? 'Sending…' : 'Publishing…'}
        cancelLabel="Cancel"
        onCancel={() => closeModal(MODAL)}
        onConfirm={publishActive}
      />
    </div>
  );
}
