/**
 * Server-side preview plan shared by the admin composer and the publish path.
 *
 * The preview is intentionally built from the same policy resolver and image
 * chain as a future publish request. It never sends anything.
 */
import type { CollectionSlug, Payload } from 'payload';
import type { Post, Setting } from '../../payload-types.js';
import { queryMacroMap } from '../cms/macros.js';
import { getPostEmailRenderer } from '../email/renderer.js';
import { getSiteCollectionDefinition } from '../../payload/site-collection-registry.js';
import {
  isPostEmailEnabled,
  isValidEmailAddress,
  postEmailFrom,
  renderPostEmailSubject,
  type SiteSocialEmail,
} from '../email/settings.js';
import {
  defaultGroupPolicy,
  effectiveEmailSettings,
  loadGroupPublishingPolicyDetailed,
} from './defaults.js';
import { cleanEmailText } from '../email/text.js';
import { lexicalToPlainText } from '../lexical/text.js';
import type { SocialImage } from '../media/post-image.js';
import { loadEntry } from '../socials/publish-request.js';
import {
  resolvePublishingPolicy,
  type EntryPublishingPolicy,
  type GroupPublishingPolicy,
  type ResolvedPlacement,
} from './policy.js';
import type { PublishingPlacement } from './placements.js';

/** One available value the composer can show before publishing. */
export type PublishingPreviewField = {
  key: string;
  label: string;
  value: string;
};

/** A placement with the final text and image URL the composer should show. */
export type PublishingPreviewPlacement = ResolvedPlacement & {
  imageId?: string | number;
  imageUrl: string | null;
};

/** The site email envelope preview, when the entry has an email placement. */
export type PublishingPreviewEmail = {
  enabled: boolean;
  error?: string;
  from?: string;
  fromEmail?: string;
  fromName?: string;
  html?: string;
  /** The editable subject template, before tokens are filled. */
  subjectTemplate?: string;
  subject?: string;
  /** The editable HTML template, before tokens are filled. */
  template?: string;
};

/** The complete composer payload. */
export type PublishingPreview = {
  collection: string;
  email?: PublishingPreviewEmail;
  fields: PublishingPreviewField[];
  id: string | number;
  noun: string;
  placements: PublishingPreviewPlacement[];
  /** True when the collection has a policy the server enforces. */
  policyEnforced: boolean;
  title: string;
};

/** Extract a public image URL from the resolved media value. */
function imageUrl(image: unknown): string | null {
  if (!image || typeof image !== 'object') return null;
  const url = (image as { url?: unknown }).url;
  return typeof url === 'string' && url.trim() ? url : null;
}

