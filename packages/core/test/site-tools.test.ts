import assert from 'node:assert/strict';
import test from 'node:test';
import { NewsletterSubscribers } from '../src/payload/collections/NewsletterSubscribers';
import { WebhookDeliveries } from '../src/payload/collections/WebhookDeliveries';
import { Webhooks } from '../src/payload/collections/Webhooks';
import { coreAdminComponents } from '../src/payload/components/paths';
import { SITE_TOOL_LINKS } from '../src/payload/components/admin/SiteTools';
import { SiteTools, SITE_TOOLS_SLUG } from '../src/payload/globals/SiteTools';
import { coreGlobals } from '../src/payload/site-defaults';

test('Site tools is one global entry point under the existing Site group', () => {
  assert.equal(SiteTools.slug, SITE_TOOLS_SLUG);
  assert.equal(SiteTools.admin?.group, 'Site');
  assert.equal(SiteTools.versions, false);
  assert.ok(coreGlobals.some((global) => global.slug === SITE_TOOLS_SLUG));
  const field = SiteTools.fields[0];
  assert.equal(field.type, 'ui');
  assert.equal(
    field.type === 'ui' ? field.admin?.components?.Field : undefined,
    coreAdminComponents.siteTools,
  );
});

test('the operations collections stay routable but do not add sidebar groups', () => {
  for (const collection of [NewsletterSubscribers, Webhooks, WebhookDeliveries]) {
    assert.equal(collection.admin?.hidden, true, `${collection.slug} is still in the sidebar`);
  }
});

test('Site tools links every new feature and export', () => {
  assert.deepEqual(SITE_TOOL_LINKS, {
    inbox: '/admin/collections/form-submissions',
    inboxExport: '/api/core/forms/export',
    subscribers: '/admin/collections/newsletter-subscribers',
    subscribersExport: '/api/core/newsletter/export',
    webhooks: '/admin/collections/webhooks',
    deliveries: '/admin/collections/webhook-deliveries',
    settings: '/admin/globals/settings',
    health: '/api/core/health',
  });
});
