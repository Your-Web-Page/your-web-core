import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CMS_METADATA_REVALIDATE_PATHS,
  cmsCollectionRevalidationPlan,
  cmsGlobalRevalidationPlan,
  cmsMacroRevalidationPlan,
  isCmsCacheInvalidationSuppressed,
  withCmsCacheInvalidationSuppressed,
} from '../src/lib/cache/cms-cache.js';
import {
  configureSiteRuntime,
  getSiteRuntime,
  resetSiteRuntime,
} from '../src/payload/site-runtime.js';
import { contentRoutesWithDefaults } from '../src/lib/routing/content-routes';
import { configureFixtureSite } from './fixtures/site.js';

// The shared fixture declares every group plus the taxonomy relationships the
// real schemas have; a taxonomy edit only clears a section because of them.
configureFixtureSite();

const routes = contentRoutesWithDefaults(null);

const metadata = [...CMS_METADATA_REVALIDATE_PATHS];
const sectionGlobals = getSiteRuntime().groups.map((group) => `global-${group.pageSlug}`);

test('macro invalidation clears every cached reader that can contain a macro', () => {
  const plan = cmsMacroRevalidationPlan();

  for (const tag of [
    'collection-macros',
    'collection-pages',
    'collection-services',
    'collection-projects',
    'collection-posts',
    'collection-post-categories',
    'collection-faqs',
    'collection-testimonials',
    'global-settings',
    'global-navigation',
    'global-footer',
    'site-sitemap',
    ...sectionGlobals,
  ]) {
    assert.ok(plan.tags.includes(tag), `missing macro cache tag ${tag}`);
  }

  assert.equal(plan.layout, true);
  assert.deepEqual(plan.paths, metadata);
  assert.equal(new Set(plan.tags).size, plan.tags.length);
});

test('macro invalidation covers every section landing-page global exactly once', () => {
  const plan = cmsMacroRevalidationPlan();
  const sectionTags = plan.tags.filter((tag) => tag.endsWith('-page'));

  assert.deepEqual(new Set(sectionTags), new Set(sectionGlobals));
  assert.equal(sectionTags.length, sectionGlobals.length);
});

test('Settings saves clear macro links as well as the Settings cache', () => {
  const settings = cmsGlobalRevalidationPlan('settings');
  const macros = cmsMacroRevalidationPlan();

  assert.deepEqual(settings, macros);
  assert.ok(settings.tags.includes('global-settings'));
  assert.ok(settings.tags.includes('collection-macros'));
  assert.ok(settings.tags.includes('collection-post-categories'));
  assert.equal(settings.layout, true);
});

test('a navigation save only clears navigation and shared metadata', () => {
  const plan = cmsGlobalRevalidationPlan('navigation');

  assert.deepEqual(plan.tags, ['global-navigation']);
  assert.deepEqual(plan.paths, metadata);
  assert.equal(plan.layout, true);
  assert.ok(!plan.tags.includes('collection-macros'));
});


test('a service edit clears its detail page, landing page, every sitemap and metadata', () => {
  const plan = cmsCollectionRevalidationPlan(
    'services',
    { slug: 'tailoring' },
    routes,
  );

  assert.deepEqual(plan.tags, ['collection-services', 'site-sitemap']);
  assert.equal(plan.layout, false);
  for (const path of [
    '/services',
    '/services/tailoring',
    '/projects-sitemap.xml',
    '/posts-sitemap.xml',
    '/services-sitemap.xml',
    '/testimonials-sitemap.xml',
    '/faq-sitemap.xml',
    '/posts-news-sitemap.xml',
    ...metadata,
  ]) {
    assert.ok(plan.paths.includes(path), `missing service cache path ${path}`);
  }
  assert.equal(new Set(plan.paths).size, plan.paths.length);
});

