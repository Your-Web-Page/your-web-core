'use client';

/**
 * Platform preview for one channel.
 *
 * The tab opens on the finished post drawn the way the platform draws it: a
 * Facebook feed card or story, an Instagram post or story, a LinkedIn feed card,
 * a Google Business update or photo, and the email exactly as the inbox renders
 * it. The template fields sit in a collapsed section below, so an editor sees
 * the post itself first.
 */
import { Button, useConfig, useFormFields } from '@payloadcms/ui';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

type PreviewImage = {
  url: string;
  providerUrl?: string;
  alt?: string;
  source?: string;
  /** `video` when the chosen library upload is a video. */
  kind?: 'image' | 'video';
  videoUrl?: string;
};

type PreviewResponse = {
  rendered?: Record<string, unknown>;
  images?: PreviewImage[];
  warnings?: string[];
  errors?: string[];
  itemTitle?: string;
  /** True when the newest item stands in for an unselected preview item. */
  itemFallback?: boolean;
  brand?: string;
  error?: string;
};

type Props = {
  path?: string;
  groupKey?: string;
  channel?: string;
  field?: {
    admin?: { custom?: { groupKey?: string; channel?: string } };
  };
};

type MockProps = {
  rendered: Record<string, unknown>;
  image?: PreviewImage;
  brand: string;
  itemTitle: string;
  url: string;
};

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Set a nested value from a Payload field path. */
function setNested(target: Record<string, unknown>, path: string[], value: unknown): void {
  let cursor = target;
  for (let index = 0; index < path.length - 1; index += 1) {
    const key = path[index];
    if (!cursor[key] || typeof cursor[key] !== 'object') {
      cursor[key] = {};
    }
    cursor = cursor[key] as Record<string, unknown>;
  }
  cursor[path[path.length - 1]] = value;
}

/** Pull one named tab's fields into the template object sent to the server. */
function templateFromFields(
  fields: Record<string, { value?: unknown } | undefined>,
  channel: string,
): { template: Record<string, unknown>; itemId?: string | number } {
  const prefix = `${channel}.`;
  const template: Record<string, unknown> = {};
  let itemId: string | number | undefined;
  const allPaths = Object.keys(fields);
  // Container values (groups and arrays) are aggregates: an array's value is
  // its row count, not its rows. Write only leaves so the child paths build
  // the real object and arrays, in any iteration order.
  const containers = new Set<string>();
  for (const path of allPaths) {
    const parts = path.split('.');
    for (let index = 1; index < parts.length; index += 1) {
      containers.add(parts.slice(0, index).join('.'));
    }
  }

  for (const [path, state] of Object.entries(fields)) {
    if (!path.startsWith(prefix)) continue;
    if (containers.has(path)) continue;
    const relative = path.slice(prefix.length).split('.');
    if (!relative.length) continue;
    if (relative[0] === 'preview') continue;
    if (relative[0] === 'previewItem') {
      const value = state?.value as { id?: string | number } | string | number | undefined;
      if (value && typeof value === 'object') itemId = value.id;
      else if (typeof value === 'string' || typeof value === 'number') itemId = value;
      continue;
    }
    if (state?.value !== undefined) setNested(template, relative, state.value);
  }
  return { template, itemId };
}

