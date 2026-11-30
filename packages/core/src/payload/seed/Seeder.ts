/** Module for seeder (payload/seed/Seeder.ts). */
import type { Payload } from 'payload';
import {
  seedFaqCategories,
  seedFaqs,
  seedPostCategories,
  seedPosts,
  seedProjectTypes,
  seedProjects,
  seedServices,
  seedTestimonialSources,
  seedTestimonials,
} from './collections.js';
import { seedForms } from './forms.js';
import { normalizeCmsLinks } from './lib/internal-links.js';
import { seedNavigationAndFooter, seedSettings, seedSocial } from './globals.js';
import { getSeedMacroMap, seedMacros } from './macros.js';
import { seedPages, seedSectionPages } from './pages.js';
import type { SeedReport } from './lib/types.js';
import { wipeSearchIndex, wipeSeedCollections } from './lib/wipe.js';

/** PayloadSeeder. */
export class PayloadSeeder {
  private readonly report: SeedReport = {
    services: 0,
    projectTypes: 0,
    projects: 0,
    postCategories: 0,
    posts: 0,
    faqCategories: 0,
    faqs: 0,
    testimonials: 0,
    macros: 0,
    pages: 0,
    forms: 0,
    seededAt: new Date().toISOString(),
  };

  constructor(
    private readonly payload: Payload,
    private readonly authorId: string,
  ) {}

  async run(): Promise<SeedReport> {
    await wipeSeedCollections(this.payload);
    await wipeSearchIndex(this.payload);

    await seedSettings(this.payload);
    await seedSocial(this.payload);
    this.report.macros = await seedMacros(this.payload);
    const macros = await getSeedMacroMap(this.payload);
    const forms = await seedForms(this.payload);
    this.report.forms = forms.count;

    this.report.pages = await seedPages(this.payload, forms.contactFormId, macros);
    await seedSectionPages(this.payload, macros);
    this.report.services = await seedServices(this.payload, macros);
    const projectTypes = await seedProjectTypes(this.payload);
    this.report.projectTypes = projectTypes.count;
    this.report.projects = await seedProjects(this.payload, projectTypes.ids, macros);
    const categories = await seedPostCategories(this.payload);
    this.report.postCategories = categories.count;
    this.report.posts = await seedPosts(this.payload, this.authorId, categories.ids, macros);
    const faqCategories = await seedFaqCategories(this.payload);
    this.report.faqCategories = faqCategories.count;
    this.report.faqs = await seedFaqs(this.payload, faqCategories.ids, macros);
    const testimonialSources = await seedTestimonialSources(this.payload);
    this.report.testimonials = await seedTestimonials(this.payload, testimonialSources, macros);

    await seedNavigationAndFooter(this.payload, macros);
    // Seeded copy uses custom URLs for internal destinations. Once every
    // collection exists, store those as page/entry relationships instead.
    await normalizeCmsLinks(this.payload, { apply: true });

    return this.report;
  }
}

/**
 * seedAllPayloadData.
 * @param payload - The payload parameter.
 * @param authorId - The author id parameter.
 */
export function seedAllPayloadData(payload: Payload, authorId: string): Promise<SeedReport> {
  return new PayloadSeeder(payload, authorId).run();
}
