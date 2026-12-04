/**
 * Social publishing unit tests.
 *
 * These exercise the pure schema/token/rendering/security pieces and the
 * provider adapters against a stubbed fetch. No real network or database is used.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Payload } from 'payload';
import {
  channelTemplate,
  enabledSocialChannels,
  socialGlobalSlug,
} from '../src/lib/social/channels';
import {
  absoluteSocialUrl,
  applySamples,
  docTokenPaths,
  emptyDocTokens,
  resolveDocumentForTokens,
  tokensFromFields,
  unknownDocTokens,
  valuesAtPath,
} from '../src/lib/social/tokens';
import {
  createSignedState,
  decryptSecret,
  encryptSecret,
  hasSocialKey,
  signedMediaQuery,
  unsubscribeToken,
  verifyMediaSignature,
  verifySignedState,
  verifyUnsubscribeToken,
} from '../src/lib/social/crypto';
import {
  autoIdempotencyKey,
  manualIdempotencyKey,
  stableStringify,
  templateHash,
} from '../src/lib/social/idempotency';
import { renderSocialPost, renderSocialString } from '../src/lib/social/render';
import { resolveImages } from '../src/lib/social/images';
import { validateRenderedPost } from '../src/lib/social/validation';
import { publishSocial } from '../src/lib/social/providers';
import { SocialProviderError } from '../src/lib/social/providers/types';
import {
  authorizationUrl,
  exchangeCode,
  missingCredentials,
  providerUsesPkce,
} from '../src/lib/social/providers/oauth';
import { createOAuthState, consumeOAuthState } from '../src/lib/social/oauth-state';
import {
  loadSocialSecrets,
  resetSocialSecrets,
  saveSocialSecrets,
  socialSecret,
  socialSecretStatus,
  socialSecretsRevision,
  socialSecretsRequest,
} from '../src/lib/social/secrets';
import { healthConfiguration } from '../src/lib/http/routes/health';
import { createSocialGlobal } from '../src/payload/social/schema';
import { availableSocialChannels } from '../src/lib/social/availability';
import { SocialPosts } from '../src/payload/social/collections';
import { documentTitle } from '../src/lib/social/posts';
import { coreAdminComponents } from '../src/payload/components/paths';
import { publicConnections, saveConnection } from '../src/lib/social/connections';
import {
  legacyMockCleanupFailed,
  removeLegacyMockConnections,
  resetLegacyMockCleanupState,
} from '../src/lib/social/cleanup';
import {
  queueSocialPost,
  reconcileSocialPosts,
  runSocialPublish,
} from '../src/lib/social/jobs';
import { SocialChannelOffError } from '../src/lib/social/settings';
import { publishEmail } from '../src/lib/social/providers/email';
import { configureSiteRuntime } from '../src/payload/site-runtime';
import { defaultChannelSwitches, getSocialSettings } from '../src/lib/social/settings';
import { postJson } from '../src/lib/social/providers/http';
import { withComplianceFooter } from '../src/lib/social/email-template';
import type { SiteGroup } from '../src/payload/site-runtime';

process.env.SOCIAL_TOKEN_KEY = 'test-social-key-that-is-long-enough-for-aes';
process.env.PAYLOAD_SECRET = 'test-payload-secret';
process.env.NEXT_PUBLIC_SERVER_URL = 'https://example.com';
process.env.META_APP_ID = 'meta-app';
process.env.META_APP_SECRET = 'meta-secret';
process.env.GOOGLE_CLIENT_ID = 'google-client';
process.env.GOOGLE_CLIENT_SECRET = 'google-secret';
process.env.LINKEDIN_CLIENT_ID = 'linkedin-client';
process.env.LINKEDIN_CLIENT_SECRET = 'linkedin-secret';

const group: SiteGroup = {
  key: 'projects',
  collectionSlug: 'projects',
  pageSlug: 'projects-page',
  label: 'Projects',
  singularLabel: 'Project',
  pluralLabel: 'Projects',
  defaultSlug: 'projects',
  detail: true,
  feed: false,
  social: ['facebookPost', 'instagramPost', 'email'],
  socialGlobalSlug: 'projects-social',
};

const richText = {
  root: {
    type: 'root',
    format: '',
    indent: 0,
    version: 1,
    children: [
      {
        type: 'paragraph',
        version: 1,
        children: [{ type: 'text', text: 'A hand-finished hem.', version: 1 }],
      },
    ],
  },
};

const fields = [
  {
    type: 'tabs',
    tabs: [
      {
        name: 'content',
        fields: [
          { name: 'title', type: 'text', label: 'Title' },
          { name: 'content', type: 'richText', label: 'Content' },
          { name: 'image', type: 'upload', relationTo: 'media', label: 'Image' },
          {
            name: 'gallery',
            type: 'array',
            label: 'Gallery',
            fields: [{ name: 'image', type: 'upload', relationTo: 'media', label: 'Slide' }],
          },
        ],
      },
    ],
  },
  {
    name: 'meta',
    type: 'group',
    label: 'SEO',
    fields: [{ name: 'title', type: 'text', label: 'Meta title' }],
  },
  { name: 'internalNote', type: 'text', admin: { hidden: true } },
];

const document = {
  id: 'doc-1',
  slug: 'a-project',
  updatedAt: '2026-12-01T10:00:00.000Z',
  content: {
    title: 'Winter coat',
    content: richText,
    image: { id: 'media-1', url: '/media/coat.jpg', alt: 'A wool coat', width: 1200, height: 800, mimeType: 'image/jpeg' },
    gallery: [
      { image: { id: 'media-2', url: '/media/coat-2.jpg', alt: 'Coat back' } },
      { image: { id: 'media-3', url: '/media/coat-3.jpg', alt: 'Coat detail' } },
    ],
  },
  meta: { title: 'Winter coat project' },
  internalNote: 'never publish this',
};

function fakePayload(overrides: Record<string, unknown> = {}): Payload {
  const payload: any = {
    collections: {
      projects: { config: { fields } },
    },
    find: async ({ collection }: { collection: string }) =>
      collection === 'macros' ? { docs: [] } : { docs: [] },
    findGlobal: async () => null,
    findByID: async ({ id }: { id: string }) => ({
      id,
      url: '/media/library.jpg',
      alt: 'Library image',
      mimeType: 'image/jpeg',
      width: 1200,
      height: 800,
    }),
    logger: { error: () => undefined },
    ...overrides,
  };
  return payload as Payload;
}

/** A channel tab's template fields, which sit inside one collapsed section. */
function templateFields(tab: any): any[] {
  return (tab?.fields ?? []).flatMap((entry: any) =>
    entry?.type === 'collapsible' ? entry.fields : [entry],
  );
}

test('document titles are found inside tabbed fields', () => {
  assert.equal(documentTitle({ content: { title: 'Winter coat' } }), 'Winter coat');
  assert.equal(documentTitle({ meta: { title: 'SEO title' } }), 'Untitled');
  assert.equal(documentTitle({ title: 'Root title', content: { title: 'Tab title' } }), 'Root title');
  assert.equal(
    documentTitle({ taxonomy: { name: 'Category' }, content: { title: 'Real title' } }),
    'Real title',
  );
});

test('the social post log exposes its publish controls', () => {
  assert.deepEqual(SocialPosts.admin?.components?.edit?.beforeDocumentControls, [
    coreAdminComponents.socialPostActions,
  ]);
});

test('channels are opt-in and resolve in catalogue order', () => {
  assert.deepEqual(enabledSocialChannels(undefined), []);
  assert.deepEqual(enabledSocialChannels({ facebookPost: true, email: true }), [
    'facebookPost',
    'email',
  ]);
  assert.equal(socialGlobalSlug('From the Shop'), 'from-the-shop-social');
  assert.deepEqual(channelTemplate({ facebookPost: { body: 'Hi' } }, 'facebookPost'), {
    body: 'Hi',
  });
  assert.deepEqual(channelTemplate(null, 'email'), {});
});

test('a group social tab only shows a channel that is on and connected', () => {
  const social: SiteGroup['social'] = ['facebookPost', 'linkedinFeed', 'email'];
  const global: any = createSocialGlobal({ ...group, social });
  const tabs = global.fields[0].tabs;
  const condition = (name: string) =>
    tabs.find((tab: any) => tab.name === name).admin.condition as (
      data: Record<string, unknown>,
    ) => boolean;
  const available = { availableChannels: ['facebookPost', 'email'] };
  assert.equal(condition('facebookPost')(available), true);
  assert.equal(condition('email')(available), true);
  assert.equal(condition('linkedinFeed')(available), false);
  // A missing list means the lookup has not answered or failed: keep every tab.
  assert.equal(condition('linkedinFeed')({}), true);
});

test('availability needs the Settings switch and a live connection', () => {
  assert.deepEqual(
    availableSocialChannels({
      channels: ['facebookPost', 'instagramPost', 'googleUpdate', 'email'],
      connections: [
        { provider: 'meta', status: 'connected' },
        { provider: 'google', status: 'needs-reconnect' },
      ],
      switches: { facebookPost: true, instagramPost: false, googleUpdate: true, email: true },
    }),
    ['facebookPost', 'email'],
  );
  assert.deepEqual(
    availableSocialChannels({
      channels: ['linkedinFeed'],
      connections: [],
      switches: { linkedinFeed: true },
    }),
    [],
  );
});

test('generated channel defaults use the summary and one simple image choice', () => {
  const global: any = createSocialGlobal(
    {
      ...group,
      collection: {
        fields: [
          { name: 'title', type: 'text' },
          { name: 'image', type: 'upload', relationTo: 'media' },
          { name: 'summary', type: 'textarea' },
        ],
      },
    } as any,
  );
  const facebook = templateFields(global.fields[0].tabs[0]);
  const body = facebook.find((field: any) => field.name === 'body');
  const image = facebook.find((field: any) => field.name === 'image');
  assert.equal(body.defaultValue, '{{doc.summary}}');
  assert.equal(image.type, 'group');
  assert.deepEqual(
    image.fields.map((field: any) => field.name),
    ['source', 'media', 'alt'],
  );
  assert.equal(image.fields.find((field: any) => field.name === 'source').defaultValue, 'auto');
  assert.equal(image.fields.some((field: any) => field.name === 'fallbacks'), false);
});