/** The host shown in a link card. */
function hostOf(link: string): string {
  try {
    return new URL(link).host.replace(/^www\./, '');
  } catch {
    return link.replace(/^https?:\/\//, '').split('/')[0] ?? '';
  }
}

/** Initials for the account avatar. */
function initialsOf(name: string): string {
  const parts = name
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return '•';
  return (parts.length === 1 ? parts[0].slice(0, 1) : `${parts[0][0]}${parts[parts.length - 1][0]}`)
    .toUpperCase()
    .slice(0, 2);
}

const font =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** A platform frame with the account name above it. */
function Frame({
  platform,
  detail,
  children,
}: {
  platform: string;
  detail?: string;
  children: React.ReactNode;
}) {
  return (
    <figure style={{ margin: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
      <figcaption style={{ fontSize: '11px', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--theme-elevation-500)' }}>
        {platform}
        {detail ? ` · ${detail}` : ''}
      </figcaption>
      {children}
    </figure>
  );
}

/** Round account avatar with the brand initials. */
function Avatar({ brand, size = 40, ring }: { brand: string; size?: number; ring?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${size}px`,
        height: `${size}px`,
        flex: '0 0 auto',
        borderRadius: '50%',
        background: ring ?? '#3a0b1e',
        color: '#fff',
        fontFamily: font,
        fontSize: `${Math.max(10, Math.round(size / 2.8))}px`,
        fontWeight: 700,
        letterSpacing: '0.02em',
      }}
    >
      {initialsOf(brand)}
    </span>
  );
}

const surface: React.CSSProperties = {
  width: '100%',
  maxWidth: '500px',
  background: '#fff',
  color: '#050505',
  border: '1px solid #d7dbe0',
  borderRadius: '8px',
  overflow: 'hidden',
  boxShadow: '0 1px 2px rgba(0, 0, 0, 0.08)',
  fontFamily: font,
};

const metaText: React.CSSProperties = {
  fontSize: '13px',
  color: '#65676b',
  lineHeight: 1.35,
};

const bodyText: React.CSSProperties = {
  margin: 0,
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  fontSize: '15px',
  lineHeight: 1.5,
  color: '#050505',
};

/** The photo as the platform crops it. */
function Photo({
  image,
  ratio,
  height,
}: {
  image?: PreviewImage;
  ratio?: string;
  height?: number;
}) {
  if (!image) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          aspectRatio: ratio,
          height: height ? `${height}px` : undefined,
          background: '#eef1f5',
          color: '#8a8d91',
          fontSize: '12px',
        }}
      >
        No image
      </div>
    );
  }
  // A video is published from its own file, so the preview plays that file.
  if (image.kind === 'video') {
    return (
      <video
        muted
        playsInline
        preload="metadata"
        src={image.videoUrl || image.url}
        style={{
          display: 'block',
          width: '100%',
          height: height ? `${height}px` : undefined,
          aspectRatio: ratio,
          objectFit: 'cover',
          background: '#111',
        }}
      />
    );
  }
  return (
    // The signed media rendition is what the provider fetches, so it is exactly
    // the photo the post publishes.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image.url}
      alt={image.alt ?? ''}
      style={{
        display: 'block',
        width: '100%',
        height: height ? `${height}px` : undefined,
        aspectRatio: ratio,
        objectFit: 'cover',
        background: '#eef1f5',
      }}
    />
  );
}

/** Facebook feed card: the photo itself, with any link in the caption. */
function FacebookPost({ rendered, image, brand, url }: MockProps) {
  const heading = textOf(rendered.heading);
  const body = textOf(rendered.body);
  const link = textOf(rendered.link) || url;
  return (
    <Frame platform="Facebook post">
      <div style={surface}>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', padding: '12px 12px 0' }}>
          <Avatar brand={brand} />
          <div>
            <div style={{ fontSize: '15px', fontWeight: 600, lineHeight: 1.3 }}>{brand}</div>
            <div style={metaText}>Just now · 🌐</div>
          </div>
        </div>
        <div style={{ padding: '10px 12px' }}>
          {heading ? (
            <p style={{ ...bodyText, fontWeight: 600, marginBottom: body ? '6px' : 0 }}>{heading}</p>
          ) : null}
          {body ? <p style={bodyText}>{body}</p> : null}
          {link ? (
            <p style={{ ...bodyText, color: '#1877f2', marginTop: '6px' }}>{link}</p>
          ) : null}
        </div>
        <Photo image={image} ratio="1.91 / 1" />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '8px 12px 0',
            fontSize: '13px',
            color: '#65676b',
          }}
        >
          <span style={{ letterSpacing: '-2px' }}>👍❤️</span>
          <span>8</span>
          <span style={{ marginLeft: 'auto' }}>2 comments</span>
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-around',
            padding: '6px 0',
            marginTop: '6px',
            borderTop: '1px solid #e4e6eb',
            fontSize: '14px',
            fontWeight: 600,
            color: '#65676b',
          }}
        >
          <span>👍 Like</span>
          <span>💬 Comment</span>
          <span>↗ Share</span>
        </div>
      </div>
    </Frame>
  );
}

/** Full-screen story frame, 9:16, with the account chip on top. */
function Story({
  platform,
  image,
  brand,
}: {
  platform: string;
  image?: PreviewImage;
  brand: string;
}) {
  return (
    <Frame platform={platform} detail="9:16">
      <div
        style={{
          position: 'relative',
          width: '236px',
          height: '420px',
          borderRadius: '14px',
          overflow: 'hidden',
          background: '#111',
          color: '#fff',
          fontFamily: font,
        }}
      >
        {image ? (
          image.kind === 'video' ? (
            <video
              muted
              playsInline
              preload="metadata"
              src={image.videoUrl || image.url}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image.url}
              alt={image.alt ?? ''}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          )
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
              height: '100%',
              background: 'linear-gradient(160deg, #3a0b1e, #8a596a)',
              fontSize: '12px',
              color: 'rgba(255,255,255,0.8)',
            }}
          >
            No image
          </div>
        )}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 26%, rgba(0,0,0,0) 70%, rgba(0,0,0,0.4) 100%)' }} />
        <div style={{ position: 'absolute', top: '8px', left: '8px', right: '8px', display: 'flex', gap: '3px' }}>
          <span style={{ flex: 1, height: '2px', background: 'rgba(255,255,255,0.95)', borderRadius: '2px' }} />
          <span style={{ flex: 1, height: '2px', background: 'rgba(255,255,255,0.35)', borderRadius: '2px' }} />
        </div>
        <div style={{ position: 'absolute', top: '20px', left: '10px', right: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Avatar brand={brand} size={26} ring="#8a596a" />
          <span style={{ fontSize: '12px', fontWeight: 600 }}>{brand}</span>
          <span style={{ fontSize: '12px', opacity: 0.8, marginLeft: 'auto' }}>2h</span>
        </div>
        <div style={{ position: 'absolute', bottom: '12px', left: '10px', right: '10px' }}>
          <div
            style={{
              height: '34px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '12px',
              color: 'rgba(255,255,255,0.9)',
            }}
          >
            Send message
          </div>
        </div>
      </div>
    </Frame>
  );
}

/** Instagram feed card with the caption below the square photo. */
function InstagramPost({ rendered, image, brand, itemTitle }: MockProps) {
  const caption = textOf(rendered.caption);
  const hashtags = textOf(rendered.hashtags);
  const handle = brand.toLowerCase().replace(/[^a-z0-9._]+/g, '');
  return (
    <Frame platform="Instagram post">
      <div style={{ ...surface, maxWidth: '470px', border: '1px solid #dbdbdb', borderRadius: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '9px', padding: '10px 12px' }}>
          <span
            style={{
              display: 'inline-flex',
              padding: '2px',
              borderRadius: '50%',
              background: 'linear-gradient(45deg, #f09433, #dc2743, #bc1888)',
            }}
          >
            <span style={{ display: 'inline-flex', padding: '2px', borderRadius: '50%', background: '#fff' }}>
              <Avatar brand={brand} size={30} ring="#8a596a" />
            </span>
          </span>
          <div style={{ lineHeight: 1.2 }}>
            <div style={{ fontSize: '13px', fontWeight: 700 }}>{handle || 'yourpage'}</div>
            <div style={{ fontSize: '11px', color: '#8e8e8e' }}>{itemTitle}</div>
          </div>
          <span style={{ marginLeft: 'auto', color: '#262626', fontSize: '16px' }}>⋯</span>
        </div>
        <Photo image={image} ratio="1 / 1" />
        <div style={{ padding: '8px 12px 0', display: 'flex', gap: '14px', fontSize: '18px' }}>
          <span>♡</span>
          <span>💬</span>
          <span>✈</span>
          <span style={{ marginLeft: 'auto' }}>🔖</span>
        </div>
        <div style={{ padding: '6px 12px 12px' }}>
          <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '4px' }}>27 likes</div>
          <p style={{ ...bodyText, fontSize: '13px' }}>
            <strong>{handle || 'yourpage'}</strong> {caption}
            {hashtags ? <span style={{ color: '#00376b' }}>{`\n${hashtags}`}</span> : null}
          </p>
          <div style={{ fontSize: '12px', color: '#8e8e8e', marginTop: '6px' }}>View all 4 comments</div>
        </div>
      </div>
    </Frame>
  );
}

/** LinkedIn feed card with its own link preview block. */
function LinkedInFeed({ rendered, image, brand, itemTitle, url }: MockProps) {
  const commentary = textOf(rendered.commentary);
  const link = textOf(rendered.link) || url;
  return (
    <Frame platform="LinkedIn feed">
      <div style={{ ...surface, maxWidth: '555px', border: '1px solid #e0e0e0' }}>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', padding: '12px 12px 0' }}>
          <Avatar brand={brand} size={44} ring="#0a66c2" />
          <div style={{ lineHeight: 1.3 }}>
            <div style={{ fontSize: '14px', fontWeight: 600 }}>{brand}</div>
            <div style={{ fontSize: '12px', color: '#00000099' }}>Company page · 1st</div>
            <div style={{ fontSize: '12px', color: '#00000099' }}>now · 🌐</div>
          </div>
        </div>
        <p style={{ ...bodyText, fontSize: '13.5px', padding: '10px 12px', color: '#000000e6' }}>{commentary}</p>
        <div style={{ borderTop: '1px solid #e8e8e8' }}>
          <Photo image={image} ratio="1.91 / 1" />
          <div style={{ padding: '10px 12px', background: '#f9fafb' }}>
            <div style={{ fontSize: '13px', fontWeight: 600, lineHeight: 1.3 }}>{itemTitle}</div>
            <div style={{ fontSize: '12px', color: '#00000099', marginTop: '2px' }}>{hostOf(link)}</div>
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            gap: '16px',
            padding: '8px 12px',
            borderTop: '1px solid #e8e8e8',
            fontSize: '12.5px',
            color: '#00000099',
          }}
        >
          <span>👍 Like</span>
          <span>💬 Comment</span>
          <span>↻ Repost</span>
          <span>➤ Send</span>
        </div>
      </div>
    </Frame>
  );
}

const GOOGLE_CTA: Record<string, string> = {
  NONE: '',
  BOOK: 'Book',
  ORDER: 'Order',
  SHOP: 'Shop',
  LEARN_MORE: 'Learn more',
  SIGN_UP: 'Sign up',
  CALL: 'Call',
};

/** Google Business Profile update card. */
function GoogleUpdate({ rendered, image, brand }: MockProps) {
  const summary = textOf(rendered.summary);
  const cta = GOOGLE_CTA[textOf(rendered.ctaType) || 'NONE'] ?? '';
  return (
    <Frame platform="Google Business update">
      <div style={surface}>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', padding: '12px 12px 0' }}>
          <Avatar brand={brand} size={40} ring="#1a73e8" />
          <div style={{ lineHeight: 1.3 }}>
            <div style={{ fontSize: '14px', fontWeight: 600 }}>{brand}</div>
            <div style={{ fontSize: '12px', color: '#5f6368' }}>Just now · 🌐</div>
          </div>
        </div>
        <p style={{ ...bodyText, padding: '10px 12px', color: '#3c4043' }}>{summary}</p>
        <Photo image={image} ratio="4 / 3" />
        {cta ? (
          <div style={{ padding: '10px 12px', borderTop: '1px solid #dadce0' }}>
            <span
              style={{
                display: 'inline-block',
                border: '1px solid #1a73e8',
                color: '#1a73e8',
                borderRadius: '999px',
                padding: '6px 14px',
                fontSize: '13px',
                fontWeight: 600,
              }}
            >
              {cta}
            </span>
          </div>
        ) : null}
      </div>
    </Frame>
  );
}

/** Google Business photo tile. */
function GooglePhoto({ image, rendered, brand }: MockProps) {
  const category = textOf(rendered.category) || 'ADDITIONAL';
  return (
    <Frame platform="Google Business photo" detail={category.toLowerCase().replace(/_/g, ' ')}>
      <div style={{ ...surface }}>
        <Photo image={image} ratio="4 / 3" />
        <div style={{ padding: '10px 12px', display: 'flex', gap: '8px', alignItems: 'center' }}>
          <Avatar brand={brand} size={26} ring="#1a73e8" />
          <span style={{ fontSize: '12px', color: '#5f6368' }}>{brand} · photo only, no text</span>
        </div>
      </div>
    </Frame>
  );
}

export const SocialPreview: React.FC<Props> = ({
  path = '',
  field,
  groupKey: groupProp,
  channel: channelProp,
}) => {
  const { config } = useConfig() as { config?: { routes?: { api?: string } } };
  const api = config?.routes?.api ?? '/api';
  const custom = field?.admin?.custom;
  const groupKey = groupProp ?? custom?.groupKey ?? '';
  const channel = channelProp ?? custom?.channel ?? path.split('.')[0] ?? '';
  const fields = useFormFields(([all]) => all) as Record<
    string,
    { value?: unknown } | undefined
  >;
  const { template, itemId } = useMemo(
    () => templateFromFields(fields, channel),
    [fields, channel],
  );
  const templateKey = useMemo(() => JSON.stringify(template), [template]);
  const [result, setResult] = useState<PreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [sendStatus, setSendStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!groupKey || !channel) return;
    let active = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      fetch(`${api}/core/social/preview`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ group: groupKey, channel, itemId, template }),
      })
        .then(async (response) => {
          const body = (await response.json().catch(() => ({}))) as PreviewResponse;
          if (!response.ok) throw new Error(body.error || `Preview failed (${response.status}).`);
          return body;
        })
        .then((body) => {
          if (active) {
            setResult(body);
            setSendStatus(null);
          }
        })
        .catch((error) => {
          if (active) setResult({ error: error instanceof Error ? error.message : 'Preview failed.' });
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 450);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [api, channel, groupKey, itemId, templateKey]);

  const sendTest = useCallback(async () => {
    setSendStatus('Sending…');
    try {
      const response = await fetch(`${api}/core/social/test-email`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ group: groupKey, channel: 'email', itemId, template }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        to?: string;
      };
      if (!response.ok) throw new Error(body.error || 'The test could not be sent.');
      setSendStatus(`Test sent to ${body.to ?? 'you'}.`);
    } catch (error) {
      setSendStatus(error instanceof Error ? error.message : 'The test could not be sent.');
    }
  }, [api, groupKey, itemId, template]);

  if (result?.error) {
    return <p style={{ fontSize: '12px', color: 'var(--color-red-500)' }}>{result.error}</p>;
  }
  if (!result) {
    return (
      <p style={{ fontSize: '12px', color: 'var(--theme-elevation-500)' }}>
        {loading ? 'Rendering the post…' : ''}
      </p>
    );
  }

  const rendered = result.rendered ?? {};
  const images = result.images ?? [];
  const image = images[0];
  const brand = result.brand?.trim() || 'Your page';
  const itemTitle = result.itemTitle || 'Untitled item';
  const html = textOf(rendered.html);
  const errors = result.errors ?? [];
  const warnings = result.warnings ?? [];
  const mockProps: MockProps = {
    rendered,
    image,
    brand,
    itemTitle,
    url: textOf(rendered.link),
  };

  const mock = (() => {
    switch (channel) {
      case 'facebookStory':
        return <Story platform="Facebook story" image={image} brand={brand} />;
      case 'instagramStory':
        return <Story platform="Instagram story" image={image} brand={brand} />;
      case 'instagramPost':
        return <InstagramPost {...mockProps} />;
      case 'linkedinFeed':
        return <LinkedInFeed {...mockProps} />;
      case 'googleUpdate':
        return <GoogleUpdate {...mockProps} />;
      case 'googlePhoto':
        return <GooglePhoto {...mockProps} />;
      default:
        return <FacebookPost {...mockProps} />;
    }
  })();

  return (
    <div style={{ marginTop: '10px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: '8px',
          marginBottom: '10px',
          fontSize: '12px',
          color: 'var(--theme-elevation-600)',
        }}
      >
        <span>
          Previewing <strong>{itemTitle}</strong>
          {result.itemFallback ? ' (newest item)' : ''}
        </span>
        {loading ? <span style={{ opacity: 0.6 }}>updating…</span> : null}
      </div>

      {channel === 'email' ? (
        <Frame
          platform="Inbox"
          detail={[textOf(rendered.fromName), textOf(rendered.fromAddress)]
            .filter(Boolean)
            .join(' · ')}
        >
          <div style={{ ...surface, maxWidth: '620px' }}>
            <div style={{ padding: '12px 14px', borderBottom: '1px solid #e6e6e6' }}>
              <div style={{ fontSize: '15px', fontWeight: 700, color: '#111' }}>
                {textOf(rendered.subject) || 'No subject'}
              </div>
              <div style={{ fontSize: '12px', color: '#5f6368', marginTop: '4px' }}>
                To {Array.isArray(rendered.recipients) && rendered.recipients.length
                  ? (rendered.recipients as string[]).join(', ')
                  : 'no recipients'}
                {textOf(rendered.previewText) ? ` · ${textOf(rendered.previewText)}` : ''}
              </div>
            </div>
            {html ? (
              <iframe
                title="Email preview"
                srcDoc={html}
                sandbox=""
                style={{ width: '100%', height: '560px', border: 0, background: '#fff', display: 'block' }}
              />
            ) : (
              <p style={{ padding: '14px', fontSize: '12px', color: '#5f6368' }}>No HTML body yet.</p>
            )}
          </div>
        </Frame>
      ) : (
        mock
      )}

      {channel === 'email' ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '10px' }}>
          <Button buttonStyle="secondary" margin={false} onClick={sendTest} type="button">
            Send test to me
          </Button>
          {sendStatus ? (
            <span style={{ fontSize: '11px', color: 'var(--theme-elevation-600)' }}>{sendStatus}</span>
          ) : null}
        </div>
      ) : null}

      {errors.length > 0 ? (
        <div
          style={{
            marginTop: '10px',
            padding: '9px 11px',
            borderLeft: '3px solid var(--color-red-500)',
            background: 'var(--theme-error-50)',
            color: 'var(--theme-error-750)',
            fontSize: '12px',
            lineHeight: 1.5,
          }}
        >
          {errors.map((error) => (
            <div key={error}>{error}</div>
          ))}
        </div>
      ) : null}
      {warnings.length > 0 ? (
        <div
          style={{
            marginTop: '8px',
            fontSize: '11px',
            lineHeight: 1.5,
            color: 'var(--theme-elevation-550)',
          }}
        >
          {warnings.map((warning) => (
            <div key={warning}>{warning}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
};
