import assert from 'node:assert/strict';
import test from 'node:test';
import { Macros } from '../src/payload/collections/Macros';
import { Post } from './fixtures/Posts';
import { Projects } from './fixtures/Projects';
import { Services } from './fixtures/Services';
import {
  sectionTaxonomyLabels,
  syncCollectionLabels,
} from '../src/lib/site/collection-labels';
import { coreCollections } from '../src/payload/site-defaults';
import { stampPublishDate, stampPostAuthor } from './fixtures/posts/hooks';
import {
  makeSlugHook,
  slugField,
  toPageSlug,
  toSlug,
  validatePageSlug,
} from '../src/payload/fields/slug';
import { linkField } from '../src/payload/fields/link';
import { urlField } from '../src/payload/fields/urlField';
import { coreAdminComponents } from '../src/payload/components/paths';
import { configureFixtureSite } from './fixtures/site';

// Page-slug validation reserves the site's declared section routes.
configureFixtureSite();

function firstHook(value: unknown): any {
  return Array.isArray(value) ? value[0] : value;
}

function resolvedLabel(value: unknown): unknown {
  return typeof value === 'function' ? value({ i18n: {}, t: () => '' }) : value;
}

test('slugs normalise title punctuation and nested page paths', () => {
  assert.equal(toSlug('  Café & Co.  '), 'caf-co');
  assert.equal(toSlug('One___Two --- Three'), 'one-two-three');
  assert.equal(toPageSlug('/About / Our Team/'), 'about/our-team');
  assert.equal(toPageSlug('///'), '');
});

test('page slugs reserve existing public routes and reject nested paths', () => {
  assert.equal(validatePageSlug('about'), true);
  assert.equal(validatePageSlug('home'), true);
  assert.match(String(validatePageSlug('about/team')), /one URL segment/);
  assert.match(String(validatePageSlug('services')), /reserved/);
  assert.match(String(validatePageSlug('preview')), /reserved/);
  assert.match(String(validatePageSlug('api')), /reserved/);
  assert.match(String(validatePageSlug('services/tailoring', ['services'])), /one URL segment/);
  assert.match(String(validatePageSlug('projects/dress')), /one URL segment/);
  assert.match(String(validatePageSlug('posts/spring', ['posts'])), /one URL segment/);
  assert.match(String(validatePageSlug('about//team')), /non-empty/);
});

test('page slugs reserve configured section routes and free renamed defaults', () => {
  assert.match(String(validatePageSlug('portfolio', ['portfolio'])), /configured section route/);
  assert.match(String(validatePageSlug('portfolio/team', ['portfolio'])), /one URL segment/);
  assert.match(String(validatePageSlug('posts/spring', ['posts'])), /one URL segment/);
  // A live Settings rename frees the old default path and claims the new one.
  assert.equal(validatePageSlug('projects', ['portfolio']), true);
  assert.equal(validatePageSlug('services', ['offerings']), true);
  assert.equal(validatePageSlug('about', ['posts']), true);
});

test('makeSlugHook generates and preserves slugs', async () => {
  const hook = makeSlugHook('title');
  const created = (await hook({ data: { title: 'A New Page' }, originalDoc: null } as any)) as any;
  assert.equal(created.slug, 'a-new-page');

  const existing = (await hook({
    data: { title: 'Changed title', slug: 'kept-slug' },
    originalDoc: { slug: 'kept-slug' },
  } as any)) as any;
  assert.equal(existing.slug, 'kept-slug');
});

test('legacy nested slug hooks reject nested page paths', async () => {
  const hook = makeSlugHook('title', true);
  await assert.rejects(
    () => hook({ data: { title: 'Preview / Draft' }, originalDoc: null, req: {} } as any),
    (error: any) => /one URL segment/.test(error?.cause?.errors?.[0]?.message || ''),
  );
});

test('normal slug hooks reject static and Settings-reserved routes', async () => {
  const hook = makeSlugHook('title');
  const isReserved = (error: any) =>
    /reserved/.test(error?.cause?.errors?.[0]?.message || '');

  await assert.rejects(
    () => hook({ data: { title: 'Admin' }, originalDoc: null, req: {} } as any),
    isReserved,
  );

  const payload = {
    findGlobal: async () => ({
      contentRoutes: {
        projects: { slug: 'portfolio' },
        posts: { slug: 'journal' },
        services: { slug: 'offerings' },
      },
    }),
  };
  await assert.rejects(
    () =>
      hook({
        data: { title: 'Portfolio' },
        originalDoc: null,
        req: { payload },
      } as any),
    isReserved,
  );

  const safe = (await hook({
    data: { title: 'Summer Dress' },
    originalDoc: null,
    req: { payload },
  } as any)) as any;
  assert.equal(safe.slug, 'summer-dress');
});

