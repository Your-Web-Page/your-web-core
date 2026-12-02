import assert from 'node:assert/strict';
import test from 'node:test';
import type { Block, CollectionConfig, GlobalConfig, Plugin } from 'payload';
import type { SiteDefinition } from '../src/site.js';
import { createPayloadConfig } from '../src/config.js';
import { generateSeoURL } from '../src/payload/plugins/seo.js';
import { validatePageSlug } from '../src/payload/fields/slug.js';
import { configureSiteRuntime } from '../src/payload/site-runtime.js';
import { registerSiteCollectionPaths } from '../src/payload/site-collection-paths.js';
import {
  assertExtensionSlugs,
  coreAdmin,
  coreAdminComponentDefaults,
  coreCollections,
  coreGlobals,
  mergeCollectionSlugs,
} from '../src/payload/site-defaults.js';
import { coreAdminComponents } from '../src/payload/components/paths.js';
import { linkField } from '../src/payload/fields/link.js';
import { pageLayoutField } from '../src/payload/fields/pageLayout.js';
import { Pages } from './fixtures/Pages.js';
import { Services } from './fixtures/Services.js';
import { Projects } from './fixtures/Projects.js';
import { Post } from './fixtures/Posts.js';
import { Faqs } from './fixtures/Faqs.js';
import { Testimonials } from './fixtures/Testimonials.js';
import {
  FaqsPage,
  PostsPage,
  ProjectsPage,
  ServicesPage,
  TestimonialsPage,
} from './fixtures/SectionPages.js';
import { configureFixtureSite } from './fixtures/site.js';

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

// The admin sidebar derives its section list from the declared site groups.
configureFixtureSite();

const Press: CollectionConfig = {
  slug: 'press',
  fields: [{ name: 'title', type: 'text', required: true }],
};

const PressPage: GlobalConfig = { slug: 'press-page', fields: [] };

/** Find the card grid in a built page layout, through Payload's tab wrapper. */
function pageLayoutCardGrid(config: any): any {
  const pages = config.collections.find((collection: any) => collection.slug === 'pages');
  const fields = (pages.fields as any[]).flatMap((field) =>
    field.type === 'tabs' ? field.tabs.flatMap((tab: any) => tab.fields) : [field],
  );
  const layout = fields.find((field: any) => field.name === 'layout');
  return layout.blocks.find((block: any) => block.slug === 'cardGrid');
}

/** Find a field by name anywhere in a field tree. */
function hasNestedField(fields: any[], name: string): boolean {
  return fields.some((field) => {
    if (field?.name === name) return true;
    if (Array.isArray(field?.fields) && hasNestedField(field.fields, name)) return true;
    if (Array.isArray(field?.tabs)) {
      return hasNestedField(
        field.tabs.flatMap((tab: any) => tab.fields ?? []),
        name,
      );
    }
    return false;
  });
}

/** Every collection a built internal-link field can point at. */
function internalLinkTargets(config: any): string[] {
  const targets = new Set<string>();
  const visit = (field: any) => {
    if (field?.type === 'relationship' && field.name === 'internal') {
      if (typeof field.relationTo === 'string') targets.add(field.relationTo);
      if (Array.isArray(field.relationTo)) {
        for (const slug of field.relationTo) targets.add(String(slug));
      }
    }
    if (Array.isArray(field?.tabs)) for (const tab of field.tabs) visit(tab);
    if (Array.isArray(field?.fields)) for (const child of field.fields) visit(child);
  };
  for (const global of config.globals ?? []) {
    for (const field of global.fields ?? []) visit(field);
  }
  return [...targets];
}

/** Read the card grid's source values as plain strings. */
function cardGridSourceValues(cardGrid: any): string[] {
  const source = cardGrid.fields.find((field: any) => field.name === 'source');
  return source.options.map((option: any) =>
    typeof option === 'string' ? option : option.value,
  );
}

/** Compare admin components by path; the section entry carries client props. */
function afterNavPaths(adminConfig: ReturnType<typeof coreAdmin>): string[] {
  return (adminConfig.components?.afterNavLinks ?? []).flatMap((component) => {
    if (!component) return [];
    return [typeof component === 'string' ? component : component.path];
  });
}

