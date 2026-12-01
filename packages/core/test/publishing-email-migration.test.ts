import assert from 'node:assert/strict';
import test from 'node:test';
import { migratePublishingEmailDefaults } from '../src/payload/site-defaults.js';

const legacy = {
  email: {
    enabled: true,
    fromEmail: 'old@example.com',
    fromName: 'Old sender',
    template: '<p>Old HTML</p>',
    title: 'Old subject',
  },
};

function fakePayload(currentEmail: Record<string, unknown> | undefined) {
  const updates: Record<string, unknown>[] = [];
  const payload = {
    findGlobal: async ({ slug }: { slug: string }) =>
      slug === 'social-integration' ? legacy : { email: currentEmail },
    updateGlobal: async (args: Record<string, unknown>) => {
      updates.push(args);
      return args;
    },
  };
  return { payload: payload as never, updates };
}

test('startup copies legacy email into an empty Posts defaults page', async () => {
  const { payload, updates } = fakePayload(undefined);
  await migratePublishingEmailDefaults(payload);

  assert.equal(updates.length, 1);
  assert.deepEqual((updates[0] as any).data.email, {
    enabled: true,
    subject: 'Old subject',
    fromName: 'Old sender',
    fromEmail: 'old@example.com',
    template: '<p>Old HTML</p>',
  });
});

test('startup preserves a deliberately disabled group email switch', async () => {
  const { payload, updates } = fakePayload({
    enabled: false,
    subject: 'Saved subject',
    template: '<p>Saved HTML</p>',
  });
  await migratePublishingEmailDefaults(payload);

  assert.equal(updates.length, 0);
});

test('startup preserves a deliberately cleared HTML body', async () => {
  const { payload, updates } = fakePayload({
    enabled: true,
    subject: 'Saved subject',
    template: '',
  });
  await migratePublishingEmailDefaults(payload);

  assert.equal(updates.length, 0);
});