test('testimonial defaults use the quote, not the author location', () => {
  const global: any = createSocialGlobal({
    ...group,
    collection: {
      fields: [
        { name: 'authorName', type: 'text' },
        { name: 'location', type: 'text' },
        { name: 'quote', type: 'textarea' },
      ],
    },
  } as any);
  const tabs = global.fields[0].tabs;
  const tab = (name: string) => templateFields(tabs.find((entry: any) => entry.name === name));
  const facebook = tab('facebookPost');
  const email = tab('email');
  assert.equal(
    facebook.find((field: any) => field.name === 'heading').defaultValue,
    '{{doc.authorName}}',
  );
  assert.equal(facebook.find((field: any) => field.name === 'body').defaultValue, '{{doc.quote}}');
  assert.match(
    email.find((field: any) => field.name === 'html').defaultValue,
    /\{\{doc\.quote\}\}/,
  );
  assert.equal(
    documentTitle({ authorName: 'Ada', location: 'Halifax', quote: 'Beautiful work' }),
    'Ada',
  );
});

test('generated Google photo categories use the provider enum', () => {
  const global: any = createSocialGlobal({
    ...group,
    social: ['googlePhoto'],
    collection: {
      fields: [{ name: 'image', type: 'upload', relationTo: 'media' }],
    },
  } as any);
  const fields = templateFields(global.fields[0].tabs[0]);
  const category = fields.find((field: any) => field.name === 'category');
  assert.equal(category.defaultValue, 'ADDITIONAL');
  assert.ok(category.options.some((option: any) => option.value === 'ADDITIONAL'));
  assert.ok(category.options.some((option: any) => option.value === 'TEAMS'));
  assert.equal(category.options.some((option: any) => ['OTHER', 'TEAM'].includes(option.value)), false);
  const invalid = validateRenderedPost({
    channel: 'googlePhoto',
    rendered: { category: 'OTHER' },
    images: [
      {
        url: 'https://example.com/photo.jpg',
        providerUrl: 'https://example.com/photo.jpg',
        alt: 'Shop front',
        source: 'Item image',
      },
    ],
  });
  assert.ok(invalid.errors.some((error) => error.includes('photo category')));
});

test('tokens come from the collection schema, including tabs, arrays and rich text', () => {
  const schema = tokensFromFields(fields);
  const paths = schema.tokens.map((token) => token.path);
  assert.ok(paths.includes('content.title'));
  assert.ok(paths.includes('content.content'));
  assert.ok(paths.includes('content.image'));
  assert.ok(paths.includes('content.gallery[].image'));
  assert.ok(paths.includes('meta.title'));
  assert.ok(paths.includes('url'));
  assert.equal(paths.includes('internalNote'), false);
  assert.deepEqual(
    schema.imageFields.map((field) => field.path),
    ['content.image', 'content.gallery[].image'],
  );
  assert.equal(schema.imageFields[1].multiple, true);

  const resolved = resolveDocumentForTokens({
    document,
    fields,
    url: 'https://example.com/projects/a-project',
    origin: 'https://example.com',
  });
  assert.equal((resolved.content as any).title, 'Winter coat');
  assert.equal((resolved.meta as any).title, 'Winter coat project');
  assert.equal((resolved.content as any).content, 'A hand-finished hem.');
  assert.equal((resolved.content as any).image.url, 'https://example.com/media/coat.jpg');
  assert.equal((resolved.content as any).image.alt, 'A wool coat');
  assert.equal(resolved.url, 'https://example.com/projects/a-project');
  assert.equal(resolved.internalNote, undefined);

  assert.deepEqual(valuesAtPath(resolved, 'content.gallery[].image.url'), [
    'https://example.com/media/coat-2.jpg',
    'https://example.com/media/coat-3.jpg',
  ]);
  assert.equal(absoluteSocialUrl({ url: '/media/x.jpg' }, 'https://example.com/'), 'https://example.com/media/x.jpg');
});

test('token samples, unknown tokens and empty tokens are reported', () => {
  const schema = tokensFromFields(fields);
  const sampled = applySamples(schema, document);
  assert.ok(sampled.tokens.find((token) => token.path === 'content.title')?.sample?.includes('Winter coat'));
  assert.deepEqual(unknownDocTokens('{{doc.content.title}} {{doc.missing}}', schema), ['missing']);
  assert.deepEqual(
    unknownDocTokens('{{#each doc.content.gallery}}{{this.image.url}}{{/each}}', schema),
    [],
  );
  const resolved = resolveDocumentForTokens({
    document: { content: { title: '', image: undefined } },
    fields,
    url: 'https://example.com/x',
    origin: 'https://example.com',
  });
  const empty = emptyDocTokens(resolved, schema);
  assert.ok(empty.includes('content.title'));
  assert.ok(empty.includes('content.image'));
  assert.deepEqual(docTokenPaths('{{doc.title}} {{#if doc.content.title}}x{{/if}}'), [
    'title',
    'content.title',
  ]);
  const usedEmpty = emptyDocTokens(resolved, schema, docTokenPaths('{{doc.content.title}}'));
  assert.deepEqual(usedEmpty, ['content.title']);
});

test('HTML token values are escaped and text token values are not compiled', () => {
  const macros = { 'site-name': { value: 'Your Seamstress', key: 'site-name' } } as any;
  const html = renderSocialString('<p>{{doc.title}}</p>', { doc: { title: '<script>x</script>' } }, 'html', macros);
  assert.equal(html.value, '<p>&lt;script&gt;x&lt;/script&gt;</p>');
  const text = renderSocialString('{{doc.title}}', { doc: { title: '{{macros-site-name}}' } }, 'text', macros);
  assert.equal(text.value, '{{macros-site-name}}');
  const macro = renderSocialString('<p>{{macros-site-name}}</p>', {}, 'html', macros);
  assert.equal(macro.value, '<p>Your Seamstress</p>');
});

test('idempotency keys are stable and template changes create a new manual key', () => {
  assert.equal(stableStringify({ b: 1, a: [2, 3] }), '{"a":[2,3],"b":1}');
  assert.equal(templateHash({ a: 1, b: 2 }), templateHash({ b: 2, a: 1 }));
  const base = {
    groupKey: 'projects',
    documentId: 'doc-1',
    channel: 'facebookPost',
    template: { body: 'Hi' },
  };
  assert.equal(manualIdempotencyKey(base), manualIdempotencyKey({ ...base }));
  assert.notEqual(manualIdempotencyKey(base), manualIdempotencyKey({ ...base, template: { body: 'Hello' } }));
  assert.equal(autoIdempotencyKey(base), autoIdempotencyKey(base));
  assert.notEqual(autoIdempotencyKey(base), manualIdempotencyKey(base));
});

test('secrets are encrypted and signed values reject tampering', () => {
  const encrypted = encryptSecret('provider-token');
  assert.notEqual(encrypted, 'provider-token');
  assert.equal(decryptSecret(encrypted), 'provider-token');
  // Mutate a middle character: the last base64url character can carry unused
  // bits, so changing it may decode to the same bytes and pass by accident.
  const middle = Math.floor(encrypted.length / 2);
  const tampered =
    encrypted.slice(0, middle) +
    (encrypted[middle] === 'A' ? 'B' : 'A') +
    encrypted.slice(middle + 1);
  assert.throws(() => decryptSecret(tampered));

  const state = createSignedState();
  assert.ok(verifySignedState(state));
  assert.equal(verifySignedState(`${state}x`), null);

  const query = signedMediaQuery({ id: 'media-1', width: 1080, height: 1080, fit: 'cover' });
  const params = new URLSearchParams(query);
  assert.equal(
    verifyMediaSignature({
      id: 'media-1',
      width: 1080,
      height: 1080,
      fit: 'cover',
      signature: params.get('sig') ?? '',
    }),
    true,
  );
  assert.equal(
    verifyMediaSignature({
      id: 'media-1',
      width: 1080,
      height: 1080,
      fit: 'cover',
      signature: 'bad',
    }),
    false,
  );

  const token = unsubscribeToken('Person@Example.com');
  assert.ok(verifyUnsubscribeToken('person@example.com', token));
  assert.equal(verifyUnsubscribeToken('other@example.com', token), false);
});

test('validation blocks missing images, over-limit text and invalid email', () => {
  const instagram = validateRenderedPost({
    channel: 'instagramPost',
    rendered: { caption: 'A post', hashtags: '#sewing' },
    images: [],
  });
  assert.ok(instagram.errors.some((error) => error.includes('requires an image')));

  const linkedin = validateRenderedPost({
    channel: 'linkedinFeed',
    rendered: { commentary: 'x'.repeat(3001) },
    images: [],
  });
  assert.ok(linkedin.errors.some((error) => error.includes('3000')));

  const google = validateRenderedPost({
    channel: 'googleUpdate',
    rendered: { summary: 'Update', ctaType: 'BUY', ctaUrl: 'https://example.com' },
    images: [],
  });
  assert.ok(google.errors.some((error) => error.includes('call-to-action')));

  const email = validateRenderedPost({
    channel: 'email',
    rendered: {
      subject: 'Hello',
      html: '<p>Hello</p>',
      fromAddress: 'not-an-email',
      recipients: ['nope'],
      consentBasis: '',
    },
    images: [],
  });
  assert.ok(email.errors.length >= 3);

  const good = validateRenderedPost({
    channel: 'email',
    rendered: {
      subject: 'Hello',
      html: '<p>Hello</p>',
      plainText: 'Hello',
      fromAddress: 'info@example.com',
      recipients: ['person@example.com'],
      consentBasis: 'Explicit opt-in',
      postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    },
    images: [],
  });
  assert.deepEqual(good.errors, []);
  assert.equal(good.counts.subject, 5);
  assert.equal(good.counts.html, undefined);
});

test('stories and profile photos need an image, not text', () => {
  const image = {
    url: 'https://example.com/image.jpg',
    providerUrl: 'https://example.com/image.jpg',
    alt: 'Image',
    source: 'test',
  };
  const story = validateRenderedPost({
    channel: 'instagramStory',
    rendered: {},
    images: [image],
  });
  assert.deepEqual(story.errors, []);

  const noImage = validateRenderedPost({
    channel: 'facebookStory',
    rendered: {},
    images: [],
  });
  assert.ok(noImage.errors.some((error) => error.includes('requires an image')));

  const photo = validateRenderedPost({
    channel: 'googlePhoto',
    rendered: { category: 'ADDITIONAL' },
    images: [image],
  });
  assert.deepEqual(photo.errors, []);
  assert.ok(photo.warnings.every((warning) => !warning.includes('will not be published')));

  const badCategory = validateRenderedPost({
    channel: 'googlePhoto',
    rendered: { category: 'NOPE' },
    images: [image],
  });
  assert.ok(badCategory.errors.some((error) => error.includes('photo category')));

  const badCc = validateRenderedPost({
    channel: 'email',
    rendered: {
      subject: 'Hello',
      html: '<p>Hello</p>',
      fromAddress: 'info@example.com',
      recipients: ['person@example.com'],
      cc: ['not-an-email'],
      consentBasis: 'Explicit opt-in',
      postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    },
    images: [],
  });
  assert.ok(badCc.errors.some((error) => error.includes('Invalid CC')));
});