/** The page and group schema a real site must supply. */
const withSiteSchema = (site: Omit<SiteDefinition, 'page' | 'groupCollection'>): SiteDefinition => ({
  page: Pages,
  groupCollection: [
    { key: 'projects', page: ProjectsPage, collection: Projects, slug: 'from-the-shop' },
    { key: 'posts', page: PostsPage, collection: Post, slug: 'threads' },
    { key: 'services', page: ServicesPage, collection: Services, slug: 'services' },
    {
      key: 'testimonials',
      page: TestimonialsPage,
      collection: Testimonials,
      slug: 'kind-words',
    },
    { key: 'faqs', page: FaqsPage, collection: Faqs, slug: 'faqs' },
  ],
  ...site,
  // Taxonomies are site-owned; core no longer ships the content collections
  // these group fields point at.
  collections: [
    { slug: 'project-types', fields: [] } as never,
    { slug: 'post-categories', fields: [] } as never,
    { slug: 'testimonial-sources', fields: [] } as never,
    { slug: 'faq-categories', fields: [] } as never,
    ...(site.collections ?? []),
  ],
});

test('coreAdmin derives the title suffix from the site brand and keeps overrides', () => {
  const derived = coreAdmin({ brand: 'Example', admin });
  assert.equal(derived.meta?.titleSuffix, '- Example CMS');
  assert.deepEqual(derived.components?.beforeNavLinks, [
    coreAdminComponents.viewSiteLink,
  ]);
  assert.deepEqual(afterNavPaths(derived), [
    coreAdminComponents.clearAdminBarCache,
    coreAdminComponents.sectionsNavVisibility,
  ]);
  // The section entry passes the site's own groups to the client component.
  const visibility = derived.components?.afterNavLinks?.find(
    (component) =>
      Boolean(component) &&
      typeof component !== 'string' &&
      (component as { path?: string }).path === coreAdminComponents.sectionsNavVisibility,
  ) as { clientProps?: { groups?: any[] } } | undefined;
  assert.deepEqual(
    visibility?.clientProps?.groups?.map((group) => group.key),
    ['projects', 'posts', 'services', 'testimonials', 'faqs'],
  );
  const postsGroup = visibility?.clientProps?.groups?.find((group) => group.key === 'posts');
  assert.equal(postsGroup?.pageSlug, 'posts-page');
  assert.deepEqual(postsGroup?.related, ['post-categories']);
  assert.equal(
    coreAdmin({ brand: 'Example', admin: { importMap: { baseDir: process.cwd() } } }).user,
    'users',
  );

  const overridden = coreAdmin({
    brand: 'Example',
    admin: { ...admin, meta: { titleSuffix: '- Custom CMS' } },
  });
  assert.equal(overridden.meta?.titleSuffix, '- Custom CMS');
  assert.equal(derived.timezones?.defaultTimezone, 'UTC');
  assert.equal(derived.livePreview?.openByDefault, true);
  assert.equal(typeof derived.livePreview?.url, 'function');

  const customPreview = { url: () => '/preview', openByDefault: false };
  const withOverrides = coreAdmin({
    brand: 'Example',
    admin: {
      ...admin,
      timezones: { defaultTimezone: 'UTC', supportedTimezones: [{ label: 'UTC', value: 'UTC' }] },
      livePreview: customPreview,
    },
  });
  assert.equal(withOverrides.timezones?.defaultTimezone, 'UTC');
  assert.equal(withOverrides.livePreview, customPreview);

  const withComponents = coreAdmin({
    brand: 'Example',
    admin: {
      ...admin,
      components: {
        beforeNavLinks: ['@/admin/BrandNav#BrandNav'],
        afterNavLinks: ['@/admin/ExtraLink#ExtraLink'],
      },
    },
  });
  assert.deepEqual(withComponents.components?.beforeNavLinks, [
    '@/admin/BrandNav#BrandNav',
    ...coreAdminComponentDefaults.beforeNavLinks,
  ]);
  assert.deepEqual(afterNavPaths(withComponents), [
    coreAdminComponents.clearAdminBarCache,
    coreAdminComponents.sectionsNavVisibility,
    '@/admin/ExtraLink#ExtraLink',
  ]);
});

