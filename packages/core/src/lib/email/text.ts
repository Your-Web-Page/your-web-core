/** Text and HTML normalization helpers for email copy. */

/**
 * Email copy reads as ordinary prose. Normalise typographic long dashes at
 * render time as well as in the seed source.
 */
function replaceLongDashes(value: string): string {
  return value
    .replace(/\s*(?:&mdash;|&#8212;|—)\s*/g, ', ')
    .replace(/\s*(?:&ndash;|&#8211;|–)\s*/g, ' to ')
    .replace(/\s+-\s+/g, ', ');
}

/** Collapse redundant spaces and repeated commas left by dash replacement. */
function tidyPunctuation(value: string): string {
  return value
    .replace(/\s+,/g, ',')
    .replace(/,\s*([.,;:!?])/g, '$1')
    .replace(/,\s*,/g, ',');
}

/** Plain text: headings, titles and excerpts. */
export function cleanEmailText(value: string): string {
  return tidyPunctuation(replaceLongDashes(value))
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Rendered rich text: keep markup and spacing intact while fixing dashes. */
export function cleanEmailHtml(value: string): string {
  return tidyPunctuation(replaceLongDashes(value));
}
