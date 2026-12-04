/** Payload schema for social publishing's private state and public log. */
import type { CollectionConfig, GlobalConfig } from 'payload';
import {
  SOCIAL_CONNECTIONS_COLLECTION,
  SOCIAL_EMAIL_SUPPRESSIONS_COLLECTION,
  SOCIAL_OAUTH_STATES_COLLECTION,
  SOCIAL_POSTS_COLLECTION,
  SOCIAL_SETTINGS_GLOBAL,
} from '../../lib/social/constants.js';
import { SOCIAL_CHANNELS } from '../../lib/social/types.js';
import { coreAdminComponents } from '../components/paths.js';

/** Tokens and connections are never readable through REST, GraphQL or MCP. */
const serverOnly = {
  create: () => false,
  read: () => false,
  update: () => false,
  delete: () => false,
};

/** The provider connection store. */
export const SocialConnections: CollectionConfig = {
  slug: SOCIAL_CONNECTIONS_COLLECTION,
  labels: { singular: 'Social connection', plural: 'Social connections' },
  admin: { hidden: true, group: 'Social publishing' },
  access: serverOnly,
  lockDocuments: false,
  fields: [
    {
      name: 'provider',
      type: 'select',
      required: true,
      unique: true,
      options: [
        { label: 'Meta', value: 'meta' },
        { label: 'Google Business Profile', value: 'google' },
        { label: 'LinkedIn', value: 'linkedin' },
        { label: 'Email', value: 'email' },
      ],
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'connected',
      options: ['connected', 'needs-reconnect', 'disconnected'],
    },
    // `mock` survives only on rows saved before mock mode was removed. Those
    // rows are read as needs-reconnect and never publish; nothing writes it.
    { name: 'mode', type: 'select', defaultValue: 'oauth', options: ['oauth', 'mock'] },
    { name: 'displayName', type: 'text' },
    { name: 'externalUserId', type: 'text' },
    { name: 'accessToken', type: 'text', admin: { hidden: true } },
    { name: 'refreshToken', type: 'text', admin: { hidden: true } },
    { name: 'tokenExpiresAt', type: 'date' },
    { name: 'scopes', type: 'textarea' },
    { name: 'lastError', type: 'textarea' },
    { name: 'lastCheckedAt', type: 'date' },
    {
      name: 'accounts',
      type: 'array',
      fields: [
        {
          name: 'kind',
          type: 'select',
          required: true,
          options: [
            'facebookPage',
            'instagram',
            'googleAccount',
            'googleLocation',
            'linkedinProfile',
            'linkedinOrganization',
          ],
        },
        { name: 'remoteId', type: 'text', required: true },
        { name: 'name', type: 'text', required: true },
        { name: 'username', type: 'text' },
        { name: 'parentId', type: 'text' },
        { name: 'avatarUrl', type: 'text' },
        { name: 'accessToken', type: 'text', admin: { hidden: true } },
        { name: 'refreshToken', type: 'text', admin: { hidden: true } },
        { name: 'metadata', type: 'json' },
      ],
    },
    {
      name: 'selected',
      type: 'group',
      fields: [
        { name: 'pageId', type: 'text' },
        { name: 'instagramId', type: 'text' },
        { name: 'googleAccountId', type: 'text' },
        { name: 'googleLocationId', type: 'text' },
        { name: 'linkedinUrn', type: 'text' },
        { name: 'linkedinKind', type: 'select', options: ['profile', 'organization'] },
      ],
    },
  ],
};

