/** Image resolution for a group collection publishing plan. */
import type { Setting } from '../../payload-types.js';
import { resolveEntryImage, type SocialImage } from '../media/post-image.js';

/**
 * Resolve the image for one placement.
 *
 * The order is deliberate: a placement's custom image wins, then the entry
 * image, the entry SEO image, the group default, the Settings image and
 * finally the site-wide OG image. Callers can reject a candidate (for example
 * Instagram's JPEG-only rule) and the next one is tried.
 */
export function resolvePublishingImage({
  accept,
  base,
  entryImage,
  groupImage,
  metaImage,
  placementImage,
  settings,
}: {
  accept?: (image: SocialImage) => boolean;
  base: string;
  entryImage?: unknown;
  groupImage?: unknown;
  metaImage?: unknown;
  placementImage?: unknown;
  settings: Setting;
}): SocialImage {
  return resolveEntryImage({
    accept,
    base,
    defaultImage: groupImage,
    image: entryImage,
    metaImage,
    selectedImage: placementImage,
    settings,
  });
}
