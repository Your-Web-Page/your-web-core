/** Module for publish request (lib/socials/publish-request.ts). */
import type { CollectionSlug, Payload } from 'payload';
import { cleanEmailText } from '../email/text.js';
import { queryMacroMap } from '../cms/macros.js';
import { getServerSideURL } from '../http/get-url.js';
import { contentRoutes, sectionPath } from '../routing/content-routes.js';
import { lexicalToPlainText } from '../lexical/text.js';
import { resolveEntryImage, type SocialImage } from '../media/post-image.js';
import { getSiteCollectionDefinition } from '../../payload/site-collection-registry.js';
import { isAllowedRequestOrigin } from '../http/get-url.js';
import {
  PUBLISHING_PLACEMENTS,
  isPublishingPlacement,
  isPublishingPlacementAvailable,
  type PublishingPlacement,
} from '../publishing/placements.js';
import {
  resolvePublishingPolicy,
  type EntryPublishingPolicy,
} from '../publishing/policy.js';
import {
  defaultGroupPolicy,
  loadGroupPublishingPolicy,
} from '../publishing/defaults.js';
import { getCollectionPublishingPolicy } from '../publishing/registry.js';
import {
  publishFacebookPagePhoto,
  publishFacebookPhotoStory,
  publishInstagramImage,
  publishInstagramStory,
} from './meta-publish.js';
import {
  describeGooglePostState,
  publishGoogleProfilePost,
  refreshGoogleAccessToken,
  uploadGoogleProfileMedia,
} from './google-profile.js';
import {
  publishLinkedInPost,
  uploadLinkedInImage,
} from './linkedin.js';

/** SocialPublishChannel type. */
export type SocialPublishChannel = 'facebook' | 'instagram' | 'googleProfile' | 'linkedin';
/** SocialCollection type. */
export type SocialCollection = string;

/** SocialChannel type. */
type SocialChannel = {
  accessToken?: string | null;
  accountId?: string | null;
  enabled?: boolean | null;
} | null | undefined;

/** SocialEntry type. */
type SocialEntry = {
  collection: SocialCollection;
  excerpt: string;
  id: string | number;
  image: unknown;
  imageLabel: string;
  metaImage: unknown;
  noun: string;
  path: string;
  publishingOverrides?: EntryPublishingPolicy | null;
  title: string;
};

/** SocialPublishResult type. */
export type SocialPublishResult = {
  message: string;
  postId: string;
  publishedAt: string;
  warning?: true;
};

const IMAGE_FETCH_TIMEOUT_MS = 20_000;
const FACEBOOK_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const INSTAGRAM_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
const FACEBOOK_IMAGE_TYPES = new Set([
  'image/bmp',
  'image/gif',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/tiff',
]);

/** Error thrown with an HTTP status code when social publishing validation or API calls fail. */
export class SocialPublishError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = 'SocialPublishError';
  }
}

/** Return true when a URL points to localhost, a private IP range, or an unparseable host. */
export function isPrivateUrl(url: string): boolean {
  try {
    const hostname = new URL(url).hostname
      .toLowerCase()
      .replace(/\.$/, '')
      .replace(/^\[|\]$/g, '');

    if (
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local')
    ) {
      return true;
    }

    if (hostname === '::1' || hostname === '0:0:0:0:0:0:0:1') return true;
    if (
      hostname.includes(':') &&
      (hostname.startsWith('fc') ||
        hostname.startsWith('fd') ||
        hostname.startsWith('fe80:'))
    ) {
      return true;
    }

    const octets = hostname.split('.').map(Number);
    if (
      octets.length !== 4 ||
      octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)
    ) {
      return false;
    }

    const [a, b] = octets;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  } catch {
    return true;
  }
}

/** isSocialPublishChannel. */
export function isSocialPublishChannel(value: unknown): value is SocialPublishChannel {
  return (
    value === 'facebook' ||
    value === 'instagram' ||
    value === 'googleProfile' ||
    value === 'linkedin'
  );
}