test('coreAdmin tolerates a declared group whose collection has no fields yet', () => {
  configureSiteRuntime({
    pageSlug: 'pages',
    groups: [
      {
        key: 'press',
        label: 'Press',
        page: { slug: 'press-page' } as never,
        collection: {} as never,
        slug: 'newsroom',
      },
    ],
  });

  try {
    const built = coreAdmin({ brand: 'Example', admin });
    const visibility = built.components?.afterNavLinks?.find(
      (component) =>
        Boolean(component) &&
        typeof component !== 'string' &&
        (component as { path?: string }).path === coreAdminComponents.sectionsNavVisibility,
    ) as { clientProps?: { groups?: any[] } } | undefined;

    assert.deepEqual(
      visibility?.clientProps?.groups?.map((group) => group.key),
      ['press'],
    );
    assert.deepEqual(visibility?.clientProps?.groups?.[0]?.related, []);
  } finally {
    configureFixtureSite();
  }
});

test('coreAdmin keeps shared sidebar components unique and supports opting out', () => {
  const oldSiteDefaults = coreAdmin({
    brand: 'Example',
    admin: {
      ...admin,
      components: {
        beforeNavLinks: [coreAdminComponents.viewSiteLink],
        afterNavLinks: [...coreAdminComponentDefaults.afterNavLinks],
      },
    },
  });
  assert.deepEqual(oldSiteDefaults.components?.beforeNavLinks, [
    coreAdminComponents.viewSiteLink,
  ]);
  // A site that already lists the shared components as bare paths must not
  // get a second copy of the section-visibility link.
  assert.equal(oldSiteDefaults.components?.afterNavLinks?.length, 2);
  assert.deepEqual(afterNavPaths(oldSiteDefaults), [
    coreAdminComponents.clearAdminBarCache,
    coreAdminComponents.sectionsNavVisibility,
  ]);

  const customChrome = coreAdmin({
    brand: 'Example',
    useCoreAdminDefaults: false,
    admin: {
      ...admin,
      components: {
        beforeNavLinks: ['@/admin/CustomNav#CustomNav'],
      },
    },
  });
  assert.deepEqual(customChrome.components?.beforeNavLinks, [
    '@/admin/CustomNav#CustomNav',
  ]);
  assert.deepEqual(customChrome.components?.afterNavLinks, []);
});

test('mergeCollectionSlugs appends site additions once, in core-first order', () => {
  assert.deepEqual(mergeCollectionSlugs(['pages', 'posts'], ['press', 'pages']), [
    'pages',
    'posts',
    'press',
  ]);
});

test('createPayloadConfig assembles the standard backend without site schema boilerplate', async () => {
  const config = await createPayloadConfig(withSiteSchema({
    brand: 'Example',
    admin,
    db: {} as never,
  }));

  const slugs = config.collections.map((collection) => String(collection.slug));
  for (const collection of coreCollections) {
    assert.ok(slugs.includes(collection.slug), `missing core collection ${collection.slug}`);
  }
  // Plugins append their own collections after the site's schema.
  assert.ok(slugs.length > coreCollections.length);
  assert.ok(config.globals.some((global) => global.slug === 'settings'));
  assert.ok((config.plugins?.length ?? 0) >= 6);
  assert.ok(!slugs.includes('subscribers'), 'publishing subscriber collection returned');
  assert.ok(
    !config.globals.some((global) => String(global.slug) === 'social-integration'),
    'publishing social global returned',
  );
  assert.equal(
    Array.isArray(config.jobs?.autoRun) ? config.jobs.autoRun[0]?.queue : undefined,
    'default',
    'scheduled draft publishing needs a jobs autoRun worker',
  );
});