test('Google local posts and photos go through the Business Profile API', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const calls: Array<{ url: string; body: string }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: typeof init?.body === 'string' ? init.body : '' });
    if (url.includes('/localPosts')) {
      return new Response(
        JSON.stringify({
          name: 'accounts/acct-1/locations/loc-1/localPosts/post-1',
          searchUrl: 'https://g.page/your-seamstress',
        }),
        { status: 200 },
      );
    }
    if (url.includes('/media')) {
      return new Response(
        JSON.stringify({ name: 'accounts/acct-1/locations/loc-1/media/media-1' }),
        { status: 200 },
      );
    }
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  const connection = {
    id: 'conn-google',
    accessToken: 'GOOGLE_TOKEN',
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    selected: { googleAccountId: 'acct-1', googleLocationId: 'loc-1' },
    accounts: [
      { kind: 'googleAccount' as const, remoteId: 'acct-1', name: 'Account' },
      { kind: 'googleLocation' as const, remoteId: 'loc-1', name: 'Location' },
    ],
  };
  const image = {
    url: 'https://example.com/image.jpg',
    providerUrl: 'https://example.com/image.jpg',
    alt: 'Image',
    source: 'test',
  };

  const update = await publishSocial({
    payload: fakePayload(),
    channel: 'googleUpdate',
    rendered: { summary: 'Summary', ctaType: 'NONE' },
    images: [],
    origin: 'https://example.com',
    connection,
  });
  assert.equal(update.remoteId, 'accounts/acct-1/locations/loc-1/localPosts/post-1');
  assert.equal(update.remoteUrl, 'https://g.page/your-seamstress');
  const post = calls.find((call) => call.url.includes('/localPosts'));
  assert.ok(post?.url.endsWith('/accounts/acct-1/locations/loc-1/localPosts'));
  assert.equal(JSON.parse(post?.body ?? '{}').summary, 'Summary');

  const photo = await publishSocial({
    payload: fakePayload(),
    channel: 'googlePhoto',
    rendered: { category: 'ADDITIONAL' },
    images: [image],
    origin: 'https://example.com',
    connection,
  });
  assert.equal(photo.remoteId, 'accounts/acct-1/locations/loc-1/media/media-1');
  const upload = calls.find((call) => call.url.includes('/media'));
  assert.equal(JSON.parse(upload?.body ?? '{}').mediaFormat, 'PHOTO');
});

test('email sends through the site adapter and honours the suppression list', async () => {
  const sent: string[] = [];
  const payload = fakePayload({
    find: async ({ collection }: { collection: string }) =>
      collection === 'macros' ? { docs: [] } : { docs: [] },
    sendEmail: async ({ to }: { to: string }) => {
      sent.push(to);
    },
  });
  const connection = {
    id: 'conn-email',
    accessToken: '',
    selected: {},
    accounts: [],
  };
  const result = await publishSocial({
    payload,
    channel: 'email',
    rendered: {
      subject: 'Hello',
      html: '<p>Hello</p>',
      plainText: 'Hello',
      fromName: 'Your Seamstress',
      fromAddress: 'info@example.com',
      recipients: ['person@example.com'],
      consentBasis: 'Explicit opt-in',
      postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    },
    images: [],
    origin: 'https://example.com',
    connection,
  });
  assert.match(result.remoteId, /^email-/);
  assert.equal(result.response?.recipients, 1);
  assert.deepEqual(sent, ['person@example.com']);

  const suppressedPayload = fakePayload({
    find: async ({ collection }: { collection: string }) =>
      collection === 'macros'
        ? { docs: [] }
        : { docs: [{ email: 'person@example.com' }] },
  });
  await assert.rejects(
    publishSocial({
      payload: suppressedPayload,
      channel: 'email',
      rendered: {
        subject: 'Hello',
        html: '<p>Hello</p>',
        fromAddress: 'info@example.com',
        recipients: ['person@example.com'],
        consentBasis: 'Explicit opt-in',
        postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
      },
      images: [],
      origin: 'https://example.com',
      connection,
    }),
    /unsubscribed/,
  );
});

