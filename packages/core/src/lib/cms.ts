/**
 * Barrel module re-exporting public CMS query helpers and domain types.
 */

export type {
  FaqGroup,
  FaqItem,
  MediaAsset,
  PostCategory,
  PostCategoryEntry,
  PostEntry,
  PostSection,
  Project,
  ProjectType,
  Service,
  Testimonial,
} from './cms/types.js';

export { getCmsFaqGroups, getCmsFeaturedFaqs } from './cms/faqs.js';
export { getCmsFooter, getCmsNavigation, getCmsSectionPage, getCmsSettings } from './cms/globals.js';
export { getCmsMacros } from './cms/macros.js';
export { getCmsPostCategories } from './cms/postCategories.js';
export { getCmsPostBySlug, getCmsPosts } from './cms/posts.js';
export { getCmsPage, getCmsPages } from './cms/pages.js';
export { getCmsProjectBySlug, getCmsProjects } from './cms/projects.js';
export { getCmsServiceBySlug, getCmsServices } from './cms/services.js';
export { getCmsApprovedTestimonials } from './cms/testimonials.js';

export { resolvePageContent, type ResolvedPage } from './cms/resolve-page.js';
