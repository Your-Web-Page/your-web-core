/** LinkedIn UGC feed adapter. */
import { isMockMode } from '../crypto.js';
import type { SocialPublishResult } from '../types.js';
import { fetchBytes, fetchJson, postJson } from './http.js';
import {
  SocialProviderError,
  type SocialProviderContext,
} from './types.js';

const LINKEDIN_VERSION = () => process.env.LINKEDIN_VERSION?.trim() || '202601';
const RESTLI = '2.0.0';

/** Headers every LinkedIn request needs. */
function linkedinHeaders(context: SocialProviderContext, json = true): Record<string, string> {
  return {
    Authorization: `Bearer ${context.connection.accessToken}`,
    'Linkedin-Version': LINKEDIN_VERSION(),
    'X-Restli-Protocol-Version': RESTLI,
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  };
}

/** The selected author URN. */
function authorUrn(context: SocialProviderContext): string {
  const urn = context.connection.selected.linkedinUrn;
  if (urn) return urn;
  const profile = context.connection.accounts.find(
    (account) => account.kind === 'linkedinProfile',
  );
  if (profile) return `urn:li:person:${profile.remoteId}`;
  throw new SocialProviderError(
    'Choose a LinkedIn profile or company page in Settings before publishing.',
  );
}

/** Upload one image and return its LinkedIn asset URN. */
async function uploadImage(context: SocialProviderContext, author: string): Promise<string> {
  const image = context.images[0];
  if (!image) throw new SocialProviderError('LinkedIn needs an image for an image post.');

  const registered = await postJson(
    'https://api.linkedin.com/v2/assets?action=registerUpload',
    {
      registerUploadRequest: {
        recipes: ['urn:li:digitalmediaRecipe:feedshare-image'],
        owner: author,
        serviceRelationships: [
          {
            relationshipType: 'OWNER',
            identifier: 'urn:li:userGeneratedContent',
          },
        ],
      },
    },
    { headers: linkedinHeaders(context) },
  );

  const value = registered.body?.value;
  const uploadUrl =
    value?.uploadMechanism?.['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest']
      ?.uploadUrl;
  const asset = value?.asset;
  if (!uploadUrl || !asset) {
    throw new SocialProviderError('LinkedIn did not return an image upload URL.');
  }

  const { bytes, contentType } = await fetchBytes(image.providerUrl || image.url);
  let uploaded: Response;
  try {
    uploaded = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${context.connection.accessToken}`,
        'Content-Type': contentType || 'application/octet-stream',
      },
      body: Buffer.from(bytes) as unknown as BodyInit,
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new SocialProviderError('LinkedIn did not answer the image upload.', {
      retryable: true,
      unknownOutcome: true,
    });
  }
  if (!uploaded.ok) {
    throw new SocialProviderError(`LinkedIn rejected the image upload (${uploaded.status}).`, {
      retryable: uploaded.status >= 500,
      needsReconnect: uploaded.status === 401 || uploaded.status === 403,
      status: uploaded.status,
    });
  }
  return String(asset);
}

/** Publish a LinkedIn feed share. */
export async function publishLinkedIn(
  context: SocialProviderContext,
): Promise<SocialPublishResult> {
  const author = authorUrn(context);
  const commentary = String(context.rendered.commentary ?? '').trim();
  if (!commentary) throw new SocialProviderError('LinkedIn needs commentary.');

  if (isMockMode()) {
    return {
      remoteId: `mock-linkedin-${Date.now()}`,
      remoteUrl: 'https://www.linkedin.com/feed/',
      response: { mock: true, author },
    };
  }

  const asset = context.images.length ? await uploadImage(context, author) : undefined;
  const shareContent: Record<string, unknown> = {
    shareCommentary: { text: commentary },
    shareMediaCategory: asset ? 'IMAGE' : context.rendered.link ? 'ARTICLE' : 'NONE',
  };
  if (asset) {
    shareContent.media = [
      {
        status: 'READY',
        description: { text: commentary.slice(0, 200) },
        media: asset,
        title: { text: commentary.slice(0, 80) },
      },
    ];
  } else if (context.rendered.link) {
    shareContent.media = [
      {
        status: 'READY',
        originalUrl: context.rendered.link,
      },
    ];
  }

  const result = await postJson(
    'https://api.linkedin.com/v2/ugcPosts',
    {
      author,
      lifecycleState: 'PUBLISHED',
      specificContent: {
        'com.linkedin.ugc.ShareContent': shareContent,
      },
      visibility: {
        'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC',
      },
    },
    { headers: linkedinHeaders(context) },
  );

  const remoteId =
    result.headers.get('x-restli-id') ||
    String(result.body?.id ?? '');
  if (!remoteId) {
    throw new SocialProviderError(
      'LinkedIn accepted the request but did not return a post id. Check the feed before retrying.',
      { unknownOutcome: true },
    );
  }
  return {
    remoteId,
    remoteUrl: `https://www.linkedin.com/feed/update/${encodeURIComponent(remoteId)}/`,
    response: { id: remoteId, author, media: asset ? 'image' : context.rendered.link ? 'article' : 'none' },
  };
}

/** A small helper used by tests: the current LinkedIn API version header. */
export function linkedinVersionHeader(): string {
  return LINKEDIN_VERSION();
}

/** Fetch LinkedIn userinfo for a token; used during OAuth account discovery. */
export async function linkedinUserInfo(accessToken: string): Promise<any> {
  return fetchJson('https://api.linkedin.com/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  }).then((result) => result.body);
}
