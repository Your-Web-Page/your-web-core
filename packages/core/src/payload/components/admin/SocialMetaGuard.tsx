'use client';

/** Module for social meta guard (payload/components/admin/SocialMetaGuard.tsx). */

import { useForm, useFormFields } from '@payloadcms/ui';
import { useEffect } from 'react';

/** ChannelState type. */
type ChannelState = {
  accountId: string;
  accountName: string;
  enabled: boolean;
  hasAccounts: boolean;
  token: string;
};

/** MetaGuardFields type. */
type MetaGuardFields = {
  appId: string;
  appSecret: string;
  facebook: ChannelState;
  instagram: ChannelState;
  metaEnabled: boolean;
};

/**
 * readChannel.
 * @param fields - The fields parameter.
 * @param platform - The platform parameter.
 */
function readChannel(fields: Record<string, { value?: unknown } | undefined>, platform: string): ChannelState {
  const token = fields[`meta.${platform}.accessToken`]?.value;
  const accountId = fields[`meta.${platform}.accountId`]?.value;
  const accountName = fields[`meta.${platform}.accountName`]?.value;
  const accounts = fields[`meta.${platform}.availableAccounts`]?.value;

  return {
    accountId: typeof accountId === 'string' ? accountId : '',
    accountName: typeof accountName === 'string' ? accountName : '',
    enabled: fields[`meta.${platform}.enabled`]?.value === true,
    hasAccounts: Array.isArray(accounts) && accounts.length > 0,
    token: typeof token === 'string' ? token : '',
  };
}

/**
 * Keeps hidden channel settings from surviving in form state. Without this,
 * removing an app credential hides the channel group while its enable flag and
 * token stay checked behind the scenes.
 */
export function SocialMetaGuard() {
  const { dispatchFields } = useForm();
  const values = useFormFields<MetaGuardFields>(([fields]) => {
    const appId = fields['meta.appId']?.value;
    const appSecret = fields['meta.appSecret']?.value;

    return {
      appId: typeof appId === 'string' ? appId.trim() : '',
      appSecret: typeof appSecret === 'string' ? appSecret.trim() : '',
      facebook: readChannel(fields, 'facebook'),
      instagram: readChannel(fields, 'instagram'),
      metaEnabled: fields['meta.enabled']?.value === true,
    };
  });

  useEffect(() => {
    const canUseChannels = values.metaEnabled && Boolean(values.appId && values.appSecret);

    for (const platform of ['facebook', 'instagram'] as const) {
      const channel = values[platform];
      if (!canUseChannels && channel.enabled) {
        dispatchFields({
          type: 'UPDATE',
          path: `meta.${platform}.enabled`,
          value: false,
          initialValue: false,
        });
      }
      if (!canUseChannels || !channel.enabled) {
        if (channel.token) {
          dispatchFields({
            type: 'UPDATE',
            path: `meta.${platform}.accessToken`,
            value: '',
            initialValue: '',
          });
        }
        if (channel.accountId) {
          dispatchFields({
            type: 'UPDATE',
            path: `meta.${platform}.accountId`,
            value: '',
            initialValue: '',
          });
        }
        if (channel.accountName) {
          dispatchFields({
            type: 'UPDATE',
            path: `meta.${platform}.accountName`,
            value: '',
            initialValue: '',
          });
        }
        if (channel.hasAccounts) {
          dispatchFields({
            type: 'UPDATE',
            path: `meta.${platform}.availableAccounts`,
            value: null,
            initialValue: null,
          });
        }
      }
    }
  }, [dispatchFields, values]);

  return null;
}
