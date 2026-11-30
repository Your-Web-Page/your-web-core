/**
 * Admin labels from the section labels in Settings.
 *
 * The public alias can be something like Our Work or Threads, so the related
 * taxonomy, landing-page and group labels need to follow that alias instead of
 * keeping the natural Projects/Posts names. Payload resolves collection labels
 * before an admin request reaches the database, so the current Settings labels
 * are kept in this small process-local cache. It is filled during Payload
 * initialization and refreshed whenever the Settings global changes.
 */
export type CollectionLabelKey = 'posts' | 'projects' | 'services' | 'testimonials' | 'faqs';

/** CollectionLabels type. */
export type CollectionLabels = {
  plural: string | (() => string);
  singular: string | (() => string);
};

/** ResolvedLabels type. */
type ResolvedLabels = {
  label: string;
  plural: string;
  singular: string;
};

const NATURAL_LABELS: Record<CollectionLabelKey, ResolvedLabels> = {
  posts: { label: 'Posts', plural: 'Posts', singular: 'Post' },
  projects: { label: 'Projects', plural: 'Projects', singular: 'Project' },
  services: { label: 'Services', plural: 'Services', singular: 'Service' },
  testimonials: { label: 'Testimonials', plural: 'Testimonials', singular: 'Testimonial' },
  faqs: { label: 'FAQs', plural: 'FAQs', singular: 'FAQ' },
};

const SECTION_BY_COLLECTION: Record<
  CollectionLabelKey,
  'projects' | 'posts' | 'services' | 'testimonials' | 'faqs'
> = {
  posts: 'posts',
  projects: 'projects',
  services: 'services',
  testimonials: 'testimonials',
  faqs: 'faqs',
};

const currentLabels: Record<CollectionLabelKey, ResolvedLabels> = {
  posts: { ...NATURAL_LABELS.posts },
  projects: { ...NATURAL_LABELS.projects },
  services: { ...NATURAL_LABELS.services },
  testimonials: { ...NATURAL_LABELS.testimonials },
  faqs: { ...NATURAL_LABELS.faqs },
};

/** Read one collection label from Settings without requiring a valid route. */
function configuredLabel(
  settings: unknown,
  section: string,
  field: 'label' | 'singularLabel' | 'pluralLabel',
): string {
  const routes = (settings as { contentRoutes?: Record<string, unknown> } | null)
    ?.contentRoutes;
  const route = routes?.[section];
  if (!route || typeof route !== 'object') return '';
  const label = (route as Record<string, unknown>)[field];
  return typeof label === 'string' ? label.trim() : '';
}

/**
 * Copy the Settings labels into the cache used by the collection configs.
 * Called once at startup and again after the Settings global is saved.
 */
export function syncCollectionLabels(settings: unknown): void {
  for (const key of Object.keys(NATURAL_LABELS) as CollectionLabelKey[]) {
    const section = SECTION_BY_COLLECTION[key];
    currentLabels[key] = {
      label: configuredLabel(settings, section, 'label') || NATURAL_LABELS[key].label,
      plural: configuredLabel(settings, section, 'pluralLabel') || NATURAL_LABELS[key].plural,
      singular: configuredLabel(settings, section, 'singularLabel') || NATURAL_LABELS[key].singular,
    };
  }
}

/** The labels Payload should use for one content collection. Both labels are
 * resolved when Payload builds its admin config, after startup or a save. */
export function collectionLabels(key: CollectionLabelKey): CollectionLabels {
  return {
    plural: () => currentLabels[key].plural,
    singular: () => currentLabels[key].singular,
  };
}

/** The Settings alias for one section, such as Our Work or Threads. */
export function sectionLabel(key: CollectionLabelKey): string {
  return currentLabels[key].label;
}

/** Landing-page label follows the section alias, e.g. Our Work page. */
export function sectionPageLabel(key: CollectionLabelKey): string {
  return `${currentLabels[key].label} page`;
}

/** Taxonomy labels follow the section's singular label, e.g. Thread Categories. */
export function sectionTaxonomyLabels(
  key: CollectionLabelKey,
  kind: { singular: string; plural: string },
): CollectionLabels {
  return {
    plural: () => `${currentLabels[key].singular} ${kind.plural}`,
    singular: () => `${currentLabels[key].singular} ${kind.singular}`,
  };
}
