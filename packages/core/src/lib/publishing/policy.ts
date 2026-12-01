/**
 * Data-driven publishing policy for site-owned group collections.
 *
 * A group supplies defaults, an editor can override them on an entry, and the
 * site can pass a different text and image for one placement. Nothing in this
 * module publishes to a provider; it only resolves the effective plan so the
 * composer, preview and publisher all agree.
 */
import Handlebars from 'handlebars';
import type { Setting } from '../../payload-types.js';
import type { MacroMap } from '../macros/macros.js';
import { renderEmailMacrosText } from '../email/macros.js';
import { resolvePublishingImage } from './image.js';
import {
  PUBLISHING_PLACEMENTS,
  PUBLISHING_PLACEMENT_IDS,
  isPublishingPlacement,
  type PublishingChannel,
  type PublishingPlacement,
} from './placements.js';

/** A placement override stored on a group or an entry. */
export interface PlacementOverride {
  enabled?: boolean | null;
  /** Handlebars text. Supports {{title}}, {{excerpt}}, {{url}} and {{imageUrl}}. */
  text?: string | null;
  /** A custom media document for this placement. */
  image?: unknown;
}

/** Entry overrides as Payload stores them in an array field. */
export interface EntryPlacementOverride extends PlacementOverride {
  placement: PublishingPlacement;
}

/** Editable email copy and sender values at the group or entry level. */
export interface PublishingEmailSettings {
  enabled?: boolean | null;
  fromEmail?: string | null;
  fromName?: string | null;
  /** Handlebars subject, defaulting to `{{title}}`. */
  subject?: string | null;
  /** Handlebars HTML template. */
  template?: string | null;
  /** Legacy Social Integration subject name, read only as a fallback. */
  title?: string | null;
}

/** Group-level defaults and the group master switch. */
export interface GroupPublishingPolicy {
  /** Set false to disable every placement for the group. Defaults to true. */
  enabled?: boolean;
  /** Group image used after the entry and SEO images. */
  defaultImage?: unknown;
  /** Per-placement defaults. An omitted placement is off. */
  placements?: Partial<Record<PublishingPlacement, PlacementOverride>>;
  /** Default email subject, sender and HTML for this group. */
  email?: PublishingEmailSettings;
}

/** Entry-level policy stored by the generated `publishing` field. */
export interface EntryPublishingPolicy {
  /** Set false to suppress every placement for this entry. */
  enabled?: boolean | null;
  /** Per-send email copy; blank fields fall back to the group default. */
  email?: PublishingEmailSettings | null;
  placements?: EntryPlacementOverride[] | null;
}

/** The content every placement can use. */
export interface PublishingContent {
  excerpt?: string | null;
  image?: unknown;
  imageUrl?: string | null;
  metaImage?: unknown;
  /** The Settings image, used by the placement resolver when supplied. */
  settingsImage?: unknown;
  /** Site macros available to the copy as `{{macros-key}}`. */
  macros?: MacroMap;
  title: string;
  url?: string | null;
}

/** The effective plan for one placement. */
export interface ResolvedPlacement {
  placement: PublishingPlacement;
  channel: PublishingChannel;
  label: string;
  enabled: boolean;
  text: string;
  image: unknown;
  /** The composer must resolve an image before offering this placement. */
  imageRequired: boolean;
}

/** The complete effective publishing plan for one entry. */
export interface ResolvedPublishingPolicy {
  enabled: boolean;
  placements: ResolvedPlacement[];
}

/** Error thrown when a site supplies a policy the generator cannot honour. */
export class PublishingPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PublishingPolicyError';
  }
}

/** The default copy when neither the group nor the entry supplies text. */
export const DEFAULT_PLACEMENT_TEXT = '{{title}}\n\n{{excerpt}}\n\n{{url}}';

/** Turn a placement array into a lookup, rejecting duplicate placements. */
function indexEntryPlacements(
  placements: EntryPublishingPolicy['placements'],
): Partial<Record<PublishingPlacement, EntryPlacementOverride>> {
  const indexed: Partial<Record<PublishingPlacement, EntryPlacementOverride>> = {};
  for (const override of placements ?? []) {
    if (!override || !isPublishingPlacement(override.placement)) continue;
    if (indexed[override.placement]) {
      throw new PublishingPolicyError(
        `Duplicate ${PUBLISHING_PLACEMENTS[override.placement].label} override on this entry.`,
      );
    }
    indexed[override.placement] = override;
  }
  return indexed;
}