/** isSocialCollection. */
function isSocialCollection(value: unknown): value is SocialCollection {
  return (
    typeof value === 'string' &&
    (value === 'posts' || value === 'projects' || Boolean(getSiteCollectionDefinition(value)))
  );
}

/** socialCaption. */
function socialCaption({
  excerpt,
  title,
  url,
}: {
  excerpt: string;
  title: string;
  url: string;
}): string {
  return [title, excerpt, url].filter(Boolean).join('\n\n');
}

/** Map a legacy channel to its feed placement. */
function publishingPlacement(
  channel: SocialPublishChannel,
  _collection: SocialCollection,
): PublishingPlacement {
  if (channel === 'googleProfile') {
    // Google has two independently controlled destinations. Guessing from the
    // collection could upload a photo when the caller meant a Local Post.
    throw new SocialPublishError(
      'Google Business Profile requires placement "google-updates" or "google-photos".',
      400,
    );
  }
  return channel === 'facebook'
    ? 'facebook-feed'
    : channel === 'instagram'
      ? 'instagram-feed'
      : 'linkedin-feed';
}

/**
 * facebookImageAccepted.
 * @param image - The image parameter.
 * @param base - The base parameter.
 */
function facebookImageAccepted(
  image: SocialImage,
  base: string,
): boolean {
  return (
    (!image.mimeType || FACEBOOK_IMAGE_TYPES.has(image.mimeType)) &&
    (!image.filesize || image.filesize <= FACEBOOK_IMAGE_MAX_BYTES) &&
    (!isPrivateUrl(image.url) || isPrivateUrl(base))
  );
}

/** instagramImageAccepted. */
function instagramImageAccepted(image: SocialImage): boolean {
  if (image.mimeType && image.mimeType !== 'image/jpeg') return false;
  if (image.filesize && image.filesize > INSTAGRAM_IMAGE_MAX_BYTES) return false;
  if (isPrivateUrl(image.url)) return false;
  if (image.width && image.height) {
    const aspectRatio = image.width / image.height;
    if (aspectRatio < 0.8 || aspectRatio > 1.91) return false;
  }

  return true;
}

/**
 * fetchImage.
 * @param imageUrl - The image url parameter.
 * @param imageLabel - The image label parameter.
 */
async function fetchImage(
  imageUrl: string,
  imageLabel: string,
): Promise<{
  bytes: Uint8Array;
  contentType: string;
  filename: string;
}> {
  const response = await fetch(imageUrl, {
    cache: 'no-store',
    signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error('Could not load the selected image for Facebook.');
  }

  const contentType = (response.headers.get('content-type') || 'image/jpeg')
    .split(';')[0]
    .trim()
    .toLowerCase();

  if (!FACEBOOK_IMAGE_TYPES.has(contentType)) {
    throw new SocialPublishError(
      `Facebook accepts JPEG, PNG, GIF, BMP, or TIFF images. Use a supported ${imageLabel}, SEO, or Settings image.`,
    );
  }

  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > FACEBOOK_IMAGE_MAX_BYTES) {
    throw new SocialPublishError(
      'The selected image is larger than Facebook accepts (10 MB).',
    );
  }

  const pathname = new URL(imageUrl).pathname;
  const filename = decodeURIComponent(
    pathname.split('/').pop() || 'social-image.jpg',
  );
  const bytes = new Uint8Array(await response.arrayBuffer());

  if (bytes.byteLength > FACEBOOK_IMAGE_MAX_BYTES) {
    throw new SocialPublishError(
      'The selected image is larger than Facebook accepts (10 MB).',
    );
  }

  return { bytes, contentType, filename };
}