/** The readable history and duplicate-protection log. */
export const SocialPosts: CollectionConfig = {
  slug: SOCIAL_POSTS_COLLECTION,
  labels: { singular: 'Social post', plural: 'Social posts' },
  admin: {
    group: 'Social publishing',
    useAsTitle: 'title',
    defaultColumns: ['title', 'channel', 'status', 'publishedAt', 'updatedAt'],
    description:
      'Every create, preview, publish, retry and failure. Posts are created from a group document or the social template globals.',
    components: {
      edit: {
        // Without this the log row has no way to publish, schedule or retry.
        beforeDocumentControls: [coreAdminComponents.socialPostActions],
      },
    },
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  lockDocuments: false,
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'idempotencyKey', type: 'text', required: true, unique: true, index: true },
    { name: 'groupKey', type: 'text', required: true, index: true },
    { name: 'groupLabel', type: 'text' },
    { name: 'documentCollection', type: 'text', required: true },
    { name: 'documentId', type: 'text', required: true, index: true },
    { name: 'documentTitle', type: 'text' },
    {
      name: 'channel',
      type: 'select',
      required: true,
      options: SOCIAL_CHANNELS.map((channel) => ({ label: channel.label, value: channel.key })),
    },
    { name: 'provider', type: 'text', required: true },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      options: [
        'draft',
        'queued',
        'scheduled',
        'publishing',
        'published',
        'failed',
        'needs-check',
        'cancelled',
        'skipped',
      ],
    },
    { name: 'rendered', type: 'json' },
    { name: 'images', type: 'json' },
    { name: 'imageSource', type: 'text' },
    { name: 'warnings', type: 'json' },
    { name: 'error', type: 'textarea' },
    { name: 'attempts', type: 'number', defaultValue: 0 },
    { name: 'scheduledAt', type: 'date' },
    { name: 'publishedAt', type: 'date' },
    { name: 'remoteId', type: 'text' },
    { name: 'remoteUrl', type: 'text' },
    { name: 'providerResponse', type: 'json' },
    { name: 'auto', type: 'checkbox', defaultValue: false },
    { name: 'jobId', type: 'text' },
    { name: 'lockedAt', type: 'date' },
    { name: 'createdBy', type: 'relationship', relationTo: 'users' },
  ],
};

/** Signed, single-use OAuth state. */
export const SocialOAuthStates: CollectionConfig = {
  slug: SOCIAL_OAUTH_STATES_COLLECTION,
  labels: { singular: 'OAuth state', plural: 'OAuth states' },
  admin: { hidden: true, group: 'Social publishing' },
  access: serverOnly,
  lockDocuments: false,
  fields: [
    { name: 'stateHash', type: 'text', required: true, unique: true, index: true },
    { name: 'provider', type: 'text', required: true },
    { name: 'user', type: 'relationship', relationTo: 'users', required: true },
    { name: 'codeVerifier', type: 'text' },
    { name: 'expiresAt', type: 'date', required: true, index: true },
    { name: 'usedAt', type: 'date' },
  ],
};

/** Addresses that asked not to receive marketing email. */
export const SocialEmailSuppressions: CollectionConfig = {
  slug: SOCIAL_EMAIL_SUPPRESSIONS_COLLECTION,
  labels: { singular: 'Email suppression', plural: 'Email suppressions' },
  admin: { hidden: true, group: 'Social publishing' },
  access: serverOnly,
  lockDocuments: false,
  fields: [
    { name: 'email', type: 'email', required: true, unique: true, index: true },
    { name: 'reason', type: 'text' },
    { name: 'source', type: 'text' },
  ],
};

/** Non-secret settings edited in the Settings social area. */
export const SocialSettings: GlobalConfig = {
  slug: SOCIAL_SETTINGS_GLOBAL,
  label: 'Social settings',
  admin: { hidden: true, group: 'Social publishing' },
  access: { read: () => false, update: () => false },
  fields: [
    {
      name: 'channels',
      type: 'group',
      label: 'Channel switches',
      fields: SOCIAL_CHANNELS.map((channel) => ({
        name: channel.key,
        type: 'checkbox',
        label: channel.label,
        defaultValue: false,
      })),
    },
    {
      name: 'email',
      type: 'group',
      label: 'Email identity',
      fields: [
        { name: 'brand', type: 'text' },
        { name: 'fromName', type: 'text' },
        { name: 'fromAddress', type: 'email' },
        { name: 'replyTo', type: 'email' },
        { name: 'recipients', type: 'text', hasMany: true },
        { name: 'postalAddress', type: 'textarea' },
      ],
    },
    {
      // Credentials the administrator entered in Social publishing, sealed with
      // the PAYLOAD_SECRET-derived vault key. The global is hidden and
      // read-locked, so this ciphertext never reaches a browser.
      name: 'secrets',
      type: 'text',
      admin: { hidden: true },
    },
  ],
};
