import assert from 'node:assert/strict';
import test from 'node:test';
import {
  effectiveEmailSettings,
  groupPolicyFromSettings,
} from '../src/lib/publishing/defaults.js';
import { renderPostEmailSubject } from '../src/lib/email/settings.js';
import { resolvePublishingPolicy } from '../src/lib/publishing/policy.js';
import { registerCollectionPublishingPolicies } from '../src/lib/publishing/registry.js';
import { createPublishingDefaultsGlobal } from '../src/payload/globals/PublishingDefaults.js';

test('email copy resolves entry over group over legacy', () => {
  const effective = effectiveEmailSettings({
    entry: { fromName: 'Entry sender', subject: 'Entry {{title}}' },
    group: {
      enabled: true,
      fromEmail: 'group@example.com',
      fromName: 'Group sender',
      subject: 'Group {{title}}',
      template: '<p>Group</p>',
    },
    legacy: {
      enabled: true,
      fromEmail: 'legacy@example.com',
      title: 'Legacy {{title}}',
      template: '<p>Legacy</p>',
    },
  });

  assert.equal(effective.enabled, true);
  assert.equal(effective.fromEmail, 'group@example.com');
  assert.equal(effective.fromName, 'Entry sender');
  assert.equal(effective.subject, 'Entry {{title}}');
  assert.equal(effective.template, '<p>Group</p>');
});

test('the site-wide email switch wins over group defaults', () => {
  const effective = effectiveEmailSettings({
    group: { enabled: true, template: '<p>Group</p>' },
    legacy: { enabled: false, template: '<p>Legacy</p>' },
  });

  assert.equal(effective.enabled, false);
  assert.equal(effective.template, '<p>Group</p>');
});

test('a legacy subject is used until the group sets one', () => {
  const effective = effectiveEmailSettings({
    group: { enabled: true, template: '<p>Group</p>' },
    legacy: { enabled: true, title: 'Legacy subject', template: '<p>Legacy</p>' },
  });

  assert.equal(effective.subject, 'Legacy subject');
});

test('the group email tab starts from the configured compiled defaults', () => {
  registerCollectionPublishingPolicies({
    posts: {
      email: {
        enabled: false,
        fromEmail: 'compiled@example.com',
        fromName: 'Compiled sender',
        subject: 'Compiled {{title}}',
        template: '<p>Compiled</p>',
      },
      enabled: true,
      placements: { 'email-feed': { enabled: true } },
    },
  });

  const global = createPublishingDefaultsGlobal({
    email: true,
    label: 'Posts',
    slug: 'posts',
  });
  const tabs = (global.fields.find((field) => field.type === 'tabs') as any).tabs;
  const email = tabs
    .find((tab: any) => tab.label === 'Email')
    .fields.find((field: any) => field.name === 'email');
  const fields = Object.fromEntries(
    email.fields.filter((field: any) => field.name).map((field: any) => [field.name, field]),
  );

  assert.equal(fields.enabled.defaultValue, false);
  assert.equal(fields.subject.defaultValue, 'Compiled {{title}}');
  assert.equal(fields.fromEmail.defaultValue, 'compiled@example.com');
  assert.equal(fields.fromName.defaultValue, 'Compiled sender');
  const html = email.fields.find((field: any) => field.type === 'collapsible');
  assert.equal(
    html.fields.find((field: any) => field.name === 'template').defaultValue,
    '<p>Compiled</p>',
  );

  registerCollectionPublishingPolicies(undefined);
});

test('a disabled group email switch cannot be overridden per entry', () => {
  const effective = effectiveEmailSettings({
    entry: { enabled: true, subject: 'Entry subject' },
    group: { enabled: false, template: '<p>Group</p>' },
    legacy: { enabled: true },
  });

  assert.equal(effective.enabled, false);
});

test('the group email switch also switches the email placement', () => {
  const policy = groupPolicyFromSettings(
    { email: { enabled: false } },
    {
      email: { enabled: true, template: '<p>Default</p>' },
      enabled: true,
      placements: { 'email-feed': { enabled: true } },
    },
  );

  assert.equal(policy?.placements?.['email-feed']?.enabled, false);
  assert.equal(policy?.email?.template, '<p>Default</p>');
});

test('placement copy supports site macros', () => {
  const plan = resolvePublishingPolicy({
    content: {
      macros: { email: { value: 'hello@example.com' } } as never,
      title: 'Hello',
    },
    group: {
      placements: { 'facebook-feed': { enabled: true, text: '{{macros-email}}' } },
    },
    settings: {} as never,
  });

  assert.equal(
    plan.placements.find((placement) => placement.placement === 'facebook-feed')?.text,
    'hello@example.com',
  );
});

test('email subjects support site macros', () => {
  assert.equal(
    renderPostEmailSubject(
      { title: 'Write to {{macros-email}}' },
      { title: 'Hello' },
      { email: { value: 'hello@example.com' } } as never,
    ),
    'Write to hello@example.com',
  );
});