test('OAuth URLs carry state and PKCE only where supported', () => {
  assert.equal(providerUsesPkce('meta'), false);
  assert.equal(providerUsesPkce('google'), true);
  assert.equal(providerUsesPkce('linkedin'), false);
  assert.deepEqual(missingCredentials('meta'), []);
  const google = new URL(
    authorizationUrl({
      provider: 'google',
      origin: 'https://example.com',
      state: 'state-value',
      codeChallenge: 'challenge',
    }),
  );
  assert.equal(google.searchParams.get('redirect_uri'), 'https://example.com/api/core/social/callback/google');
  assert.equal(google.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(google.searchParams.get('state'), 'state-value');
  const meta = new URL(
    authorizationUrl({ provider: 'meta', origin: 'https://example.com', state: 'state-value' }),
  );
  assert.equal(meta.searchParams.get('code_challenge'), null);
  const linkedin = new URL(
    authorizationUrl({
      provider: 'linkedin',
      origin: 'https://example.com',
      state: 'state-value',
      codeChallenge: 'challenge',
    }),
  );
  assert.equal(linkedin.searchParams.get('code_challenge'), null);
});

test('OAuth state is single-use and bound to the user', async () => {
  const rows: any[] = [];
  const payload = {
    create: async ({ data }: any) => {
      const row = { ...data, id: String(rows.length + 1) };
      rows.push(row);
      return row;
    },
    find: async ({ where }: any) => {
      const and = where?.and ?? [];
      const docs = rows.filter((row) =>
        and.every((clause: any) => {
          const [field, condition] = Object.entries(clause)[0] as [string, any];
          if (condition.equals !== undefined) return row[field] === condition.equals;
          if (condition.exists === false) return row[field] === undefined || row[field] === null;
          if (condition.greater_than !== undefined) return row[field] > condition.greater_than;
          return true;
        }),
      );
      return { docs };
    },
    update: async ({ id, data }: any) => {
      Object.assign(
        rows.find((row) => String(row.id) === String(id)),
        data,
      );
      return {};
    },
  } as unknown as Payload;

  const state = await createOAuthState(payload, {
    provider: 'meta',
    userId: 'user-1',
    codeVerifier: 'pkce-verifier',
  });
  const first = await consumeOAuthState(payload, {
    state,
    provider: 'meta',
    userId: 'user-1',
  });
  assert.equal(first?.codeVerifier, 'pkce-verifier');
  const second = await consumeOAuthState(payload, {
    state,
    provider: 'meta',
    userId: 'user-1',
  });
  assert.equal(second, null);
});

test('public connection state never includes provider tokens', async () => {
  const payload = fakePayload({
    find: async () => ({
      docs: [
        {
          id: '1',
          provider: 'meta',
          status: 'connected',
          accessToken: 'encrypted-root-token',
          accounts: [
            {
              kind: 'facebookPage',
              remoteId: 'page-1',
              name: 'Page',
              accessToken: 'encrypted-page-token',
              refreshToken: 'encrypted-refresh',
            },
          ],
          selected: { pageId: 'page-1' },
        },
      ],
    }),
  });
  const state = await publicConnections(payload);
  assert.equal(JSON.stringify(state).includes('encrypted-root-token'), false);
  assert.equal(JSON.stringify(state).includes('encrypted-page-token'), false);
  assert.equal(JSON.stringify(state).includes('encrypted-refresh'), false);
  assert.equal(state[0].status, 'connected');
  assert.equal('mode' in state[0], false);
  assert.equal(state[0].accounts[0].remoteId, 'page-1');
});

test('a saved connection keeps only encrypted tokens in the database', async () => {
  const created: Array<Record<string, unknown>> = [];
  const payload = {
    find: async () => ({ docs: [] }),
    create: async ({ data }: { data: Record<string, unknown> }) => {
      created.push(data);
      return { id: 'conn-1', ...data };
    },
    update: async () => ({}),
  } as unknown as Payload;

  await saveConnection(payload, {
    provider: 'meta',
    accessToken: 'PLAIN-ROOT-TOKEN',
    refreshToken: 'PLAIN-REFRESH',
    displayName: 'Your Seamstress',
    accounts: [
      { kind: 'facebookPage', remoteId: 'page-1', name: 'Page', accessToken: 'PLAIN-PAGE' },
    ],
    selected: { pageId: 'page-1' },
  });

  const row = created[0];
  const accounts = row.accounts as Array<Record<string, unknown>>;
  // Nothing that goes into the row may be a usable token in plain text.
  assert.equal(JSON.stringify(row).includes('PLAIN-'), false);
  assert.equal(decryptSecret(row.accessToken), 'PLAIN-ROOT-TOKEN');
  assert.equal(decryptSecret(row.refreshToken), 'PLAIN-REFRESH');
  assert.equal(decryptSecret(accounts[0].accessToken), 'PLAIN-PAGE');
});

test('startup removes connections left by the removed mock mode', async () => {
  const filters: Array<Record<string, unknown>> = [];
  const messages: string[] = [];
  const payload = {
    db: {
      connection: {
        collection: (name: string) => {
          assert.equal(name, 'social-connections');
          return {
            deleteMany: async (filter: Record<string, unknown>) => {
              filters.push(filter);
              return { deletedCount: 2 };
            },
          };
        },
      },
    },
    logger: { info: (message: string) => messages.push(message) },
  } as unknown as Payload;

  await removeLegacyMockConnections(payload);
  assert.deepEqual(filters, [{ mode: 'mock' }]);
  assert.match(messages.join('\n'), /removed 2 connections/);
});

test('a failed mock cleanup is logged, never fatal', async () => {
  const errors: string[] = [];
  const payload = {
    db: {
      connection: {
        collection: () => ({
          deleteMany: async () => {
            throw new Error('mongo is away');
          },
        }),
      },
    },
    logger: { error: (message: string) => errors.push(message) },
  } as unknown as Payload;

  await removeLegacyMockConnections(payload);
  assert.match(errors.join('\n'), /mongo is away/);
  assert.equal(legacyMockCleanupFailed(), true);

  // A later boot that can delete the rows must reopen social reads.
  await removeLegacyMockConnections({
    db: { connection: { collection: () => ({ deleteMany: async () => ({ deletedCount: 0 }) }) } },
    logger: { info: () => {} },
  } as unknown as Payload);
  assert.equal(legacyMockCleanupFailed(), false);
  resetLegacyMockCleanupState();
});

test('a full HTML email keeps the compliance row inside its table', () => {
  const html = withComplianceFooter({
    html: '<!doctype html><html><body><table><tr><td>Release</td></tr></table></body></html>',
    brand: 'Your Seamstress',
    postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    consentBasis: 'Explicit opt-in',
    origin: 'https://example.com',
    recipient: 'person@example.com',
  });

  assert.ok(html.indexOf('data-social-compliance-footer') < html.indexOf('</table>'));
  assert.ok(html.indexOf('data-social-compliance-footer') > html.indexOf('Release'));
  assert.equal((html.match(/data-social-compliance-footer/g) ?? []).length, 1);
});

test('a full HTML email with no table still carries the row inside a table', () => {
  const html = withComplianceFooter({
    html: '<!doctype html><html><body><div>Hello</div></body></html>',
    brand: 'Your Seamstress',
    postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    consentBasis: 'Explicit opt-in',
    origin: 'https://example.com',
    recipient: 'person@example.com',
  });

  // A row directly in <body> is dropped by many clients, so the footer gets a
  // presentation table of its own when the document has none.
  assert.match(
    html,
    /<table role="presentation"[^>]*><tbody><tr data-social-compliance-footer="true">/,
  );
  assert.ok(html.indexOf('data-social-compliance-footer') < html.indexOf('</body>'));
  assert.equal((html.match(/data-social-compliance-footer/g) ?? []).length, 1);
});

test('an auto-generated text part names the recipient it is sent to', async () => {
  const sent: Array<{ to: string; text?: string }> = [];
  const html = withComplianceFooter({
    html: '<p>Hello</p>',
    brand: 'Your Seamstress',
    postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    consentBasis: 'Explicit opt-in',
    origin: 'https://example.com',
    recipient: 'preview@example.com',
  });
  await publishEmail({
    payload: {
      find: async () => ({ docs: [] }),
      sendEmail: async (args: { to: string; text?: string }) => {
        sent.push({ to: args.to, text: args.text });
      },
    } as unknown as Payload,
    channel: 'email',
    rendered: {
      subject: 'Hello',
      html,
      fromName: 'Your Seamstress',
      fromAddress: 'info@example.com',
      recipients: ['one@example.com', 'two@example.com'],
      consentBasis: 'Explicit opt-in',
      postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    },
    images: [],
    origin: 'https://example.com',
    connection: { id: 'email', accessToken: '', selected: {}, accounts: [] },
  });

  assert.equal(sent.length, 2);
  // Each part is rebuilt from its own recipient's HTML, so the link in the
  // text body unsubscribes the person who received it, not the preview address.
  assert.match(String(sent[0].text), /e=one%40example\.com/);
  assert.match(String(sent[1].text), /e=two%40example\.com/);
  assert.doesNotMatch(String(sent[1].text), /preview%40example\.com/);
  assert.match(
    String(sent[1].text),
    /Unsubscribe \(https:\/\/example\.com\/api\/core\/social\/unsubscribe\?e=two%40example\.com/,
  );
});

test('a custom text part gets its own consent and unsubscribe paragraph', async () => {
  const sent: Array<{ to: string; text?: string }> = [];
  await publishEmail({
    payload: {
      find: async () => ({ docs: [] }),
      sendEmail: async (args: { to: string; text?: string }) => {
        sent.push({ to: args.to, text: args.text });
      },
    } as unknown as Payload,
    channel: 'email',
    rendered: {
      subject: 'Hello',
      html: '<p>Hello</p>',
      plainText: 'Hello there',
      plainTextCustom: true,
      fromName: 'Your Seamstress',
      fromAddress: 'info@example.com',
      recipients: ['one@example.com'],
      consentBasis: 'Explicit opt-in',
      postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    },
    images: [],
    origin: 'https://example.com',
    connection: { id: 'email', accessToken: '', selected: {}, accounts: [] },
  });

  assert.match(String(sent[0].text), /^Hello there/);
  assert.match(String(sent[0].text), /because of Explicit opt-in/);
  assert.match(String(sent[0].text), /44 Beach Grove Rd/);
  assert.match(String(sent[0].text), /e=one%40example\.com/);
});

test('a connection store the cleanup cannot inspect stays closed', async () => {
  resetLegacyMockCleanupState();
  const errors: string[] = [];
  await removeLegacyMockConnections({
    db: {},
    logger: { error: (message: string) => errors.push(message) },
  } as unknown as Payload);

  assert.equal(legacyMockCleanupFailed(), true);
  assert.match(errors.join('\n'), /stays closed/);
  resetLegacyMockCleanupState();
  assert.equal(legacyMockCleanupFailed(), false);
});

test('a Meta code exchange stores the page tokens encrypted', async () => {
  const originalFetch = globalThis.fetch;
  const tokenCalls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    tokenCalls.push(url);
    if (url.includes('fb_exchange_token')) {
      return Response.json({ access_token: 'LONG-USER', token_type: 'bearer', expires_in: 5_184_000 });
    }
    if (url.includes('/oauth/access_token')) {
      return Response.json({ access_token: 'SHORT-USER', token_type: 'bearer', expires_in: 3600 });
    }
    if (url.includes('/me/accounts')) {
      return Response.json({
        data: [
          {
            id: 'page-1',
            name: 'Page One',
            access_token: 'PAGE-TOKEN',
            instagram_business_account: { id: 'ig-1', username: 'yourseamstress' },
          },
        ],
      });
    }
    if (url.includes('/me?')) return Response.json({ id: 'user-1', name: 'Tester' });
    return new Response('unexpected request', { status: 404 });
  }) as typeof fetch;

  const created: Array<Record<string, unknown>> = [];
  const payload = {
    find: async () => ({ docs: [] }),
    create: async ({ data }: { data: Record<string, unknown> }) => {
      created.push(data);
      return { id: 'conn-1', ...data };
    },
    update: async () => ({}),
  } as unknown as Payload;

  try {
    const exchanged = await exchangeCode({
      provider: 'meta',
      code: 'authorization-code',
      redirectUri: 'https://example.com/api/core/social/callback/meta',
    });
    // The callback route calls exactly this, with what the provider returned.
    await saveConnection(payload, { provider: 'meta', ...exchanged });
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(tokenCalls.filter((url) => url.includes('oauth/access_token')).length, 2);
  const row = created[0];
  const accounts = row.accounts as Array<Record<string, unknown>>;
  assert.equal(JSON.stringify(row).includes('LONG-USER'), false);
  assert.equal(JSON.stringify(row).includes('PAGE-TOKEN'), false);
  assert.equal(decryptSecret(row.accessToken), 'LONG-USER');
  assert.equal(decryptSecret(accounts[0].accessToken), 'PAGE-TOKEN');
  assert.deepEqual(
    accounts.map((account) => account.kind),
    ['facebookPage', 'instagram'],
  );
});

test('image links are signed before a token key is configured', () => {
  const env = process.env as Record<string, string | undefined>;
  const tokenKey = process.env.SOCIAL_TOKEN_KEY;
  const nodeEnv = process.env.NODE_ENV;
  const payloadSecret = process.env.PAYLOAD_SECRET;
  env.NODE_ENV = 'production';
  env.PAYLOAD_SECRET = 'payload-secret-for-tests';
  delete env.SOCIAL_TOKEN_KEY;
  try {
    const query = signedMediaQuery({ id: 'media-1', width: 1080, height: 1080, fit: 'cover' });
    const params = new URLSearchParams(query);
    const signed = {
      id: 'media-1',
      width: 1080,
      height: 1080,
      fit: 'cover',
      signature: params.get('sig') ?? '',
    };
    // A production deployment without SOCIAL_TOKEN_KEY cannot encrypt tokens,
    // but drafts must still render their signed image URLs.
    assert.equal(verifyMediaSignature(signed), true);
    // Setting the encryption key later must not invalidate a link already
    // written into a post or a delivered email.
    env.SOCIAL_TOKEN_KEY = 'a-token-key-added-after-the-link-was-signed';
    assert.equal(verifyMediaSignature(signed), true);
  } finally {
    if (nodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = nodeEnv;
    if (payloadSecret === undefined) delete env.PAYLOAD_SECRET;
    else env.PAYLOAD_SECRET = payloadSecret;
    if (tokenKey === undefined) delete env.SOCIAL_TOKEN_KEY;
    else env.SOCIAL_TOKEN_KEY = tokenKey;
  }
});

/** A Payload stand-in that holds the one sealed blob the settings global stores. */
function secretsPayload(initial: { secrets?: string } = {}) {
  const global: { secrets?: string } = { ...initial };
  const payload = {
    findGlobal: async () => ({ ...global }),
    updateGlobal: async ({ data }: { data: Record<string, unknown> }) => {
      if (typeof data.secrets === 'string') global.secrets = data.secrets;
      return global;
    },
    find: async () => ({ docs: [] }),
    logger: { error: () => undefined },
  } as unknown as Payload;
  return { payload, global };
}

test('credentials stored in the CMS are sealed at rest and then used', async () => {
  const env = process.env as Record<string, string | undefined>;
  const saved = {
    SOCIAL_TOKEN_KEY: env.SOCIAL_TOKEN_KEY,
    META_APP_ID: env.META_APP_ID,
    META_APP_SECRET: env.META_APP_SECRET,
  };
  delete env.SOCIAL_TOKEN_KEY;
  delete env.META_APP_ID;
  delete env.META_APP_SECRET;
  resetSocialSecrets();
  try {
    const { payload, global } = secretsPayload();
    await saveSocialSecrets(payload, {
      SOCIAL_TOKEN_KEY: 'stored-social-token-key-for-tests',
      META_APP_ID: 'stored-meta-id',
      META_APP_SECRET: 'stored-meta-secret',
    });

    // The row holds ciphertext only.
    assert.equal(typeof global.secrets, 'string');
    assert.equal(String(global.secrets).includes('stored-meta-id'), false);
    assert.equal(socialSecret('META_APP_ID'), 'stored-meta-id');
    assert.equal(hasSocialKey(), true);
    // The providers resolve the stored credentials, not just the form.
    assert.deepEqual(missingCredentials('meta'), []);
    const statuses = Object.fromEntries(
      socialSecretStatus().map((entry) => [entry.name, entry.status]),
    );
    assert.equal(statuses.META_APP_ID, 'stored');
    assert.equal(statuses.GOOGLE_CLIENT_SECRET, 'environment');

    // A fresh process decrypts the same blob on boot.
    resetSocialSecrets();
    await loadSocialSecrets(secretsPayload({ secrets: global.secrets }).payload);
    assert.equal(socialSecret('META_APP_ID'), 'stored-meta-id');
    assert.equal(socialSecret('SOCIAL_TOKEN_KEY'), 'stored-social-token-key-for-tests');
  } finally {
    resetSocialSecrets();
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete env[name];
      else env[name] = value;
    }
  }
});

test('a credential managed by the environment is never shadowed by the CMS', async () => {
  resetSocialSecrets();
  const { payload } = secretsPayload();
  await saveSocialSecrets(payload, {
    META_APP_ID: 'cms-meta-id',
    META_APP_SECRET: 'cms-meta-secret',
  });
  assert.equal(socialSecret('META_APP_ID'), 'meta-app');
  assert.equal(
    socialSecretStatus().find((entry) => entry.name === 'META_APP_ID')?.status,
    'environment',
  );
});

test('a blank secret keeps its value and the token key is locked once connected', async () => {
  const env = process.env as Record<string, string | undefined>;
  const savedToken = env.SOCIAL_TOKEN_KEY;
  const savedLinkedinId = env.LINKEDIN_CLIENT_ID;
  delete env.SOCIAL_TOKEN_KEY;
  delete env.LINKEDIN_CLIENT_ID;
  resetSocialSecrets();
  try {
    const first = secretsPayload();
    await saveSocialSecrets(first.payload, {
      SOCIAL_TOKEN_KEY: 'first-token-key-that-is-long-enough',
      LINKEDIN_CLIENT_ID: 'linkedin-id',
    });
    await saveSocialSecrets(first.payload, { LINKEDIN_CLIENT_ID: '' });
    assert.equal(socialSecret('LINKEDIN_CLIENT_ID'), 'linkedin-id');

    const connected = secretsPayload();
    (connected.payload as unknown as { find: unknown }).find = async ({
      collection,
    }: {
      collection: string;
    }) => (collection === 'social-connections' ? { docs: [{ id: 'conn-1' }] } : { docs: [] });
    const failure = await saveSocialSecrets(connected.payload, {
      SOCIAL_TOKEN_KEY: 'second-token-key',
    }).catch((error: unknown) => error);
    assert.match(String(failure), /Disconnect the connected accounts/);
    // The refused save must not have replaced the key.
    assert.equal(socialSecret('SOCIAL_TOKEN_KEY'), 'first-token-key-that-is-long-enough');
  } finally {
    resetSocialSecrets();
    if (savedToken === undefined) delete env.SOCIAL_TOKEN_KEY;
    else env.SOCIAL_TOKEN_KEY = savedToken;
    if (savedLinkedinId === undefined) delete env.LINKEDIN_CLIENT_ID;
    else env.LINKEDIN_CLIENT_ID = savedLinkedinId;
  }
});

test('the token key is not changed when the connection check fails', async () => {
  const env = process.env as Record<string, string | undefined>;
  const savedToken = env.SOCIAL_TOKEN_KEY;
  delete env.SOCIAL_TOKEN_KEY;
  resetSocialSecrets();
  try {
    const { payload } = secretsPayload();
    (payload as unknown as { find: unknown }).find = async () => {
      throw new Error('mongo is away');
    };
    const failure = await saveSocialSecrets(payload, {
      SOCIAL_TOKEN_KEY: 'a-changed-token-key',
    }).catch((error: unknown) => error);
    assert.match(String(failure), /could not be checked/);
    assert.equal(socialSecret('SOCIAL_TOKEN_KEY'), '');
  } finally {
    resetSocialSecrets();
    if (savedToken === undefined) delete env.SOCIAL_TOKEN_KEY;
    else env.SOCIAL_TOKEN_KEY = savedToken;
  }
});

test('a token key too short to encrypt is refused', async () => {
  const env = process.env as Record<string, string | undefined>;
  const savedToken = env.SOCIAL_TOKEN_KEY;
  delete env.SOCIAL_TOKEN_KEY;
  resetSocialSecrets();
  try {
    const { payload } = secretsPayload();
    const failure = await saveSocialSecrets(payload, { SOCIAL_TOKEN_KEY: 'short' }).catch(
      (error: unknown) => error,
    );
    assert.match(String(failure), /at least 16 characters/);
    assert.equal(socialSecret('SOCIAL_TOKEN_KEY'), '');
  } finally {
    resetSocialSecrets();
    if (savedToken === undefined) delete env.SOCIAL_TOKEN_KEY;
    else env.SOCIAL_TOKEN_KEY = savedToken;
  }
});

test('a stored credential can be removed from the CMS', async () => {
  const env = process.env as Record<string, string | undefined>;
  const savedLinkedinId = env.LINKEDIN_CLIENT_ID;
  delete env.LINKEDIN_CLIENT_ID;
  resetSocialSecrets();
  try {
    const { payload } = secretsPayload();
    await saveSocialSecrets(payload, { LINKEDIN_CLIENT_ID: 'linkedin-stored' });
    assert.equal(socialSecret('LINKEDIN_CLIENT_ID'), 'linkedin-stored');
    await saveSocialSecrets(payload, {}, { remove: ['LINKEDIN_CLIENT_ID'] });
    assert.equal(socialSecret('LINKEDIN_CLIENT_ID'), '');
    assert.equal(
      socialSecretStatus().find((entry) => entry.name === 'LINKEDIN_CLIENT_ID')?.status,
      'missing',
    );
  } finally {
    resetSocialSecrets();
    if (savedLinkedinId === undefined) delete env.LINKEDIN_CLIENT_ID;
    else env.LINKEDIN_CLIENT_ID = savedLinkedinId;
  }
});

test('a secrets request can remove without saving, but cannot be empty', () => {
  assert.deepEqual(socialSecretsRequest({ remove: ['META_APP_ID'] }), {
    input: {},
    remove: ['META_APP_ID'],
    replaceUnreadable: false,
  });
  assert.deepEqual(socialSecretsRequest({ secrets: { META_APP_ID: 'id' } }), {
    input: { META_APP_ID: 'id' },
    remove: [],
    replaceUnreadable: false,
  });
  assert.equal(socialSecretsRequest({}), null);
  assert.equal(socialSecretsRequest({ remove: [] }), null);
  assert.equal(socialSecretsRequest(null), null);
  // A malformed `secrets` value is not a wildcard to write arbitrary fields.
  assert.deepEqual(socialSecretsRequest({ secrets: ['nope'], remove: ['META_APP_ID'] })?.input, {});
});

test('a stored credential shadowed by the environment can still be removed', async () => {
  const env = process.env as Record<string, string | undefined>;
  const savedId = env.META_APP_ID;
  delete env.META_APP_ID;
  resetSocialSecrets();
  try {
    const { payload } = secretsPayload();
    await saveSocialSecrets(payload, { META_APP_ID: 'shadowed-stored-id' });

    if (savedId === undefined) delete env.META_APP_ID;
    else env.META_APP_ID = savedId;

    const shadowed = socialSecretStatus().find((entry) => entry.name === 'META_APP_ID');
    assert.equal(shadowed?.status, 'environment');
    assert.equal(shadowed?.storedSet, true);

    // Same payload, so the sealed row is the one being edited.
    await saveSocialSecrets(payload, {}, { remove: ['META_APP_ID'] });
    const after = socialSecretStatus().find((entry) => entry.name === 'META_APP_ID');
    assert.equal(after?.storedSet, false);
    // The environment value was never touched.
    assert.equal(socialSecret('META_APP_ID'), 'meta-app');
  } finally {
    if (savedId === undefined) delete env.META_APP_ID;
    else env.META_APP_ID = savedId;
    resetSocialSecrets();
  }
});

test('a save with a stale revision is refused instead of dropping a credential', async () => {
  const env = process.env as Record<string, string | undefined>;
  const savedId = env.LINKEDIN_CLIENT_ID;
  delete env.LINKEDIN_CLIENT_ID;
  resetSocialSecrets();
  try {
    const { payload } = secretsPayload();
    await saveSocialSecrets(payload, { LINKEDIN_CLIENT_ID: 'first-value' });
    const stale = socialSecretsRevision();
    assert.ok(stale);
    // Another session saves before this one does.
    await saveSocialSecrets(payload, { LINKEDIN_CLIENT_ID: 'second-value' });

    const failure = await saveSocialSecrets(
      payload,
      { LINKEDIN_CLIENT_ID: 'third-value' },
      { expectedRevision: stale },
    ).catch((error: unknown) => error);
    assert.match(String(failure), /changed in another session/);
    assert.equal(socialSecret('LINKEDIN_CLIENT_ID'), 'second-value');

    // The reloaded revision saves normally.
    await saveSocialSecrets(
      payload,
      { LINKEDIN_CLIENT_ID: 'third-value' },
      { expectedRevision: socialSecretsRevision() },
    );
    assert.equal(socialSecret('LINKEDIN_CLIENT_ID'), 'third-value');
  } finally {
    resetSocialSecrets();
    if (savedId === undefined) delete env.LINKEDIN_CLIENT_ID;
    else env.LINKEDIN_CLIENT_ID = savedId;
  }
});

test('health reports social configured from a key stored in the CMS', async () => {
  const env = process.env as Record<string, string | undefined>;
  const savedToken = env.SOCIAL_TOKEN_KEY;
  delete env.SOCIAL_TOKEN_KEY;
  resetSocialSecrets();
  try {
    const { payload } = secretsPayload();
    await saveSocialSecrets(payload, { SOCIAL_TOKEN_KEY: 'stored-health-key-0123456789' });
    assert.equal(healthConfiguration({}).social.configured, true);
  } finally {
    resetSocialSecrets();
    if (savedToken === undefined) delete env.SOCIAL_TOKEN_KEY;
    else env.SOCIAL_TOKEN_KEY = savedToken;
  }
});

test('an unreadable blob is not overwritten without confirmation', async () => {
  const env = process.env as Record<string, string | undefined>;
  const savedSecret = env.LINKEDIN_CLIENT_SECRET;
  delete env.LINKEDIN_CLIENT_SECRET;
  resetSocialSecrets();
  const { payload } = secretsPayload({ secrets: 'sv1.bad.bad.bad' });
  try {
    const failure = await saveSocialSecrets(payload, { LINKEDIN_CLIENT_SECRET: 'new-secret' }).catch(
      (error: unknown) => error,
    );
    assert.match(String(failure), /could not be decrypted/);

    await saveSocialSecrets(
      payload,
      { LINKEDIN_CLIENT_SECRET: 'new-secret' },
      { replaceUnreadable: true },
    );
    assert.equal(socialSecret('LINKEDIN_CLIENT_SECRET'), 'new-secret');
  } finally {
    resetSocialSecrets();
    if (savedSecret === undefined) delete env.LINKEDIN_CLIENT_SECRET;
    else env.LINKEDIN_CLIENT_SECRET = savedSecret;
  }
});

test('provider HTTP failures are classified for the retry policy', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  globalThis.fetch = (async () =>
    new Response('upstream failed', { status: 500 })) as typeof fetch;
  await assert.rejects(
    postJson('https://provider.example/post', {}),
    (error: unknown) =>
      error instanceof SocialProviderError && error.retryable && error.unknownOutcome,
  );

  globalThis.fetch = (async () =>
    new Response('rate limited', { status: 429 })) as typeof fetch;
  await assert.rejects(
    postJson('https://provider.example/post', {}),
    (error: unknown) =>
      error instanceof SocialProviderError && error.retryable && !error.unknownOutcome,
  );

  globalThis.fetch = (async () =>
    new Response('expired', { status: 401 })) as typeof fetch;
  await assert.rejects(
    postJson('https://provider.example/post', {}),
    (error: unknown) => error instanceof SocialProviderError && error.needsReconnect,
  );
});

