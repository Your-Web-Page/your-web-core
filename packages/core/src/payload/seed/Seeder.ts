/** Module for seeder (payload/seed/Seeder.ts). */
import type { Payload } from 'payload';
import { normalizeCmsLinks } from './lib/internal-links.js';
import type { SeedPack } from './pack.js';
import type { SeedReport } from './lib/types.js';
import { wipeSearchIndex, wipeSeedCollections } from './lib/wipe.js';
import { withSocialAutomationSuppressed } from '../../lib/social/auto.js';

/** PayloadSeeder. */
export class PayloadSeeder {
  private readonly report: SeedReport = {
    services: 0,
    'project-types': 0,
    projects: 0,
    'post-categories': 0,
    posts: 0,
    'faq-categories': 0,
    faqs: 0,
    'testimonial-sources': 0,
    testimonials: 0,
    macros: 0,
    pages: 0,
    forms: 0,
    seededAt: new Date().toISOString(),
  };

  constructor(
    private readonly payload: Payload,
    private readonly authorId: string,
    private readonly pack: SeedPack,
  ) {}

  async run(): Promise<SeedReport> {
    // Seeded documents are published by definition. Never let the seed tool
    // create or queue social posts, and never let a wipe touch connections or
    // the posting history.
    return withSocialAutomationSuppressed(() => this.runWithoutSocial());
  }

  private async runWithoutSocial(): Promise<SeedReport> {
    await wipeSeedCollections(this.payload, this.pack.totals);
    await wipeSearchIndex(this.payload);

    // Macros first: Settings and seeded copy may store {{macros-key}} tokens,
    // and save-time validation requires those macros to exist.
    this.report.macros = await this.pack.seedMacros(this.payload);
    await this.pack.seedSettings(this.payload);
    const macros = await this.pack.getMacroMap(this.payload);
    const forms = await this.pack.seedForms(this.payload);
    this.report.forms = forms.count;

    this.report.pages = await this.pack.seedPages(
      this.payload,
      forms.contactFormId,
      macros,
    );
    await this.pack.seedSectionPages(this.payload, macros);
    this.report.services = await this.pack.seedServices(this.payload, macros);
    const projectTypes = await this.pack.seedProjectTypes(this.payload);
    this.report['project-types'] = projectTypes.count;
    this.report.projects = await this.pack.seedProjects(
      this.payload,
      projectTypes.ids,
      macros,
    );
    const categories = await this.pack.seedPostCategories(this.payload);
    this.report['post-categories'] = categories.count;
    this.report.posts = await this.pack.seedPosts(
      this.payload,
      this.authorId,
      categories.ids,
      macros,
    );
    const faqCategories = await this.pack.seedFaqCategories(this.payload);
    this.report['faq-categories'] = faqCategories.count;
    this.report.faqs = await this.pack.seedFaqs(
      this.payload,
      faqCategories.ids,
      macros,
    );
    const testimonialSources = await this.pack.seedTestimonialSources(this.payload);
    this.report['testimonial-sources'] = testimonialSources.size;
    this.report.testimonials = await this.pack.seedTestimonials(
      this.payload,
      testimonialSources,
      macros,
    );

    await this.pack.seedNavigationAndFooter(this.payload, macros);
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
 * @param pack - The site-owned seed content and functions.
 */
export function seedAllPayloadData(
  payload: Payload,
  authorId: string,
  pack: SeedPack,
): Promise<SeedReport> {
  return new PayloadSeeder(payload, authorId, pack).run();
}
