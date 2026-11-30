/** Module for collections (payload/seed/collections.ts). */
import type { Payload } from 'payload';
import type { Faq as FaqDoc, Project as ProjectDoc, Service as ServiceDoc } from '../../payload-types.js';
import { FAQ_GROUPS } from './faqs.js';
import { POST_CATEGORIES, POSTS } from './posts.js';
import { toSlug } from '../fields/slug.js';
import { PROJECT_TYPES, PROJECTS } from './projects.js';
import { SERVICES } from './services.js';
import { TESTIMONIALS, TESTIMONIAL_SOURCES } from './testimonials.js';
import type { MacroMap } from '../../lib/macros/macros.js';
import { sectionsToLexical, textToLexical } from './lib/lexical.js';

/**
 * seedServices.
 * @param payload - The payload parameter.
 * @param macros - The macros parameter.
 */
export async function seedServices(payload: Payload, macros?: MacroMap): Promise<number> {
  for (const [index, service] of SERVICES.entries()) {
    await payload.create({
      collection: 'services',
      data: {
        slug: service.slug,
        sortOrder: index + 1,
        title: service.title,
        short: textToLexical(service.short, macros),
        meta: { title: service.metaTitle, description: service.metaDescription },
        intro: textToLexical(service.intro, macros) as unknown as ServiceDoc['intro'],
        content: sectionsToLexical(service.content ?? [], macros) as unknown as NonNullable<ServiceDoc['content']>,
        overview: service.overview.map((text) => ({ text: textToLexical(text, macros) })),
        included: service.included.map((text) => ({ text: textToLexical(text, macros) })),
        forWho: service.forWho.map((text) => ({ text: textToLexical(text, macros) })),
        steps: service.steps.map((step) => ({
          title: textToLexical(step.title, macros),
          description: textToLexical(step.description, macros),
        })),
        _status: 'published' as const,
      },
      overrideAccess: true,
    });
  }

  return SERVICES.length;
}

