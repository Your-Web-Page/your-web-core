/** Channel validation shared by preview and publishing. */
import { isMockMode } from './crypto.js';
import { isPublicImageUrl } from './images.js';
import { isValidEmail } from './email-template.js';
import { GOOGLE_PHOTO_CATEGORY_VALUES } from './google-categories.js';
import {
  SOCIAL_CHANNEL_BY_KEY,
  type SocialChannelKey,
  type SocialCharacterCounts,
  type SocialImage,
  type SocialRenderedContent,
} from './types.js';

const GOOGLE_CTA = new Set([
  'NONE',
  'BOOK',
  'ORDER',
  'SHOP',
  'LEARN_MORE',
  'SIGN_UP',
  'CALL',
]);

/** The text the channel actually publishes, joined for counts and emptiness. */
export function channelText(
  channel: SocialChannelKey,
  rendered: SocialRenderedContent,
): string {
  switch (channel) {
    case 'facebookPost':
      return [rendered.heading, rendered.body].filter(Boolean).join('\n\n');
    case 'instagramPost':
      return [rendered.caption, rendered.hashtags].filter(Boolean).join('\n\n');
    case 'facebookStory':
    case 'instagramStory':
    case 'googlePhoto':
      // These channels publish a picture only; no text is sent to the provider.
      return '';
    case 'googleUpdate':
      return rendered.summary ?? '';
    case 'linkedinFeed':
      return rendered.commentary ?? '';
    case 'email':
      return rendered.text || rendered.html || '';
    default:
      return '';
  }
}

/** Character counts keyed by the field an editor sees. */
export function characterCounts(
  channel: SocialChannelKey,
  rendered: SocialRenderedContent,
): SocialCharacterCounts {
  const counts: SocialCharacterCounts = {};
  for (const field of SOCIAL_CHANNEL_BY_KEY[channel].textFields) {
    // The email body is HTML and the plain-text alternative is generated; a
    // raw character badge for either is noise, not something an editor counts.
    if (channel === 'email' && (field === 'html' || field === 'text')) continue;
    const value = (rendered as Record<string, unknown>)[field];
    if (typeof value === 'string') counts[field] = value.length;
  }
  if (channel === 'instagramPost' && typeof rendered.caption === 'string') {
    counts.captionWithHashtags =
      [rendered.caption, rendered.hashtags].filter(Boolean).join('\n\n').length;
  }
  return counts;
}