/** loadEntry — load and validate a social entry by id. */
export async function loadEntry(
  payload: Payload,
  collection: SocialCollection,
  id: string | number,
  overrideAccess = false,
): Promise<SocialEntry> {
  if (collection === 'posts') {
    const settings = await payload.findGlobal({
      slug: 'settings',
      depth: 0,
      overrideAccess: true,
    });
    const routes = contentRoutes(settings);
    const posts = await payload
      .findByID({
        collection: 'posts',
        id,
        draft: false,
        depth: 2,
        overrideAccess,
      })
      .catch(() => null);

    if (!posts || posts._status !== 'published') {
      throw new SocialPublishError(
        'Publish the post before publishing it to social.',
      );
    }

    return {
      collection,
      excerpt: cleanEmailText(lexicalToPlainText(posts.excerpt)),
      id: posts.id,
      image: posts.image,
      imageLabel: 'Post image',
      metaImage: posts.meta?.image,
      noun: 'post',
      path: sectionPath('posts', routes, encodeURIComponent(posts.slug)),
      publishingOverrides:
        (posts as { publishingOverrides?: EntryPublishingPolicy | null })
          .publishingOverrides ?? null,
      title: cleanEmailText(posts.title),
    };
  }

  if (collection === 'projects') {
    const settings = await payload.findGlobal({
      slug: 'settings',
      depth: 0,
      overrideAccess: true,
    });
    const routes = contentRoutes(settings);
    const project = await payload
      .findByID({
        collection: 'projects',
        id,
        draft: false,
        depth: 2,
        overrideAccess,
      })
      .catch(() => null);

    if (!project || project._status !== 'published') {
      throw new SocialPublishError(
        'Publish the project before publishing it to social.',
      );
    }

    return {
      collection,
      excerpt: cleanEmailText(lexicalToPlainText(project.summary)),
      id: project.id,
      image: project.image,
      imageLabel: 'project image',
      metaImage: project.meta?.image,
      noun: 'project',
      path: sectionPath('projects', routes, project.slug),
      publishingOverrides:
        (project as { publishingOverrides?: EntryPublishingPolicy | null })
          .publishingOverrides ?? null,
      title: cleanEmailText(project.title),
    };
  }

  const definition = getSiteCollectionDefinition(collection);
  if (!definition) {
    throw new SocialPublishError('Unknown publishing collection.');
  }
  if (!definition.path) {
    throw new SocialPublishError(
      `The ${definition.singularLabel ?? definition.label} collection needs a public path before it can be shared.`,
    );
  }

  const entry = await payload
    .findByID({
      collection: collection as CollectionSlug,
      id,
      draft: false,
      depth: 2,
      overrideAccess,
    })
    .catch(() => null);
  const doc = entry as
    | {
        _status?: string;
        excerpt?: unknown;
        id: string | number;
        image?: unknown;
        meta?: { image?: unknown };
        slug?: unknown;
        summary?: unknown;
        title?: unknown;
      }
    | null;

  if (!doc || (doc._status !== undefined && doc._status !== 'published')) {
    throw new SocialPublishError(
      `Publish the ${definition.singularLabel ?? definition.label} before publishing it to social.`,
    );
  }
  const slug = typeof doc.slug === 'string' ? doc.slug.trim() : '';
  if (!slug) {
    throw new SocialPublishError(
      `The ${definition.singularLabel ?? definition.label} needs a slug before it can be shared.`,
    );
  }

  const noun = (definition.singularLabel ?? definition.label).toLowerCase();
  return {
    collection,
    excerpt: cleanEmailText(lexicalToPlainText(doc.summary ?? doc.excerpt)),
    id: doc.id,
    image: doc.image,
    imageLabel: `${noun} image`,
    metaImage: doc.meta?.image,
    noun,
    path: `${definition.path.startsWith('/') ? definition.path.replace(/\/$/, '') : `/${definition.path.replace(/\/$/, '')}`}/${encodeURIComponent(slug)}`,
    publishingOverrides:
      (doc as { publishingOverrides?: EntryPublishingPolicy | null })
        .publishingOverrides ?? null,
    title: cleanEmailText(typeof doc.title === 'string' ? doc.title : ''),
  };
}

