/**
 * Social template globals.
 *
 * Each opted-in group gets one global with a named tab per channel. A named
 * tab nests its data under the channel key, so every tab can reuse fields like
 * `image`, `text` and `previewItem` without collisions. Core stays unaware of
 * the group's actual field names: the token picker and image field options are
 * derived from the live collection schema.
 */
import type { Field, GlobalConfig } from 'payload';
import type { SiteGroup } from '../site-runtime.js';
import { socialGlobalSlug } from '../../lib/social/channels.js';
import {
  SOCIAL_CHANNELS,
  type SocialChannelDefinition,
  type SocialSiteConfig,
} from '../../lib/social/types.js';
import {
  expressionForPath,
  tokensFromFields,
  type SocialToken,
  type SocialTokenSchema,
} from '../../lib/social/tokens.js';
import { coreAdminComponents } from '../components/paths.js';

/** Read a schema label as a string inside a server config. */
function labelOf(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if (typeof record.en === 'string' && record.en.trim()) return record.en.trim();
  }
  return fallback;
}

/** The handlebars expression for one token path, for example `doc.title`. */
function expressionOf(path: string): string {
  return `{{${expressionForPath(path)}}}`;
}


/** The token for the document's public URL. */
function urlToken(): string {
  return '{{doc.url}}';
}

/** Arguments a token-aware text field takes. */
interface TokenFieldArgs {
  name: string;
  label: string;
  groupKey: string;
  channel: string;
  kind?: 'text' | 'textarea';
  required?: boolean;
  defaultValue?: string;
  description?: string;
  rows?: number;
}

/** Build a token-aware text/textarea field. */
function tokenField(args: TokenFieldArgs): Field {
  const type = args.kind ?? 'textarea';
  return {
    name: args.name,
    type,
    label: args.label,
    ...(args.required ? { required: true } : {}),
    ...(args.defaultValue !== undefined && args.defaultValue !== ''
      ? { defaultValue: args.defaultValue }
      : {}),
    admin: {
      ...(args.description ? { description: args.description } : {}),
      ...(type === 'textarea' ? { rows: args.rows ?? 4 } : {}),
      custom: {
        groupKey: args.groupKey,
        channel: args.channel,
        target: args.name,
      },
      components: {
        Field: coreAdminComponents.socialTokenField,
      },
    },
  } as Field;
}

/** One image source row. */
function imageSourceFields(imageFields: SocialTokenSchema['imageFields']): Field[] {
  return [
    {
      name: 'type',
      type: 'select',
      label: 'Source',
      required: true,
      defaultValue: imageFields.length ? 'document' : 'documentSeo',
      options: [
        ...(imageFields.length
          ? [{ label: 'Image field on this document', value: 'document' }]
          : []),
        { label: 'Document SEO image (meta.image)', value: 'documentSeo' },
        { label: 'Section landing page SEO image', value: 'pageSeo' },
        { label: 'Settings SEO image', value: 'settingsSeo' },
        { label: 'A specific Media image', value: 'media' },
      ],
    },
    {
      name: 'field',
      type: 'select',
      label: 'Image field',
      defaultValue: imageFields[0]?.path,
      options: imageFields.map((field) => ({
        label: field.multiple ? `${field.label} (repeating)` : field.label,
        value: field.path,
      })),
      admin: {
        condition: (_: unknown, siblingData: Record<string, unknown>) =>
          siblingData?.type === 'document',
        description: 'Discovered from this group’s collection, including array and block fields.',
      },
    },
    {
      name: 'mode',
      type: 'select',
      label: 'When the field repeats',
      defaultValue: 'first',
      options: [
        { label: 'First image', value: 'first' },
        { label: 'A specific position', value: 'position' },
        { label: 'All images (carousel)', value: 'all' },
      ],
      admin: {
        condition: (_: unknown, siblingData: Record<string, unknown>) =>
          siblingData?.type === 'document' &&
          typeof siblingData?.field === 'string' &&
          (siblingData.field as string).includes('[]'),
      },
    },
    {
      name: 'position',
      type: 'number',
      label: 'Position',
      min: 1,
      defaultValue: 1,
      admin: {
        condition: (_: unknown, siblingData: Record<string, unknown>) =>
          siblingData?.type === 'document' && siblingData?.mode === 'position',
      },
    },
    {
      name: 'media',
      type: 'upload',
      relationTo: 'media',
      label: 'Media image',
      admin: {
        condition: (_: unknown, siblingData: Record<string, unknown>) =>
          siblingData?.type === 'media',
      },
    },
    {
      name: 'altOverride',
      type: 'text',
      label: 'Alt text override',
      admin: {
        description: 'Optional. Otherwise the image’s own alt text is used.',
      },
    },
  ] as unknown as Field[];
}

