/** Seed-only copy can mix plain text with explicit macro references. */
export type SeedTextPart = string | { macro: string };
/** SeedText type. */
export type SeedText = string | SeedTextPart[];

/** SeedReport interface. */
export interface SeedReport {
  services: number;
  'project-types': number;
  projects: number;
  'post-categories': number;
  posts: number;
  'faq-categories': number;
  faqs: number;
  'testimonial-sources': number;
  testimonials: number;
  macros: number;
  pages: number;
  forms: number;
  seededAt: string;
}

/** SeedStatus interface. */
export interface SeedStatus {
  /** Counts keyed by group key and taxonomy collection slug. */
  counts: Record<string, number>;
  totals: Record<string, number>;
}
