/** Module for news feed (lib/seo/news-feed.ts). */
import { Readable } from 'node:stream';
import { Feed } from 'feed';
import { ErrorLevel, SitemapStream, streamToPromise } from 'sitemap';
import type { PostEntry } from '../cms/types.js';
import { getSiteTimeZone } from '../site/site-timezone.js';

const DC_NAMESPACE = 'http://purl.org/dc/elements/1.1/';
const DCTERMS_NAMESPACE = 'http://purl.org/dc/terms/';
const MEDIA_NAMESPACE = 'http://search.yahoo.com/mrss/';

/**
 * Parse an ISO date as 9am in the site's configured timezone.
 *
 * A post is published on a calendar day, not at a UTC instant; reading the
 * day at 9am keeps feeds and article structured data on that same day without
 * baking one region's offset into core. Returns undefined for an invalid date.
 */
export function getPostPublishedDate(isoDate: string): Date | undefined {
  const timeZone = getSiteTimeZone();
  const noonUtc = new Date(`${isoDate}T12:00:00Z`);
  if (!Number.isFinite(noonUtc.getTime())) return undefined;

  const offsetPart = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'longOffset',
  })
    .formatToParts(noonUtc)
    .find((part) => part.type === 'timeZoneName')?.value;
  const match = offsetPart?.match(/^GMT([+-])(\d{2}):(\d{2})$/);
  const offsetMinutes = match
    ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3]))
    : 0;
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 9, 0) - offsetMinutes * 60_000);
  return Number.isFinite(date.getTime()) ? date : undefined;
}

/**
 * getImageUrl.
 * @param entry - The entry parameter.
 * @param base - The base parameter.
 */
function getImageUrl(entry: PostEntry, base: string): string | undefined {
  return entry.image?.url ? new URL(entry.image.url, base).toString() : undefined;
}

/** Build the RSS 2.0 XML feed string for published posts. */
export function buildRssFeed(
  entries: PostEntry[],
  base: string,
  brand: string,
  description: string,
  postsPath: string,
  postsLabel: string,
): string {
  const updatedDates = entries.flatMap((entry) => {
    const updatedAt = entry.updatedAt ? new Date(entry.updatedAt) : undefined;
    const published = getPostPublishedDate(entry.isoDate);
    const updated = updatedAt && Number.isFinite(updatedAt.getTime()) ? updatedAt : published;
    return updated ? [updated] : [];
  });
  const updated = updatedDates.sort((a, b) => b.getTime() - a.getTime())[0] ?? new Date();
  const feedUrl = `${base}/feed.xml`;
  const sectionUrl = `${base}${postsPath}`;
  const feed = new Feed({
    title: `${brand} | ${postsLabel}`,
    id: sectionUrl,
    link: sectionUrl,
    feed: feedUrl,
    description,
    language: 'en-ca',
    updated,
    author: { name: brand, link: base },
  });

  for (const entry of entries) {
    const published = getPostPublishedDate(entry.isoDate);
    if (!published) continue;

    const articleUrl = `${base}${postsPath}/${entry.slug}`;
    const updatedAt = entry.updatedAt ? new Date(entry.updatedAt) : undefined;
    const modified = updatedAt && Number.isFinite(updatedAt.getTime()) ? updatedAt : published;
    const imageUrl = getImageUrl(entry, base);
    const authorName = entry.author?.name || brand;

    feed.addItem({
      title: entry.title,
      link: articleUrl,
      date: modified,
      published,
      description: entry.excerpt,
      author: [{ name: authorName }],
      category: [entry.category, ...entry.tags].map((name) => ({ name })),
      extensions: [
        {
          name: 'dc:creator',
          objects: { _attributes: { 'xmlns:dc': DC_NAMESPACE }, _text: authorName },
        },
        {
          name: 'dc:publisher',
          objects: { _attributes: { 'xmlns:dc': DC_NAMESPACE }, _text: brand },
        },
        {
          name: 'dcterms:modified',
          objects: { _attributes: { 'xmlns:dcterms': DCTERMS_NAMESPACE }, _text: modified.toISOString() },
        },
        ...(imageUrl
          ? [{
              name: 'media:content',
              objects: {
                _attributes: { 'xmlns:media': MEDIA_NAMESPACE, url: imageUrl, medium: 'image' },
              },
            }]
          : []),
      ],
    });
  }

  return feed.rss2();
}

/** Build the Google News XML sitemap for posts published within the last 48 hours. */
export async function buildNewsSitemap(
  entries: PostEntry[],
  base: string,
  publicationName: string,
  now: number,
  postsPath: string,
): Promise<string> {
  const cutoff = now - 48 * 60 * 60 * 1000;
  const datedEntries = entries.flatMap((entry) => {
    const published = getPostPublishedDate(entry.isoDate);
    return published ? [{ entry, published }] : [];
  });
  const recentEntries = datedEntries.filter(({ published }) => published.getTime() >= cutoff);

  let sitemapItems;
  if (recentEntries.length) {
    sitemapItems = recentEntries
      .sort((a, b) => b.published.getTime() - a.published.getTime())
      .map(({ entry, published }) => ({
        url: `${postsPath}/${entry.slug}`,
        news: {
          publication: { name: publicationName, language: 'en' },
          publication_date: published.toISOString(),
          title: entry.title,
          keywords: entry.tags.join(', '),
        },
        ...(entry.image?.url
          ? { img: [{ url: new URL(entry.image.url, base).toString(), caption: entry.image.alt || undefined }] }
          : {}),
      }));
  } else {
    // An empty <urlset> is rejected by Search Console as a missing required
    // <url> tag. Keep a plain sitemap entry while there is no fresh news; old
    // articles must not carry news metadata after the 48-hour window.
    const latest = [...datedEntries].sort((a, b) => b.published.getTime() - a.published.getTime())[0];
    sitemapItems = latest
      ? [{
          url: `${postsPath}/${latest.entry.slug}`,
          lastmod: latest.entry.updatedAt ?? latest.published,
        }]
      : [{ url: postsPath }];
  }
  const sitemap = new SitemapStream({
    hostname: base,
    level: ErrorLevel.THROW,
    xmlns: { news: true, image: true, xhtml: false, video: false },
  });
  const xml = await streamToPromise(Readable.from(sitemapItems).pipe(sitemap));
  return xml.toString();
}
