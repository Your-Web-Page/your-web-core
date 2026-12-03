/** Meta Graph API adapters for Facebook and Instagram. */
import { isMockMode } from '../crypto.js';
import type { SocialPublishResult } from '../types.js';
import { fetchJson, postJson } from './http.js';
import {
  SocialProviderError,
  type SocialProviderContext,
} from './types.js';

const GRAPH_VERSION = () => process.env.META_GRAPH_VERSION?.trim() || 'v23.0';
const GRAPH = () => `https://graph.facebook.com/${GRAPH_VERSION()}`;

/** The selected page and its page token. */
function facebookPage(context: SocialProviderContext) {
  const pageId = context.connection.selected.pageId;
  const page = context.connection.accounts.find(
    (account) => account.kind === 'facebookPage' && account.remoteId === pageId,
  );
  if (!pageId) {
    throw new SocialProviderError('Choose a Facebook Page in Settings before publishing.');
  }
  if (!page) {
    throw new SocialProviderError('The selected Facebook Page is no longer connected.', {
      needsReconnect: true,
    });
  }
  if (!page.accessToken && !isMockMode()) {
    throw new SocialProviderError(
      'The selected Facebook Page has no Page token. Reconnect Meta in Settings.',
      { needsReconnect: true },
    );
  }
  return { pageId, token: page.accessToken || context.connection.accessToken };
}

/** The selected Instagram professional account and its Page token. */
function instagramAccount(context: SocialProviderContext) {
  const instagramId = context.connection.selected.instagramId;
  const account = context.connection.accounts.find(
    (entry) => entry.kind === 'instagram' && entry.remoteId === instagramId,
  );
  if (!instagramId || !account) {
    throw new SocialProviderError(
      'Choose a linked Instagram professional account in Settings before publishing.',
    );
  }
  if (isMockMode()) {
    return { instagramId, account, token: context.connection.accessToken };
  }
  // Instagram publishing uses the Facebook Page's access token, not the user
  // token that discovered the accounts. Meta rejects content publishing with
  // a user token even when the account is linked.
  const page = context.connection.accounts.find(
    (entry) => entry.kind === 'facebookPage' && entry.remoteId === account.parentId,
  );
  if (!page?.accessToken) {
    throw new SocialProviderError(
      'Reconnect Meta in Settings so the Instagram account has its Page token.',
      { needsReconnect: true },
    );
  }
  return { instagramId, account, token: page.accessToken };
}

/** The JPEG rendition the provider should fetch. */
function imageUrl(image: { url: string; providerUrl?: string }): string {
  return image.providerUrl || image.url;
}

/** Compose Facebook post text. */
function facebookMessage(context: SocialProviderContext): string {
  return [context.rendered.heading, context.rendered.body].filter(Boolean).join('\n\n');
}

/** Compose Instagram caption and hashtags. */
function instagramCaption(context: SocialProviderContext): string {
  return [context.rendered.caption, context.rendered.hashtags].filter(Boolean).join('\n\n');
}

/** Facebook Page feed post, with optional unpublished photos. */
async function facebookPost(context: SocialProviderContext): Promise<SocialPublishResult> {
  const { pageId, token } = facebookPage(context);
  if (isMockMode()) {
    return {
      remoteId: `mock-fb-post-${pageId}-${Date.now()}`,
      remoteUrl: 'https://www.facebook.com/',
      response: { mock: true, images: context.images.length },
    };
  }

  // One image is the common case. A plain photo publishes through /photos in
  // one call. When a link is present, /feed attaches the picture to the link
  // post instead of mixing an uploaded photo with a link.
  const single = context.images[0];
  if (single && context.images.length === 1 && context.rendered.link) {
    const result = await postJson(`${GRAPH()}/${pageId}/feed`, {
      message: facebookMessage(context),
      link: context.rendered.link,
      picture: imageUrl(single),
      access_token: token,
    });
    const remoteId = String(result.body?.id ?? '');
    if (!remoteId) throw new SocialProviderError('Facebook did not return a post id.');
    return {
      remoteId,
      remoteUrl: `https://www.facebook.com/${remoteId}`,
      response: { id: remoteId, media: 'link-picture' },
    };
  }
  if (single && context.images.length === 1) {
    const photo = await postJson(`${GRAPH()}/${pageId}/photos`, {
      url: imageUrl(single),
      caption: facebookMessage(context),
      published: true,
      access_token: token,
    });
    const photoId = String(photo.body?.id ?? '');
    const remoteId = String(photo.body?.post_id ?? photoId);
    if (!remoteId) throw new SocialProviderError('Facebook did not return a post id.');
    return {
      remoteId,
      remoteUrl: `https://www.facebook.com/${remoteId}`,
      response: { id: remoteId, photo: photoId, media: 1 },
    };
  }

  const mediaIds: string[] = [];
  for (const image of context.images) {
    const uploaded = await postJson(`${GRAPH()}/${pageId}/photos`, {
      url: imageUrl(image),
      published: false,
      access_token: token,
    });
    if (uploaded.body?.id) mediaIds.push(String(uploaded.body.id));
  }

  const body: Record<string, unknown> = {
    message: facebookMessage(context),
    access_token: token,
  };
  if (context.rendered.link) body.link = context.rendered.link;
  if (mediaIds.length) {
    body.attached_media = mediaIds.map((id) => ({ media_fbid: id }));
  }
  const result = await postJson(`${GRAPH()}/${pageId}/feed`, body);
  const remoteId = String(result.body?.id ?? '');
  if (!remoteId) throw new SocialProviderError('Facebook did not return a post id.');
  return {
    remoteId,
    remoteUrl: `https://www.facebook.com/${remoteId}`,
    response: { id: remoteId, media: mediaIds.length },
  };
}

