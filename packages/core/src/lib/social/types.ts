/**
 * Shared types for social publishing.
 *
 * Core keeps no section or field names here: the channel catalogue is fixed
 * by the providers, while group fields, templates and image sources are read
 * from each site's schema at runtime.
 */

/** A provider connection supported by social publishing. */
export type SocialProvider = 'meta' | 'google' | 'linkedin' | 'email';

/** One channel a group can opt into. */
export type SocialChannelKey =
  | 'facebookPost'
  | 'facebookStory'
  | 'instagramPost'
  | 'instagramStory'
  | 'googleUpdate'
  | 'googlePhoto'
  | 'linkedinFeed'
  | 'email';

/** How a channel turns a document into a post. */
export type SocialChannelKind = 'post' | 'story' | 'update' | 'photo' | 'feed' | 'email';

/** One fixed channel definition. Labels are UI copy, never schema keys. */
export interface SocialChannelDefinition {
  key: SocialChannelKey;
  provider: SocialProvider;
  label: string;
  kind: SocialChannelKind;
  /** The text the channel publishes, used for counts and empty checks. */
  textFields: string[];
  /** The platform publishes text at all (stories and photos do not). */
  requiresText: boolean;
  /** A group may opt in to a story or photo only when it has an image. */
  requiresImage: boolean;
  maxImages: number;
  image: { width: number; height: number; fit: 'cover' | 'inside' };
  /** Platform limit for the primary text field, when it has one. */
  maxLength?: number;
}

/** The eight channels, in the order the admin tabs should show them. */
export const SOCIAL_CHANNELS: SocialChannelDefinition[] = [
  {
    key: 'facebookPost',
    provider: 'meta',
    label: 'Facebook Post',
    kind: 'post',
    textFields: ['heading', 'body'],
    requiresText: true,
    requiresImage: false,
    maxImages: 1,
    image: { width: 1200, height: 630, fit: 'cover' },
    maxLength: 63206,
  },
  {
    key: 'facebookStory',
    provider: 'meta',
    label: 'Facebook Story',
    kind: 'story',
    // Meta's photo story API publishes the photo only; it accepts no caption.
    textFields: [],
    requiresText: false,
    requiresImage: true,
    maxImages: 1,
    image: { width: 1080, height: 1920, fit: 'cover' },
  },
  {
    key: 'instagramPost',
    provider: 'meta',
    label: 'Instagram Post',
    kind: 'post',
    textFields: ['caption', 'hashtags'],
    requiresText: true,
    requiresImage: true,
    maxImages: 1,
    image: { width: 1080, height: 1080, fit: 'cover' },
    maxLength: 2200,
  },
  {
    key: 'instagramStory',
    provider: 'meta',
    label: 'Instagram Story',
    kind: 'story',
    // Instagram's story container accepts an image_url only, no caption.
    textFields: [],
    requiresText: false,
    requiresImage: true,
    maxImages: 1,
    image: { width: 1080, height: 1920, fit: 'cover' },
  },
  {
    key: 'googleUpdate',
    provider: 'google',
    label: 'Google Business Update',
    kind: 'update',
    textFields: ['summary'],
    requiresText: true,
    requiresImage: false,
    maxImages: 1,
    image: { width: 1200, height: 900, fit: 'cover' },
    maxLength: 1500,
  },
  {
    key: 'googlePhoto',
    provider: 'google',
    label: 'Google Business Photo',
    kind: 'photo',
    // A profile photo carries no text; the category says where it appears.
    textFields: [],
    requiresText: false,
    requiresImage: true,
    maxImages: 1,
    image: { width: 1200, height: 900, fit: 'cover' },
  },
  {
    key: 'linkedinFeed',
    provider: 'linkedin',
    label: 'LinkedIn Feed',
    kind: 'feed',
    textFields: ['commentary'],
    requiresText: true,
    requiresImage: false,
    maxImages: 1,
    image: { width: 1200, height: 627, fit: 'cover' },
    maxLength: 3000,
  },
  {
    key: 'email',
    provider: 'email',
    label: 'Email',
    kind: 'email',
    textFields: ['subject', 'previewText', 'html', 'text'],
    requiresText: false,
    requiresImage: false,
    maxImages: 1,
    image: { width: 1200, height: 900, fit: 'inside' },
  },
];

