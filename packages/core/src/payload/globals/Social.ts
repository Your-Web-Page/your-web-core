/** Module for social (payload/globals/Social.ts). */
import type { GlobalConfig } from 'payload';
import { SUBSCRIBER_EMAIL_TOKEN_HELP } from '../../lib/posts/template.js';
import { coreAdminComponents } from '../components/paths.js';

/** EmailData type. */
type EmailData = {
  enabled?: boolean | null;
  fromEmail?: string | null;
  fromName?: string | null;
  template?: string | null;
  title?: string | null;
};

/** MetaAccountData type. */
type MetaAccountData = {
  accessToken?: string | null;
  id?: string | null;
  name?: string | null;
  pageId?: string | null;
};

/** MetaChannelData type. */
type MetaChannelData = {
  accessToken?: string | null;
  accountId?: string | null;
  accountName?: string | null;
  availableAccounts?: MetaAccountData[] | null;
  enabled?: boolean | null;
};

/** MetaData type. */
type MetaData = {
  appId?: string | null;
  appSecret?: string | null;
  enabled?: boolean | null;
  facebook?: MetaChannelData | null;
  instagram?: MetaChannelData | null;
};

/** clearChannel. */
function clearChannel(channel: MetaChannelData | null | undefined): MetaChannelData {
  return {
    ...(channel ?? {}),
    accountId: '',
    accountName: '',
    availableAccounts: [],
    enabled: false,
    accessToken: '',
  };
}

/** syncConnectedAccount. */
function syncConnectedAccount(channel: MetaChannelData): MetaChannelData {
  const accounts = Array.isArray(channel.availableAccounts)
    ? channel.availableAccounts.filter(
        (account): account is MetaAccountData & { id: string; name: string } =>
          Boolean(
            account &&
              typeof account.id === 'string' &&
              account.id &&
              typeof account.name === 'string' &&
              account.name,
          ),
      )
    : [];

  if (!accounts.length) return channel;

  const selected =
    accounts.find((account) => account.id === channel.accountId) ?? accounts[0];

  return {
    ...channel,
    accessToken: selected.accessToken || channel.accessToken || '',
    accountId: selected.id,
    accountName: selected.name,
  };
}

/** NormalizedMetaData type. */
type NormalizedMetaData = Omit<MetaData, 'facebook' | 'instagram'> & {
  facebook: MetaChannelData;
  instagram: MetaChannelData;
};

/**
 * normalizeMetaChannels.
 * @param meta - The meta parameter.
 * @param appId - The app id parameter.
 * @param appSecret - The app secret parameter.
 */
function normalizeMetaChannels(
  meta: MetaData,
  appId: string,
  appSecret: string,
): NormalizedMetaData {
  const canUseChannels = meta.enabled === true && Boolean(appId && appSecret);
  // Missing Meta credentials invalidate the connection. Clear the OAuth tokens
  // instead of leaving a channel pointing at an app that is gone. Assigning the
  // groups also handles hidden-group data being omitted from the save.
  const facebook = syncConnectedAccount(
    canUseChannels && meta.facebook?.enabled === true
      ? meta.facebook
      : clearChannel(meta.facebook),
  );
  const instagram = syncConnectedAccount(
    canUseChannels && meta.instagram?.enabled === true
      ? meta.instagram
      : clearChannel(meta.instagram),
  );

  return {
    ...meta,
    appId,
    appSecret,
    facebook,
    instagram,
  };
}

/** metaIsClean. */
function metaIsClean(meta: MetaData): boolean {
  const appId = typeof meta.appId === 'string' ? meta.appId.trim() : '';
  const appSecret = typeof meta.appSecret === 'string' ? meta.appSecret.trim() : '';
  const clean = normalizeMetaChannels(
    {
      ...meta,
      facebook: meta.facebook ? { ...meta.facebook } : meta.facebook,
      instagram: meta.instagram ? { ...meta.instagram } : meta.instagram,
    },
    appId,
    appSecret,
  );

  return (
    meta.appId === clean.appId &&
    meta.appSecret === clean.appSecret &&
    meta.facebook?.enabled === clean.facebook?.enabled &&
    meta.facebook?.accessToken === clean.facebook?.accessToken &&
    meta.facebook?.accountId === clean.facebook?.accountId &&
    meta.facebook?.accountName === clean.facebook?.accountName &&
    JSON.stringify(meta.facebook?.availableAccounts ?? []) ===
      JSON.stringify(clean.facebook?.availableAccounts ?? []) &&
    meta.instagram?.enabled === clean.instagram?.enabled &&
    meta.instagram?.accessToken === clean.instagram?.accessToken &&
    meta.instagram?.accountId === clean.instagram?.accountId &&
    meta.instagram?.accountName === clean.instagram?.accountName &&
    JSON.stringify(meta.instagram?.availableAccounts ?? []) ===
      JSON.stringify(clean.instagram?.availableAccounts ?? [])
  );
}

