import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canonicalPagePath,
  canonicalPageSlug,
  linkLabelText,
  linkUrl,
  resolveItemLink,
  resolveLink,
  safeHref,
  validateLinkUrl,
} from '../src/lib/routing/links.js';
import {
  contentRoutes,
  disabledSectionForPath,
  sectionPath,
} from '../src/lib/routing/content-routes.js';
import { textToLexical } from '../src/payload/seed/lib/lexical.js';
import { configureFixtureSite } from './fixtures/site.js';

// Core ships no content sections, so declare the fixture site before the
// module-level route map is built.
configureFixtureSite();

const routes = contentRoutes({
  contentRoutes: {
    projects: { label: 'Projects', slug: 'projects' },
    posts: { label: 'Posts', slug: 'posts' },
    services: { label: 'Services', slug: 'services' },
    testimonials: {
      label: 'Testimonials',
      singularLabel: 'Testimonial',
      pluralLabel: 'Testimonials',
      slug: 'testimonials',
    },
    faqs: { label: 'FAQs', singularLabel: 'FAQ', pluralLabel: 'FAQs', slug: 'faq' },
  },
});

const servicesOff = {
  ...routes,
  services: { ...routes.services, enabled: false },
};

test('canonical routes trim page slugs and build home shortcuts', () => {
  assert.equal(canonicalPageSlug(' /projects/ '), 'projects');
  assert.equal(canonicalPageSlug('///'), '');
  assert.equal(canonicalPagePath('projects'), '/projects');
  assert.equal(canonicalPagePath('about/team'), '/about/team');
  assert.equal(canonicalPagePath('home'), '/');
  assert.equal(canonicalPagePath('   '), '/');
});

test('safe hrefs allow site paths, anchors and supported protocols only', () => {
  assert.equal(safeHref(' /contact '), '/contact');
  assert.equal(safeHref('/projects?x=1'), '/projects?x=1');
  assert.equal(safeHref('#booking'), '#booking');
  assert.equal(safeHref('https://example.com/a'), 'https://example.com/a');
  assert.equal(safeHref('mailto:info@example.com'), 'mailto:info@example.com');
  assert.equal(safeHref('tel:+19023153691'), 'tel:+19023153691');
  assert.equal(safeHref('javascript:alert(1)'), null);
  assert.equal(safeHref('//evil.example.com'), null);
  assert.equal(safeHref('relative/path'), null);
  assert.equal(safeHref(''), null);
  assert.equal(safeHref(42), null);
});

test('resolveLink handles page, service, project, Post and section links', () => {
  assert.deepEqual(
    resolveLink(
      { type: 'internal', internal: { relationTo: 'pages', value: { slug: 'projects', title: 'Projects' } } },
      '',
      routes,
    ),
    { href: '/projects', label: 'Projects', newTab: false },
  );
  assert.deepEqual(
    resolveLink(
      { type: 'internal', internal: { relationTo: 'pages', value: { slug: 'home' } } },
      '',
      routes,
    ),
    { href: '/', label: '/', newTab: false },
  );
  assert.deepEqual(
    resolveLink(
      { type: 'internal', internal: { relationTo: 'pages', value: { slug: '/about/team/' } } },
      '',
      routes,
    ),
    { href: '/about/team', label: '/about/team', newTab: false },
  );
  assert.deepEqual(
    resolveLink(
      { type: 'internal', internal: { relationTo: 'services', value: { slug: 'tailoring', title: 'Tailoring' } } },
      '',
      routes,
    ),
    { href: '/services/tailoring', label: 'Tailoring', newTab: false },
  );
  assert.deepEqual(
    resolveLink(
      { type: 'internal', internal: { relationTo: 'projects', value: { slug: 'dress', title: 'Dress' } } },
      '',
      routes,
    ),
    { href: '/projects/dress', label: 'Dress', newTab: false },
  );
  assert.deepEqual(
    resolveLink(
      { type: 'internal', internal: { relationTo: 'posts', value: { slug: 'spring', title: 'Spring' } } },
      '',
      routes,
    ),
    { href: '/posts/spring', label: 'Spring', newTab: false },
  );
  assert.deepEqual(
    resolveLink({ type: 'section', section: 'faqs' }, '', routes),
    { href: '/faq', label: 'FAQs', newTab: false },
  );
});

test('resolveLink uses configured section slugs and custom labels', () => {
  const renamed = { ...routes, posts: { ...routes.posts, slug: 'threads', label: 'Threads' } };
  assert.deepEqual(
    resolveLink({ type: 'section', section: 'posts' }, '', renamed),
    { href: '/threads', label: 'Threads', newTab: false },
  );
  assert.deepEqual(
    resolveLink(
      { type: 'internal', internal: { relationTo: 'posts', value: { slug: 'spring', title: 'Spring' } } },
      '',
      renamed,
    ),
    { href: '/threads/spring', label: 'Spring', newTab: false },
  );
  assert.equal(sectionPath('faqs', routes, '/sewing/'), '/faq/sewing');
});

test('resolveLink handles external links and their labels', () => {
  assert.deepEqual(
    resolveLink({ type: 'external', url: 'https://example.com', newTab: true }, 'Example'),
    { href: 'https://example.com', label: 'Example', newTab: true },
  );
  assert.deepEqual(
    resolveLink({ type: 'external', url: '/contact', label: textToLexical('Contact') }),
    { href: '/contact', label: 'Contact', newTab: false },
  );
  assert.deepEqual(
    resolveLink({ type: 'external', url: textToLexical('https://example.com') }, 'Fallback'),
    { href: 'https://example.com', label: 'Fallback', newTab: false },
  );
});