/** Fast lookup for a channel key. */
export const SOCIAL_CHANNEL_BY_KEY: Record<SocialChannelKey, SocialChannelDefinition> =
  Object.fromEntries(SOCIAL_CHANNELS.map((channel) => [channel.key, channel])) as Record<
    SocialChannelKey,
    SocialChannelDefinition
  >;

/** A group's opt-in map. Every channel is optional and off unless true. */
export type SocialGroupChannels = Partial<Record<SocialChannelKey, boolean>>;

/** The site-owned branded wrapper for the generated email body. */
export interface SocialEmailDocumentArgs {
  title: string;
  preheader: string;
  /** The generated `<tr>` rows that belong inside the site's email card. */
  body: string;
  groupLabel: string;
  url: string;
  imageUrl?: string;
}

/** Site-level defaults for social publishing. */
export interface SocialSiteConfig {
  email?: {
    brand?: string;
    fromName?: string;
    fromAddress?: string;
    replyTo?: string;
    /** Default recipients for the Email tab. */
    recipients?: string[];
    /** Legal sender identification for CASL footers. */
    postalAddress?: string;
    /** The site's branded email document wrapper. */
    document?: (args: SocialEmailDocumentArgs) => string;
    /** Optional full fallback template for every group. */
    defaultTemplate?: string;
  };
}

/**
 * A legacy image source, saved before the simple image choice.
 *
 * It stays readable so a template saved by an older release keeps its image;
 * new edits store a `SocialImageChoice` instead.
 */
export interface SocialImageSource {
  type: 'document' | 'documentSeo' | 'pageSeo' | 'settingsSeo' | 'media';
  field?: string;
  mode?: 'first' | 'position' | 'all';
  position?: number;
  media?: string | number | { id?: string | number };
  altOverride?: string;
}

/** The one image choice a channel makes. */
export type SocialImageChoice = 'auto' | 'media' | 'none';

/** The image setting stored on a channel tab. */
export interface SocialImageSetting {
  /**
   * `auto` uses the item's first image, then its SEO image, the section page
   * image and the site SEO image. `media` uses one library image. `none`
   * publishes without an image.
   */
  source?: SocialImageChoice;
  /** The library upload when `source` is `media`. */
  media?: string | number | { id?: string | number };
  /** Optional alt text for the chosen image. */
  alt?: string;
  /** @deprecated Legacy primary source, read for templates saved before 0.30. */
  primary?: SocialImageSource;
  /** @deprecated Legacy fallback list, read for templates saved before 0.30. */
  fallbacks?: SocialImageSource[];
}

/** A resolved image ready for a provider. */
export interface SocialImage {
  url: string;
  providerUrl?: string;
  /**
   * Set to `video` when the chosen library upload is a video. The providers then
   * fetch `videoUrl` and publish it as video instead of an image.
   */
  kind?: 'image' | 'video';
  /** A signed link to the original video file. Only set for a video. */
  videoUrl?: string;
  alt: string;
  width?: number;
  height?: number;
  mimeType?: string;
  source: string;
  sourcePath?: string;
}

/** The text a channel will publish, normalised for preview and storage. */
export interface SocialRenderedContent {
  heading?: string;
  body?: string;
  caption?: string;
  hashtags?: string;
  link?: string;
  text?: string;
  summary?: string;
  ctaType?: string;
  ctaUrl?: string;
  commentary?: string;
  category?: string;
  subject?: string;
  previewText?: string;
  html?: string;
  plainText?: string;
  /** True when `plainText` came from the template instead of the HTML body. */
  plainTextCustom?: boolean;
  /** The business name the compliance row used, so the text part can match it. */
  complianceBrand?: string;
  fromName?: string;
  fromAddress?: string;
  replyTo?: string;
  recipients?: string[];
  cc?: string[];
  bcc?: string[];
  consentBasis?: string;
  /** The resolved CASL mailing address stored with the rendered email. */
  postalAddress?: string;
  includeImages?: boolean;
}

