import type { Payload } from 'payload';
import type { MacroMap } from '../../lib/macros/macros.js';

/** Expected seeded counts for one site's content pack. */
export interface SeedTotals {
  services: number;
  projectTypes: number;
  projects: number;
  postCategories: number;
  posts: number;
  faqCategories: number;
  faqs: number;
  testimonials: number;
  macros: number;
  pages: number;
  forms: number;
}

/** The site-owned content and seed functions consumed by the core seeder. */
export interface SeedPack {
  seedSettings(payload: Payload): Promise<void>;
  seedSocial(payload: Payload): Promise<void>;
  seedMacros(payload: Payload): Promise<number>;
  getMacroMap(payload: Payload): Promise<MacroMap>;
  seedForms(payload: Payload): Promise<{ contactFormId: string | number | null; count: number }>;
  seedPages(
    payload: Payload,
    contactFormId: string | number | null,
    macros: MacroMap,
  ): Promise<number>;
  seedSectionPages(payload: Payload, macros: MacroMap): Promise<number>;
  seedServices(payload: Payload, macros: MacroMap): Promise<number>;
  seedProjectTypes(payload: Payload): Promise<{ count: number; ids: Map<string, string> }>;
  seedProjects(
    payload: Payload,
    typeIds: Map<string, string>,
    macros: MacroMap,
  ): Promise<number>;
  seedPostCategories(payload: Payload): Promise<{ count: number; ids: Map<string, string> }>;
  seedPosts(
    payload: Payload,
    authorId: string,
    categoryIds: Map<string, string>,
    macros: MacroMap,
  ): Promise<number>;
  seedFaqCategories(payload: Payload): Promise<{ count: number; ids: Map<string, string> }>;
  seedFaqs(
    payload: Payload,
    categoryIds: Map<string, string>,
    macros: MacroMap,
  ): Promise<number>;
  seedTestimonialSources(payload: Payload): Promise<Map<string, string>>;
  seedTestimonials(
    payload: Payload,
    sourceIds: Map<string, string>,
    macros: MacroMap,
  ): Promise<number>;
  seedNavigationAndFooter(payload: Payload, macros: MacroMap): Promise<void>;
  /** Site-owned exactness checks for surfaces the generic core cannot know. */
  verify?(payload: Payload): Promise<string[]>;
  totals: SeedTotals;
}
