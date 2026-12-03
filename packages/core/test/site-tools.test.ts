import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NewsletterSubscribers } from '../src/payload/collections/NewsletterSubscribers';
import { WebhookDeliveries } from '../src/payload/collections/WebhookDeliveries';
import { Webhooks } from '../src/payload/collections/Webhooks';
import { coreAdminComponents } from '../src/payload/components/paths';
import {
  SITE_TOOL_GROUPS,
  SiteToolsView,
  siteToolLinks,
} from '../src/payload/components/admin/SiteToolsView';
import { SiteTools, SITE_TOOLS_SLUG } from '../src/payload/globals/SiteTools';
import { coreCollections, coreGlobals } from '../src/payload/site-defaults';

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

test('the operations collections are hidden from navigation but still configured', () => {
  for (const collection of [NewsletterSubscribers, Webhooks, WebhookDeliveries]) {
    assert.equal(collection.admin?.hidden, true, `${collection.slug} is still in the sidebar`);
    assert.ok(
      coreCollections.some((configured) => configured.slug === collection.slug),
      `${collection.slug} disappeared from the config`,
    );
  }
});

test('Site tools derives every link from the configured admin and API routes', () => {
  assert.deepEqual(siteToolLinks({ admin: '/cms', api: '/cms/api' }), {
    inbox: '/cms/collections/form-submissions',
    inboxExport: '/cms/api/core/forms/export',
    subscribers: '/cms/collections/newsletter-subscribers',
    subscribersExport: '/cms/api/core/newsletter/export',
    webhooks: '/cms/collections/webhooks',
    deliveries: '/cms/collections/webhook-deliveries',
    settings: '/cms/globals/settings',
    health: '/cms/api/core/health',
  });
});

test('every dashboard link is rendered and points at a real destination', () => {
  const links = siteToolLinks();
  const html = renderToStaticMarkup(React.createElement(SiteToolsView, { links }));

  assert.equal(SITE_TOOL_GROUPS.flatMap((group) => group.links).length, 8);
  for (const href of Object.values(links)) {
    assert.ok(html.includes(`href="${href}"`), `${href} is missing from the dashboard`);
  }
});