/** Project types are a separate collection, so seed them before the projects. */
export async function seedProjectTypes(
  payload: Payload,
): Promise<{ count: number; ids: Map<string, string> }> {
  const ids = new Map<string, string>();
  let sortOrder = 1;

  for (const title of PROJECT_TYPES) {
    const existing = await payload.find({
      collection: 'project-types',
      where: { title: { equals: title } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });
    const doc =
      existing.docs[0] ??
      (await payload.create({
        collection: 'project-types',
        data: { title, slug: toSlug(String(title)), sortOrder },
        overrideAccess: true,
      }));
    ids.set(title, String(doc.id));
    sortOrder += 1;
  }

  return { count: PROJECT_TYPES.length, ids };
}

/**
 * seedProjects.
 * @param payload - The payload parameter.
 * @param typeIds - The type ids parameter.
 * @param macros - The macros parameter.
 */
export async function seedProjects(
  payload: Payload,
  typeIds: Map<string, string>,
  macros?: MacroMap,
): Promise<number> {
  for (const [index, project] of PROJECTS.entries()) {
    const type = typeIds.get(project.type);
    if (!type) throw new Error(`Missing project type: ${project.type}`);
    await payload.create({
      collection: 'projects',
      data: {
        slug: project.slug,
        sortOrder: index + 1,
        title: project.title,
        meta: { title: project.metaTitle, description: project.metaDescription },
        type,
        tags: project.tags.map((tag) => ({ tag })),
        role: textToLexical(project.role, macros),
        summary: textToLexical(project.summary, macros) as unknown as ProjectDoc['summary'],
        challenge: textToLexical(project.challenge, macros) as unknown as ProjectDoc['challenge'],
        approach: textToLexical(project.approach, macros) as unknown as ProjectDoc['approach'],
        outcomes: project.outcomes.map((text) => ({ text: textToLexical(text, macros) })),
        _status: 'published' as const,
      },
      overrideAccess: true,
    });
  }

  return PROJECTS.length;
}

/** Categories live in their own collection, so seed them before the issues. */
export async function seedPostCategories(
  payload: Payload,
): Promise<{ count: number; ids: Map<string, string> }> {
  // Every category the seed uses, including any not in the standard list.
  const titles = Array.from(
    new Set([
      ...POST_CATEGORIES.filter((title) => title !== 'All'),
      ...POSTS.map((post) => post.category),
    ]),
  );
  const ids = new Map<string, string>();
  let sortOrder = 1;

  for (const title of titles) {
    const existing = await payload.find({
      collection: 'post-categories',
      where: { title: { equals: title } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });
    const doc =
      existing.docs[0] ??
      (await payload.create({
        collection: 'post-categories',
        data: { title, slug: toSlug(String(title)), sortOrder },
        overrideAccess: true,
      }));
    ids.set(title, String(doc.id));
    sortOrder += 1;
  }

  return { count: titles.length, ids };
}

/**
 * seedPosts.
 * @param payload - The payload parameter.
 * @param authorId - The author id parameter.
 * @param categoryIds - The category ids parameter.
 * @param macros - The macros parameter.
 */
export async function seedPosts(
  payload: Payload,
  authorId: string,
  categoryIds: Map<string, string>,
  macros?: MacroMap,
): Promise<number> {
  for (const post of POSTS) {
    const category = categoryIds.get(post.category);
    if (!category) throw new Error(`Missing post category: ${post.category}`);
    await payload.create({
      collection: 'posts',
      data: {
        slug: post.slug,
        author: authorId,
        title: post.title,
        meta: { title: post.metaTitle, description: post.metaDescription },
        excerpt: textToLexical(post.excerpt, macros),
        category,
        tags: post.tags.map((tag) => ({ tag })),
        publishDate: post.publishDate,
        isoDate: post.isoDate,
        readTime: post.readTime,
        content: sectionsToLexical(post.sections, macros),
        _status: 'published' as const,
      },
      overrideAccess: true,
    });
  }

  return POSTS.length;
}

/** Categories are a separate collection, so seed them before the questions. */
export async function seedFaqCategories(
  payload: Payload,
): Promise<{ count: number; ids: Map<string, string> }> {
  const ids = new Map<string, string>();
  let sortOrder = 1;

  for (const group of FAQ_GROUPS) {
    const existing = await payload.find({
      collection: 'faq-categories',
      where: { title: { equals: group.title } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });
    const doc =
      existing.docs[0] ??
      (await payload.create({
        collection: 'faq-categories',
        data: { title: group.title, slug: toSlug(group.title), sortOrder },
        overrideAccess: true,
      }));
    ids.set(group.title, String(doc.id));
    sortOrder += 1;
  }

  return { count: FAQ_GROUPS.length, ids };
}

/**
 * seedFaqs.
 * @param payload - The payload parameter.
 * @param categoryIds - The category ids parameter.
 * @param macros - The macros parameter.
 */
export async function seedFaqs(
  payload: Payload,
  categoryIds: Map<string, string>,
  macros?: MacroMap,
): Promise<number> {
  let sortOrder = 1;

  for (const group of FAQ_GROUPS) {
    const category = categoryIds.get(group.title);
    if (!category) throw new Error(`Missing FAQ category: ${group.title}`);
    for (const item of group.items) {
      await payload.create({
        collection: 'faqs',
        data: {
          keyId: item.id,
          sortOrder: sortOrder++,
          category,
          question: item.question,
          answer: textToLexical(item.answer, macros) as unknown as FaqDoc['answer'],
          featuredOnHome: Boolean(item.featuredOnHome),
          _status: 'published' as const,
        },
        overrideAccess: true,
      });
    }
  }

  return FAQ_GROUPS.reduce((total, group) => total + group.items.length, 0);
}

/** Sources are a separate collection, so seed them before the quotes. */
export async function seedTestimonialSources(payload: Payload): Promise<Map<string, string>> {
  const ids = new Map<string, string>();

  for (const source of TESTIMONIAL_SOURCES) {
    const existing = await payload.find({
      collection: 'testimonial-sources',
      where: { name: { equals: source.name } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });
    const doc =
      existing.docs[0] ??
      (await payload.create({
        collection: 'testimonial-sources',
        data: { name: source.name, sortOrder: source.sortOrder },
        overrideAccess: true,
      }));
    ids.set(source.name, String(doc.id));
  }

  return ids;
}

/**
 * seedTestimonials.
 * @param payload - The payload parameter.
 * @param sourceIds - The source ids parameter.
 * @param macros - The macros parameter.
 */
export async function seedTestimonials(
  payload: Payload,
  sourceIds: Map<string, string>,
  macros?: MacroMap,
): Promise<number> {
  for (const testimonial of TESTIMONIALS) {
    const source = sourceIds.get(testimonial.source);
    if (!source) throw new Error(`Missing testimonial source: ${testimonial.source}`);
    await payload.create({
      collection: 'testimonials',
      data: {
        keyId: testimonial.id,
        quote: textToLexical(testimonial.quote, macros),
        authorName: testimonial.authorName,
        source,
        location: testimonial.location,
        approved: testimonial.approved,
        _status: 'published' as const,
      },
      overrideAccess: true,
    });
  }

  return TESTIMONIALS.length;
}