test('a renamed project clears both the old and new public URLs', () => {
  const plan = cmsCollectionRevalidationPlan(
    'projects',
    { slug: 'new-dress' },
    routes,
    { slug: 'old-dress' },
  );

  assert.ok(plan.paths.includes('/projects/new-dress'));
  assert.ok(plan.paths.includes('/projects/old-dress'));
  assert.ok(plan.paths.includes('/projects'));
});

test('post-category edits clear populated Posts and the Posts landing page', () => {
  const plan = cmsCollectionRevalidationPlan(
    'post-categories',
    { slug: 'alterations' },
    routes,
  );

  assert.deepEqual(plan.tags, ['collection-post-categories', 'collection-posts', 'site-sitemap']);
  assert.ok(plan.paths.includes('/posts'));
});

test('project-type edits clear populated Projects', () => {
  const plan = cmsCollectionRevalidationPlan(
    'project-types',
    { slug: 'bridal' },
    routes,
  );

  assert.deepEqual(plan.tags, ['collection-project-types', 'collection-projects', 'site-sitemap']);
  assert.ok(plan.paths.includes('/projects'));
});

test('testimonial-source edits clear populated testimonials', () => {
  const plan = cmsCollectionRevalidationPlan(
    'testimonial-sources',
    { slug: 'google' },
    routes,
  );

  assert.deepEqual(plan.tags, [
    'collection-testimonial-sources',
    'collection-testimonials',
    'site-sitemap',
  ]);
  assert.ok(plan.paths.includes('/testimonials'));
});

test('FAQ-category edits clear populated FAQ groups', () => {
  const plan = cmsCollectionRevalidationPlan(
    'faq-categories',
    { slug: 'pricing' },
    routes,
  );

  assert.deepEqual(plan.tags, ['collection-faq-categories', 'collection-faqs', 'site-sitemap']);
  assert.ok(plan.paths.includes('/faq'));
});

test('page edits clear the page path, including the home shortcut', () => {
  const home = cmsCollectionRevalidationPlan('pages', { slug: 'home' }, routes);
  const nested = cmsCollectionRevalidationPlan('pages', { slug: 'about/team' }, routes);

  assert.ok(home.paths.includes('/'));
  assert.ok(nested.paths.includes('/about/team'));
  assert.ok(!home.paths.includes('/home'));
});

test('collection plans include every published page that renders the collection', () => {
  const plan = cmsCollectionRevalidationPlan(
    'services',
    undefined,
    routes,
    undefined,
    ['/', '/about', '/services'],
  );

  assert.ok(plan.paths.includes('/'));
  assert.ok(plan.paths.includes('/about'));
  assert.equal(plan.paths.filter((path) => path === '/services').length, 1);
});

test('custom Settings routes drive detail and sitemap cache paths', () => {
  const custom = contentRoutesWithDefaults({
    contentRoutes: {
      projects: { label: 'Our Work', slug: 'our-work' },
      posts: { label: 'Journal', slug: 'threads' },
      services: { label: 'Offerings', slug: 'offerings' },
      testimonials: { label: 'Reviews', slug: 'reviews' },
      faqs: { label: 'Questions', slug: 'questions' },
    },
  });
  const plan = cmsCollectionRevalidationPlan('posts', { slug: 'spring' }, custom);

  assert.ok(plan.paths.includes('/threads'));
  assert.ok(plan.paths.includes('/threads/spring'));
  assert.ok(plan.paths.includes('/threads-sitemap.xml'));
  assert.ok(plan.paths.includes('/threads-news-sitemap.xml'));
  assert.ok(plan.paths.includes('/our-work-sitemap.xml'));
  assert.ok(!plan.paths.includes('/posts-sitemap.xml'));
});

test('disabled sections still have their sitemap and landing paths cleared', () => {
  const custom = contentRoutesWithDefaults({
    contentRoutes: {
      ...routes,
      services: { ...routes.services, enabled: false },
    },
  });
  const plan = cmsCollectionRevalidationPlan('services', { slug: 'tailoring' }, custom);

  assert.ok(plan.paths.includes('/services'));
  assert.ok(plan.paths.includes('/services/tailoring'));
  assert.ok(plan.paths.includes('/services-sitemap.xml'));
});