test('Instagram publishing uses the Page token, not the user token', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const calls: Array<{ url: string; body: string }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === 'string' ? init.body : '';
    calls.push({ url, body });
    if (url.includes('/media_publish')) {
      return new Response(JSON.stringify({ id: 'published-1' }), { status: 200 });
    }
    if (url.includes('fields=status_code')) {
      return new Response(JSON.stringify({ status_code: 'FINISHED' }), { status: 200 });
    }
    return new Response(JSON.stringify({ id: 'container-1' }), { status: 200 });
  }) as typeof fetch;

  const result = await publishSocial({
    payload: fakePayload(),
    channel: 'instagramPost',
    rendered: { caption: 'Helena' },
    images: [
      {
        url: 'https://example.com/coat.jpg',
        providerUrl: 'https://example.com/coat.jpg',
        alt: 'A wool coat',
        source: 'Item image',
      },
    ],
    origin: 'https://example.com',
    connection: {
      id: 'meta-1',
      accessToken: 'USER_TOKEN',
      selected: { pageId: 'page-1', instagramId: 'ig-1' },
      accounts: [
        { kind: 'facebookPage', remoteId: 'page-1', name: 'Page', accessToken: 'PAGE_TOKEN' },
        { kind: 'instagram', remoteId: 'ig-1', name: 'Instagram', parentId: 'page-1' },
      ],
    },
  });

  assert.equal(result.remoteId, 'published-1');
  const container = calls.find((call) => call.body.includes('image_url'));
  assert.match(container?.body ?? '', /PAGE_TOKEN/);
  for (const call of calls) {
    assert.equal(call.url.includes('USER_TOKEN'), false);
    assert.equal(call.body.includes('USER_TOKEN'), false);
  }
});

