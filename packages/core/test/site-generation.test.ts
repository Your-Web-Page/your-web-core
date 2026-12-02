import assert from 'node:assert/strict';
import test from 'node:test';
import type { CollectionConfig, GlobalConfig } from 'payload';
import { createPayloadConfig } from '../src/config.js';
import {
  groupChildContract,
  groupLandingContract,
  pageWithSlugContract,
  withSingularSlugContract,
} from '../src/payload/collection-contracts.js';
import { createSettings } from '../src/payload/globals/Settings.js';
import {
  configureSiteRuntime,
  getSiteRuntime,
  resetSiteRuntime,
} from '../src/payload/site-runtime.js';
import {
  contentRoutesWithDefaults,
  reservedSectionSlugs,
  sectionForSegment,
} from '../src/routing/content-routes.js';
import { makeSlugHook, validatePageSlug } from '../src/payload/fields/slug.js';
import { Faqs } from './fixtures/Faqs.js';
import { Testimonials } from './fixtures/Testimonials.js';
import { Services } from './fixtures/Services.js';
import { cmsCollectionRevalidationPlan } from '../src/cache/cms-cache.js';

process.env.PAYLOAD_SECRET = 'test-secret';
process.env.EMAIL_FROM = 'test@example.com';
process.env.EMAIL_FROM_NAME = 'Test Site';
process.env.S3_BUCKET = 'test-bucket';
process.env.S3_ACCESS_KEY_ID = 'test-access-key';
process.env.S3_SECRET_ACCESS_KEY = 'test-secret-key';
process.env.S3_ENDPOINT = 'http://127.0.0.1:9000';
process.env.S3_REGION = 'us-east-1';
process.env.SMTP_HOST = '127.0.0.1';
process.env.SMTP_PORT = '1025';

const admin = {
  user: 'users',
  importMap: { baseDir: process.cwd() },
} as const;

const Articles: CollectionConfig = {
  slug: 'articles',
  labels: { singular: 'Article', plural: 'Articles' },
  fields: [{ name: 'title', type: 'text', required: true }],
};

const Press: CollectionConfig = {
  slug: 'press',
  labels: { singular: 'Press item', plural: 'Press' },
  fields: [{ name: 'title', type: 'text', required: true }],
};

const PressPage: GlobalConfig = {
  slug: 'press-page',
  fields: [{ name: 'heading', type: 'text' }],
};

function hookResult(value: unknown): any {
  return Array.isArray(value) ? value[0] : value;
}

test('the page and child contracts add a singular required slug', async () => {
  for (const collection of [pageWithSlugContract(Articles), groupChildContract(Press)]) {
    const slug = collection.fields.find(
      (field): field is any => typeof field === 'object' && (field as any).name === 'slug',
    );
    assert.ok(slug, `missing contract slug on ${collection.slug}`);
    assert.equal(slug.required, true);
    assert.equal(slug.unique, true);
    assert.equal(slug.index, true);
    assert.equal(slug.admin.components.Field.clientProps.allowNested, false);

    const hook = hookResult(collection.hooks?.beforeValidate);
    const result = await hook({
      data: { title: 'About / Our Team' },
      originalDoc: null,
    });
    // A generated slug from a title is flattened to one segment.
    assert.equal(result.slug, 'about-our-team');

    // A manually edited nested path is rejected, not silently flattened.
    await assert.rejects(
      hook({ data: { title: 'About', slug: 'about/team' }, originalDoc: null }),
      (error: unknown) => {
        const cause = (error as { cause?: { errors?: { message?: string }[] } }).cause;
        return /one URL segment/.test(cause?.errors?.[0]?.message ?? '');
      },
    );
  }
});

test('the page contract keeps CMS-owned paths and the home document valid', async () => {
  const hook = hookResult(pageWithSlugContract(Articles).hooks?.beforeValidate);
  for (const title of ['Home', 'Sitemap', 'Privacy']) {
    const result = await hook({ data: { title }, originalDoc: null });
    assert.equal(result.slug, title.toLowerCase());
  }

  // A group child may not claim the same reserved CMS path.
  const childHook = hookResult(groupChildContract(Press).hooks?.beforeValidate);
  await assert.rejects(
    childHook({ data: { title: 'Privacy' }, originalDoc: null }),
    (error: unknown) => {
      const cause = (error as { cause?: { errors?: { message?: string }[] } }).cause;
      return /reserved/.test(cause?.errors?.[0]?.message ?? '');
    },
  );
});