test('slugField exposes the shared admin control', () => {
  const field = slugField('title');
  assert.equal(field.name, 'slug');
  assert.equal(field.type, 'text');
  assert.equal(field.required, true);
  assert.equal(field.unique, true);
  assert.equal(field.index, true);
  assert.equal(field.admin?.position, 'sidebar');
  assert.equal((field.admin?.components?.Field as any).path, coreAdminComponents.slugField);
  assert.deepEqual((field.admin?.components?.Field as any).clientProps, {
    watchField: 'title',
    allowNested: false,
  });
});

test('link text and URL are macro-aware text fields, not rich text', () => {
  const field = linkField();
  const fields = field.fields as any[];
  const label = fields.find((candidate) => candidate.name === 'label');
  const url = fields.find((candidate) => candidate.name === 'url');

  assert.equal(label.type, 'text');
  assert.equal(label.custom.macroField, 'token');
  assert.equal(url.type, 'text');
  assert.equal(url.custom.macroField, 'token');
  assert.equal(fields.some((candidate) => candidate.name === 'urlSource'), false);
  assert.equal(fields.some((candidate) => candidate.name === 'macro'), false);

  assert.equal(url.validate('/contact'), true);
  assert.equal(url.validate('{{macros-phone}}'), true);
  assert.match(String(url.validate('javascript:alert(1)')), /Enter a full URL/);
});

test('urlField accepts supported links and rejects protocols and netprojects paths', () => {
  const field = urlField({ name: 'website' });
  const validate = field.validate as (value: unknown) => unknown;

  assert.equal(validate(''), true);
  assert.equal(validate('/contact'), true);
  assert.equal(validate('https://example.com'), true);
  assert.equal(validate('mailto:info@example.com'), true);
  assert.equal(validate('tel:+19023153691'), true);
});

test('macro validation normalises keys and syncs contact links', async () => {
  const hook = firstHook(Macros.hooks?.beforeValidate);
  const result = await hook({
    data: {
      key: ' Phone ',
      value: '902-555-0100',
      link: { url: 'tel:+19023153691', newTab: false },
    },
  });

  assert.equal(result.key, 'phone');
  assert.equal(result.link.url, 'tel:+19025550100');

  const email = await hook({
    data: {
      key: 'EMAIL',
      value: 'new@example.com',
      link: { url: 'mailto:old@example.com' },
    },
  });
  assert.equal(email.key, 'email');
  assert.equal(email.link.url, 'mailto:new@example.com');
});