test('Facebook posts upload the photo and keep the link in the caption', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const calls: Array<{ url: string; body: string }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: String(init?.body ?? '') });
    return new Response(JSON.stringify({ id: 'page-1_123' }), { status: 200 });
  }) as typeof fetch;

  const result = await publishSocial({
    payload: fakePayload(),
    channel: 'facebookPost',
    rendered: { heading: 'A coat', body: 'Now in the shop', link: 'https://example.com/coat' },
    images: [
      {
        url: 'https://example.com/coat.jpg',
        providerUrl: 'https://example.com/coat.jpg',
        alt: 'A wool coat',
        source: 'Item image',
      },
    ],
    origin: 'https://example.com',
    connection: {
      id: 'meta-1',
      accessToken: 'USER_TOKEN',
      selected: { pageId: 'page-1' },
      accounts: [
        { kind: 'facebookPage', remoteId: 'page-1', name: 'Page', accessToken: 'PAGE_TOKEN' },
      ],
    },
  });

  assert.equal(result.remoteId, 'page-1_123');
  assert.equal(calls.length, 1);
  assert.match(calls[0]?.url ?? '', /page-1\/photos/);
  const body = JSON.parse(calls[0]?.body ?? '{}');
  // The photo is uploaded to the Page's feed and the link rides in the caption,
  // where Facebook makes it a clickable link.
  assert.equal(body.url, 'https://example.com/coat.jpg');
  assert.equal(body.caption, 'A coat\n\nNow in the shop\n\nhttps://example.com/coat');
  assert.equal(body.published, true);
  assert.equal('picture' in body, false);
  assert.equal('attached_media' in body, false);
  assert.equal(body.access_token, 'PAGE_TOKEN');

  calls.length = 0;
  await publishSocial({
    payload: fakePayload(),
    channel: 'facebookPost',
    rendered: { heading: 'A coat', body: 'Now in the shop' },
    images: [
      {
        url: 'https://example.com/coat.jpg',
        providerUrl: 'https://example.com/coat.jpg',
        alt: 'A wool coat',
        source: 'Item image',
      },
    ],
    origin: 'https://example.com',
    connection: {
      id: 'meta-1',
      accessToken: 'USER_TOKEN',
      selected: { pageId: 'page-1' },
      accounts: [
        { kind: 'facebookPage', remoteId: 'page-1', name: 'Page', accessToken: 'PAGE_TOKEN' },
      ],
    },
  });
  assert.match(calls[0]?.url ?? '', /page-1\/photos/);
  const photo = JSON.parse(calls[0]?.body ?? '{}');
  assert.equal(photo.caption, 'A coat\n\nNow in the shop');
  assert.equal(photo.message, undefined);
});

test('Facebook links without a photo go to the feed without picture params', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const calls: Array<{ url: string; body: string }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: String(init?.body ?? '') });
    return new Response(JSON.stringify({ id: 'page-1_456' }), { status: 200 });
  }) as typeof fetch;

  const result = await publishSocial({
    payload: fakePayload(),
    channel: 'facebookPost',
    rendered: { heading: 'A coat', body: 'Now in the shop', link: 'https://example.com/coat' },
    images: [],
    origin: 'https://example.com',
    connection: {
      id: 'meta-1',
      accessToken: 'USER_TOKEN',
      selected: { pageId: 'page-1' },
      accounts: [
        { kind: 'facebookPage', remoteId: 'page-1', name: 'Page', accessToken: 'PAGE_TOKEN' },
      ],
    },
  });

  assert.equal(result.remoteId, 'page-1_456');
  assert.equal(calls.length, 1);
  assert.match(calls[0]?.url ?? '', /page-1\/feed/);
  const body = JSON.parse(calls[0]?.body ?? '{}');
  assert.equal(body.message, 'A coat\n\nNow in the shop');
  assert.equal(body.link, 'https://example.com/coat');
  // (#100): only the owner of the URL may name the picture, name or description.
  assert.equal('picture' in body, false);
  assert.equal('name' in body, false);
  assert.equal('description' in body, false);
  assert.equal(body.access_token, 'PAGE_TOKEN');
});

test('LinkedIn images use the versioned REST upload and posts endpoints', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const calls: Array<{ url: string; body: string; headers: Record<string, string> }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body =
      typeof init?.body === 'string'
        ? init.body
        : init?.body instanceof Uint8Array || init?.body instanceof ArrayBuffer
          ? 'binary'
          : '';
    calls.push({ url, body, headers: (init?.headers ?? {}) as Record<string, string> });
    if (url.includes('/rest/images?action=initializeUpload')) {
      return new Response(
        JSON.stringify({
          value: { uploadUrl: 'linkedin.com/dms-uploads/image', image: 'urn:li:image:1' },
        }),
        { status: 200 },
      );
    }
    if (url === 'https://linkedin.com/dms-uploads/image') {
      return new Response(null, { status: 201 });
    }
    if (url.includes('/rest/images/urn:li:image:1')) {
      return new Response(JSON.stringify({ status: 'AVAILABLE' }), { status: 200 });
    }
    if (url === 'https://example.com/coat.jpg') {
      return new Response('jpeg', { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }
    if (url.includes('/rest/posts')) {
      return new Response('{}', { status: 201, headers: { 'x-restli-id': 'urn:li:share:1' } });
    }
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  const result = await publishSocial({
    payload: fakePayload(),
    channel: 'linkedinFeed',
    rendered: { commentary: 'Q3 (up 40%) #coats' },
    images: [
      {
        url: 'https://example.com/coat.jpg',
        providerUrl: 'https://example.com/coat.jpg',
        alt: 'A wool coat',
        source: 'Item image',
      },
    ],
    origin: 'https://example.com',
    connection: {
      id: 'linkedin-1',
      accessToken: 'TOKEN',
      selected: { linkedinUrn: 'urn:li:organization:1', linkedinKind: 'organization' },
      accounts: [],
    },
  });

  assert.equal(result.remoteId, 'urn:li:share:1');
  const initialize = calls.find((call) => call.url.includes('/rest/images'));
  assert.deepEqual(JSON.parse(initialize?.body ?? '{}'), {
    initializeUploadRequest: { owner: 'urn:li:organization:1' },
  });
  assert.equal(initialize?.headers['Linkedin-Version'] !== undefined, true);
  const upload = calls.find((call) => call.url === 'https://linkedin.com/dms-uploads/image');
  assert.equal(upload?.headers['Content-Type'], 'image/jpeg');
  assert.ok(calls.some((call) => call.url.includes('/rest/images/urn:li:image:1')));
  const publish = calls.find((call) => call.url.endsWith('/rest/posts'));
  const payload = JSON.parse(publish?.body ?? '{}');
  assert.equal(payload.author, 'urn:li:organization:1');
  assert.equal(payload.commentary, 'Q3 \\(up 40%\\) #coats');
  assert.equal(payload.distribution.feedDistribution, 'MAIN_FEED');
  assert.equal(payload.content.media.id, 'urn:li:image:1');
  assert.equal(payload.content.media.altText, 'A wool coat');
});

test('an expired LinkedIn token is refreshed and stored before publishing', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const updates: Array<Record<string, unknown>> = [];
  const calls: Array<{ url: string; body: string; authorization?: string }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body =
      typeof init?.body === 'string'
        ? init.body
        : init?.body instanceof URLSearchParams
          ? init.body.toString()
          : '';
    calls.push({
      url,
      body,
      authorization: headers.Authorization,
    });
    if (url.includes('oauth/v2/accessToken')) {
      return new Response(
        JSON.stringify({ access_token: 'REFRESHED', expires_in: 3600, refresh_token: 'ROTATED' }),
        { status: 200 },
      );
    }
    if (url.includes('/rest/posts')) {
      return new Response('{}', { status: 201, headers: { 'x-restli-id': 'urn:li:share:1' } });
    }
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  const result = await publishSocial({
    payload: fakePayload({
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updates.push(data);
        return data;
      },
    }),
    channel: 'linkedinFeed',
    rendered: { commentary: 'A new coat' },
    images: [],
    origin: 'https://example.com',
    connection: {
      id: 'linkedin-1',
      accessToken: 'OLD_TOKEN',
      refreshToken: 'REFRESH_TOKEN',
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
      selected: { linkedinUrn: 'urn:li:organization:1', linkedinKind: 'organization' },
      accounts: [],
    },
  });

  assert.equal(result.remoteId, 'urn:li:share:1');
  const refresh = calls.find((call) => call.url.includes('oauth/v2/accessToken'));
  assert.match(refresh?.body ?? '', /refresh_token=REFRESH_TOKEN/);
  const publish = calls.find((call) => call.url.includes('/rest/posts'));
  assert.equal(publish?.authorization, 'Bearer REFRESHED');
  assert.equal(updates.length, 1);
  assert.equal(typeof updates[0]?.accessToken, 'string');
  assert.notEqual(updates[0]?.accessToken, 'REFRESHED');
  assert.notEqual(updates[0]?.refreshToken, 'ROTATED');
});

