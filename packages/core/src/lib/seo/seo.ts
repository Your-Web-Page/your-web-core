/** Module for seo (lib/seo/seo.ts). */
import type { Metadata } from 'next';
import { getServerSideURL } from '../http/get-url.js';

/** 1200×630 branded card used when a page or article has no artwork of its own. */
export const DEFAULT_OG_IMAGE_PATH = '/og-default.jpg';

/** SeoImage interface. */
export interface SeoImage {
  url?: string | null;
  alt?: string | null;
  /** Payload's detected type; a video cannot be used as an image preview. */
  mimeType?: string | null;
  sizes?: Partial<Record<'square' | 'large' | 'og', { url?: string | null; width?: number | null; height?: number | null }>>;
}

/**
 * "Page | Company" for generated metadata. Leaves the title alone when the
 * company name is missing or already part of it, so nothing is duplicated.
 */
export function buildSeoTitle(title: string, brand?: null | string): string {
  const clean = title.trim();
  if (!clean) return '';
  const company = brand?.trim();
  if (!company || clean.includes(company)) return clean;
  return `${clean} | ${company}`;
}

/** Return the configured canonical base URL for the site, throwing if unset. */
export function getBaseUrl(): string {
  const url = getServerSideURL();
  if (!url) throw new Error('NEXT_PUBLIC_SERVER_URL is required');
  return url;
}

/** Build an absolute canonical URL from a site-relative path. */
export function buildCanonicalUrl(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${getBaseUrl()}${clean === '/' ? '' : clean}`;
}

/**
 * Whether a media object can stand in as a still social image.
 * Documents from before Payload wrote `mimeType` have none and are images.
 */
export function isImageSeoMedia(media: SeoImage | null | undefined): media is SeoImage {
  if (!media) return false;
  return !media.mimeType || media.mimeType.startsWith('image/');
}

/**
 * Resolve the best OG-sized URL from a Payload Media object.
 * Prefers the `og` image size (1200×630), falls back to the original URL.
 */
export function resolveOgImageUrl(mediaObj: SeoImage | null | undefined): string | undefined {
  // A video selected as artwork has no still image; let the caller fall back.
  if (!isImageSeoMedia(mediaObj)) return undefined;
  const base = getBaseUrl();
  const ogUrl = mediaObj.sizes?.og?.url;
  if (ogUrl) return ogUrl.startsWith('http') ? ogUrl : `${base}${ogUrl}`;
  if (mediaObj.url) return mediaObj.url.startsWith('http') ? mediaObj.url : `${base}${mediaObj.url}`;
  return undefined;
}

/** Collect unique absolute image URLs (square, large, og, original) for JSON-LD structured data. */
export function resolveStructuredImageUrls(mediaObj: SeoImage | null | undefined): string[] {
  if (!isImageSeoMedia(mediaObj)) return [];
  const base = getBaseUrl();
  const candidates = [
    mediaObj.sizes?.square?.url,
    mediaObj.sizes?.large?.url,
    mediaObj.sizes?.og?.url,
    mediaObj.url,
  ];
  const urls = new Set<string>();

  for (const candidate of candidates) {
    if (!candidate) continue;
    urls.add(candidate.startsWith('http') ? candidate : `${base}${candidate.startsWith('/') ? '' : '/'}${candidate}`);
  }

  return [...urls];
}

/** Build Next.js Metadata (title, description, OpenGraph, Twitter, robots, canonical) for a page or article. */
export function buildPageMetadata({
  title,
  brand,
  description,
  path,
  image,
  fallbackImage,
  type = 'website',
  keywords,
  authors,
  publishedTime,
  modifiedTime,
  section,
  rss = false,
}: {
  title: string;
  /** Company name shown after the page title in generated social metadata. */
  brand?: null | string;
  description: string;
  path: string;
  image?: SeoImage | null;
  fallbackImage?: SeoImage | null;
  type?: 'website' | 'article';
  keywords?: string[];
  authors?: string[];
  publishedTime?: string;
  modifiedTime?: string;
  section?: string;
  rss?: boolean;
}): Metadata {
  const url = buildCanonicalUrl(path);
  // A video chosen as artwork has no still frame to share, so the site's
  // fallback image is a better preview than the branded default.
  const selectedImage = isImageSeoMedia(image) ? image : (fallbackImage ?? image ?? null);
  const ogImage = resolveOgImageUrl(selectedImage) ?? buildCanonicalUrl(DEFAULT_OG_IMAGE_PATH);
  const isArticle = type === 'article';
  const cleanKeywords = keywords?.map((keyword) => keyword.trim()).filter(Boolean);
  const siteName = brand?.trim() || '';
  const socialTitle = buildSeoTitle(title, siteName);

  return {
    // Page titles are already written to the final 50–60 character length,
    // including the brand. The absolute form keeps the root layout's
    // "%s | Brand" template from appending the company a second time.
    title: { absolute: socialTitle },
    description,
    ...(cleanKeywords?.length ? { keywords: cleanKeywords } : {}),
    ...(authors?.length ? { authors: authors.map((name) => ({ name })) } : {}),
    alternates: {
      canonical: url,
      ...(rss ? { types: { 'application/rss+xml': buildCanonicalUrl('/feed.xml') } } : {}),
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    openGraph: {
      title: socialTitle,
      description,
      url,
      locale: 'en_CA',
      type,
      siteName: siteName || title,
      ...(ogImage
        ? {
            images: [{
              url: ogImage,
              width: selectedImage?.sizes?.og?.width ?? 1200,
              height: selectedImage?.sizes?.og?.height ?? 630,
              ...(selectedImage?.alt ? { alt: selectedImage.alt } : {}),
            }],
          }
        : {}),
      ...(isArticle
        ? {
            ...(publishedTime ? { publishedTime } : {}),
            ...(modifiedTime ? { modifiedTime } : {}),
            ...(authors?.length ? { authors } : {}),
            ...(section ? { section } : {}),
            ...(cleanKeywords?.length ? { tags: cleanKeywords } : {}),
          }
        : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  };
}
