/**
 * Payload CMS lifecycle hooks for blog posts, handling automatic publish
 * date formatting in the site's timezone and default author assignment.
 */

import type { CollectionBeforeChangeHook } from 'payload';
import { getSiteTimeZone } from '../../../src/lib/site/site-timezone.js';

/** Formats a date in the timezone the site configured its presentation with. */
function siteDateParts(date: Date) {
  const timeZone = getSiteTimeZone();
  const parts = new Intl.DateTimeFormat('en-CA', {
    day: '2-digit',
    month: '2-digit',
    timeZone,
    year: 'numeric',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';

  return {
    iso: `${part('year')}-${part('month')}-${part('day')}`,
    label: new Intl.DateTimeFormat('en-CA', {
      day: 'numeric',
      month: 'long',
      timeZone,
      year: 'numeric',
    }).format(date),
  };
}

/** stampPublishDate. */
export const stampPublishDate: CollectionBeforeChangeHook = ({
  data,
  operation,
  originalDoc,
}) => {
  const becomingPublished =
    operation === 'update' &&
    data?._status === 'published' &&
    originalDoc?._status !== 'published';
  const editorChangedDate =
    Boolean(data?.isoDate) && data.isoDate !== originalDoc?.isoDate;

  if (becomingPublished && !editorChangedDate) {
    const now = siteDateParts(new Date());
    data.isoDate = now.iso;
    data.publishDate = now.label;
  }

  return data;
};

/** stampPostAuthor. */
export const stampPostAuthor: CollectionBeforeChangeHook = ({
  data,
  operation,
  req,
}) => {
  if (operation === 'create' && !data.author && req.user?.id) {
    data.author = req.user.id;
  }

  return data;
};