/** The default source chain for a group. */
function defaultImageSetting(imageFields: SocialTokenSchema['imageFields']) {
  return {
    primary: imageFields[0]
      ? { type: 'document', field: imageFields[0].path, mode: 'first' }
      : { type: 'documentSeo' },
    fallbacks: [
      { type: 'documentSeo' },
      { type: 'pageSeo' },
      { type: 'settingsSeo' },
    ],
  };
}

/** The image source chain every channel tab carries. */
function imageSettingField(imageFields: SocialTokenSchema['imageFields']): Field {
  return {
    name: 'image',
    type: 'group',
    label: 'Image',
    admin: {
      description: 'The first source with a usable image wins. Drag fallback rows to reorder them.',
    },
    fields: [
      {
        name: 'primary',
        type: 'group',
        label: 'Primary source',
        fields: imageSourceFields(imageFields),
      },
      {
        name: 'fallbacks',
        type: 'array',
        label: 'Fallback sources',
        labels: { singular: 'Fallback source', plural: 'Fallback sources' },
        defaultValue: [
          { type: 'documentSeo' },
          { type: 'pageSeo' },
          { type: 'settingsSeo' },
        ],
        admin: { initCollapsed: true },
        fields: imageSourceFields(imageFields),
      },
    ],
    defaultValue: defaultImageSetting(imageFields),
  } as unknown as Field;
}

/** The first token matching one of the preferred paths, ignoring images and lists. */
function firstToken(schema: SocialTokenSchema, candidates: string[]): SocialToken | undefined {
  for (const candidate of candidates) {
    const token = schema.tokens.find(
      (entry) =>
        entry.path === candidate &&
        !['list', 'imageUrl', 'imageAlt', 'url'].includes(entry.kind),
    );
    if (token) return token;
  }
  return undefined;
}

/** The first text or rich-text token, whatever its field is called. */
function fallbackToken(schema: SocialTokenSchema): SocialToken | undefined {
  return schema.tokens.find((entry) => entry.kind === 'text' || entry.kind === 'richText');
}

/** The default heading/summary/body set for the text channels. */
function defaultTextTokens(schema: SocialTokenSchema) {
  const title =
    firstToken(schema, ['doc.title', 'doc.question', 'doc.name', 'doc.label', 'doc.heading']) ??
    fallbackToken(schema);
  // A summary is a short field, so it never takes the body slot: the body is a
  // rich-text or longer field and only falls back to the summary. The summary
  // also prefers a different field than the title, which keeps the three
  // defaults distinct when a collection has only `title` and `summary`.
  const summaryPick =
    firstToken(schema, [
      'doc.excerpt',
      'doc.short',
      'doc.summary',
      'doc.answer',
      'doc.intro',
      'doc.description',
    ]) ?? fallbackToken(schema);
  const titlePath = title?.path;
  const summary =
    summaryPick && summaryPick.path !== titlePath
      ? summaryPick
      : (schema.tokens.find(
          (entry) =>
            entry.path !== titlePath &&
            !['list', 'imageUrl', 'imageAlt', 'url'].includes(entry.kind),
        ) ?? summaryPick);
  const body =
    firstToken(schema, [
      'doc.content',
      'doc.answer',
      'doc.description',
      'doc.body',
      'doc.intro',
    ]) ?? summary;
  return {
    title: title ? expressionOf(title.path) : '',
    summary: summary ? expressionOf(summary.path) : '',
    body: body ? expressionOf(body.path) : '',
  };
}

interface TextTokens {
  title: string;
  summary: string;
  body: string;
}

/** The core default email body, written in token syntax. */
function defaultEmailHtml(group: SiteGroup, textTokens: TextTokens): string {
  const title = textTokens.title || group.label;
  const body = textTokens.body || textTokens.summary || urlToken();
  return `<tr><td style="padding:34px 24px 10px;font-family:Arial,Helvetica,sans-serif;color:#222;">
  <p style="margin:0 0 8px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#8a596a;">${group.label}</p>
  <h1 style="margin:0 0 16px;font-family:Georgia,serif;font-size:34px;line-height:1.1;font-weight:400;color:#3a0b1e;">${title}</h1>
  {{#if image.url}}<img src="{{image.url}}" alt="{{image.alt}}" style="display:block;width:100%;max-width:592px;height:auto;border:0;margin:0 0 22px;" />{{/if}}
  <p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#4b2a39;white-space:pre-wrap;">${body}</p>
  <p style="margin:22px 0 0;"><a href="${urlToken()}" style="display:inline-block;background:#4a0b23;color:#fff;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;padding:14px 22px;border-radius:2px;">Read more</a></p>
</td></tr>`;
}