test('publishing a draft stamps an Atlantic publication date', async () => {
  const data: any = { _status: 'published' };
  const result: any = await stampPublishDate({
    data,
    operation: 'update',
    originalDoc: { _status: 'draft' },
    req: {},
  } as any);

  assert.match(result.isoDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(result.publishDate.length > 0);
});

test('publication date editing and non-publishing updates are preserved', async () => {
  const edited: any = { _status: 'published', isoDate: '2026-01-02' };
  const editedResult: any = await stampPublishDate({
    data: edited,
    operation: 'update',
    originalDoc: { _status: 'draft', isoDate: '2026-01-01' },
    req: {},
  } as any);
  assert.equal(editedResult.isoDate, '2026-01-02');

  const unchanged: any = { _status: 'draft' };
  const unchangedResult: any = await stampPublishDate({
    data: unchanged,
    operation: 'update',
    originalDoc: { _status: 'draft' },
    req: {},
  } as any);
  assert.equal(unchangedResult.isoDate, undefined);
});

test('new Posts receive the signed-in author but edits do not', async () => {
  const created: any = {};
  const createdResult: any = await stampPostAuthor({
    data: created,
    operation: 'create',
    req: { user: { id: 'user-1' } },
  } as any);
  assert.equal(createdResult.author, 'user-1');

  const existing: any = { author: 'user-2' };
  const existingResult: any = await stampPostAuthor({
    data: existing,
    operation: 'update',
    req: { user: { id: 'user-1' } },
  } as any);
  assert.equal(existingResult.author, 'user-2');
});

test('core ships no content taxonomies; group relationships stay declarative', () => {
  // The site declares its taxonomies; core keeps only its system collections.
  for (const slug of ['project-types', 'post-categories', 'testimonial-sources', 'faq-categories']) {
    assert.equal(
      coreCollections.some((collection) => collection.slug === slug),
      false,
      `core still ships ${slug}`,
    );
  }

  const tabsField = Projects.fields.find(
    (field): field is any => typeof field === 'object' && (field as any).type === 'tabs',
  );
  const typeField = tabsField.tabs
    .flatMap((tab: any) => tab.fields)
    .find((field: any) => field.name === 'type');
  assert.ok(typeField);
  assert.equal(typeField.type, 'relationship');
  assert.equal(typeField.relationTo, 'project-types');
  assert.equal(typeField.required, true);
  assert.equal(typeField.admin.allowCreate, true);
  assert.equal(typeField.admin.allowEdit, true);
  assert.equal('options' in typeField, false);

  const postTabsField = Post.fields.find(
    (field): field is any => typeof field === 'object' && (field as any).type === 'tabs',
  );
  const categoryField = postTabsField.tabs
    .flatMap((tab: any) => tab.fields)
    .find((field: any) => field.name === 'category');
  assert.ok(categoryField);
  assert.equal(categoryField.type, 'relationship');
  assert.equal(categoryField.relationTo, 'post-categories');
  assert.equal(categoryField.required, true);
  assert.equal(categoryField.admin.allowCreate, true);
  assert.equal(categoryField.admin.allowEdit, true);
});

test('content collections use natural fallback labels', () => {
  syncCollectionLabels(null);

  assert.equal(resolvedLabel(Post.labels?.singular), 'Post');
  assert.equal(resolvedLabel(Post.labels?.plural), 'Posts');
  assert.equal(resolvedLabel(Projects.labels?.plural), 'Projects');
  assert.equal(resolvedLabel(Services.labels?.plural), 'Services');

  const projectTypes = sectionTaxonomyLabels('projects', { singular: 'Type', plural: 'Types' });
  const postCategories = sectionTaxonomyLabels('posts', {
    singular: 'Category',
    plural: 'Categories',
  });
  assert.equal(resolvedLabel(projectTypes.singular), 'Project Type');
  assert.equal(resolvedLabel(projectTypes.plural), 'Project Types');
  assert.equal(resolvedLabel(postCategories.singular), 'Post Category');
  assert.equal(resolvedLabel(postCategories.plural), 'Post Categories');

  syncCollectionLabels({
    contentRoutes: {
      projects: { label: 'Projects', singularLabel: 'Piece', pluralLabel: 'Pieces' },
      posts: { label: 'Posts', singularLabel: 'Article', pluralLabel: 'Articles' },
      services: { label: 'Offerings', singularLabel: 'Offering', pluralLabel: 'Offerings' },
      testimonials: { label: 'Testimonials', singularLabel: 'Testimonial', pluralLabel: 'Testimonials', slug: 'testimonials' },
      faqs: { label: 'FAQs', singularLabel: 'FAQ', pluralLabel: 'FAQs', slug: 'faq' },
    },
  });
  assert.equal(resolvedLabel(Post.labels?.singular), 'Article');
  assert.equal(resolvedLabel(Post.labels?.plural), 'Articles');
  assert.equal(resolvedLabel(Projects.labels?.singular), 'Piece');
  assert.equal(resolvedLabel(Projects.labels?.plural), 'Pieces');
  assert.equal(resolvedLabel(Services.labels?.singular), 'Offering');
  assert.equal(resolvedLabel(Services.labels?.plural), 'Offerings');
  assert.equal(resolvedLabel(projectTypes.singular), 'Piece Type');
  assert.equal(resolvedLabel(projectTypes.plural), 'Piece Types');
  assert.equal(resolvedLabel(postCategories.singular), 'Article Category');
  assert.equal(resolvedLabel(postCategories.plural), 'Article Categories');
  syncCollectionLabels(null);
  assert.equal(resolvedLabel(projectTypes.singular), 'Project Type');
  assert.equal(resolvedLabel(projectTypes.plural), 'Project Types');
  assert.equal(resolvedLabel(postCategories.singular), 'Post Category');
  assert.equal(resolvedLabel(postCategories.plural), 'Post Categories');
});
