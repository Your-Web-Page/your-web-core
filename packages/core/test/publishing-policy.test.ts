import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertValidGroupPublishingPolicy,
  renderPublishingText,
  resolvePublishingPolicy,
} from '../src/lib/publishing/policy.js';
import {
  PUBLISHING_PLACEMENTS,
  PUBLISHING_PLACEMENT_IDS,
  isPublishingPlacement,
  isPublishingPlacementAvailable,
  publishingChannelFor,
  publishingPlacementUnavailableReason,
} from '../src/lib/publishing/placements.js';
import { resolvePublishingImage } from '../src/lib/publishing/image.js';
import type { SocialImage } from '../src/lib/media/post-image.js';

test('the placement catalog keeps feed, story and photo destinations separate', () => {
  assert.deepEqual(PUBLISHING_PLACEMENT_IDS, [
    'facebook-feed',
    'facebook-story',
    'instagram-feed',
    'instagram-story',
    'google-updates',
    'google-photos',
    'linkedin-feed',
    'email-feed',
  ]);
  assert.equal(PUBLISHING_PLACEMENTS['facebook-feed'].channel, 'facebook');
  assert.equal(PUBLISHING_PLACEMENTS['facebook-story'].image, 'required');
  assert.equal(PUBLISHING_PLACEMENTS['google-updates'].image, 'optional');
  assert.equal(PUBLISHING_PLACEMENTS['google-photos'].image, 'required');
  assert.equal(PUBLISHING_PLACEMENTS['linkedin-feed'].channel, 'linkedin');
  assert.equal(publishingChannelFor('email-feed'), 'email');
  assert.equal(isPublishingPlacement('google-photos'), true);
  assert.equal(isPublishingPlacement('google-images'), false);
  assert.equal(isPublishingPlacementAvailable('projects', 'google-photos'), true);
  assert.equal(isPublishingPlacementAvailable('posts', 'google-photos'), false);
  assert.equal(isPublishingPlacementAvailable('press', 'facebook-story'), true);
  assert.equal(isPublishingPlacementAvailable('press', 'instagram-story'), true);
  assert.match(
    publishingPlacementUnavailableReason('press', 'google-photos'),
    /Projects only/,
  );
});

test('group defaults and entry overrides resolve per placement', () => {
  const plan = resolvePublishingPolicy({
    content: {
      excerpt: 'A short note.',
      image: { alt: 'Spring', url: '/images/spring.jpg' },
      title: 'Spring notes',
      url: 'https://example.com/threads/spring',
    },
    group: {
      placements: {
        'facebook-feed': { enabled: true, text: 'Group: {{title}}' },
        'google-photos': { enabled: true },
        'google-updates': { enabled: true },
      },
    },
    entry: {
      placements: [
        { enabled: false, placement: 'facebook-feed', text: 'Entry: {{title}}' },
        { enabled: true, placement: 'email-feed', text: 'Read {{url}}' },
      ],
    },
  });

  const byId = Object.fromEntries(plan.placements.map((item) => [item.placement, item]));
  assert.equal(plan.enabled, true);
  assert.equal(byId['facebook-feed'].enabled, false);
  assert.equal(byId['facebook-feed'].text, '');
  assert.equal(byId['google-updates'].enabled, true);
  assert.equal(byId['google-photos'].enabled, true);
  assert.equal(byId['email-feed'].enabled, true);
  assert.equal(byId['email-feed'].text, 'Read https://example.com/threads/spring');
  assert.equal(byId['instagram-feed'].enabled, false);
  assert.equal(byId['instagram-feed'].imageRequired, true);
  assert.equal((byId['instagram-feed'].image as SocialImage).url, '/images/spring.jpg');
  assert.equal(byId['facebook-feed'].imageRequired, false);
  assert.equal(byId['linkedin-feed'].enabled, false);
});