/** saveSocialStatus. */
async function saveSocialStatus({
  channel,
  collection,
  id,
  payload,
  placement,
  postId,
  publishedAt,
}: {
  channel: SocialPublishChannel;
  collection: SocialCollection;
  id: string | number;
  payload: Payload;
  placement?: PublishingPlacement;
  postId: string;
  publishedAt: string;
}): Promise<boolean> {
  const data =
    channel === 'facebook'
      ? placement === 'facebook-story'
        ? { facebookStoryPostId: postId, facebookStoryPublishedAt: publishedAt }
        : { facebookPostId: postId, facebookPublishedAt: publishedAt }
      : channel === 'instagram'
        ? placement === 'instagram-story'
          ? { instagramStoryPostId: postId, instagramStoryPublishedAt: publishedAt }
          : { instagramPostId: postId, instagramPublishedAt: publishedAt }
        : channel === 'linkedin'
          ? { linkedinPostId: postId, linkedinPublishedAt: publishedAt }
          : placement === 'google-photos'
            ? { googlePhotosPostId: postId, googlePhotosPublishedAt: publishedAt }
            : { googleUpdatesPostId: postId, googleUpdatesPublishedAt: publishedAt };

  try {
    await payload.update({
      collection: collection as CollectionSlug,
      id,
      data,
      overrideAccess: true,
      depth: 0,
    });
    return true;
  } catch (error) {
    payload.logger.error({
      err: error,
      msg: `${channel} post status could not be saved.`,
    });
    return false;
  }
}

