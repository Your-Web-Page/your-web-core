/**
 * Per-group publishing defaults stored in the CMS.
 *
 * Social Integration owns credentials and the site-wide switch. Each publishing
 * group owns its defaults here (a `publishing-{collection}` global), and an
 * entry can still override the text, image or email for one send.
 */
import type { Payload } from 'payload';
import { getSiteCollectionDefinition } from '../../payload/site-collection-registry.js';
import type { SiteCollectionDefinition } from '../../payload/site-collections.js';
import type {
  EntryPublishingPolicy,
  GroupPublishingPolicy,
  PlacementOverride,
  PublishingEmailSettings,
} from './policy.js';
import {
  PUBLISHING_PLACEMENT_IDS,
  type PublishingChannel,
  type PublishingPlacement,
} from './placements.js';
import { getCollectionPublishingPolicy } from './registry.js';

/** One placement's editable group default. */
export interface PublishingPlacementSettings {
  enabled?: boolean | null;
  image?: unknown;
  text?: string | null;
}

/** The shape stored by one group's `publishing-{collection}` global. */
export interface GroupPublishingSettings {
  defaultImage?: unknown;
  email?: PublishingEmailSettings | null;
  enabled?: boolean | null;
  facebookFeed?: PublishingPlacementSettings | null;
  facebookStory?: PublishingPlacementSettings | null;
  googlePhotos?: PublishingPlacementSettings | null;
  googleUpdates?: PublishingPlacementSettings | null;
  instagramFeed?: PublishingPlacementSettings | null;
  instagramStory?: PublishingPlacementSettings | null;
  linkedinFeed?: PublishingPlacementSettings | null;
}

/** The global slug holding a collection's publishing defaults. */
export function publishingSettingsSlug(collection: string): string {
  return `publishing-${collection}`;
}

/** The field name used for each placement in the group global. */
const SETTINGS_FIELDS: Record<PublishingPlacement, keyof GroupPublishingSettings> = {
  'facebook-feed': 'facebookFeed',
  'facebook-story': 'facebookStory',
  'google-photos': 'googlePhotos',
  'google-updates': 'googleUpdates',
  'instagram-feed': 'instagramFeed',
  'instagram-story': 'instagramStory',
  'linkedin-feed': 'linkedinFeed',
  'email-feed': 'email',
};

/** Merge one stored placement over the code-level default. */
function mergePlacement(
  fallback: PlacementOverride | undefined,
  settings: PublishingPlacementSettings | null | undefined,
): PlacementOverride | undefined {
  if (!settings) return fallback;
  return {
    ...fallback,
    ...(settings.enabled !== undefined ? { enabled: settings.enabled } : {}),
    ...(settings.text !== undefined ? { text: settings.text } : {}),
    ...(settings.image !== undefined ? { image: settings.image } : {}),
  };
}

/**
 * Turn a stored group global into the same policy shape the resolver uses.
 *
 * A field that has never been saved falls back to the site's compiled policy,
 * so a newly installed site keeps publishing while an editor has not opened
 * the defaults page yet. Saving the page makes its values authoritative.
 */
export function groupPolicyFromSettings(
  settings: GroupPublishingSettings | null | undefined,
  fallback: GroupPublishingPolicy | undefined,
): GroupPublishingPolicy | undefined {
  if (!settings && !fallback) return undefined;
  const placements: GroupPublishingPolicy['placements'] = {
    ...(fallback?.placements ?? {}),
  };
  for (const placement of PUBLISHING_PLACEMENT_IDS) {
    const field = SETTINGS_FIELDS[placement];
    const stored = settings?.[field] as PublishingPlacementSettings | null | undefined;
    if (stored && typeof stored === 'object') {
      placements[placement] = mergePlacement(placements[placement], stored);
    }
  }

  const email = settings?.email;
  const mergedEmail = email
    ? {
        ...(fallback?.email ?? {}),
        ...(email.enabled !== undefined ? { enabled: email.enabled } : {}),
        ...(email.fromEmail !== undefined ? { fromEmail: email.fromEmail } : {}),
        ...(email.fromName !== undefined ? { fromName: email.fromName } : {}),
        ...(email.subject !== undefined ? { subject: email.subject } : {}),
        ...(email.template !== undefined ? { template: email.template } : {}),
      }
    : fallback?.email;

  // The email switch is also the email placement switch. An entry can still
  // override the placement on its own publishing tab.
  if (email?.enabled !== undefined) {
    placements['email-feed'] = {
      ...placements['email-feed'],
      enabled: email.enabled,
    };
  }

  return {
    enabled:
      settings?.enabled === undefined
        ? fallback?.enabled
        : Boolean(settings.enabled),
    ...(settings?.defaultImage !== undefined
      ? { defaultImage: settings.defaultImage }
      : fallback?.defaultImage !== undefined
        ? { defaultImage: fallback.defaultImage }
        : {}),
    placements,
    ...(mergedEmail ? { email: mergedEmail } : {}),
  };
}