test('resolveLink uses a macro link for a custom URL', () => {
  assert.deepEqual(
    resolveLink(
      {
        type: 'external',
        urlSource: 'macro',
        macro: {
          key: 'phone',
          value: '902-315-3691',
          link: { url: 'tel:902-315-3691', newTab: false },
        },
        label: textToLexical('Call the shop'),
      },
      '',
      routes,
    ),
    { href: 'tel:+19023153691', label: 'Call the shop', newTab: false },
  );

  assert.deepEqual(
    resolveLink({
      type: 'external',
      urlSource: 'macro',
      macro: { key: 'email', value: 'HELLO@EXAMPLE.CA', link: { url: 'mailto:old@example.ca' } },
    }),
    { href: 'mailto:hello@example.ca', label: 'HELLO@EXAMPLE.CA', newTab: false },
  );

  assert.equal(
    resolveLink({
      type: 'external',
      urlSource: 'macro',
      macro: { key: 'hours', value: '9 AM to 8 PM' },
    }),
    null,
  );
});

test('resolveLink rejects disabled, malformed and unknown relationships', () => {
  assert.equal(resolveLink({ enabled: false, type: 'external', url: '/contact' }), null);
  assert.equal(resolveLink({ type: 'external', url: 'javascript:alert(1)' }), null);
  assert.equal(resolveLink({ type: 'external', url: 'relative/path' }), null);
  // Testimonials render on their landing page, so an internal link resolves
  // to the section root rather than a detail URL.
  assert.equal(
    resolveLink({ type: 'internal', internal: { relationTo: 'testimonials', value: { slug: 'review' } } }, '', routes)
      ?.href,
    '/testimonials',
  );
  assert.equal(
    resolveLink({ type: 'internal', internal: { relationTo: 'galleries', value: { slug: 'press' } } }, '', routes),
    null,
  );
  assert.equal(
    resolveLink({ type: 'internal', internal: { relationTo: 'pages', value: 'not-populated' as never } }, '', routes),
    null,
  );
  assert.equal(resolveLink({ type: 'internal', internal: { relationTo: 'pages', value: { slug: '   ' } } }, '', routes), null);
  assert.equal(resolveLink({ type: 'section', section: 'unknown' }, '', routes), null);
  assert.equal(resolveLink({ type: 'section', section: 'services' }, '', servicesOff), null);
  assert.equal(resolveLink(null), null);
  assert.equal(resolveLink(undefined), null);
});

test('resolveLink drops links into a section that Settings disabled', () => {
  assert.equal(
    resolveLink(
      { type: 'internal', internal: { relationTo: 'services', value: { slug: 'tailoring' } } },
      '',
      servicesOff,
    ),
    null,
  );
  assert.equal(resolveLink({ type: 'external', url: '/services/tailoring' }, '', servicesOff), null);
  assert.equal(resolveLink({ type: 'external', url: '/services' }, '', servicesOff), null);
  assert.ok(resolveLink({ type: 'external', url: '/about' }, '', servicesOff));
  assert.equal(disabledSectionForPath('/services/tailoring?x=1', servicesOff), 'services');
  assert.equal(disabledSectionForPath('/services-archive', servicesOff), null);
});

test('linkUrl and validateLinkUrl read text, lexical and macro URLs', () => {
  assert.equal(linkUrl('/contact'), '/contact');
  assert.equal(linkUrl(textToLexical('https://example.com')), 'https://example.com');
  assert.equal(linkUrl('nonsense'), null);
  assert.equal(linkUrl(null), null);

  assert.equal(validateLinkUrl('/contact'), true);
  assert.equal(validateLinkUrl(textToLexical('https://example.com')), true);
  assert.equal(validateLinkUrl(null), true);
  assert.match(String(validateLinkUrl('')), /Enter a full URL/);
  assert.match(String(validateLinkUrl('javascript:alert(1)')), /Enter a full URL/);
  assert.match(String(validateLinkUrl(42)), /Macro block/);
});

test('link labels read plain and Lexical text', () => {
  assert.equal(linkLabelText('  Contact  '), 'Contact');
  assert.equal(linkLabelText(textToLexical('Contact')), 'Contact');
  assert.equal(linkLabelText(null), '');
});

test('nested navigation links resolve from the item group', () => {
  assert.deepEqual(
    resolveItemLink(
      {
        label: textToLexical('Contact'),
        link: { type: 'internal', internal: { relationTo: 'pages', value: { slug: 'contact' } } },
      },
      routes,
    ),
    { href: '/contact', label: 'Contact', newTab: false },
  );
  assert.equal(resolveItemLink({ type: 'external', url: '/faq', label: textToLexical('FAQ') }, routes), null);
  assert.equal(resolveItemLink(null, routes), null);
});

test('navigation section labels follow the Settings label', () => {
  const renamed = { ...routes, projects: { ...routes.projects, label: 'Portfolio' } };
  assert.deepEqual(
    resolveItemLink(
      {
        link: { type: 'section', section: 'projects', label: textToLexical('Old projects name') },
      },
      renamed,
    ),
    { href: '/projects', label: 'Portfolio', newTab: false },
  );
});