/** Publish a post or project to Facebook or Instagram and record the publish status in Payload. */
export async function publishSocialEntry({
  base,
  caption: captionOverride,
  channel,
  entry,
  imageId,
  payload,
  placement: requestedPlacement,
}: {
  base: string;
  caption?: string | null;
  channel: SocialPublishChannel;
  entry: SocialEntry;
  imageId?: string | number;
  payload: Payload;
  /** The placement the composer published, when it is not the channel default. */
  placement?: PublishingPlacement;
}): Promise<SocialPublishResult> {
  const social = await payload.findGlobal({
    slug: 'social-integration',
    depth: 0,
    overrideAccess: true,
    showHiddenFields: true,
  });
  const url = `${base}${entry.path}`;
  const publicUrl = isPrivateUrl(url) ? '' : url;
  const publishedAt = new Date().toISOString();
  const settings = await payload.findGlobal({
    slug: 'settings',
    depth: 2,
    overrideAccess: true,
  });
  const configuredGroup =
    getCollectionPublishingPolicy(entry.collection) ??
    getSiteCollectionDefinition(entry.collection)?.publishing;
  const groupPolicy = await loadGroupPublishingPolicy(
    payload,
    entry.collection,
    defaultGroupPolicy(entry.collection, configuredGroup),
  );
  const enforcePolicy = Boolean(
    groupPolicy || getSiteCollectionDefinition(entry.collection),
  );
  const placementId = requestedPlacement ?? publishingPlacement(channel, entry.collection);
  const placementDefinition = PUBLISHING_PLACEMENTS[placementId];
  const placementChannel = placementDefinition.channel;
  if (
    (placementChannel === 'facebook' && channel !== 'facebook') ||
    (placementChannel === 'instagram' && channel !== 'instagram') ||
    (placementChannel === 'linkedin' && channel !== 'linkedin') ||
    (placementChannel === 'google' && channel !== 'googleProfile') ||
    placementChannel === 'email'
  ) {
    throw new SocialPublishError(
      `${placementDefinition.label} does not belong to ${channel}.`,
    );
  }
  // A placement without an adapter must never fall through to a feed or update
  // call. This is explicit so enabling a future placement cannot silently
  // publish to the wrong surface.
  if (!isPublishingPlacementAvailable(entry.collection, placementId)) {
    throw new SocialPublishError(
      `${placementDefinition.label} has no provider adapter yet.`,
      409,
    );
  }
  const macros = await queryMacroMap(payload).catch(() => ({}));
  const plan = enforcePolicy
    ? resolvePublishingPolicy({
        base,
        content: {
          excerpt: entry.excerpt,
          image: entry.image,
          macros,
          metaImage: entry.metaImage,
          settingsImage: (settings as { meta?: { image?: unknown } }).meta?.image,
          title: entry.title,
          url: publicUrl || url,
        },
        entry: entry.publishingOverrides,
        group: groupPolicy ?? { enabled: true, placements: {} },
        settings,
      })
    : null;
  const placement = plan?.placements.find((item) => item.placement === placementId);

  if (enforcePolicy && !placement?.enabled) {
    throw new SocialPublishError(
      `${PUBLISHING_PLACEMENTS[placementId].label} is not enabled for this ${entry.noun} in the publishing policy.`,
      409,
    );
  }

  const maxLength = placement ? PUBLISHING_PLACEMENTS[placement.placement].maxLength : 2200;
  const customCaption = captionOverride?.trim() ?? '';
  if (customCaption.length > maxLength) {
    throw new SocialPublishError(
      `The ${PUBLISHING_PLACEMENTS[placementId].label} text is ${customCaption.length} characters; the limit is ${maxLength}.`,
      400,
    );
  }
  const caption = customCaption
    ? customCaption
    : placement?.text ||
      socialCaption({
        excerpt: entry.excerpt,
        title: entry.title,
        url: publicUrl,
      }).slice(0, maxLength);

  let selectedImage: unknown;
  if (imageId !== undefined) {
    try {
      selectedImage = await payload.findByID({
        collection: 'media',
        id: imageId,
        depth: 0,
        overrideAccess: true,
      });
    } catch {
      throw new SocialPublishError(
        'The image chosen in the publishing preview no longer exists. Choose another image.',
      );
    }
  }
  const image = resolveEntryImage({
    base,
    image: entry.image,
    metaImage: entry.metaImage,
    selectedImage: selectedImage ?? placement?.image,
    settings,
  });
  const imageUrl = image.url;

  if (channel === 'linkedin') {
    const linkedin = social.linkedin;
    const accessToken =
      typeof linkedin?.accessToken === 'string' ? linkedin.accessToken.trim() : '';
    const organizationId =
      typeof linkedin?.accountId === 'string' ? linkedin.accountId.trim() : '';

    if (linkedin?.enabled !== true || !accessToken || !organizationId) {
      throw new SocialPublishError(
        'Connect LinkedIn in the Social Integration settings before publishing.',
      );
    }

    let mediaAssetUrn: string | undefined;
    if (imageUrl && (!isPrivateUrl(imageUrl) || isPrivateUrl(base))) {
      try {
        const imageFile = await fetchImage(imageUrl, entry.imageLabel);
        mediaAssetUrn = await uploadLinkedInImage({
          accessToken,
          bytes: imageFile.bytes,
          contentType: imageFile.contentType,
          organizationId,
        });
      } catch (err) {
        if (err instanceof SocialPublishError) throw err;
        // If image upload fails when a public link is available, fall back to
        // an article share; otherwise surface the error.
        if (!publicUrl) throw err;
      }
    }

    const postId = await publishLinkedInPost({
      accessToken,
      linkUrl: publicUrl || undefined,
      mediaAssetUrn,
      organizationId,
      text: caption,
      title: entry.title,
    });

    let message = publicUrl
      ? 'Published to LinkedIn.'
      : `Published to LinkedIn. The ${entry.noun} link was left out because NEXT_PUBLIC_SERVER_URL is local.`;
    const statusSaved = await saveSocialStatus({
      channel,
      collection: entry.collection,
      id: entry.id,
      payload,
      postId,
      publishedAt,
    });

    if (!statusSaved) {
      message = `${message} The post is live, but its publish status could not be saved.`;
    }

    return {
      message,
      postId,
      publishedAt,
      ...(statusSaved ? {} : { warning: true }),
    };
  }

  if (channel === 'googleProfile') {
    const googleProfile = social.googleProfile;
    const accountId =
      typeof googleProfile?.accountId === 'string' ? googleProfile.accountId.trim() : '';
    let accessToken =
      typeof googleProfile?.accessToken === 'string' ? googleProfile.accessToken.trim() : '';
    const refreshToken =
      typeof googleProfile?.refreshToken === 'string' ? googleProfile.refreshToken.trim() : '';
    const clientId =
      typeof googleProfile?.clientId === 'string' ? googleProfile.clientId.trim() : '';
    const clientSecret =
      typeof googleProfile?.clientSecret === 'string' ? googleProfile.clientSecret.trim() : '';

    if (googleProfile?.enabled !== true || !accountId || (!accessToken && !refreshToken)) {
      throw new SocialPublishError(
        'Connect Google Business Profile in the Social Integration settings before publishing.',
      );
    }

    if (!accessToken && refreshToken) {
      if (!clientId || !clientSecret) {
        throw new SocialPublishError(
          'Add your Google OAuth Client ID and Client Secret in Social Integration settings to refresh the token.',
        );
      }
      accessToken = await refreshGoogleAccessToken({
        clientId,
        clientSecret,
        refreshToken,
      });
    }

    // The placement, not the collection, decides whether this is a photo
    // upload or a Local Post update. Projects can use either Google surface.
    if (placementId === 'google-photos' && isPrivateUrl(imageUrl)) {
      throw new SocialPublishError(
        'Google Business Profile photos need a publicly accessible image URL. Set NEXT_PUBLIC_SERVER_URL to the public site URL.',
      );
    }

    let postId = '';
    let stateNote = '';

    if (placementId === 'google-photos') {
      postId = await uploadGoogleProfileMedia({
        accessToken,
        accountId,
        description: caption,
        imageUrl,
      });
    } else {
      // A Local Post update can be text-only. Only send the image when it is
      // publicly reachable; Google rejects private source URLs.
      const updateImageUrl = isPrivateUrl(imageUrl) ? '' : imageUrl;
      let post: { id: string; state: string };
      try {
        post = await publishGoogleProfilePost({
          accessToken,
          accountId,
          callToActionUrl: publicUrl || undefined,
          imageUrl: updateImageUrl,
          summary: caption,
        });
      } catch (error) {
        const photoProblem = error instanceof Error ? error.message : '';
        if (!updateImageUrl || !/photo|image|media/i.test(photoProblem)) throw error;
        post = await publishGoogleProfilePost({
          accessToken,
          accountId,
          callToActionUrl: publicUrl || undefined,
          imageUrl: '',
          summary: caption,
        });
        stateNote = ` The ${entry.imageLabel} could not be uploaded: ${photoProblem}`;
      }

      postId = post.id;
      const stateMessage = describeGooglePostState(post.state);
      stateNote = [stateNote, stateMessage].filter(Boolean).join(' ').trim();
    }

    let message =
      placementId === 'google-photos'
        ? 'Uploaded photo to Google Business Profile.'
        : publicUrl
          ? 'Published update to Google Business Profile.'
          : `Published update to Google Business Profile. The ${entry.noun} link was left out because NEXT_PUBLIC_SERVER_URL is local.`;
    message = `${message}${stateNote ? ` ${stateNote}` : ''}`;
    const statusSaved = await saveSocialStatus({
      channel,
      collection: entry.collection,
      id: entry.id,
      payload,
      placement: placementId,
      postId,
      publishedAt,
    });

    if (!statusSaved) {
      message = `${message} The post is live, but its publish status could not be saved.`;
    }

    return {
      message,
      postId,
      publishedAt,
      ...(statusSaved ? {} : { warning: true }),
    };
  }

  const socialChannel: SocialChannel = social.meta?.[channel];

  if (
    social.meta?.enabled !== true ||
    socialChannel?.enabled !== true ||
    typeof socialChannel.accessToken !== 'string' ||
    !socialChannel.accessToken ||
    typeof socialChannel.accountId !== 'string' ||
    !socialChannel.accountId
  ) {
    throw new SocialPublishError(
      `Connect ${channel === 'facebook' ? 'Facebook' : 'Instagram'} in the Social Integration settings before publishing.`,
    );
  }

  if (channel === 'facebook') {
    if (isPrivateUrl(imageUrl) && !isPrivateUrl(base)) {
      throw new SocialPublishError(
        'The resolved image is not publicly accessible. Publish with a public NEXT_PUBLIC_SERVER_URL or use a public image.',
      );
    }

    if (placementId === 'facebook-story') {
      const storyImage = await fetchImage(imageUrl, entry.imageLabel);
      const postId = await publishFacebookPhotoStory({
        accessToken: socialChannel.accessToken,
        bytes: storyImage.bytes,
        contentType: storyImage.contentType,
        filename: storyImage.filename,
        pageId: socialChannel.accountId,
      });
      const statusSaved = await saveSocialStatus({
        channel,
        collection: entry.collection,
        id: entry.id,
        payload,
        placement: placementId,
        postId,
        publishedAt,
      });
      const message = statusSaved
        ? 'Published story to Facebook.'
        : 'Published story to Facebook. The story is live, but its publish status could not be saved. Check the Page before retrying.';
      return {
        message,
        postId,
        publishedAt,
        ...(statusSaved ? {} : { warning: true }),
      };
    }

    const imageFile = await fetchImage(imageUrl, entry.imageLabel);
    const postId = await publishFacebookPagePhoto({
      accessToken: socialChannel.accessToken,
      bytes: imageFile.bytes,
      caption,
      contentType: imageFile.contentType,
      filename: imageFile.filename,
      pageId: socialChannel.accountId,
    });
    let message = publicUrl
      ? 'Published to Facebook with an image.'
      : `Published to Facebook with an image. The ${entry.noun} link was left out because NEXT_PUBLIC_SERVER_URL is local.`;
    const statusSaved = await saveSocialStatus({
      channel,
      collection: entry.collection,
      id: entry.id,
      payload,
      postId,
      publishedAt,
    });

    if (!statusSaved) {
      message = `${message} The post is live, but its publish status could not be saved. Check the Page before retrying.`;
    }

    return {
      message,
      postId,
      publishedAt,
      ...(statusSaved ? {} : { warning: true }),
    };
  }

  if (isPrivateUrl(imageUrl)) {
    throw new SocialPublishError(
      'Instagram needs a publicly accessible image URL. Set NEXT_PUBLIC_SERVER_URL to the public site URL.',
    );
  }

  const isJpeg =
    !image.mimeType ||
    image.mimeType === 'image/jpeg' ||
    image.mimeType === 'image/jpg';
  const isInstagramStory = placementId === 'instagram-story';
  const aspectRatio =
    image.width && image.height ? image.width / image.height : null;
  const aspectOk =
    isInstagramStory ||
    aspectRatio === null ||
    (aspectRatio >= 0.8 && aspectRatio <= 1.91);
  const sizeOk =
    !image.filesize || image.filesize <= INSTAGRAM_IMAGE_MAX_BYTES;
  const needsConversion =
    (Boolean(image.mimeType) && image.mimeType !== 'image/jpeg') ||
    !aspectOk ||
    !sizeOk;

  let instagramImageUrl = imageUrl;

  if (needsConversion) {
    if (image.id !== undefined && image.id !== null && !isPrivateUrl(base)) {
      instagramImageUrl = `${base.replace(/\/+$/, '')}/api/core/socials/instagram-image?id=${encodeURIComponent(String(image.id))}`;
    } else {
      if (!isJpeg) {
        throw new SocialPublishError(
          `Instagram accepts JPEG images. Use a JPEG ${entry.imageLabel}, SEO, or Settings image.`,
        );
      }

      if (!sizeOk) {
        throw new SocialPublishError(
          `Instagram accepts images up to 8 MB. Use a smaller ${entry.imageLabel}, SEO, or Settings image.`,
        );
      }

      if (!aspectOk) {
        throw new SocialPublishError(
          `Instagram needs an image between 4:5 and 1.91:1. Use a different ${entry.imageLabel}, SEO, or Settings image.`,
        );
      }
    }
  }

  const postId = isInstagramStory
    ? await publishInstagramStory({
        accessToken: socialChannel.accessToken,
        imageUrl: instagramImageUrl,
        instagramUserId: socialChannel.accountId,
      })
    : await publishInstagramImage({
        accessToken: socialChannel.accessToken,
        caption,
        imageUrl: instagramImageUrl,
        instagramUserId: socialChannel.accountId,
      });
  const statusSaved = await saveSocialStatus({
    channel,
    collection: entry.collection,
    id: entry.id,
    payload,
    placement: placementId,
    postId,
    publishedAt,
  });

  return {
    message: statusSaved
      ? isInstagramStory
        ? 'Published story to Instagram.'
        : 'Published to Instagram.'
      : `Published ${isInstagramStory ? 'story ' : ''}to Instagram. The post is live, but its publish status could not be saved. Check the account before retrying.`,
    postId,
    publishedAt,
    ...(statusSaved ? {} : { warning: true }),
  };
}

