/**
 * Generated admin pages for per-group publishing defaults.
 *
 * Each publishing collection gets its own global under the same admin group,
 * so Posts, Projects and site-owned groups such as Press each have a dedicated
 * page for enabling placements and editing their default copy, image and email.
 */
import type { Field, GlobalConfig, Tab } from 'payload';
import { coreAdminComponents } from '../components/paths.js';
import {
  PUBLISHING_PLACEMENTS,
  isPublishingPlacementAvailable,
  publishingPlacementUnavailableReason,
  type PublishingPlacement,
} from '../../lib/publishing/placements.js';
import { defaultGroupPolicy } from '../../lib/publishing/defaults.js';
import { getCollectionPublishingPolicy } from '../../lib/publishing/registry.js';
import { getSiteCollectionDefinition } from '../site-collection-registry.js';
import type { GroupPublishingPolicy, PlacementOverride } from '../../lib/publishing/policy.js';
import { SUBSCRIBER_EMAIL_TOKEN_HELP } from '../../lib/posts/template.js';

/** One collection that receives a publishing-defaults page. */
export interface PublishingDefaultsGroup {
  label: string;
  /** Whether this group has the subscriber email placement. */
  email?: boolean;
  slug: string;
}

/** Field help shared by every placement text default. */
const TEXT_HELP =
  'Handlebars default copy. {{title}}, {{excerpt}}, {{url}}, {{imageUrl}} and {{macros-key}} are available. Leave blank to use the standard copy.';

/** The fields inside one placement's group. */
function placementFields(
  label: string,
  defaults?: PlacementOverride,
  adapterNote?: string,
  unusedTextNote?: string,
): Field[] {
  return [
    {
      name: 'enabled',
      type: 'checkbox',
      label: `Enable ${label}`,
      defaultValue: defaults?.enabled === true,
      ...(adapterNote
        ? {
            admin: {
              description: `${adapterNote} You can prepare the default copy and image now, but publishing stays disabled until that adapter is available.`,
              readOnly: true,
            },
          }
        : {}),
    },
    {
      name: 'text',
      type: 'textarea',
      label: unusedTextNote ? 'Default text (not used for stories)' : 'Default text',
      admin: {
        description: [TEXT_HELP, adapterNote, unusedTextNote]
          .filter(Boolean)
          .join(' '),
        ...(unusedTextNote ? { hidden: true } : {}),
      },
      ...(defaults?.text ? { defaultValue: defaults.text } : {}),
    },
    {
      name: 'image',
      type: 'upload',
      relationTo: 'media',
      label: 'Default image',
      admin: {
        description:
          'Used when the entry, its SEO image and the group image do not provide one.',
      },
    },
  ];
}

/** One placement section inside a platform tab. */
function placementGroup(
  name: string,
  label: string,
  defaults?: PlacementOverride,
  adapterNote?: string,
  unusedTextNote?: string,
): Field {
  return {
    name,
    type: 'group',
    label,
    fields: placementFields(label, defaults, adapterNote, unusedTextNote),
  };
}

/** The Email tab: sender, subject and complete HTML for this group. */
function emailTab(defaults: {
  enabled: boolean;
  fromEmail?: string | null;
  fromName?: string | null;
  subject?: string | null;
  template?: string | null;
}): Tab {
  return {
    label: 'Email',
    fields: [
      {
        name: 'email',
        type: 'group',
        label: 'Subscriber email',
        fields: [
          {
            name: 'enabled',
            type: 'checkbox',
            label: 'Enable email for this group',
            defaultValue: defaults.enabled,
            admin: {
              description:
                'The site-wide Email switch in Social Integration must also be on.',
            },
          },
          {
            name: 'subject',
            type: 'text',
            label: 'Subject',
            defaultValue: defaults.subject?.trim() || '{{title}}',
            admin: {
              condition: (_data, sibling) => sibling?.enabled === true,
              description:
                'Handlebars. {{title}}, {{excerpt}}, {{publishDate}} and {{macros-key}} are available.',
            },
          },
          {
            name: 'fromName',
            type: 'text',
            label: 'From name',
            defaultValue: defaults.fromName ?? '',
            admin: { condition: (_data, sibling) => sibling?.enabled === true },
          },
          {
            name: 'fromEmail',
            type: 'email',
            label: 'From email',
            defaultValue: defaults.fromEmail ?? '',
            admin: {
              condition: (_data, sibling) => sibling?.enabled === true,
              description: 'Blank uses the transport sender.',
            },
          },
          {
            type: 'collapsible',
            label: 'Email HTML',
            admin: {
              initCollapsed: true,
            },
            fields: [
              {
                name: 'template',
                type: 'code',
                label: 'HTML',
                defaultValue: defaults.template ?? '',
                admin: {
                  language: 'html',
                  description: `Subject and HTML both accept {{macros-key}}. HTML tokens: ${SUBSCRIBER_EMAIL_TOKEN_HELP}.`,
                },
              },
              {
                name: 'preview',
                type: 'ui',
                admin: {
                  components: {
                    Field: coreAdminComponents.emailTemplateRenderer,
                  },
                },
              },
            ],
          },
        ],
      },
    ],
  };
}