test('a site without the content pack still gets a valid page layout', async () => {
  try {
    const config = await createPayloadConfig({
      brand: 'Example',
      admin,
      db: {} as never,
      page: { slug: 'pages', fields: [pageLayoutField] },
      groupCollection: [
        { key: 'press', page: PressPage, collection: Press, slug: 'newsroom' },
      ],
    });

    const pages = config.collections.find((collection) => collection.slug === 'pages')!;
    // Payload normalizes a page's main fields into tabs at build time.
    const fields = (pages.fields as any[]).flatMap((field) =>
      field.type === 'tabs' ? field.tabs.flatMap((tab: any) => tab.fields) : [field],
    );
    const layout = fields.find((field: any) => field.name === 'layout')!;
    const cardGrid = layout.blocks.find((block: any) => block.slug === 'cardGrid');
    const source = cardGrid.fields.find((field: any) => field.name === 'source');
    const values = source.options.map((option: any) =>
      typeof option === 'string' ? option : option.value,
    );

    // A press-only site keeps the generic sources but gets no relationship to
    // a collection it did not declare.
    assert.deepEqual(values, ['process', 'custom']);
    assert.equal(
      cardGrid.fields.some((field: any) => field.name === 'selectedServices'),
      false,
    );
    // System and plugin collections are never link targets.
    assert.deepEqual(internalLinkTargets(config), ['pages', 'press']);
  } finally {
    configureFixtureSite();
  }
});

test('every declared content group keeps its page-layout targets', async () => {
  try {
    const config = await createPayloadConfig(
      withSiteSchema({
        brand: 'Example',
        admin,
        db: {} as never,
      }),
    );
    const cardGrid = pageLayoutCardGrid(config);

    assert.deepEqual(cardGridSourceValues(cardGrid), [
      'services',
      'projects',
      'posts',
      'faqs',
      'testimonials',
      'process',
      'custom',
    ]);
    for (const name of [
      'selectedServices',
      'selectedProjects',
      'selectedPosts',
      'selectedFaqs',
      'selectedTestimonials',
    ]) {
      assert.ok(cardGrid.fields.some((field: any) => field.name === name), name);
    }
    // The card grid's own controls survive the rebase.
    assert.ok(cardGrid.fields.some((field: any) => field.name === 'limit'));
    assert.ok(hasNestedField(cardGrid.fields, 'cards'));
    assert.deepEqual(internalLinkTargets(config), [
      'pages',
      'projects',
      'posts',
      'services',
      'testimonials',
      'faqs',
    ]);
  } finally {
    configureFixtureSite();
  }
});

test('a collection declared without a group keeps its page-layout target', async () => {
  const Services: CollectionConfig = {
    slug: 'services',
    fields: [{ name: 'title', type: 'text', required: true }],
  };

  try {
    const config = await createPayloadConfig({
      brand: 'Example',
      admin,
      db: {} as never,
      page: { slug: 'pages', fields: [pageLayoutField] },
      groupCollection: [],
      collections: [Services],
    });
    const cardGrid = pageLayoutCardGrid(config);
    const values = cardGridSourceValues(cardGrid);

    assert.ok(values.includes('services'));
    assert.ok(cardGrid.fields.some((field: any) => field.name === 'selectedServices'));
  } finally {
    configureFixtureSite();
  }
});

test('a site extension keeps its page-layout additions', async () => {
  const Testimonial: CollectionConfig = {
    slug: 'testimonials',
    fields: [{ name: 'title', type: 'text', required: true }],
  };
  const extendCollections = (collections: CollectionConfig[]): CollectionConfig[] =>
    collections.map((collection) => {
      if (collection.slug !== 'pages') return collection;
      return {
        ...collection,
        fields: collection.fields.map((field) => {
          if (!('name' in field) || field.name !== 'layout' || !('blocks' in field)) {
            return field;
          }
          const layout = field as any;
          return {
            ...layout,
            blocks: (layout.blocks ?? []).map((block: any) => {
              if (block.slug !== 'cardGrid') return block;
              const fields = block.fields.map((child: any) =>
                child.name === 'source'
                  ? { ...child, options: [...child.options, 'featured'] }
                  : child,
              );
              return {
                ...block,
                fields: [
                  ...fields,
                  {
                    name: 'selectedFeatured',
                    type: 'relationship',
                    relationTo: 'testimonials',
                  },
                ],
              };
            }),
          };
        }),
      };
    });

  try {
    const config = await createPayloadConfig({
      brand: 'Example',
      admin,
      db: {} as never,
      page: { slug: 'pages', fields: [pageLayoutField] },
      groupCollection: [],
      collections: [Testimonial],
      extendCollections,
    });
    const cardGrid = pageLayoutCardGrid(config);
    const values = cardGridSourceValues(cardGrid);

    assert.ok(values.includes('featured'));
    assert.ok(values.includes('testimonials'));
    assert.ok(values.includes('process'));
    assert.ok(values.includes('custom'));
    assert.ok(cardGrid.fields.some((field: any) => field.name === 'selectedFeatured'));
  } finally {
    configureFixtureSite();
  }
});

