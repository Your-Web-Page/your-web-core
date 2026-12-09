/** A type title from the project-types collection. */
export type ProjectType = string;
/** A category title from the post-categories collection. */
export type PostCategory = string;

/** PostCategoryEntry interface. */
export interface PostCategoryEntry {
  id: string;
  title: string;
  slug: string;
}

/** MediaImageSize type. */
export type MediaImageSize = 'thumbnail' | 'square' | 'small' | 'medium' | 'large' | 'xlarge' | 'og';

/** MediaImageVariant interface. */
export interface MediaImageVariant {
  url?: string | null;
  width?: number | null;
  height?: number | null;
}

/** MediaAsset interface. */
export interface MediaAsset {
  url: string;
  alt: string;
  /** Payload's detected type, e.g. `image/jpeg` or `video/mp4`. */
  mimeType?: string | null;
  /** Intrinsic pixel size of the uploaded file, when the CMS reports it. */
  width?: number | null;
  height?: number | null;
  /** Payload focal point as percentages, used for `object-position` on crops. */
  focalX?: number | null;
  focalY?: number | null;
  sizes?: Partial<Record<MediaImageSize, MediaImageVariant>>;
  /** Last CMS save time, used to cache-bust the file URL. */
  updatedAt?: string | null;
}

/** Service interface. */
export interface Service {
  id: string;
  slug: string;
  title: string;
  image: MediaAsset | null;
  short: string;
  intro: string;
  /** Same copy as `intro`, kept as Lexical for rich rendering. */
  introContent?: unknown;
  overview: string[];
  included: string[];
  forWho: string[];
  steps: { title: string; description: string }[];
  content?: unknown | null;
  meta?: { title?: string | null; description?: string | null; image?: MediaAsset | null };
  updatedAt?: string;
}

/** Project interface. */
export interface Project {
  id: string;
  slug: string;
  title: string;
  type: ProjectType;
  tags: string[];
  image: MediaAsset | null;
  /** An optional clip of the piece, played below the photo. */
  video?: MediaAsset | null;
  role: string;
  summary: string;
  summaryContent?: unknown;
  challenge: string;
  challengeContent?: unknown;
  approach: string;
  approachContent?: unknown;
  outcomes: string[];
  meta?: { title?: string | null; description?: string | null; image?: MediaAsset | null };
  updatedAt?: string;
}

/** PostSection interface. */
export interface PostSection {
  heading?: string;
  paragraphs?: string[];
  bullets?: string[];
}

/** PostAuthor interface. */
export interface PostAuthor {
  name: string;
}

/** PostEntry interface. */
export interface PostEntry {
  id: string;
  slug: string;
  title: string;
  author?: PostAuthor;
  image: MediaAsset | null;
  excerpt: string;
  category: PostCategory;
  tags: string[];
  sections?: PostSection[];
  publishDate: string;
  isoDate: string;
  readTime: number;
  content?: unknown;
  meta?: { title?: string | null; description?: string | null; image?: MediaAsset | null };
  updatedAt?: string;
}

/** FaqItem interface. */
export interface FaqItem {
  id: string;
  /** The FAQ document id, used when a page block selects specific questions. */
  docId: string;
  question: string;
  answer: string;
  /** Same answer as `answer`, kept as Lexical for rich rendering. */
  answerContent?: unknown;
  featuredOnHome?: boolean;
}

/** FaqGroup interface. */
export interface FaqGroup {
  title: string;
  /** Category slug, when the group comes from the FAQ categories collection. */
  slug?: string;
  items: FaqItem[];
}

/** TestimonialSource interface. */
export interface TestimonialSource {
  id: string;
  name: string;
  sortOrder: number;
}

/** Testimonial interface. */
export interface Testimonial {
  id: string;
  /** The testimonial document id, used when a page block selects specific quotes. */
  docId: string;
  quote: string;
  authorName: string;
  source: TestimonialSource | null;
  location: string;
  approved: boolean;
}