test('the slug contract enforces an existing site slug field', () => {
  const WithSlug: CollectionConfig = {
    slug: 'with-slug',
    fields: [
      { name: 'title', type: 'text' },
      { name: 'slug', type: 'text', admin: { description: 'Keep me' } },
    ],
  };
  const contracted = withSingularSlugContract(WithSlug);
  const slug = contracted.fields.find((field: any) => field.name === 'slug') as any;
  assert.equal(slug.required, true);
  assert.equal(slug.unique, true);
  assert.equal(slug.index, true);
  assert.equal(slug.admin.description, 'Keep me');
  assert.equal(slug.admin.components.Field.clientProps.watchField, 'title');
  assert.equal(contracted.hooks?.beforeValidate?.length, 1);

  // Applying the contract twice must not stack duplicate slug hooks.
  const twice = withSingularSlugContract(contracted);
  assert.equal(twice.hooks?.beforeValidate?.length, 1);
});

test('a root-only child collection does not get a required slug it cannot seed', () => {
  const RootOnly: CollectionConfig = {
    slug: 'faqs',
    fields: [{ name: 'question', type: 'text', required: true }],
  };
  const contracted = groupChildContract(RootOnly);
  assert.equal(
    contracted.fields.some((field) => 'name' in field && field.name === 'slug'),
    false,
  );
  assert.ok(contracted.hooks?.afterChange?.length, 'root-only child lost cache hooks');

  // The real root-only presets used by the seamstress seed stay slug-free, so
  // their seed creates keep passing required-field validation.
  for (const collection of [Faqs, Testimonials]) {
    assert.equal(
      groupChildContract(collection).fields.some(
        (field) => 'name' in field && field.name === 'slug',
      ),
      false,
      `${collection.slug} should not gain a required slug`,
    );
  }
  assert.ok(
    groupChildContract(Services).fields.some(
      (field) => 'name' in field && field.name === 'slug',
    ),
    'a title-bearing child should gain the slug contract',
  );
});

test('a renamed group frees its old path in the page save hook', async () => {
  const hook = makeSlugHook('title');
  const result = await hook({
    data: { title: 'Posts' },
    originalDoc: null,
    req: {
      payload: {
        findGlobal: async () => ({
          contentRoutes: {
            posts: { enabled: true, label: 'Journal', singularLabel: 'Post', pluralLabel: 'Posts', slug: 'updates' },
          },
        }),
      },
    },
  } as any);
  assert.equal((result as any).slug, 'posts');
});

test('the landing contract preserves the site schema and does not duplicate cache hooks', () => {
  const existingHook = () => ({ keep: true });
  const global = groupLandingContract({
    ...PressPage,
    hooks: { afterChange: [existingHook] },
    access: { read: () => false },
  });

  assert.equal(global.fields, PressPage.fields);
  assert.equal(global.access?.read?.({} as any), false);
  assert.ok(global.hooks?.afterChange?.includes(existingHook));
  assert.ok(global.admin?.livePreview);
  assert.equal(global.custom?.generatedGroupLanding, true);
});

