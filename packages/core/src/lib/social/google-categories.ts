/**
 * Google Business Profile Media categories.
 *
 * These are the provider's real enum values. `ADDITIONAL` is the safe
 * uncategorized photo; `TEAMS` is the team photo. Keeping the list here stops
 * the admin field, validation and adapter from drifting apart.
 */
export const GOOGLE_PHOTO_CATEGORIES = [
  { value: 'ADDITIONAL', label: 'Additional photo (keeps the current cover and logo)' },
  { value: 'COVER', label: 'Cover photo' },
  { value: 'PROFILE', label: 'Profile photo' },
  { value: 'EXTERIOR', label: 'Exterior' },
  { value: 'INTERIOR', label: 'Interior' },
  { value: 'PRODUCT', label: 'Product' },
  { value: 'TEAMS', label: 'Team' },
  { value: 'FOOD_AND_DRINK', label: 'Food and drink' },
] as const;

/** The provider's accepted category values. */
export const GOOGLE_PHOTO_CATEGORY_VALUES: ReadonlySet<string> = new Set(
  GOOGLE_PHOTO_CATEGORIES.map((category) => category.value),
);

/** The safe category for a missing or unknown saved value. */
export function googlePhotoCategory(value: unknown): string {
  const category = String(value ?? '').trim();
  return GOOGLE_PHOTO_CATEGORY_VALUES.has(category) ? category : 'ADDITIONAL';
}