test('a schema plugin ordered after core still gets a valid page layout', async () => {
  const dropServices: Plugin = (incoming) => ({
    ...incoming,
    collections: (incoming.collections ?? []).filter(
      (collection) => collection.slug !== 'services',
    ),
  });
  dropServices.order = 100;

  try {
    const config = await createPayloadConfig(
      withSiteSchema({
        brand: 'Example',
        admin,
        db: {} as never,
        schemaPlugins: [dropServices],
      }),
    );
    const cardGrid = pageLayoutCardGrid(config);
    const values = cardGridSourceValues(cardGrid);

    assert.equal(values.includes('services'), false);
    assert.equal(
      cardGrid.fields.some((field: any) => field.name === 'selectedServices'),
      false,
    );
    assert.equal(internalLinkTargets(config).includes('services'), false);
  } finally {
    configureFixtureSite();
  }
});

test('a site extension that drops a content collection is honoured', async () => {
  try {
    const config = await createPayloadConfig(
      withSiteSchema({
        brand: 'Example',
        admin,
        db: {} as never,
        extendCollections: (collections) =>
          collections.filter((collection) => collection.slug !== 'services'),
      }),
    );
    const cardGrid = pageLayoutCardGrid(config);
    const values = cardGridSourceValues(cardGrid);

    assert.equal(values.includes('services'), false);
    assert.equal(
      cardGrid.fields.some((field: any) => field.name === 'selectedServices'),
      false,
    );
    assert.deepEqual(internalLinkTargets(config), [
      'pages',
      'projects',
      'posts',
      'testimonials',
      'faqs',
    ]);
  } finally {
    configureFixtureSite();
  }
});

test('a site link field keeps its explicit targets', async () => {
  try {
    const restricted = linkField({ name: 'restrictedLink', collections: ['pages'] });
    const config = await createPayloadConfig(
      withSiteSchema({
        brand: 'Example',
        admin,
        db: {} as never,
        globals: [{ slug: 'restricted', fields: [restricted] }],
      }),
    );
    const global = config.globals.find((item) => String(item.slug) === 'restricted')!;
    const fields = (global.fields as any[]).flatMap((field) =>
      field.type === 'tabs' ? field.tabs.flatMap((tab: any) => tab.fields) : [field],
    );
    const link = fields.find((field: any) => field.name === 'restrictedLink');
    const internal = link.fields.find((child: any) => child.name === 'internal');

    assert.deepEqual(internal.relationTo, ['pages']);
  } finally {
    configureFixtureSite();
  }
});

test('a relationship with no targets left is removed', async () => {
  const dropServices: Plugin = (incoming) => ({
    ...incoming,
    collections: (incoming.collections ?? [])
      .filter((collection) => collection.slug !== 'services')
      .map((collection) =>
        collection.slug === 'pages'
          ? {
              ...collection,
              fields: [
                ...collection.fields,
                {
                  name: 'serviceRef',
                  type: 'relationship',
                  relationTo: ['services'],
                } as any,
              ],
            }
          : collection,
      ),
  });
  dropServices.order = 100;

  try {
    const config = await createPayloadConfig(
      withSiteSchema({
        brand: 'Example',
        admin,
        db: {} as never,
        schemaPlugins: [dropServices],
      }),
    );
    const pages = config.collections.find((collection) => collection.slug === 'pages')!;
    const fields = (pages.fields as any[]).flatMap((field) =>
      field.type === 'tabs' ? field.tabs.flatMap((tab: any) => tab.fields) : [field],
    );

    assert.equal(fields.some((field: any) => field.name === 'serviceRef'), false);
  } finally {
    configureFixtureSite();
  }
});