/** The fields for one channel tab. */
function channelFields(args: {
  group: SiteGroup;
  channel: SocialChannelDefinition;
  tokens: SocialTokenSchema;
  textTokens: TextTokens;
  site?: SocialSiteConfig;
}): Field[] {
  const { group, channel, tokens, textTokens, site } = args;
  const key = channel.key;
  const sharedPreview = [
    {
      name: 'previewItem',
      type: 'relationship',
      relationTo: group.collectionSlug,
      label: 'Preview item',
      admin: {
        description: 'Choose a real document to resolve every token in this tab.',
      },
    },
  ] as unknown as Field[];
  const token = (
    name: string,
    label: string,
    opts: Partial<Omit<TokenFieldArgs, 'name' | 'label' | 'groupKey' | 'channel'>> = {},
  ): Field =>
    tokenField({
      name,
      label,
      groupKey: group.key,
      channel: key,
      ...opts,
    });
  const image = imageSettingField(tokens.imageFields);
  const preview = {
    name: 'preview',
    type: 'ui',
    admin: {
      components: {
        Field: {
          path: coreAdminComponents.socialPreview,
          clientProps: { groupKey: group.key, channel: key },
        },
      },
      custom: { groupKey: group.key, channel: key },
    },
  } as unknown as Field;
  const auto = {
    name: 'autoPublish',
    type: 'checkbox',
    label: 'Auto-publish when this document is published',
    defaultValue: false,
    admin: {
      description:
        'Off by default. Auto-posts are created only when a draft becomes published, never on a re-save.',
    },
  } as unknown as Field;

  switch (key) {
    case 'facebookPost':
      return [
        ...sharedPreview,
        token('heading', 'Heading', {
          kind: 'text',
          required: true,
          defaultValue: textTokens.title,
        }),
        token('body', 'Body', { required: true, defaultValue: textTokens.body, rows: 8 }),
        token('link', 'Link', { kind: 'text', defaultValue: urlToken() }),
        image,
        preview,
        auto,
      ];
    case 'facebookStory':
      return [
        ...sharedPreview,
        token('text', 'Text (not published)', {
          description:
            'Meta’s photo story API does not support text rendered onto the image. This is saved for reference and will not appear in the story.',
          rows: 3,
        }),
        image,
        preview,
        auto,
      ];
    case 'instagramPost':
      return [
        ...sharedPreview,
        token('caption', 'Caption', {
          required: true,
          defaultValue: [textTokens.title, textTokens.body].filter(Boolean).join('\n\n'),
          rows: 9,
        }),
        token('hashtags', 'Hashtags', {
          kind: 'text',
          description: 'Plain hashtags, for example #tailoring #halifax.',
        }),
        image,
        preview,
        auto,
      ];
    case 'instagramStory':
      return [
        ...sharedPreview,
        token('text', 'Text (not published)', {
          description:
            'Meta’s photo story API does not support text rendered onto the image. This is saved for reference and will not appear in the story.',
          rows: 3,
        }),
        image,
        preview,
        auto,
      ];
    case 'googleUpdate':
      return [
        ...sharedPreview,
        token('summary', 'Summary', { required: true, defaultValue: textTokens.body, rows: 7 }),
        {
          name: 'ctaType',
          type: 'select',
          label: 'Call to action',
          defaultValue: 'NONE',
          options: [
            { label: 'None', value: 'NONE' },
            { label: 'Book', value: 'BOOK' },
            { label: 'Order', value: 'ORDER' },
            { label: 'Shop', value: 'SHOP' },
            { label: 'Learn more', value: 'LEARN_MORE' },
            { label: 'Sign up', value: 'SIGN_UP' },
            { label: 'Call', value: 'CALL' },
          ],
        } as unknown as Field,
        token('ctaUrl', 'Call-to-action URL', {
          kind: 'text',
          description: 'Required unless the call to action is None.',
          defaultValue: urlToken(),
        }),
        image,
        preview,
        auto,
      ];
    case 'googlePhoto':
      return [
        ...sharedPreview,
        {
          name: 'category',
          type: 'select',
          label: 'Photo category',
          defaultValue: 'COVER',
          options: [
            'COVER',
            'PROFILE',
            'LOGO',
            'EXTERIOR',
            'INTERIOR',
            'PRODUCT',
            'TEAM',
            'FOOD_AND_DRINK',
            'OTHER',
          ].map((value) => ({ label: value.replaceAll('_', ' ').toLowerCase(), value })),
        } as unknown as Field,
        image,
        preview,
        auto,
      ];
    case 'linkedinFeed':
      return [
        ...sharedPreview,
        token('commentary', 'Commentary', {
          required: true,
          defaultValue: [textTokens.title, textTokens.body].filter(Boolean).join('\n\n'),
          rows: 9,
        }),
        token('link', 'Link', { kind: 'text', defaultValue: urlToken() }),
        image,
        preview,
        auto,
      ];
    case 'email': {
      const email = site?.email;
      return [
        ...sharedPreview,
        {
          name: 'messageType',
          type: 'select',
          label: 'Message type',
          defaultValue: 'html',
          options: [
            { label: 'Custom HTML', value: 'html' },
            { label: 'Rich text', value: 'rich_text' },
          ],
        } as unknown as Field,
        token('subject', 'Subject', {
          kind: 'text',
          required: true,
          defaultValue: textTokens.title,
        }),
        token('previewText', 'Preview text', { kind: 'text', defaultValue: textTokens.summary }),
        token('fromName', 'From name', { kind: 'text', defaultValue: email?.fromName ?? '' }),
        token('fromAddress', 'From address', {
          kind: 'text',
          defaultValue: email?.fromAddress ?? '',
        }),
        token('replyTo', 'Reply-to', { kind: 'text', defaultValue: email?.replyTo ?? '' }),
        {
          name: 'to',
          type: 'text',
          label: 'To',
          defaultValue: (email?.recipients ?? []).join(', '),
          admin: {
            description:
              'Comma-separated recipients. Document tokens are not resolved here, so a document cannot change who receives the email.',
          },
        } as unknown as Field,
        { name: 'cc', type: 'text', label: 'CC' } as unknown as Field,
        { name: 'bcc', type: 'text', label: 'BCC' } as unknown as Field,
        {
          name: 'consentBasis',
          type: 'select',
          label: 'Consent basis (CASL)',
          options: [
            { label: 'Explicit opt-in', value: 'Explicit opt-in' },
            { label: 'Existing customer', value: 'Existing customer' },
            { label: 'Inquiry or request', value: 'Inquiry or request' },
            { label: 'Event registration', value: 'Event registration' },
          ],
          admin: {
            description:
              'Required for Canadian anti-spam compliance. The footer identifies the sender and includes a working unsubscribe link.',
          },
        } as unknown as Field,
        {
          name: 'includeImages',
          type: 'checkbox',
          label: 'Attach the resolved image',
          defaultValue: false,
        } as unknown as Field,
        token('html', 'HTML body', {
          defaultValue: defaultEmailHtml(group, textTokens),
          description:
            'Use {{doc.field}} tokens, {{macros-key}} macros, conditionals such as {{#if doc.url}}, and loops such as {{#each doc.steps}}. Token values are escaped.',
          rows: 18,
        }),
        {
          name: 'richText',
          type: 'richText',
          label: 'Rich text body',
          admin: {
            condition: (_: unknown, siblingData: Record<string, unknown>) =>
              siblingData?.messageType === 'rich_text',
            description:
              'Rich text is rendered to HTML when the email is previewed. Use HTML mode when the message needs document tokens.',
          },
        } as unknown as Field,
        token('text', 'Plain-text fallback', {
          rows: 6,
          description: 'Leave empty to generate a plain-text version from the HTML.',
          defaultValue: `${firstToken(tokens, ['doc.title', 'doc.question', 'doc.name'])?.handlebars ?? urlToken()}\n\n${urlToken()}`,
        }),
        image,
        preview,
        auto,
      ];
    }
    default:
      return [...sharedPreview, preview, auto];
  }
}

/** One global for a group with at least one enabled channel. */
export function createSocialGlobal(group: SiteGroup, site?: SocialSiteConfig): GlobalConfig | null {
  if (!group.social.length) return null;
  const fields = (group.collection?.fields ?? []) as unknown[];
  const tokens = tokensFromFields(fields);
  const textTokens = defaultTextTokens(tokens);
  const tabs = SOCIAL_CHANNELS.filter((channel: SocialChannelDefinition) =>
    group.social.includes(channel.key),
  ).map((channel: SocialChannelDefinition) => ({
    name: channel.key,
    label: channel.label,
    fields: channelFields({ group, channel, tokens, textTokens, site }),
  }));
  return {
    slug: group.socialGlobalSlug ?? socialGlobalSlug(group.key),
    label: `${group.pluralLabel} social`,
    admin: {
      group: labelOf(group.collection?.admin?.group, 'Content'),
      description: `Templates, previews and publishing settings for posts created from ${group.pluralLabel}.`,
    },
    access: {
      read: ({ req }) => Boolean(req.user),
      update: ({ req }) => Boolean(req.user),
    },
    versions: false,
    fields: [{ type: 'tabs', tabs }],
  };
}