/**
 * Shared request handler for Post and Project social publishing. The
 * `/api/core/posts/publish` route fixes the collection to `posts`; the
 * generic `/api/core/socials/publish` route accepts `collection` in the body.
 */
export async function handleSocialPublishRequest({
  collection: forcedCollection,
  payload,
  request,
}: {
  collection?: SocialCollection;
  payload: Payload;
  request: Request;
}): Promise<Response> {
  const base = getServerSideURL();

  if (!base || !isAllowedRequestOrigin(request)) {
    return Response.json(
      { message: 'Invalid request origin or site URL configuration.' },
      { status: 403 },
    );
  }

  const { user } = await payload.auth({ headers: request.headers });

  if (!user) {
    return Response.json({ message: 'Authentication required.' }, { status: 401 });
  }

  let body: {
    caption?: unknown;
    channel?: unknown;
    collection?: unknown;
    id?: unknown;
    imageId?: unknown;
    placement?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: 'Invalid publishing request.' }, { status: 400 });
  }

  const { caption, channel, id, imageId, placement } = body;
  const collection = forcedCollection ?? body.collection;

  if (
    (typeof id !== 'string' && typeof id !== 'number') ||
    (imageId !== undefined && typeof imageId !== 'string' && typeof imageId !== 'number') ||
    (placement !== undefined && !isPublishingPlacement(placement)) ||
    !isSocialPublishChannel(channel) ||
    !isSocialCollection(collection)
  ) {
    return Response.json({ message: 'Invalid publishing request.' }, { status: 400 });
  }

  try {
    const entry = await loadEntry(payload, collection, id, true);
    const result = await publishSocialEntry({
      base,
      caption: typeof caption === 'string' ? caption : undefined,
      channel,
      entry,
      ...(typeof imageId === 'string' || typeof imageId === 'number' ? { imageId } : {}),
      payload,
      ...(isPublishingPlacement(placement) ? { placement } : {}),
    });

    return Response.json(result);
  } catch (error) {
    if (error instanceof SocialPublishError) {
      return Response.json(
        { message: error.message },
        { status: error.status },
      );
    }

    payload.logger.error({
      err: error,
      msg: `${forcedCollection ?? String(collection)} ${channel} publishing failed.`,
    });

    return Response.json(
      {
        message:
          error instanceof Error
            ? error.message
            : 'Could not publish this entry to social.',
      },
      { status: 502 },
    );
  }
}