/** Build one group's publishing-defaults global. */
export function createPublishingDefaultsGlobal(
  group: PublishingDefaultsGroup,
): GlobalConfig {
  const policy: GroupPublishingPolicy = defaultGroupPolicy(
    group.slug,
    getCollectionPublishingPolicy(group.slug) ??
      getSiteCollectionDefinition(group.slug)?.publishing,
  );
  const placementDefaults = (placement: PublishingPlacement) =>
    policy.placements?.[placement];
  const adapterNote = (placement: PublishingPlacement) =>
    isPublishingPlacementAvailable(group.slug, placement)
      ? undefined
      : publishingPlacementUnavailableReason(group.slug, placement);
  const emailEnabled =
    policy.email?.enabled ??
    policy.placements?.['email-feed']?.enabled ??
    false;
  const emailDefaults = policy.email ?? {};
  const tabs: Tab[] = [
    {
      label: 'Facebook',
      fields: [
        placementGroup(
          'facebookFeed',
          PUBLISHING_PLACEMENTS['facebook-feed'].label,
          placementDefaults('facebook-feed'),
        ),
        placementGroup(
          'facebookStory',
          PUBLISHING_PLACEMENTS['facebook-story'].label,
          placementDefaults('facebook-story'),
          adapterNote('facebook-story'),
          'Stories publish the image only; this text is not sent.',
        ),
      ],
    },
    {
      label: 'Instagram',
      fields: [
        placementGroup(
          'instagramFeed',
          PUBLISHING_PLACEMENTS['instagram-feed'].label,
          placementDefaults('instagram-feed'),
        ),
        placementGroup(
          'instagramStory',
          PUBLISHING_PLACEMENTS['instagram-story'].label,
          placementDefaults('instagram-story'),
          adapterNote('instagram-story'),
          'Stories publish the image only; this text is not sent.',
        ),
      ],
    },
    {
      label: 'Google',
      fields: [
        placementGroup(
          'googleUpdates',
          PUBLISHING_PLACEMENTS['google-updates'].label,
          placementDefaults('google-updates'),
        ),
        placementGroup(
          'googlePhotos',
          PUBLISHING_PLACEMENTS['google-photos'].label,
          placementDefaults('google-photos'),
          adapterNote('google-photos'),
        ),
      ],
    },
    {
      label: 'LinkedIn',
      fields: [
        placementGroup(
          'linkedinFeed',
          PUBLISHING_PLACEMENTS['linkedin-feed'].label,
          placementDefaults('linkedin-feed'),
        ),
      ],
    },
    ...(group.email
      ? [
          emailTab({
            enabled: emailEnabled,
            fromEmail: emailDefaults.fromEmail,
            fromName: emailDefaults.fromName,
            subject: emailDefaults.subject,
            template: emailDefaults.template,
          }),
        ]
      : []),
  ];

  return {
    slug: `publishing-${group.slug}`,
    label: `${group.label} publishing`,
    admin: {
      group: group.label,
      description: `Defaults for every ${group.label.toLowerCase()} entry. Entries can override these values.${
        group.email ? '' : ' Subscriber email sends from Posts only.'
      }`,
    },
    access: {
      read: ({ req }) => Boolean(req.user),
    },
    fields: [
      {
        name: 'enabled',
        type: 'checkbox',
        label: `Enable publishing for ${group.label}`,
        defaultValue: policy.enabled ?? true,
        admin: {
          description:
            'Turn every placement off or on for this group. An entry can turn a placement off, but cannot turn one on while this master switch is off.',
        },
      },
      {
        name: 'defaultImage',
        type: 'upload',
        relationTo: 'media',
        label: 'Group image',
        admin: {
          description: 'Used after the entry and SEO images when a placement needs one.',
        },
      },
      { type: 'tabs', tabs },
    ],
  };
}

/** Build the generated publishing pages for the configured collections. */
export function createPublishingDefaultsGlobals(
  groups: readonly PublishingDefaultsGroup[],
): GlobalConfig[] {
  return groups.map(createPublishingDefaultsGlobal);
}