/** Facebook photo story: upload unpublished, then publish as a story. */
async function facebookStory(context: SocialProviderContext): Promise<SocialPublishResult> {
  const { pageId, token } = facebookPage(context);
  const image = context.images[0];
  if (!image) throw new SocialProviderError('A Facebook story requires an image.');
  if (isMockMode()) {
    return {
      remoteId: `mock-fb-story-${pageId}-${Date.now()}`,
      remoteUrl: 'https://www.facebook.com/stories/',
      response: { mock: true },
    };
  }

  const photo = await postJson(`${GRAPH()}/${pageId}/photos`, {
    url: imageUrl(image),
    published: false,
    access_token: token,
  });
  const photoId = String(photo.body?.id ?? '');
  if (!photoId) throw new SocialProviderError('Facebook did not return an uploaded photo id.');

  const story = await postJson(`${GRAPH()}/${pageId}/photo_stories`, {
    photo_id: photoId,
    access_token: token,
  });
  return {
    remoteId: String(story.body?.post_id ?? story.body?.id ?? photoId),
    remoteUrl: 'https://www.facebook.com/stories/',
    response: { photoId, story: story.body?.id ?? null },
  };
}

/** Poll an Instagram media container until Meta has finished processing it. */
async function waitForInstagramContainer(
  containerId: string,
  accessToken: string,
): Promise<void> {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const status = await fetchJson(
      `${GRAPH()}/${containerId}?fields=status_code,status&access_token=${encodeURIComponent(accessToken)}`,
    );
    const code = String(status.body?.status_code ?? '');
    if (code === 'FINISHED') return;
    if (code === 'ERROR' || code === 'EXPIRED') {
      throw new SocialProviderError(
        `Instagram could not process the image: ${String(status.body?.status ?? code)}`,
        { retryable: false },
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new SocialProviderError(
    'Instagram is still processing the media. Check the post before trying again.',
    { unknownOutcome: true, retryable: false },
  );
}

/** Instagram feed post, one image. */
async function instagramPost(context: SocialProviderContext): Promise<SocialPublishResult> {
  const { instagramId, token } = instagramAccount(context);
  const image = context.images[0];
  if (!image) throw new SocialProviderError('Instagram requires an image.');
  if (isMockMode()) {
    return {
      remoteId: `mock-ig-post-${instagramId}-${Date.now()}`,
      remoteUrl: 'https://www.instagram.com/',
      response: { mock: true, images: 1 },
    };
  }

  const caption = instagramCaption(context);
  const container = await postJson(`${GRAPH()}/${instagramId}/media`, {
    image_url: imageUrl(image),
    caption,
    access_token: token,
  });
  const creationId = String(container.body?.id ?? '');

  if (!creationId) throw new SocialProviderError('Instagram did not return a media container.');
  await waitForInstagramContainer(creationId, token);
  const published = await postJson(`${GRAPH()}/${instagramId}/media_publish`, {
    creation_id: creationId,
    access_token: token,
  });
  const remoteId = String(published.body?.id ?? '');
  if (!remoteId) throw new SocialProviderError('Instagram did not return a published media id.');
  return {
    remoteId,
    remoteUrl: 'https://www.instagram.com/',
    response: { creationId, id: remoteId, images: 1 },
  };
}

/** Instagram story, one image. */
async function instagramStory(context: SocialProviderContext): Promise<SocialPublishResult> {
  const { instagramId, token } = instagramAccount(context);
  const image = context.images[0];
  if (!image) throw new SocialProviderError('An Instagram story requires an image.');
  if (isMockMode()) {
    return {
      remoteId: `mock-ig-story-${instagramId}-${Date.now()}`,
      remoteUrl: 'https://www.instagram.com/',
      response: { mock: true },
    };
  }

  const container = await postJson(`${GRAPH()}/${instagramId}/media`, {
    media_type: 'STORIES',
    image_url: imageUrl(image),
    access_token: token,
  });
  const creationId = String(container.body?.id ?? '');
  if (!creationId) throw new SocialProviderError('Instagram did not return a story container.');
  await waitForInstagramContainer(creationId, token);
  const published = await postJson(`${GRAPH()}/${instagramId}/media_publish`, {
    creation_id: creationId,
    access_token: token,
  });
  return {
    remoteId: String(published.body?.id ?? creationId),
    remoteUrl: 'https://www.instagram.com/',
    response: { creationId, id: published.body?.id ?? null },
  };
}

/** Dispatch one Meta channel. */
export async function publishMeta(
  context: SocialProviderContext,
): Promise<SocialPublishResult> {
  switch (context.channel) {
    case 'facebookPost':
      return facebookPost(context);
    case 'facebookStory':
      return facebookStory(context);
    case 'instagramPost':
      return instagramPost(context);
    case 'instagramStory':
      return instagramStory(context);
    default:
      throw new SocialProviderError('That channel is not a Meta channel.');
  }
}