test('malformed documents do not create bogus cache paths', () => {
  const plan = cmsCollectionRevalidationPlan('services', { title: 'No slug' }, routes, null);

  assert.ok(!plan.paths.some((path) => path.includes('undefined')));
  assert.ok(!plan.paths.some((path) => path === '/services/null'));
});

test('media changes clear sitemap and metadata surfaces without inventing a detail URL', () => {
  const plan = cmsCollectionRevalidationPlan('media', { id: 'image-1', filename: 'hero.jpg' }, routes);

  assert.deepEqual(plan.tags, ['collection-media', 'site-sitemap']);
  assert.equal(plan.layout, false);
  for (const path of metadata) assert.ok(plan.paths.includes(path));
  assert.ok(plan.paths.includes('/projects-sitemap.xml'));
  assert.ok(!plan.paths.some((path) => path.includes('hero.jpg')));
});

test('every collection write clears the static and dynamic metadata surfaces', () => {
  for (const slug of [
    'pages',
    'services',
    'projects',
    'posts',
    'post-categories',
    'project-types',
    'faqs',
    'faq-categories',
    'testimonials',
    'testimonial-sources',
    'media',
  ]) {
    const plan = cmsCollectionRevalidationPlan(slug, undefined, routes);
    for (const path of metadata) {
      assert.ok(plan.paths.includes(path), `${slug} did not clear ${path}`);
    }
  }
});

test('the full sitemap tag is present for every collection change', () => {
  for (const slug of ['pages', 'services', 'projects', 'posts', 'faqs', 'testimonials']) {
    assert.ok(
      cmsCollectionRevalidationPlan(slug, undefined, routes).tags.includes('site-sitemap'),
      `${slug} did not clear site-sitemap`,
    );
  }
});

test('production builds and startup migrations never clear the built cache', async () => {
  const previousPhase = process.env.NEXT_PHASE;

  try {
    delete process.env.NEXT_PHASE;
    assert.equal(isCmsCacheInvalidationSuppressed(), false);

    let suppressedDuringStartup = false;
    await withCmsCacheInvalidationSuppressed(async () => {
      suppressedDuringStartup = isCmsCacheInvalidationSuppressed();
    });
    assert.equal(suppressedDuringStartup, true);
    assert.equal(isCmsCacheInvalidationSuppressed(), false);

    process.env.NEXT_PHASE = 'phase-production-build';
    assert.equal(isCmsCacheInvalidationSuppressed(), true);
  } finally {
    if (previousPhase === undefined) delete process.env.NEXT_PHASE;
    else process.env.NEXT_PHASE = previousPhase;
  }
});

test('macro invalidation includes custom group landing pages configured after import', () => {
  configureSiteRuntime({
    pageSlug: 'pages',
    groups: [
      {
        key: 'press',
        page: { slug: 'press-page' } as never,
        collection: { slug: 'press', fields: [] } as never,
        slug: 'newsroom',
      },
    ],
  });
  try {
    const plan = cmsMacroRevalidationPlan();
    assert.ok(plan.tags.includes('global-press-page'));
    // The group's own entries must clear too, not only its landing page.
    assert.ok(plan.tags.includes('collection-press'));
  } finally {
    resetSiteRuntime();
    configureFixtureSite();
  }
});

test('cache plans never duplicate a tag or path', () => {
  const plans = [
    cmsMacroRevalidationPlan(),
    cmsGlobalRevalidationPlan('settings'),
    cmsGlobalRevalidationPlan('footer'),
    cmsCollectionRevalidationPlan(
      'projects',
      { slug: 'same' },
      routes,
      { slug: 'previous' },
      ['/about', '/about'],
    ),
  ];

  for (const plan of plans) {
    assert.equal(new Set(plan.tags).size, plan.tags.length);
    assert.equal(new Set(plan.paths).size, plan.paths.length);
  }
});