test('extension slugs must point at real site collections and globals', () => {
  assert.doesNotThrow(() =>
    assertExtensionSlugs({ searchCollections: ['press'] }, [
      ...coreCollections,
      { slug: 'press', fields: [] },
    ], coreGlobals),
  );
  assert.throws(
    () => assertExtensionSlugs({ searchCollections: ['pres'] }, coreCollections, coreGlobals),
    /unknown collection "pres"/,
  );
  assert.throws(
    () => assertExtensionSlugs({ seoGlobals: ['announcement'] }, coreCollections, coreGlobals),
    /unknown global "announcement"/,
  );
  assert.throws(
    () =>
      assertExtensionSlugs(
        { seoCollections: ['press'] },
        [...coreCollections, { slug: 'press', fields: [] }],
        coreGlobals,
      ),
    /no resolveSeoURL/,
  );
  assert.doesNotThrow(() =>
    assertExtensionSlugs(
      { seoCollections: ['press'], resolveSeoURL: () => 'https://example.com/press' },
      [...coreCollections, { slug: 'press', fields: [] }],
      coreGlobals,
    ),
  );
});

test('createPayloadConfig rejects an unknown extension slug at build time', async () => {
  await assert.rejects(
    async () =>
      createPayloadConfig(withSiteSchema({
        brand: 'Example',
        admin,
        db: {} as never,
        searchCollections: ['pres'],
      })),
    /unknown collection "pres"/,
  );
});

test('createPayloadConfig rejects a declared taxonomy that is not registered', async () => {
  await assert.rejects(
    async () =>
      createPayloadConfig({
        brand: 'Example',
        admin,
        db: {} as never,
        page: Pages,
        groupCollection: [
          {
            key: 'projects',
            page: ProjectsPage,
            collection: Projects,
            slug: 'from-the-shop',
            taxonomies: [{ slug: 'project-types', fields: [] } as never],
          },
        ],
        collections: [],
      }),
    /projects -> project-types/,
  );
});

test('createPayloadConfig accepts a taxonomy added by a schema plugin', async () => {
  const addProjectTypes: Plugin = (config) => ({
    ...config,
    collections: [
      ...(config.collections ?? []),
      { slug: 'project-types', fields: [] } as never,
    ],
  });

  const config = await createPayloadConfig({
    brand: 'Example',
    admin,
    db: {} as never,
    page: Pages,
    groupCollection: [
      {
        key: 'projects',
        page: ProjectsPage,
        collection: Projects,
        slug: 'from-the-shop',
        taxonomies: [{ slug: 'project-types', fields: [] } as never],
      },
    ],
    collections: [],
    schemaPlugins: [addProjectTypes],
  });

  assert.ok(
    config.collections.some((collection) => String(collection.slug) === 'project-types'),
  );
});

test('a site SEO URL resolver runs before core URL generation', async () => {
  const url = await generateSeoURL({
    collectionSlug: 'press',
    doc: { slug: 'launch' },
    origin: 'https://example.com',
    req: { payload: {} } as never,
    resolveURL: ({ collectionSlug, doc, origin }) =>
      collectionSlug === 'press' ? `${origin}/press/${doc?.slug}` : undefined,
  });
  assert.equal(url, 'https://example.com/press/launch');
});