test('a required-image placement is off when no image can be resolved', () => {
  const plan = resolvePublishingPolicy({
    content: { title: 'No photo' },
    group: { placements: { 'instagram-feed': { enabled: true } } },
  });
  const instagram = plan.placements.find((item) => item.placement === 'instagram-feed');

  assert.equal(instagram?.enabled, false);
  assert.equal(instagram?.imageRequired, true);
  assert.equal(instagram?.image, null);
});

test('the group and entry master switches suppress every placement', () => {
  const content = { title: 'Notes' };
  const group = { placements: { 'facebook-feed': { enabled: true } } };

  const groupOff = resolvePublishingPolicy({
    content,
    entry: null,
    group: { ...group, enabled: false },
  });
  assert.equal(groupOff.enabled, false);
  assert.equal(groupOff.placements.every((item) => !item.enabled), true);

  const entryOff = resolvePublishingPolicy({
    content,
    entry: { enabled: false },
    group,
  });
  assert.equal(entryOff.enabled, false);
  assert.equal(entryOff.placements.every((item) => !item.enabled), true);
});

test('placement text renders Handlebars tokens without HTML escaping', () => {
  assert.equal(
    renderPublishingText('email-feed', '{{title}} & {{excerpt}}', {
      excerpt: 'Bread & butter',
      title: 'A & B',
    }),
    'A & B & Bread & butter',
  );

  const defaults = renderPublishingText('instagram-feed', '', {
    excerpt: 'Short',
    title: 'Title',
    url: 'https://example.com',
  });
  assert.equal(defaults, 'Title\n\nShort\n\nhttps://example.com');
});

test('placement text rejects broken templates and respects channel limits', () => {
  assert.throws(
    () => renderPublishingText('linkedin-feed', '{{#if}}', { title: 'Broken' }),
    /could not be rendered/,
  );
  assert.equal(
    renderPublishingText('instagram-feed', '{{title}}', { title: 'x'.repeat(3_000) })
      .length,
    2_200,
  );
});

test('the image fallback prefers placement, entry, SEO, group, then Settings', () => {
  const media = (name: string) => ({
    alt: name,
    height: 630,
    url: `/images/${name}.jpg`,
    width: 1200,
  });
  const settings = { meta: { image: media('settings') } } as never;
  const base = 'https://example.com';

  assert.equal(
    resolvePublishingImage({
      base,
      entryImage: media('entry'),
      groupImage: media('group'),
      metaImage: media('seo'),
      placementImage: media('placement'),
      settings,
    }).url,
    'https://example.com/images/placement.jpg',
  );

  assert.equal(
    resolvePublishingImage({
      accept: (image) => !image.url.includes('placement'),
      base,
      entryImage: media('entry'),
      groupImage: media('group'),
      metaImage: media('seo'),
      placementImage: media('placement'),
      settings,
    }).url,
    'https://example.com/images/entry.jpg',
  );

  assert.equal(
    resolvePublishingImage({
      accept: (image) => image.url.includes('group') || image.url.includes('settings'),
      base,
      entryImage: media('entry'),
      groupImage: media('group'),
      metaImage: media('seo'),
      settings,
    }).url,
    'https://example.com/images/group.jpg',
  );

  assert.equal(
    resolvePublishingImage({
      accept: (image) => image.url.includes('settings'),
      base,
      entryImage: media('entry'),
      groupImage: media('group'),
      settings,
    }).url,
    'https://example.com/images/settings.jpg',
  );

  assert.match(
    resolvePublishingImage({ base, settings: { meta: {} } as never }).url,
    /og-default\.jpg$/,
  );

  assert.throws(
    () =>
      resolvePublishingImage({
        accept: () => false,
        base,
        entryImage: media('entry'),
        settings,
      }),
    /No acceptable image/,
  );
});

test('unknown group placements fail before the schema is built', () => {
  assert.throws(
    () =>
      assertValidGroupPublishingPolicy(
        { placements: { 'pinterest-feed': { enabled: true } } as never },
        'press',
      ),
    /unknown publishing placement/,
  );
  assert.doesNotThrow(() =>
    assertValidGroupPublishingPolicy(
      { placements: { 'google-photos': { enabled: true } } },
      'press',
    ),
  );
});