test('email rendering resolves tokens, escapes values and wraps the branded shell', async () => {
  const payload = fakePayload();
  const site = {
    email: {
      brand: 'Your Seamstress',
      fromName: 'Your Seamstress',
      fromAddress: 'info@example.com',
      replyTo: 'info@example.com',
      recipients: ['person@example.com'],
      postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    },
  };
  const result = await renderSocialPost({
    payload,
    group,
    document: {
      ...document,
      content: { ...document.content, title: '<b>Winter coat</b>' },
    },
    channel: 'email',
    template: {
      messageType: 'html',
      subject: '{{doc.content.title}}',
      fromName: 'Your Seamstress',
      fromAddress: 'info@example.com',
      to: 'person@example.com',
      consentBasis: 'Explicit opt-in',
      html: '<p>{{doc.content.title}}</p><p>{{doc.content.content}}</p>',
    },
    origin: 'https://example.com',
    site,
  });
  assert.deepEqual(result.errors, []);
  assert.equal(result.rendered.subject, '<b>Winter coat</b>');
  assert.match(result.rendered.html ?? '', /&lt;b&gt;Winter coat&lt;\/b&gt;/);
  assert.match(result.rendered.html ?? '', /A hand-finished hem\./);
  assert.match(result.rendered.html ?? '', /data-social-compliance-footer/);
  assert.match(result.rendered.html ?? '', /<!doctype html>/);
});

test('the email image stays in the message and the checkbox adds an attachment', async () => {
  const payload = fakePayload();
  const site = {
    email: {
      brand: 'Your Seamstress',
      fromName: 'Your Seamstress',
      fromAddress: 'info@example.com',
      recipients: ['person@example.com'],
      postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    },
  };
  const template = {
    messageType: 'html',
    subject: 'Subject',
    fromName: '{{doc.content.missing}}',
    fromAddress: 'info@example.com',
    to: 'person@example.com',
    consentBasis: 'Explicit opt-in',
    html: '<p>Hi</p>{{#if image.url}}<img src="{{image.url}}" alt="{{image.alt}}">{{/if}}',
    image: { source: 'auto' },
  };
  const base = {
    payload,
    group,
    document,
    channel: 'email' as const,
    origin: 'https://example.com',
    site,
  };

  const off = await renderSocialPost({ ...base, template });
  assert.equal(off.rendered.includeImages, false);
  // The image is part of the email whether or not a file is attached.
  assert.match(off.rendered.html ?? '', /media\/coat\.jpg/);
  // An unresolved sender token falls back to Settings; it never reaches SMTP.
  assert.equal(off.rendered.fromName, 'Your Seamstress');

  const on = await renderSocialPost({ ...base, template: { ...template, includeImages: true } });
  assert.equal(on.rendered.includeImages, true);
  assert.match(on.rendered.html ?? '', /media\/coat\.jpg/);
});

test('legacy image chains still resolve for templates saved before the simple choice', async () => {
  const result = await resolveImages({
    payload: fakePayload(),
    group,
    document,
    channel: 'facebookPost',
    origin: 'https://example.com',
    setting: {
      primary: { type: 'document', field: 'content.image' },
      fallbacks: {} as never,
    },
  });
  assert.equal(result.images.length, 1);
  assert.equal(result.images[0].alt, 'A wool coat');
});

test('the automatic image uses the item image, then its SEO image', async () => {
  const item = await resolveImages({
    payload: fakePayload(),
    group,
    document,
    channel: 'instagramPost',
    origin: 'https://example.com',
    setting: { source: 'auto' },
  });
  assert.equal(item.images.length, 1);
  assert.equal(item.images[0].alt, 'A wool coat');
  assert.match(item.images[0].providerUrl ?? '', /\/api\/core\/social\/media\?/);

  const override = await resolveImages({
    payload: fakePayload(),
    group,
    document,
    channel: 'instagramPost',
    origin: 'https://example.com',
    setting: { source: 'auto', alt: 'Override alt' },
  });
  assert.equal(override.images[0].alt, 'Override alt');

  const seo = await resolveImages({
    payload: fakePayload(),
    group,
    document: {
      ...document,
      content: { ...document.content, image: undefined, gallery: [] },
      meta: {
        title: 'Winter coat project',
        image: { id: 'media-9', url: '/media/seo.jpg', alt: 'SEO coat' },
      },
    },
    channel: 'instagramPost',
    origin: 'https://example.com',
    setting: { source: 'auto' },
  });
  assert.equal(seo.images[0]?.alt, 'SEO coat');
  assert.equal(seo.source, 'SEO image');

  const missing = await resolveImages({
    payload: fakePayload(),
    group,
    document: { ...document, content: { ...document.content, image: undefined, gallery: [] } },
    channel: 'facebookPost',
    origin: 'https://example.com',
    setting: { source: 'auto' },
  });
  assert.deepEqual(missing.images, []);
  assert.match(missing.warnings[0] ?? '', /No image was found/);

  // A document loaded at depth 0 stores relationship ids, not upload objects.
  const bareId = await resolveImages({
    payload: fakePayload(),
    group,
    document: { ...document, content: { ...document.content, image: 'media-1', gallery: [] } },
    channel: 'facebookPost',
    origin: 'https://example.com',
    setting: { source: 'auto' },
  });
  assert.equal(bareId.images.length, 1);
  assert.equal(bareId.images[0].alt, 'Library image');

  const gallery = await resolveImages({
    payload: fakePayload(),
    group,
    document: {
      ...document,
      content: {
        ...document.content,
        image: undefined,
        gallery: [
          {
            image: {
              id: 'media-pdf',
              url: '/media/pattern.pdf',
              mimeType: 'application/pdf',
            },
          },
          {
            image: {
              id: 'media-photo',
              url: '/media/coat-3.jpg',
              alt: 'Coat detail',
              mimeType: 'image/jpeg',
            },
          },
        ],
      },
    },
    channel: 'facebookPost',
    origin: 'https://example.com',
    setting: { source: 'auto' },
  });
  assert.equal(gallery.images[0]?.alt, 'Coat detail');
});

test('a media-library image wins and no-image stores nothing', async () => {
  const media = await resolveImages({
    payload: fakePayload(),
    group,
    document,
    channel: 'instagramStory',
    origin: 'https://example.com',
    setting: { source: 'media', media: 'media-7', alt: 'A picked image' },
  });
  assert.equal(media.images.length, 1);
  assert.equal(media.images[0].alt, 'A picked image');
  assert.equal(media.source, 'Media library');

  const empty = await resolveImages({
    payload: fakePayload(),
    group,
    document,
    channel: 'facebookStory',
    origin: 'https://example.com',
    setting: { source: 'media' },
  });
  assert.deepEqual(empty.images, []);
  assert.match(empty.warnings[0] ?? '', /Choose a media library image/);

  const none = await resolveImages({
    payload: fakePayload(),
    group,
    document,
    channel: 'facebookPost',
    origin: 'https://example.com',
    setting: { source: 'none' },
  });
  assert.deepEqual(none, { images: [], warnings: [] });
});

test('email full HTML is not wrapped twice', async () => {
  const payload = fakePayload();
  const site = {
    email: {
      brand: 'Brand',
      fromName: 'Brand',
      fromAddress: 'info@example.com',
      recipients: ['person@example.com'],
      postalAddress: 'Address',
    },
  };
  const full = '<!doctype html><html><body><p>{{doc.content.title}}</p></body></html>';
  const result = await renderSocialPost({
    payload,
    group,
    document,
    channel: 'email',
    template: {
      messageType: 'html',
      subject: 'Subject',
      fromAddress: 'info@example.com',
      to: 'person@example.com',
      consentBasis: 'Explicit opt-in',
      html: full,
    },
    origin: 'https://example.com',
    site,
  });
  assert.equal((result.rendered.html?.match(/<!doctype html>/gi) ?? []).length, 1);
  assert.match(result.rendered.html ?? '', /<p>Winter coat<\/p>/);
});