test('siteCollections are generated, reserved and wired into SEO and redirects', async () => {
  let redirectTargets: string[] = [];
  let pressFields: Array<string | undefined> = [];
  const collectFieldNames = (fields: any[]): Array<string | undefined> => {
    const names: Array<string | undefined> = [];
    const visit = (items: any[]) => {
      for (const field of items) {
        names.push(field.name);
        if (Array.isArray(field.tabs)) for (const tab of field.tabs) visit(tab.fields ?? []);
        if (Array.isArray(field.fields)) visit(field.fields);
      }
    };
    visit(fields);
    return names;
  };
  const relationTargets = (fields: any[]): string[] => {
    const targets: string[] = [];
    const visit = (field: any) => {
      if (typeof field.relationTo === 'string') targets.push(field.relationTo);
      if (Array.isArray(field.relationTo)) targets.push(...field.relationTo);
      if (Array.isArray(field.tabs)) for (const tab of field.tabs) visit(tab);
      if (Array.isArray(field.fields)) for (const child of field.fields) visit(child);
    };
    for (const field of fields) visit(field);
    return targets;
  };
  const inspect: Plugin = (incoming) => {
    redirectTargets = relationTargets(
      incoming.collections?.find((collection) => collection.slug === 'redirects')?.fields ?? [],
    );
    pressFields = collectFieldNames(
      incoming.collections?.find((collection) => collection.slug === 'press')?.fields ?? [],
    );
    return incoming;
  };

  const config = await createPayloadConfig(withSiteSchema({
    brand: 'Example',
    admin,
    db: {} as never,
    siteCollections: [
      { slug: 'press', label: 'Press', path: '/press' },
      { slug: 'galleries', label: 'Galleries', singularLabel: 'Gallery', path: '/galleries' },
    ],
    plugins: [inspect],
  }));

  assert.ok(
    config.collections.some((collection) => String(collection.slug) === 'press'),
  );
  assert.ok(
    config.collections.some((collection) => String(collection.slug) === 'galleries'),
  );
  assert.ok(pressFields.includes('meta'));
  assert.ok(redirectTargets.includes('press'));
  assert.match(String(validatePageSlug('press')), /reserved/);
  registerSiteCollectionPaths([]);
});