/** Validate one rendered post. Errors block publishing; warnings do not. */
export function validateRenderedPost(args: {
  channel: SocialChannelKey;
  rendered: SocialRenderedContent;
  images: SocialImage[];
}): { errors: string[]; warnings: string[]; counts: SocialCharacterCounts } {
  const { channel, rendered, images } = args;
  const definition = SOCIAL_CHANNEL_BY_KEY[channel];
  const errors: string[] = [];
  const warnings: string[] = [];
  const counts = characterCounts(channel, rendered);
  const text = channelText(channel, rendered).trim();

  if (definition.requiresText && !text) {
    errors.push(`${definition.label} needs text before it can publish.`);
  }

  if (definition.requiresImage && images.length === 0) {
    errors.push(`${definition.label} requires an image.`);
  }
  if (images.length > definition.maxImages) {
    errors.push(
      `${definition.label} accepts at most ${definition.maxImages} image${definition.maxImages === 1 ? '' : 's'}.`,
    );
  }

  if (definition.maxLength) {
    const counted =
      channel === 'instagramPost' && counts.captionWithHashtags !== undefined
        ? counts.captionWithHashtags
        : text.length;
    if (counted > definition.maxLength) {
      errors.push(
        `${definition.label} is ${counted - definition.maxLength} characters over the ${definition.maxLength}-character limit.`,
      );
    }
  }

  if (channel === 'googleUpdate') {
    const ctaType = rendered.ctaType || 'NONE';
    if (!GOOGLE_CTA.has(ctaType)) errors.push('Choose a valid Google call-to-action type.');
    if (ctaType !== 'NONE' && !rendered.ctaUrl?.trim()) {
      errors.push('A Google call-to-action needs a URL.');
    }
  }

  if (channel === 'googlePhoto') {
    const category = rendered.category || 'ADDITIONAL';
    if (!GOOGLE_PHOTO_CATEGORY_VALUES.has(category)) {
      errors.push('Choose a Google photo category.');
    }
    if (category === 'COVER' || category === 'PROFILE') {
      warnings.push(
        `This photo replaces the current Google Business ${category.toLowerCase()} image. Choose “Additional photo” to add it without replacing anything.`,
      );
    }
  }

  if (channel === 'email') {
    if (!rendered.subject?.trim()) errors.push('Email needs a subject.');
    if (!rendered.html?.trim()) errors.push('Email needs HTML or rich-text content.');
    if (!rendered.fromAddress?.trim() || !isValidEmail(rendered.fromAddress)) {
      errors.push('Email needs a valid from address.');
    }
    if (rendered.replyTo && !isValidEmail(rendered.replyTo)) {
      errors.push('The reply-to address is not valid.');
    }
    if (!rendered.recipients?.length) errors.push('Email needs at least one recipient.');
    const invalid = (rendered.recipients ?? []).filter((email) => !isValidEmail(email));
    if (invalid.length) errors.push(`Invalid recipient${invalid.length === 1 ? '' : 's'}: ${invalid.join(', ')}.`);
    for (const [label, list] of [
      ['CC', rendered.cc ?? []],
      ['BCC', rendered.bcc ?? []],
    ] as const) {
      const bad = list.filter((email) => !isValidEmail(email));
      if (bad.length) {
        errors.push(`Invalid ${label} address${bad.length === 1 ? '' : 'es'}: ${bad.join(', ')}.`);
      }
    }
    if (!rendered.consentBasis?.trim()) {
      errors.push('Choose the consent basis for this marketing email (CASL).');
    }
    if (!rendered.postalAddress?.trim()) {
      errors.push('Email needs a mailing address for the CASL footer.');
    }
    if (!rendered.includeImages && images.length) {
      warnings.push(
        'The image is in the message, but “Attach the image as a file” is off, so the email has no attachment.',
      );
    }
    if (rendered.includeImages && !images.length) {
      warnings.push('“Attach the image as a file” is on, but no image was found.');
    }
    if ((rendered.subject?.length ?? 0) > 150) {
      warnings.push('Email subjects longer than 150 characters may be truncated by inboxes.');
    }
  }

  if (images.length) {
    for (const image of images) {
      if (!image.alt.trim()) warnings.push(`Image "${image.source}" has no alt text.`);
      // LinkedIn downloads the bytes and uploads them itself, and email puts
      // the URL in the message, so only the channels whose servers fetch the
      // image need a public HTTPS URL.
      if (!isMockMode() && ['linkedinFeed', 'email'].includes(channel)) continue;
      if (!isPublicImageUrl(image.providerUrl || image.url)) {
        const message = `Image "${image.source}" is not a public HTTPS URL. Instagram, Facebook and Google fetch the image themselves, so live publishing needs a publicly reachable JPEG.`;
        if (isMockMode()) warnings.push(message);
        else errors.push(message);
      }
    }
  }

  if (channel === 'linkedinFeed' && images.length && rendered.link) {
    warnings.push(
      'LinkedIn publishes the image instead of the link preview; the link is not included in an image post.',
    );
  }

  if (rendered.link) {
    try {
      const url = new URL(rendered.link);
      if (!['http:', 'https:'].includes(url.protocol)) {
        errors.push('Links must start with http:// or https://.');
      }
    } catch {
      errors.push('The link is not a valid URL.');
    }
  }
  if (rendered.ctaUrl) {
    try {
      new URL(rendered.ctaUrl);
    } catch {
      errors.push('The call-to-action URL is not valid.');
    }
  }

  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], counts };
}