test('a declared group generates Settings, routes and reserved slugs', () => {
  configureSiteRuntime({
    pageSlug: 'articles',
    page: Articles,
    groups: [
      {
        key: 'press',
        page: PressPage,
        collection: Press,
        label: 'Press',
        singularLabel: 'Press item',
        pluralLabel: 'Press',
        slug: 'newsroom',
      },
    ],
  });

  try {
    const settings = createSettings(getSiteRuntime().groups);
    const tabs = settings.fields.find((field) => field.type === 'tabs') as any;
    const contentRoutes = tabs.tabs
      .flatMap((tab: any) => tab.fields)
      .find((field: any) => field.name === 'contentRoutes');
    const press = contentRoutes.fields.find((field: any) => field.name === 'press');
    assert.ok(press, 'Settings did not generate the press group');
    assert.equal(press.label, 'Press section');
    const pressSlug = press.fields.find((field: any) => field.name === 'slug');
    assert.equal(pressSlug.defaultValue, 'newsroom');
    // The incoming value is not whitelisted against itself or static routes.
    assert.match(String(pressSlug.validate('admin', { data: {} })), /already used/);
    assert.equal(pressSlug.validate('newsroom', { data: {} }), true);

    const routes = contentRoutesWithDefaults({
      contentRoutes: {
        press: {
          enabled: true,
          label: 'Press',
          singularLabel: 'Press item',
          pluralLabel: 'Press',
          slug: 'newsroom',
        },
      },
    });
    assert.equal(routes.press.slug, 'newsroom');
    assert.equal(sectionForSegment('newsroom', routes), 'press');
    assert.ok(reservedSectionSlugs({ press: { slug: 'newsroom' } }).has('newsroom'));
    assert.match(String(validatePageSlug('newsroom')), /reserved/);

    // A renamed group frees its old path and claims its new one.
    const renamed = contentRoutesWithDefaults({
      contentRoutes: {
        press: {
          enabled: true,
          label: 'Press',
          singularLabel: 'Press item',
          pluralLabel: 'Press',
          slug: 'updates',
        },
      },
    });
    assert.equal(validatePageSlug('newsroom', ['updates']), true);
    assert.match(String(validatePageSlug('updates', ['updates'])), /reserved/);

    // A custom-only group has no posts route; revalidation must still work.
    const plan = cmsCollectionRevalidationPlan('press', { slug: 'hello' }, renamed);
    assert.ok(plan.paths.includes('/updates'));
    assert.ok(plan.paths.includes('/updates/hello'));
  } finally {
    resetSiteRuntime();
  }
});

test('createPayloadConfig takes the page and group pairs instead of core defaults', async () => {
  const config = await createPayloadConfig({
    brand: 'Example',
    admin,
    db: {} as never,
    page: Articles,
    groupCollection: [
      {
        key: 'press',
        page: PressPage,
        collection: Press,
        label: 'Press',
        singularLabel: 'Press item',
        pluralLabel: 'Press',
        slug: 'newsroom',
      },
    ],
  });

  const collections = config.collections.map((collection) => String(collection.slug));
  assert.ok(collections.includes('articles'));
  assert.ok(collections.includes('press'));
  assert.ok(!collections.includes('pages'), 'core owned page schema was still included');
  assert.ok(!collections.includes('services'), 'core owned group schema was still included');

  const globals = config.globals.map((global) => String(global.slug));
  assert.ok(globals.includes('press-page'));
  assert.ok(!globals.includes('services-page'));

  const settings = config.globals.find((global) => global.slug === 'settings') as any;
  const tabs = settings.fields.find((field: any) => field.type === 'tabs');
  const routeFields = tabs.tabs
    .flatMap((tab: any) => tab.fields)
    .find((field: any) => field.name === 'contentRoutes').fields;
  assert.deepEqual(
    routeFields.map((field: any) => field.name),
    ['press'],
  );

  resetSiteRuntime();
});

test('every editable Settings field accepts macros', () => {
  configureSiteRuntime({
    pageSlug: 'pages',
    page: { slug: 'pages', fields: [] } as never,
    groups: [{ key: 'services', page: { slug: 'services-page', fields: [] } as never, collection: Services }],
  });

  try {
    const settings = createSettings(getSiteRuntime().groups);
    // The section slug and the canonical domain are machine-readable values,
    // not copy, so they stay plain text.
    const structural = new Set(['slug', 'domain']);

    const walk = (fields: any[], path: string) => {
      for (const field of fields) {
        if (!field) continue;
        const name = typeof field.name === 'string' ? field.name : '';
        if (field.type === 'tabs') {
          for (const tab of field.tabs ?? []) walk(tab.fields ?? [], path);
          continue;
        }
        if (field.type === 'text' || field.type === 'textarea') {
          // URL fields are validated hrefs, not copy, so they stay plain.
          if (structural.has(name) || field.custom?.urlField === true) continue;
          assert.equal(
            field.custom?.macroField,
            'token',
            `${path}${name} is not macro-aware`,
          );
        }
        if (Array.isArray(field.fields)) walk(field.fields, `${path}${name}.`);
      }
    };

    walk(settings.fields as any[], '');
  } finally {
    resetSiteRuntime();
  }
});