/** Counts shown next to each preview. */
export type SocialCharacterCounts = Record<string, number>;

/** One render/preview result. */
export interface SocialRenderResult {
  channel: SocialChannelKey;
  rendered: SocialRenderedContent;
  images: SocialImage[];
  imageSource?: string;
  counts: SocialCharacterCounts;
  warnings: string[];
  errors: string[];
}

/** A social post log row's status. */
export type SocialPostStatus =
  | 'draft'
  | 'queued'
  | 'scheduled'
  | 'publishing'
  | 'published'
  | 'failed'
  | 'needs-check'
  | 'cancelled'
  | 'skipped';

/** A stored page account or organization. Tokens stay encrypted on the record. */
export interface SocialConnectionAccount {
  kind:
    | 'facebookPage'
    | 'instagram'
    | 'googleAccount'
    | 'googleLocation'
    | 'linkedinProfile'
    | 'linkedinOrganization';
  remoteId: string;
  name: string;
  username?: string;
  parentId?: string;
  avatarUrl?: string;
  accessToken?: string;
  refreshToken?: string;
  metadata?: Record<string, unknown>;
}

/** The account selection stored on a connection. */
export interface SocialConnectionSelection {
  pageId?: string;
  instagramId?: string;
  googleAccountId?: string;
  googleLocationId?: string;
  linkedinUrn?: string;
  linkedinKind?: 'profile' | 'organization';
}

/** A connection without any secret values, safe for the admin UI. */
export interface PublicSocialConnection {
  provider: SocialProvider;
  status: 'connected' | 'needs-reconnect' | 'disconnected';
  displayName?: string;
  tokenExpiresAt?: string;
  scopes?: string;
  lastError?: string;
  lastCheckedAt?: string;
  accounts: Omit<SocialConnectionAccount, 'accessToken' | 'refreshToken'>[];
  selected: SocialConnectionSelection;
}

/** Email defaults edited from the Settings social area. */
export interface SocialEmailSettings {
  fromName: string;
  fromAddress: string;
  replyTo: string;
  recipients: string[];
  postalAddress: string;
  brand: string;
}

/** State returned to the Settings social component. */
export interface SocialAdminState {
  /** Whether the server can encrypt provider tokens. */
  tokenKey?: boolean;
  /** Where each credential came from. Values are never returned. */
  secrets?: Array<{
    name: string;
    status: 'environment' | 'stored' | 'missing';
    /** True when a copy also exists in the CMS, even if the environment wins. */
    storedSet?: boolean;
  }>;
  /** False when a stored blob cannot be decrypted with the current PAYLOAD_SECRET. */
  secretsReadable?: boolean;
  secretsError?: string;
  secretsRevision?: string;
  callbacks: Record<SocialProvider, string>;
  connections: PublicSocialConnection[];
  channels: Record<SocialChannelKey, boolean>;
  email: SocialEmailSettings;
  /** Provider credential readiness. Connecting needs every name empty here. */
  providers?: Record<
    Exclude<SocialProvider, 'email'>,
    { configured: boolean; missing: string[] }
  >;
  /** Live email readiness for the site's adapter. */
  emailReady?: { configured: boolean; missing: string[] };
  groups: Array<{
    key: string;
    label: string;
    pluralLabel: string;
    globalSlug: string;
    channels: SocialChannelKey[];
  }>;
}

/** The normalised result of a provider publish. */
export interface SocialPublishResult {
  remoteId: string;
  remoteUrl?: string;
  response?: Record<string, unknown>;
}

/** The template body stored under one channel tab. */
export type SocialChannelTemplate = Record<string, unknown> & {
  image?: SocialImageSetting;
  autoPublish?: boolean;
};
