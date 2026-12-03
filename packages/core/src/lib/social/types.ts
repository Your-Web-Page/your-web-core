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
  /** A group may opt in to a story or photo only when it has an image. */
  requiresImage: boolean;
  maxImages: number;
  image: { width: number; height: number; fit: 'cover' | 'inside' };
  /** Platform limit for the primary text field, when it has one. */
  maxLength?: number;
  /** The platform does not accept text overlays rendered onto the image. */
  supportsTextOverlay: boolean;
}

/** The eight channels, in the order the admin tabs should show them. */
export const SOCIAL_CHANNELS: SocialChannelDefinition[] = [
  {
    key: 'facebookPost',
    provider: 'meta',
    label: 'Facebook Post',
    kind: 'post',
    textFields: ['heading', 'body'],
    requiresImage: false,
    maxImages: 10,
    image: { width: 1200, height: 630, fit: 'cover' },
    maxLength: 63206,
    supportsTextOverlay: true,
  },
  {
    key: 'facebookStory',
    provider: 'meta',
    label: 'Facebook Story',
    kind: 'story',
    textFields: ['text'],
    requiresImage: true,
    maxImages: 1,
    image: { width: 1080, height: 1920, fit: 'cover' },
    supportsTextOverlay: false,
  },
  {
    key: 'instagramPost',
    provider: 'meta',
    label: 'Instagram Post',
    kind: 'post',
    textFields: ['caption', 'hashtags'],
    requiresImage: true,
    maxImages: 10,
    image: { width: 1080, height: 1080, fit: 'cover' },
    maxLength: 2200,
    supportsTextOverlay: true,
  },
  {
    key: 'instagramStory',
    provider: 'meta',
    label: 'Instagram Story',
    kind: 'story',
    textFields: ['text'],
    requiresImage: true,
    maxImages: 1,
    image: { width: 1080, height: 1920, fit: 'cover' },
    supportsTextOverlay: false,
  },
  {
    key: 'googleUpdate',
    provider: 'google',
    label: 'Google Update',
    kind: 'update',
    textFields: ['summary'],
    requiresImage: false,
    maxImages: 1,
    image: { width: 1200, height: 900, fit: 'cover' },
    maxLength: 1500,
    supportsTextOverlay: true,
  },
  {
    key: 'googlePhoto',
    provider: 'google',
    label: 'Google Photo',
    kind: 'photo',
    textFields: [],
    requiresImage: true,
    maxImages: 1,
    image: { width: 1200, height: 900, fit: 'cover' },
    supportsTextOverlay: true,
  },
  {
    key: 'linkedinFeed',
    provider: 'linkedin',
    label: 'LinkedIn Feed',
    kind: 'feed',
    textFields: ['commentary'],
    requiresImage: false,
    maxImages: 1,
    image: { width: 1200, height: 627, fit: 'cover' },
    maxLength: 3000,
    supportsTextOverlay: true,
  },
  {
    key: 'email',
    provider: 'email',
    label: 'Email',
    kind: 'email',
    textFields: ['subject', 'previewText', 'html', 'text'],
    requiresImage: false,
    maxImages: 1,
    image: { width: 1200, height: 900, fit: 'inside' },
    // The RFC line limit applies to the subject, not the HTML body. Subject
    // length is checked separately below with a non-blocking warning.
    supportsTextOverlay: true,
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
  /** Force mock mode regardless of credentials. Live mode requires an explicit false. */
  mock?: boolean;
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

/** One selectable image source, stored on a channel tab. */
export interface SocialImageSource {
  type: 'document' | 'documentSeo' | 'pageSeo' | 'settingsSeo' | 'media';
  field?: string;
  mode?: 'first' | 'position' | 'all';
  position?: number;
  media?: string | number | { id?: string | number };
  altOverride?: string;
}

/** The image source chain stored on a channel tab. */
export interface SocialImageSetting {
  primary?: SocialImageSource;
  fallbacks?: SocialImageSource[];
}

/** A resolved image ready for a provider. */
export interface SocialImage {
  url: string;
  providerUrl?: string;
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
  mode: 'oauth' | 'mock';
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
  mock: boolean;
  callbacks: Record<SocialProvider, string>;
  connections: PublicSocialConnection[];
  channels: Record<SocialChannelKey, boolean>;
  email: SocialEmailSettings;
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