test('boot reconciliation re-queues lost jobs and flags an interrupted publish', async () => {
  const updates: Array<Record<string, unknown>> = [];
  const queued: any[] = [];
  const rows = [
    { id: 'q1', status: 'queued', channel: 'facebookPost', groupKey: 'projects' },
    {
      id: 's1',
      status: 'scheduled',
      channel: 'facebookPost',
      groupKey: 'projects',
      scheduledAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'p1',
      status: 'publishing',
      channel: 'facebookPost',
      lockedAt: '2026-12-01T00:00:00.000Z',
    },
  ];
  configureSiteRuntime({
    pageSlug: 'pages',
    groups: [
      {
        key: 'projects',
        collection: { slug: 'projects', fields: [] } as never,
        page: { slug: 'projects-page', fields: [] } as never,
        social: { facebookPost: true },
      },
    ],
  });
  const payload = {
    find: async () => ({ docs: rows }),
    findGlobal: async () => ({ channels: { facebookPost: true } }),
    findByID: async ({ id }: { id: string }) => rows.find((entry) => entry.id === id),
    update: async (args: { id: string; data: Record<string, unknown> }) => {
      updates.push(args.data);
      const row = rows.find((entry) => entry.id === args.id) ?? { id: args.id };
      return { ...row, ...args.data };
    },
    jobs: {
      queue: async (args: Record<string, unknown>) => {
        queued.push(args);
        return { id: `job-${queued.length}` };
      },
    },
  } as unknown as Payload;

  const result = await reconcileSocialPosts(payload, Date.parse('2026-12-02T00:00:00.000Z'));

  assert.deepEqual(result, { requeued: 2, needsCheck: 1 });
  assert.equal(queued.length, 2);
  assert.equal(queued[0].task, 'social-publish');
  assert.equal(queued[0].input.postId, 'q1');
  assert.equal(queued[1].waitUntil.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(updates.at(-1)?.status, 'needs-check');
  assert.match(String(updates.at(-1)?.error), /Check the provider/);
});

test('the channel switch stops a publish job even after the post was queued', async () => {
  configureSiteRuntime({
    pageSlug: 'pages',
    groups: [
      {
        key: 'projects',
        collection: { slug: 'projects', fields: [] } as never,
        page: { slug: 'projects-page', fields: [] } as never,
        social: { facebookPost: true },
      },
    ],
  });
  const updates: Array<Record<string, unknown>> = [];
  const payload = {
    findByID: async () => ({
      id: 'post-1',
      status: 'queued',
      groupKey: 'projects',
      channel: 'facebookPost',
      rendered: { heading: 'Heading' },
      images: [],
    }),
    findGlobal: async () => ({ channels: { facebookPost: false } }),
    update: async (args: { data: Record<string, unknown> }) => {
      updates.push(args.data);
      return args.data;
    },
    find: async () => {
      throw new Error('the provider must not be reached while the switch is off');
    },
  } as unknown as Payload;

  const result = await runSocialPublish(payload, 'post-1', 'https://example.com');

  assert.equal(result.status, 'skipped');
  assert.equal(updates.at(-1)?.status, 'skipped');
  assert.equal(updates.at(-1)?.scheduledAt, null);
  assert.match(String(updates.at(-1)?.error), /Facebook Post switch is off/);

  const queueError = await queueSocialPost(payload, 'post-1').catch((error: unknown) => error);
  assert.ok(queueError instanceof SocialChannelOffError);
});

test('an email retry sends only to recipients the failed attempt did not reach', async () => {
  const attempts: Array<{ to: string; cc?: string; bcc?: string }> = [];
  let failSecond = true;
  const payload = {
    find: async () => ({ docs: [] }),
    sendEmail: async ({ to, cc, bcc }: { to: string; cc?: string; bcc?: string }) => {
      attempts.push({ to, cc, bcc });
      if (failSecond && to === 'two@example.com') throw new Error('mailbox unavailable');
    },
  } as unknown as Payload;
  const base = {
    payload,
    channel: 'email' as const,
    rendered: {
      subject: 'Hello',
      html: '<p>Hello</p>',
      plainText: 'Hello',
      fromName: 'Your Seamstress',
      fromAddress: 'info@example.com',
      recipients: ['one@example.com', 'two@example.com'],
      cc: ['copy@example.com'],
      bcc: ['secret@example.com'],
      consentBasis: 'Explicit opt-in',
      postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    },
    images: [],
    origin: 'https://example.com',
    connection: { id: 'email', accessToken: '', selected: {}, accounts: [] },
  };

  const failure = await publishEmail(base).catch((error: unknown) => error);
  assert.ok(failure instanceof SocialProviderError);
  assert.deepEqual(failure.delivered, ['one@example.com']);
  assert.deepEqual(attempts, [
    { to: 'one@example.com', cc: 'copy@example.com', bcc: 'secret@example.com' },
    { to: 'two@example.com', cc: undefined, bcc: undefined },
  ]);

  failSecond = false;
  attempts.length = 0;
  const retried = await publishEmail({ ...base, sentRecipients: ['one@example.com'] });
  assert.deepEqual(attempts, [{ to: 'two@example.com', cc: undefined, bcc: undefined }]);
  assert.equal(retried.response?.recipients, 1);
  assert.equal(retried.response?.alreadySent, 1);
});

test('email identity falls back to the site defaults when the stored settings are blank', async () => {
  const payload = fakePayload({
    findGlobal: async () => ({
      channels: {},
      email: {
        fromName: '',
        fromAddress: '',
        replyTo: '',
        recipients: [],
        postalAddress: '',
        brand: '',
      },
    }),
  });
  const site = {
    email: {
      brand: 'Your Seamstress',
      fromName: 'Your Seamstress',
      fromAddress: 'info@example.com',
      replyTo: 'reply@example.com',
      recipients: ['default@example.com'],
      postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    },
  };

  const settings = await getSocialSettings(payload, site);
  assert.equal(settings.email.fromAddress, 'info@example.com');
  assert.deepEqual(settings.email.recipients, ['default@example.com']);

  const result = await renderSocialPost({
    payload,
    group,
    document,
    channel: 'email',
    template: {
      messageType: 'html',
      subject: 'Hello',
      html: '<p>Hello</p>',
      fromName: '',
      fromAddress: '',
      to: '',
      consentBasis: 'Explicit opt-in',
    },
    origin: 'https://example.com',
    site,
  });

  assert.deepEqual(result.errors, []);
  assert.equal(result.rendered.fromName, 'Your Seamstress');
  assert.equal(result.rendered.fromAddress, 'info@example.com');
  assert.equal(result.rendered.replyTo, 'reply@example.com');
  assert.deepEqual(result.rendered.recipients, ['default@example.com']);
  assert.match(result.rendered.html ?? '', /44 Beach Grove Rd/);
});

test('channel switches are off by default and only a stored true enables one', async () => {
  assert.deepEqual(Object.values(defaultChannelSwitches()), Array(8).fill(false));
  const payload = {
    findGlobal: async () => ({ channels: { facebookPost: true, email: 'yes' } }),
  } as unknown as Payload;
  const settings = await getSocialSettings(payload);
  assert.equal(settings.channels.facebookPost, true);
  assert.equal(settings.channels.email, false);
  assert.equal(settings.channels.instagramPost, false);
});
test('a site wrapper keeps the compliance row inside the message card', async () => {
  const result = await renderSocialPost({
    payload: fakePayload(),
    group,
    document,
    channel: 'email',
    template: {
      messageType: 'html',
      subject: 'Subject',
      fromAddress: 'info@example.com',
      to: 'person@example.com',
      consentBasis: 'Explicit opt-in',
      html: '<p>Hi</p>',
    },
    origin: 'https://example.com',
    site: {
      email: {
        brand: 'Brand',
        fromName: 'Brand',
        fromAddress: 'info@example.com',
        recipients: ['person@example.com'],
        postalAddress: 'Address',
        // The shape both real wrappers use: an outer layout table with a card
        // table inside it that holds the body.
        document: ({ body }: { body: string }) =>
          `<!doctype html><html><body><table><tr><td><table>${body}</table></td></tr></table></body></html>`,
      },
    },
  });

  const html = result.rendered.html ?? '';
  const row = html.indexOf('data-social-compliance-footer');
  assert.ok(row !== -1);
  // The card's closing tag comes before the outer table's; the row must be
  // inside the card, not between the two tables.
  assert.ok(row < html.indexOf('</table>'));
  assert.equal((html.match(/data-social-compliance-footer/g) ?? []).length, 1);
});

test('a site wrapper with no table still gets the compliance row inside one', async () => {
  const result = await renderSocialPost({
    payload: fakePayload(),
    group,
    document,
    channel: 'email',
    template: {
      messageType: 'html',
      subject: 'Subject',
      fromAddress: 'info@example.com',
      to: 'person@example.com',
      consentBasis: 'Explicit opt-in',
      html: '<p>Hi</p>',
    },
    origin: 'https://example.com',
    site: {
      email: {
        brand: 'Brand',
        fromName: 'Brand',
        fromAddress: 'info@example.com',
        recipients: ['person@example.com'],
        postalAddress: 'Address',
        document: () => '<!doctype html><html><body><div>Wrapped</div></body></html>',
      },
    },
  });

  const html = result.rendered.html ?? '';
  assert.match(html, /Wrapped/);
  // The wrapper's document has no table, so the row needs one of its own; a
  // bare <tr> in <body> is what clients drop.
  assert.match(html, /<table role="presentation"[^>]*><tbody><tr data-social-compliance-footer/);
  assert.equal((html.match(/<!doctype html>/gi) ?? []).length, 1);
});

test('a draft saved before the custom-text flag keeps its own text', async () => {
  const sent: Array<{ text?: string }> = [];
  await publishEmail({
    payload: {
      find: async () => ({ docs: [] }),
      sendEmail: async (args: { text?: string }) => {
        sent.push(args);
      },
    } as unknown as Payload,
    channel: 'email',
    rendered: {
      subject: 'Hello',
      html: '<p>Hi</p>',
      plainText: 'My own words',
      complianceBrand: 'Your Seamstress Inc.',
      fromName: 'Your Seamstress',
      fromAddress: 'info@example.com',
      recipients: ['one@example.com'],
      consentBasis: 'Explicit opt-in',
      postalAddress: '44 Beach Grove Rd, Charlottetown, PE',
    },
    images: [],
    origin: 'https://example.com',
    connection: { id: 'email', accessToken: '', selected: {}, accounts: [] },
  });

  // No flag was stored by 2.0.2, so the differing text is the author's copy.
  assert.match(String(sent[0].text), /^My own words/);
  assert.match(String(sent[0].text), /because of Explicit opt-in/);
  assert.match(String(sent[0].text), /You are receiving this from Your Seamstress Inc\./);
  assert.match(String(sent[0].text), /e=one%40example\.com/);
});
