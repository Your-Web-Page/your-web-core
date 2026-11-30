/** Seed-only copy can mix plain text with explicit macro references. */
export type SeedTextPart = string | { macro: string };
/** SeedText type. */
export type SeedText = string | SeedTextPart[];

/** SeedReport interface. */
export interface SeedReport {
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
  seededAt: string;
}

/** SeedStatus interface. */
export interface SeedStatus {
  counts: {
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
  };
  totals: {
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
  };
}