/** Whether the value is a usable non-empty string. */
function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Render one placement's copy with Handlebars, using no HTML escaping. */
export function renderPublishingText(
  placement: PublishingPlacement,
  template: string | null | undefined,
  content: PublishingContent,
): string {
  const source = renderEmailMacrosText(
    stringValue(template) || DEFAULT_PLACEMENT_TEXT,
    content.macros ?? {},
  );
  const definition = PUBLISHING_PLACEMENTS[placement];
  const context = {
    excerpt: stringValue(content.excerpt),
    imageUrl: stringValue(content.imageUrl),
    title: stringValue(content.title),
    url: stringValue(content.url),
  };

  let rendered: string;
  try {
    rendered = Handlebars.compile(source, { noEscape: true })(context);
  } catch (error) {
    throw new PublishingPolicyError(
      `The ${definition.label} text could not be rendered: ${
        error instanceof Error ? error.message : 'invalid template'
      }`,
    );
  }

  const text = rendered
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text.slice(0, definition.maxLength).trim();
}

/** Resolve group defaults and entry overrides into one plan. */
export function resolvePublishingPolicy({
  base,
  content,
  entry,
  group,
  settings,
}: {
  /** Site origin; pass it with Settings to resolve the final image URL. */
  base?: string;
  content: PublishingContent;
  entry?: EntryPublishingPolicy | null;
  group?: GroupPublishingPolicy | null;
  /** Payload Settings; pass it with the base to resolve the final image. */
  settings?: Setting;
}): ResolvedPublishingPolicy {
  const groupEnabled = group?.enabled !== false;
  const entryEnabled = entry?.enabled !== false;
  const entryPlacements = indexEntryPlacements(entry?.placements);

  const placements = PUBLISHING_PLACEMENT_IDS.map((placement) => {
    const definition = PUBLISHING_PLACEMENTS[placement];
    const groupOverride = group?.placements?.[placement];
    const entryOverride = entryPlacements[placement];
    const explicitImage =
      entryOverride?.image ??
      content.image ??
      content.metaImage ??
      group?.defaultImage ??
      content.settingsImage ??
      null;
    const hasRequiredImage =
      definition.image !== 'required' || Boolean(explicitImage);
    const enabled =
      groupEnabled &&
      entryEnabled &&
      hasRequiredImage &&
      (entryOverride?.enabled ?? groupOverride?.enabled ?? false) === true;
    // A disabled placement must not be able to break the whole plan with a
    // malformed template; its copy is rendered only once it can publish.
    const text = enabled
      ? renderPublishingText(
          placement,
          entryOverride?.text ?? groupOverride?.text,
          content,
        )
      : '';
    // When the caller supplies the Settings document, resolve the same chain
    // the publisher will use (including Settings and the OG default).
    const image =
      base && settings
        ? resolvePublishingImage({
            base,
            entryImage: content.image,
            groupImage: group?.defaultImage,
            metaImage: content.metaImage,
            placementImage: entryOverride?.image,
            settings,
          })
        : explicitImage;

    return {
      channel: definition.channel,
      enabled,
      image,
      imageRequired: definition.image === 'required',
      label: definition.label,
      placement,
      text,
    };
  });

  return {
    enabled: groupEnabled && entryEnabled,
    placements,
  };
}

/** Validate a group policy before Payload builds its schema. */
export function assertValidGroupPublishingPolicy(
  group: GroupPublishingPolicy | null | undefined,
  collectionSlug: string,
): void {
  if (!group?.placements) return;

  for (const [placement, override] of Object.entries(group.placements)) {
    if (!isPublishingPlacement(placement)) {
      throw new PublishingPolicyError(
        `[yourweb] Group collection "${collectionSlug}" uses unknown publishing placement "${placement}".`,
      );
    }
    if (override && typeof override !== 'object') {
      throw new PublishingPolicyError(
        `[yourweb] Group collection "${collectionSlug}" has an invalid ${placement} policy.`,
      );
    }
  }
}
