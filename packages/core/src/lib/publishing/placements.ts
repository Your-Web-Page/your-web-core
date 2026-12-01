/**
 * The publishing placements a group collection can target.
 *
 * A placement is deliberately more specific than a channel. Facebook, for
 * example, has separate feed and story placements; Google has updates and
 * photos. This avoids modelling photo publishing as `images: false` or hiding
 * a second placement behind a boolean.
 */

/** Every channel that can receive a group entry. */
export type PublishingChannel =
  | 'facebook'
  | 'instagram'
  | 'google'
  | 'linkedin'
  | 'email';

/** One independently toggleable destination. */
export type PublishingPlacement =
  | 'facebook-feed'
  | 'facebook-story'
  | 'instagram-feed'
  | 'instagram-story'
  | 'google-updates'
  | 'google-photos'
  | 'linkedin-feed'
  | 'email-feed';

/** Metadata used by the schema, resolver and future publisher adapters. */
export interface PublishingPlacementDefinition {
  channel: PublishingChannel;
  label: string;
  /** Whether the placement can publish without an image. */
  image: 'optional' | 'required';
  /** Maximum rendered text length accepted by the destination. */
  maxLength: number;
  /** Whether the placement supports a public entry URL in its copy. */
  url: boolean;
}

/** The canonical placement catalog. */
export const PUBLISHING_PLACEMENTS: Record<
  PublishingPlacement,
  PublishingPlacementDefinition
> = {
  'facebook-feed': {
    channel: 'facebook',
    label: 'Facebook feed',
    image: 'optional',
    maxLength: 63_206,
    url: true,
  },
  'facebook-story': {
    channel: 'facebook',
    label: 'Facebook story',
    image: 'required',
    maxLength: 63_206,
    url: false,
  },
  'instagram-feed': {
    channel: 'instagram',
    label: 'Instagram feed',
    image: 'required',
    maxLength: 2_200,
    url: false,
  },
  'instagram-story': {
    channel: 'instagram',
    label: 'Instagram story',
    image: 'required',
    maxLength: 2_200,
    url: false,
  },
  'google-updates': {
    channel: 'google',
    label: 'Google updates',
    image: 'optional',
    maxLength: 1_500,
    url: true,
  },
  'google-photos': {
    channel: 'google',
    label: 'Google photos',
    image: 'required',
    maxLength: 1_500,
    url: false,
  },
  'linkedin-feed': {
    channel: 'linkedin',
    label: 'LinkedIn feed',
    image: 'optional',
    maxLength: 3_000,
    url: true,
  },
  'email-feed': {
    channel: 'email',
    label: 'Email',
    image: 'optional',
    maxLength: 250_000,
    url: true,
  },
};

/** Every placement id, in catalog order. */
export const PUBLISHING_PLACEMENT_IDS = Object.keys(
  PUBLISHING_PLACEMENTS,
) as PublishingPlacement[];

/** Return true for a known placement id. */
export function isPublishingPlacement(
  value: unknown,
): value is PublishingPlacement {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(PUBLISHING_PLACEMENTS, value)
  );
}

/** The channel that owns a placement. */
export function publishingChannelFor(
  placement: PublishingPlacement,
): PublishingChannel {
  return PUBLISHING_PLACEMENTS[placement].channel;
}

/**
 * Whether a real provider adapter can publish this placement for a collection.
 *
 * The catalog intentionally keeps story and photo destinations separate even
 * before their adapters exist. This is the one place that answers whether a
 * configured destination can actually be sent today.
 */
export function isPublishingPlacementAvailable(
  collection: string,
  placement: PublishingPlacement,
): boolean {
  if (
    placement === 'facebook-feed' ||
    placement === 'instagram-feed' ||
    placement === 'google-updates' ||
    placement === 'linkedin-feed'
  ) {
    return true;
  }
  // Projects use the existing Google Business Profile photo upload.
  return placement === 'google-photos' && collection === 'projects';
}

/** A short reason shown when a configurable placement has no adapter yet. */
export function publishingPlacementUnavailableReason(
  collection: string,
  placement: PublishingPlacement,
): string {
  if (placement === 'google-photos') {
    return collection === 'projects'
      ? ''
      : 'Google Business Profile photos currently upload for Projects only.';
  }
  if (placement === 'facebook-story') {
    return 'No Facebook story adapter is connected yet.';
  }
  if (placement === 'instagram-story') {
    return 'No Instagram story adapter is connected yet.';
  }
  if (placement === 'email-feed') {
    return 'Subscriber email is available for Posts only.';
  }
  return 'No provider adapter is connected for this placement yet.';
}