/** Build a preview for a Post or Project. */
export async function buildPublishingPreview({
  base,
  collection,
  id,
  payload,
  policy,
}: {
  base: string;
  collection: string;
  id: string | number;
  payload: Payload;
  policy?: GroupPublishingPolicy;
}): Promise<PublishingPreview> {
  const [entry, settings, social] = await Promise.all([
    loadEntry(payload, collection, id, true),
    payload.findGlobal({ slug: 'settings', depth: 2, overrideAccess: true }),
    payload.findGlobal({
      slug: 'social-integration',
      depth: 0,
      overrideAccess: true,
      showHiddenFields: true,
    }),
  ]);
  const {
    configured: groupDefaultsConfigured,
    policy: groupPolicy,
  } = await loadGroupPublishingPolicyDetailed(
    payload,
    collection,
    policy ??
      defaultGroupPolicy(
        collection,
        getSiteCollectionDefinition(collection)?.publishing,
      ),
  );
  const settingsDoc = settings as Setting;
  const macros = await queryMacroMap(payload).catch(() => ({}));
  const content = {
    excerpt: entry.excerpt,
    image: entry.image,
    macros,
    metaImage: entry.metaImage,
    settingsImage: settingsDoc.meta?.image,
    title: entry.title,
    url: `${base}${entry.path}`,
  };
  const plan = resolvePublishingPolicy({
    base,
    content,
    entry:
      (
        (await payload.findByID({
          collection: collection as CollectionSlug,
          id,
          draft: false,
          depth: 0,
          overrideAccess: true,
        })) as { publishingOverrides?: EntryPublishingPolicy | null }
      ).publishingOverrides ?? null,
    group: groupPolicy ?? defaultGroupPolicy(collection, policy),
    settings: settingsDoc,
  });

  const placements: PublishingPreviewPlacement[] = plan.placements.map((placement) => {
    const id =
      placement.image && typeof placement.image === 'object'
        ? (placement.image as { id?: unknown }).id
        : undefined;
    return {
      ...placement,
      ...(typeof id === 'string' || typeof id === 'number' ? { imageId: id } : {}),
      imageUrl: imageUrl(placement.image),
    };
  });

  const emailPlacement = placements.find(
    (placement): placement is PublishingPreviewPlacement & { placement: 'email-feed' } =>
      placement.placement === 'email-feed',
  );
  let email: PublishingPreviewEmail | undefined;

  if (collection === 'posts' && emailPlacement?.enabled) {
    const legacy = (social as { email?: SiteSocialEmail }).email;
    const emailSettings = effectiveEmailSettings({
      entry: entry.publishingOverrides?.email,
      group: groupPolicy?.email,
      legacy,
    });

    if (!isPostEmailEnabled(legacy) || !emailSettings.enabled) {
      email = { enabled: false };
    } else if (
      emailSettings.fromEmail.trim() &&
      !isValidEmailAddress(emailSettings.fromEmail)
    ) {
      email = {
        enabled: true,
        error: 'The From email address is not valid.',
      };
    } else {
      try {
        const post = (await payload.findByID({
          collection: 'posts',
          id,
          draft: false,
          depth: 2,
          overrideAccess: true,
        })) as Post;
        const renderEmail = await getPostEmailRenderer()({
          base,
          macros,
          payload,
          post,
          settings: settingsDoc,
          template: emailSettings.template,
        });
        email = {
          enabled: true,
          from: postEmailFrom(emailSettings),
          fromEmail: emailSettings.fromEmail || undefined,
          fromName: emailSettings.fromName || undefined,
          html: renderEmail(`${base}/unsubscribe?token=preview`),
          subject: renderPostEmailSubject(
            { ...emailSettings, title: emailSettings.subject },
            {
              excerpt: cleanEmailText(lexicalToPlainText(post.excerpt)),
              publishDate: post.publishDate,
              title: post.title,
            },
            macros,
          ),
          subjectTemplate: emailSettings.subject,
          template: emailSettings.template,
        };
      } catch (error) {
        email = {
          enabled: true,
          error:
            error instanceof Error
              ? error.message
              : 'The subscriber email could not be rendered.',
        };
      }
    }
  }

  const previewImage = placements.find(
    (placement) => placement.enabled && placement.imageUrl,
  )?.imageUrl;

  return {
    collection,
    ...(email ? { email } : {}),
    fields: [
      { key: 'title', label: 'Title', value: entry.title },
      { key: 'excerpt', label: 'Excerpt', value: entry.excerpt },
      { key: 'url', label: 'URL', value: content.url },
      ...(previewImage
        ? [{ key: 'image', label: 'Image', value: previewImage }]
        : []),
    ],
    id: entry.id,
    noun: entry.noun,
    placements,
    policyEnforced: Boolean(
      groupDefaultsConfigured || policy || getSiteCollectionDefinition(collection),
    ),
    title: entry.title,
  };
}

/** Map a legacy panel channel to its default placement. */
export function defaultPlacementForChannel(
  channel: 'facebook' | 'instagram' | 'googleProfile' | 'linkedin',
  collection: string,
): PublishingPlacement {
  if (channel === 'googleProfile') {
    return collection === 'projects' ? 'google-photos' : 'google-updates';
  }
  return channel === 'facebook'
    ? 'facebook-feed'
    : channel === 'instagram'
      ? 'instagram-feed'
      : 'linkedin-feed';
}