/** Whether a group's default page has ever stored a meaningful value. */
function hasStoredSettings(
  settings: GroupPublishingSettings | null | undefined,
): boolean {
  if (!settings) return false;
  if (
    settings.enabled !== undefined ||
    settings.defaultImage !== undefined ||
    settings.email !== undefined
  ) {
    return true;
  }
  return PUBLISHING_PLACEMENT_IDS.some((placement) => {
    const stored = settings[SETTINGS_FIELDS[placement]];
    return stored !== undefined && stored !== null;
  });
}

/**
 * Read one group's CMS defaults, falling back to the compiled site policy.
 * `configured` distinguishes a saved defaults page from the legacy fallback.
 */
export async function loadGroupPublishingPolicyDetailed(
  payload: Payload,
  collection: string,
  configuredFallback?: GroupPublishingPolicy,
): Promise<{
  configured: boolean;
  policy: GroupPublishingPolicy | undefined;
}> {
  const definition: SiteCollectionDefinition | undefined =
    getSiteCollectionDefinition(collection);
  const fallback =
    configuredFallback ??
    getCollectionPublishingPolicy(collection) ??
    definition?.publishing ??
    // A site without an explicit map still needs the legacy Posts/Projects
    // behaviour; returning an empty policy here would turn every placement off.
    defaultGroupPolicy(collection, undefined);
  let settings: GroupPublishingSettings | null = null;
  try {
    settings = (await payload.findGlobal({
      // Generated globals are not in core's generated GlobalSlug union.
      slug: publishingSettingsSlug(collection) as never,
      depth: 2,
      overrideAccess: true,
    })) as GroupPublishingSettings | null;
  } catch {
    // Older sites may not have the generated global yet; compiled defaults win.
  }
  return {
    configured: hasStoredSettings(settings),
    policy: groupPolicyFromSettings(settings, fallback),
  };
}

/** Read one group's CMS defaults, falling back to the compiled site policy. */
export async function loadGroupPublishingPolicy(
  payload: Payload,
  collection: string,
  configuredFallback?: GroupPublishingPolicy,
): Promise<GroupPublishingPolicy | undefined> {
  const result = await loadGroupPublishingPolicyDetailed(
    payload,
    collection,
    configuredFallback,
  );
  return result.policy;
}

/**
 * The policy a group resolves against when no CMS page or site policy exists.
 *
 * Posts and Projects keep their pre-policy channel behaviour so upgrading a
 * site does not silently remove every publish button. Generated groups default
 * to nothing until their definition supplies a policy.
 */
export function defaultGroupPolicy(
  collection: string,
  policy: GroupPublishingPolicy | undefined,
): GroupPublishingPolicy {
  if (policy) return policy;
  if (collection === 'posts') {
    return {
      enabled: true,
      placements: {
        'facebook-feed': { enabled: true },
        'instagram-feed': { enabled: true },
        'google-updates': { enabled: true },
        'linkedin-feed': { enabled: true },
        'email-feed': { enabled: true },
      },
    };
  }
  if (collection === 'projects') {
    return {
      enabled: true,
      placements: {
        'facebook-feed': { enabled: true },
        'instagram-feed': { enabled: true },
        'google-photos': { enabled: true },
        'linkedin-feed': { enabled: true },
      },
    };
  }
  return { enabled: false, placements: {} };
}

/** Effective email values: entry overrides, group defaults, then legacy site email. */
export function effectiveEmailSettings({
  entry,
  group,
  legacy,
}: {
  entry?: EntryPublishingPolicy['email'] | null;
  group?: GroupPublishingPolicy['email'] | null;
  legacy?: PublishingEmailSettings | null;
}): PublishingEmailSettings & {
  enabled: boolean;
  fromEmail: string;
  fromName: string;
  subject: string;
  template: string;
} {
  const choose = (value: string | null | undefined, fallback: string | null | undefined) =>
    value?.trim() || fallback?.trim() || '';
  const siteWide = legacy?.enabled !== false;
  // The group switch is a hard gate: an entry or one-send override can turn
  // its own email off, but cannot turn sending back on for a disabled group.
  const groupAllows =
    group?.enabled === undefined || group.enabled === null
      ? true
      : Boolean(group.enabled);
  const enabled =
    siteWide &&
    groupAllows &&
    (entry?.enabled !== undefined && entry.enabled !== null
      ? Boolean(entry.enabled)
      : true);
  return {
    enabled,
    fromEmail: choose(entry?.fromEmail, group?.fromEmail) || legacy?.fromEmail || '',
    fromName: choose(entry?.fromName, group?.fromName) || legacy?.fromName || '',
    subject:
      choose(entry?.subject, group?.subject) || legacy?.subject || legacy?.title || '{{title}}',
    template: choose(entry?.template, group?.template) || legacy?.template || '',
  };
}

/** The channel a placement belongs to, exported for panel labels. */
export type { PublishingChannel };
export type { PublishingEmailSettings };