/** Social. */
export const Social: GlobalConfig = {
  slug: 'social-integration',
  label: 'Social Integration',
  admin: {
    group: 'Site',
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
  },
  hooks: {
    beforeValidate: [
      ({ data, originalDoc }) => {
        const email = data.email as EmailData | undefined;
        if (email?.enabled === true) {
          const required = [
            ['Title', email.title],
            ['From name', email.fromName],
            ['From email', email.fromEmail],
            ['Email template', email.template],
          ] as const;
          const missing = required
            .filter(([, value]) => !(typeof value === 'string' && value.trim()))
            .map(([label]) => label);

          if (missing.length) {
            throw new Error(
              `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} required when email is enabled.`,
            );
          }
        }

        const meta = data.meta as MetaData | undefined;
        if (!meta) return data;

        const previousMeta = originalDoc?.meta as MetaData | undefined;
        const previousAppId =
          typeof previousMeta?.appId === 'string' ? previousMeta.appId.trim() : '';
        const previousAppSecret =
          typeof previousMeta?.appSecret === 'string' ? previousMeta.appSecret.trim() : '';
        const appId =
          typeof meta.appId === 'string' ? meta.appId.trim() : previousAppId;
        const appSecret =
          typeof meta.appSecret === 'string' ? meta.appSecret.trim() : previousAppSecret;

        data.meta = normalizeMetaChannels(meta, appId, appSecret);
        return data;
      },
    ],
    afterChange: [
      async ({ context, doc, req }) => {
        if (context?.skipSocialCleanup) return doc;

        const meta = doc.meta as MetaData | undefined;
        if (!meta || metaIsClean(meta)) return doc;

        const appId = typeof meta.appId === 'string' ? meta.appId.trim() : '';
        const appSecret = typeof meta.appSecret === 'string' ? meta.appSecret.trim() : '';
        const cleaned = normalizeMetaChannels(
          {
            ...meta,
            facebook: meta.facebook ? { ...meta.facebook } : meta.facebook,
            instagram: meta.instagram ? { ...meta.instagram } : meta.instagram,
          },
          appId,
          appSecret,
        );

        return req.payload.updateGlobal({
          slug: 'social-integration',
          data: { meta: cleaned },
          context: { ...(req.context ?? {}), skipSocialCleanup: true },
          depth: 0,
          overrideAccess: true,
          req,
        });
      },
    ],
  },
  fields: [
    {
      name: 'oauthNotice',
      type: 'ui',
      admin: {
        components: {
          Field: coreAdminComponents.socialOAuthNotice,
        },
      },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Email',
          fields: [
            {
              name: 'email',
              type: 'group',
              label: 'Email',
              fields: [
                {
                  name: 'enabled',
                  type: 'checkbox',
                  label: 'Enable email',
                },
                {
                  name: 'title',
                  type: 'text',
                  label: 'Title',
                  admin: {
                    condition: (_data, siblingData) => siblingData?.enabled === true,
                    description: 'Use {{title}} to insert the Post title.',
                  },
                },
                {
                  name: 'fromName',
                  type: 'text',
                  label: 'From name',
                  admin: {
                    condition: (_data, siblingData) => siblingData?.enabled === true,
                  },
                },
                {
                  name: 'fromEmail',
                  type: 'email',
                  label: 'From email',
                  admin: {
                    condition: (_data, siblingData) => siblingData?.enabled === true,
                  },
                },
                {
                  type: 'collapsible',
                  label: 'Email template',
                  admin: {
                    condition: (_data, siblingData) => siblingData?.enabled === true,
                    initCollapsed: true,
                  },
                  fields: [
                    {
                      name: 'template',
                      type: 'code',
                      label: 'HTML',
                      admin: {
                        description: `Tokens: ${SUBSCRIBER_EMAIL_TOKEN_HELP}, plus {{macros-key}}.`,
                        language: 'html',
                      },
                    },
                    {
                      name: 'templatePreview',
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
        },
        {
          label: 'Meta',
          fields: [
            {
              name: 'meta',
              type: 'group',
              label: 'Meta app',
              fields: [
                {
                  name: 'enabled',
                  type: 'checkbox',
                  label: 'Enable Meta',
                },
                {
                  name: 'appId',
                  type: 'text',
                  label: 'App ID',
                  admin: {
                    condition: (_data, siblingData) => siblingData?.enabled === true,
                    description:
                      'Meta for Developers → your app → App settings → Basic.',
                  },
                },
                {
                  name: 'appSecret',
                  type: 'text',
                  label: 'App secret',
                  admin: {
                    condition: (_data, siblingData) => siblingData?.enabled === true,
                  },
                },
                {
                  name: 'channelsGuard',
                  type: 'ui',
                  admin: {
                    components: {
                      Field: coreAdminComponents.socialMetaGuard,
                    },
                  },
                },
                {
                  name: 'facebook',
                  type: 'group',
                  label: 'Facebook',
                  admin: {
                    condition: (data, siblingData) => {
                      const meta = siblingData?.meta ?? siblingData;
                      return Boolean(
                        meta?.enabled === true &&
                          meta?.appId?.trim() &&
                          meta?.appSecret?.trim(),
                      );
                    },
                  },
                  fields: [
                    {
                      name: 'enabled',
                      type: 'checkbox',
                      label: 'Enable Facebook',
                    },
                    {
                      name: 'connection',
                      type: 'ui',
                      admin: {
                        condition: (_data, siblingData) => siblingData?.enabled === true,
                        components: {
                          Field:
                            coreAdminComponents.facebookConnection,
                        },
                      },
                    },
                    {
                      name: 'accessToken',
                      type: 'text',
                      admin: { hidden: true },
                      access: {
                        read: ({ req }) => Boolean(req.user),
                        update: ({ req }) => Boolean(req.user),
                      },
                    },
                    {
                      name: 'accountId',
                      type: 'text',
                      admin: { hidden: true },
                      access: {
                        read: ({ req }) => Boolean(req.user),
                        update: ({ req }) => Boolean(req.user),
                      },
                    },
                    {
                      name: 'accountName',
                      type: 'text',
                      admin: { hidden: true },
                      access: {
                        read: ({ req }) => Boolean(req.user),
                        update: ({ req }) => Boolean(req.user),
                      },
                    },
                    {
                      name: 'availableAccounts',
                      type: 'json',
                      admin: { hidden: true },
                      access: {
                        read: ({ req }) => Boolean(req.user),
                        update: ({ req }) => Boolean(req.user),
                      },
                    },
                  ],
                },
                {
                  name: 'instagram',
                  type: 'group',
                  label: 'Instagram',
                  admin: {
                    condition: (data, siblingData) => {
                      const meta = siblingData?.meta ?? siblingData;
                      return Boolean(
                        meta?.enabled === true &&
                          meta?.appId?.trim() &&
                          meta?.appSecret?.trim(),
                      );
                    },
                  },
                  fields: [
                    {
                      name: 'enabled',
                      type: 'checkbox',
                      label: 'Enable Instagram',
                    },
                    {
                      name: 'connection',
                      type: 'ui',
                      admin: {
                        condition: (_data, siblingData) => siblingData?.enabled === true,
                        components: {
                          Field:
                            coreAdminComponents.instagramConnection,
                        },
                      },
                    },
                    {
                      name: 'accessToken',
                      type: 'text',
                      admin: { hidden: true },
                      access: {
                        read: ({ req }) => Boolean(req.user),
                        update: ({ req }) => Boolean(req.user),
                      },
                    },
                    {
                      name: 'accountId',
                      type: 'text',
                      admin: { hidden: true },
                      access: {
                        read: ({ req }) => Boolean(req.user),
                        update: ({ req }) => Boolean(req.user),
                      },
                    },
                    {
                      name: 'accountName',
                      type: 'text',
                      admin: { hidden: true },
                      access: {
                        read: ({ req }) => Boolean(req.user),
                        update: ({ req }) => Boolean(req.user),
                      },
                    },
                    {
                      name: 'availableAccounts',
                      type: 'json',
                      admin: { hidden: true },
                      access: {
                        read: ({ req }) => Boolean(req.user),
                        update: ({ req }) => Boolean(req.user),
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: 'LinkedIn',
          fields: [
            {
              name: 'linkedin',
              type: 'group',
              label: 'LinkedIn',
              fields: [
                {
                  name: 'enabled',
                  type: 'checkbox',
                  label: 'Enable LinkedIn',
                },
                {
                  name: 'clientId',
                  type: 'text',
                  label: 'Client ID',
                  admin: {
                    condition: (_data, siblingData) => siblingData?.enabled === true,
                    description:
                      'LinkedIn Developer Portal → your app → Auth → Client ID.',
                  },
                },
                {
                  name: 'clientSecret',
                  type: 'text',
                  label: 'Client Secret',
                  admin: {
                    condition: (_data, siblingData) => siblingData?.enabled === true,
                  },
                  access: {
                    read: ({ req }) => Boolean(req.user),
                    update: ({ req }) => Boolean(req.user),
                  },
                },
                {
                  name: 'connection',
                  type: 'ui',
                  // Same rule as Meta: nothing is shown until the channel is
                  // enabled with a Client ID and Secret saved.
                  admin: {
                    condition: (_data, siblingData) =>
                      siblingData?.enabled === true &&
                      Boolean(siblingData?.clientId?.trim() && siblingData?.clientSecret?.trim()),
                    components: {
                      Field: coreAdminComponents.linkedInConnection,
                    },
                  },
                },
                {
                  name: 'accessToken',
                  type: 'text',
                  admin: { hidden: true },
                  access: {
                    read: ({ req }) => Boolean(req.user),
                    update: ({ req }) => Boolean(req.user),
                  },
                },
                {
                  name: 'accountId',
                  type: 'text',
                  admin: { hidden: true },
                  access: {
                    read: ({ req }) => Boolean(req.user),
                    update: ({ req }) => Boolean(req.user),
                  },
                },
                {
                  name: 'accountName',
                  type: 'text',
                  admin: { hidden: true },
                  access: {
                    read: ({ req }) => Boolean(req.user),
                    update: ({ req }) => Boolean(req.user),
                  },
                },
                {
                  name: 'availableAccounts',
                  type: 'json',
                  admin: { hidden: true },
                  access: {
                    read: ({ req }) => Boolean(req.user),
                    update: ({ req }) => Boolean(req.user),
                  },
                },
              ],
            },
          ],
        },
        {
          label: 'Google Profile',
          fields: [
            {
              name: 'googleProfile',
              type: 'group',
              label: 'Google Business Profile',
              fields: [
                {
                  name: 'enabled',
                  type: 'checkbox',
                  label: 'Enable Google Profile',
                },
                {
                  name: 'clientId',
                  type: 'text',
                  label: 'Client ID',
                  admin: {
                    condition: (_data, siblingData) => siblingData?.enabled === true,
                    description:
                      'Google Cloud Console → APIs & Services → Credentials → your OAuth client.',
                  },
                },
                {
                  name: 'clientSecret',
                  type: 'text',
                  label: 'Client Secret',
                  admin: {
                    condition: (_data, siblingData) => siblingData?.enabled === true,
                  },
                  access: {
                    read: ({ req }) => Boolean(req.user),
                    update: ({ req }) => Boolean(req.user),
                  },
                },
                {
                  name: 'connection',
                  type: 'ui',
                  // Same rule as Meta: nothing is shown until the channel is
                  // enabled with a Client ID and Secret saved.
                  admin: {
                    condition: (_data, siblingData) =>
                      siblingData?.enabled === true &&
                      Boolean(siblingData?.clientId?.trim() && siblingData?.clientSecret?.trim()),
                    components: {
                      Field: coreAdminComponents.googleConnection,
                    },
                  },
                },
                {
                  name: 'accountId',
                  type: 'text',
                  admin: { hidden: true },
                  access: {
                    read: ({ req }) => Boolean(req.user),
                    update: ({ req }) => Boolean(req.user),
                  },
                },
                {
                  name: 'accountName',
                  type: 'text',
                  admin: { hidden: true },
                  access: {
                    read: ({ req }) => Boolean(req.user),
                    update: ({ req }) => Boolean(req.user),
                  },
                },
                {
                  name: 'availableAccounts',
                  type: 'json',
                  admin: { hidden: true },
                  access: {
                    read: ({ req }) => Boolean(req.user),
                    update: ({ req }) => Boolean(req.user),
                  },
                },
                {
                  name: 'accessToken',
                  type: 'text',
                  admin: { hidden: true },
                  access: {
                    read: ({ req }) => Boolean(req.user),
                    update: ({ req }) => Boolean(req.user),
                  },
                },
                {
                  name: 'refreshToken',
                  type: 'text',
                  admin: { hidden: true },
                  access: {
                    read: ({ req }) => Boolean(req.user),
                    update: ({ req }) => Boolean(req.user),
                  },
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};