test('createPayloadConfig accepts typed site collections, globals and plugin coverage', async () => {
  const press: CollectionConfig = {
    slug: 'press',
    fields: [{ name: 'title', type: 'text', required: true }],
  };
  const announcements: GlobalConfig = {
    slug: 'announcements',
    fields: [{ name: 'message', type: 'text' }],
  };
  const pluginCollection: CollectionConfig = {
    slug: 'plugin-owned',
    fields: [{ name: 'note', type: 'text' }],
  };
  const siteBanner: Block = {
    slug: 'siteBanner',
    fields: [{ name: 'message', type: 'text' }],
  };
  const fieldNames = (configWithFields: {
    fields: CollectionConfig['fields'];
  }): Array<string | undefined> => {
    const names: Array<string | undefined> = [];
    const visit = (fields: any[]) => {
      for (const field of fields) {
        names.push(field.name);
        if (Array.isArray(field.tabs)) for (const tab of field.tabs) visit(tab.fields ?? []);
        if (Array.isArray(field.fields)) visit(field.fields);
      }
    };
    visit(configWithFields.fields as any[]);
    return names;
  };
  const relationTargets = (fields: any[]): string[] => {
    const targets: string[] = [];
    const visit = (field: any) => {
      if (typeof field.relationTo === 'string') targets.push(field.relationTo);
      if (Array.isArray(field.relationTo)) targets.push(...field.relationTo);
      if (Array.isArray(field.tabs)) for (const tab of field.tabs) visit(tab);
      if (Array.isArray(field.fields)) for (const child of field.fields) visit(child);
    };
    for (const field of fields) visit(field);
    return targets;
  };
  const capture: {
    current: null | {
      pages: Array<string | undefined>;
      press: Array<string | undefined>;
      settings: Array<string | undefined>;
      announcements: Array<string | undefined>;
      redirectTargets: string[];
      pressHooks: number;
      pluginOwnedHooks: number;
      blocks: string[];
    };
  } = { current: null };
  const blockSlugs = (fields: any[]): string[] => {
    const slugs: string[] = [];
    const visit = (field: any) => {
      if (field.type === 'blocks') slugs.push(...(field.blocks ?? []).map((block: any) => block.slug));
      if (Array.isArray(field.tabs)) for (const tab of field.tabs) visit(tab);
      if (Array.isArray(field.fields)) for (const child of field.fields) visit(child);
    };
    for (const field of fields) visit(field);
    return slugs;
  };
  const schemaPlugin: Plugin = (incoming) => ({
    ...incoming,
    collections: [...(incoming.collections ?? []), pluginCollection],
  });
  const probePlugin: Plugin = (incoming) => {
    const incomingCollections = incoming.collections ?? [];
    const incomingGlobals = incoming.globals ?? [];
    const hookCount = (slug: string) =>
      Object.values(
        incomingCollections.find((collection) => collection.slug === slug)?.hooks ?? {},
      ).reduce<number>(
        (count, hooks) => count + (Array.isArray(hooks) ? hooks.length : 0),
        0,
      );
    capture.current = {
      pages: fieldNames(incomingCollections.find((collection) => collection.slug === 'pages')!),
      press: fieldNames(incomingCollections.find((collection) => collection.slug === 'press')!),
      settings: fieldNames(incomingGlobals.find((global) => global.slug === 'settings')!),
      announcements: fieldNames(
        incomingGlobals.find((global) => global.slug === 'announcements')!,
      ),
      redirectTargets: relationTargets(
        incomingCollections.find((collection) => collection.slug === 'redirects')?.fields ?? [],
      ),
      pressHooks: hookCount('press'),
      pluginOwnedHooks: hookCount('plugin-owned'),
      blocks: blockSlugs(incomingCollections.find((collection) => collection.slug === 'pages')!.fields),
    };
    return incoming;
  };

  const config = await createPayloadConfig(withSiteSchema({
    brand: 'Example',
    admin,
    db: {} as never,
    collections: [press],
    globals: [announcements],
    blocks: [siteBanner],
    schemaPlugins: [schemaPlugin],
    plugins: [probePlugin],
    payloadConfig: { defaultDepth: 4 },
    redirectCollections: ['press'],
    searchCollections: ['press', 'plugin-owned'],
    seoCollections: ['press'],
    seoGlobals: ['announcements'],
    resolveSeoURL: ({ origin, collectionSlug }) =>
      collectionSlug === 'press' ? `${origin}/news` : undefined,
    extendCollections: (collections) =>
      collections.map((collection) =>
        collection.slug === 'pages'
          ? {
              ...collection,
              fields: [...collection.fields, { name: 'siteNote', type: 'text' }],
            }
          : collection,
      ),
    extendGlobals: (globals) =>
      globals.map((global) =>
        global.slug === 'settings'
          ? {
              ...global,
              fields: [...global.fields, { name: 'siteMessage', type: 'text' }],
            }
          : global,
      ),
  }));

  const collectionSlugs = config.collections.map((collection) => String(collection.slug));
  const globalSlugs = config.globals.map((global) => String(global.slug));
  assert.equal(
    new Set(globalSlugs).size,
    globalSlugs.length,
    `duplicate globals: ${globalSlugs.join(', ')}`,
  );
  assert.equal(
    globalSlugs.filter((slug) => slug === 'settings').length,
    1,
    'Settings must be generated once from the site groups',
  );
  assert.ok(collectionSlugs.includes('press'));
  assert.ok(collectionSlugs.includes('plugin-owned'));
  assert.ok(globalSlugs.includes('announcements'));
  for (const collection of coreCollections) {
    assert.ok(collectionSlugs.includes(collection.slug));
  }
  for (const global of coreGlobals) {
    assert.ok(globalSlugs.includes(String(global.slug)));
  }

  const observed = capture.current;
  assert.ok(observed, 'the site plugin should see the assembled config');
  assert.ok(
    observed.pages.includes('siteNote'),
    `pages: ${JSON.stringify(observed.pages)}`,
  );
  assert.ok(observed.pages.includes('title'));
  assert.ok(observed.settings.includes('siteMessage'));
  assert.ok(observed.announcements.includes('meta'));
  assert.ok(observed.press.includes('meta'));
  assert.ok(observed.press.includes('title'));
  assert.ok(observed.redirectTargets.includes('press'));
  assert.ok(observed.pressHooks > 0);
  assert.ok(observed.pluginOwnedHooks > 0);
  assert.ok(observed.blocks.includes('siteBanner'));
  assert.equal(config.defaultDepth, 4);
  assert.ok(collectionSlugs.includes('search'));
  assert.ok(collectionSlugs.includes('redirects'));

  const search = config.collections.find((collection) => collection.slug === 'search');
  const readSearch = search?.access?.read;
  assert.equal(typeof readSearch, 'function');
  const accessArgs = (user: unknown) =>
    ({ req: { user, payload: { config: { baseAccess: undefined } } } }) as never;
  assert.equal(await readSearch?.(accessArgs(null)), false);
  assert.equal(await readSearch?.(accessArgs({ id: 'admin-1' })), true);
});
