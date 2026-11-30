'use client';

/**
 * Keeps disabled content collections out of the admin chrome.
 *
 * Payload builds its nav and dashboard cards from a static config, so a
 * Settings switch cannot hide a collection on its own. This reads the public
 * settings global and hides every collection that belongs to a switched-off
 * section.
 */

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import {
  CONTENT_SECTION_KEYS,
  type ContentSectionKey,
} from '../../../lib/routing/content-routes.js';

/** Admin collection and landing-page paths that belong to each content section. */
const SECTION_COLLECTION_HREFS: Record<ContentSectionKey, string[]> = {
  projects: [
    '/admin/collections/projects',
    '/admin/collections/project-types',
    '/admin/globals/projects-page',
  ],
  posts: [
    '/admin/collections/posts',
    '/admin/collections/post-categories',
    '/admin/globals/posts-page',
  ],
  services: ['/admin/collections/services', '/admin/globals/services-page'],
  testimonials: [
    '/admin/collections/testimonials',
    '/admin/collections/testimonial-sources',
    '/admin/globals/testimonials-page',
  ],
  faqs: [
    '/admin/collections/faqs',
    '/admin/collections/faq-categories',
    '/admin/globals/faqs-page',
  ],
};

/** The first collection in each group anchors the group heading rename. */
const SECTION_GROUP_ANCHORS: Record<
  ContentSectionKey,
  { card: string; href: string; label: string }
> = {
  projects: {
    card: 'card-projects',
    href: '/admin/collections/projects',
    label: 'Projects',
  },
  posts: { card: 'card-posts', href: '/admin/collections/posts', label: 'Posts' },
  services: {
    card: 'card-services',
    href: '/admin/collections/services',
    label: 'Services',
  },
  testimonials: {
    card: 'card-testimonials',
    href: '/admin/collections/testimonials',
    label: 'Testimonials',
  },
  faqs: { card: 'card-faqs', href: '/admin/collections/faqs', label: 'FAQs' },
};

/** Set text only when it changes so the mutation observer does not loop. */
function setText(element: Element | null | undefined, text: string): void {
  if (element && element.textContent !== text) element.textContent = text;
}

/** Hide or restore the nav and dashboard entries for disabled sections. */
export function SectionsNavVisibility() {
  const pathname = usePathname();
  const disabled = useRef(new Set<ContentSectionKey>());
  const labels = useRef<Record<ContentSectionKey, string>>({
    projects: SECTION_GROUP_ANCHORS.projects.label,
    posts: SECTION_GROUP_ANCHORS.posts.label,
    services: SECTION_GROUP_ANCHORS.services.label,
    testimonials: SECTION_GROUP_ANCHORS.testimonials.label,
    faqs: SECTION_GROUP_ANCHORS.faqs.label,
  });

  useEffect(() => {
    let cancelled = false;

    /** Apply the current switches to whatever the admin has rendered. */
    const apply = () => {
      for (const section of CONTENT_SECTION_KEYS) {
        const selector = SECTION_COLLECTION_HREFS[section]
          .map((href) => `a[href^="${href}"]`)
          .join(', ');
        document.querySelectorAll<HTMLAnchorElement>(selector).forEach((link) => {
          // Sidebar entries and dashboard/recently-viewed cards each need their
          // own wrapper hidden; a bare document link is hidden directly.
          const card = link.closest<HTMLElement>('.card');
          const target = link.closest<HTMLElement>('.nav__link-wrapper') ?? card ?? link;
          target.style.display = disabled.current.has(section) ? 'none' : '';
        });

        // A switched-off section should remove its whole admin group, not
        // leave an empty heading with its page and taxonomies hidden.
        const groupToggle = document.querySelector<HTMLAnchorElement>(
          `.nav-group a[href^="${SECTION_GROUP_ANCHORS[section].href}"]`,
        );
        const navGroup = groupToggle?.closest<HTMLElement>('.nav-group');
        if (navGroup) navGroup.style.display = disabled.current.has(section) ? 'none' : '';

        const dashboardCard = document.querySelector(
          `.card.${SECTION_GROUP_ANCHORS[section].card}`,
        );
        const dashboardGroup = dashboardCard?.closest<HTMLElement>('.collections__group');
        if (dashboardGroup) {
          dashboardGroup.style.display = disabled.current.has(section) ? 'none' : '';
        }

        // Payload's admin.group is static, so the group heading uses the
        // section alias here while the collection and page labels themselves
        // come from the Settings-backed label functions.
        setText(
          navGroup?.querySelector('.nav-group__label'),
          labels.current[section],
        );

        setText(dashboardGroup?.querySelector('h2'), labels.current[section]);
      }
    };

    const load = async () => {
      try {
        const response = await fetch('/api/globals/settings?depth=0', {
          credentials: 'include',
        });
        const settings = (await response.json()) as {
          contentRoutes?: Partial<
            Record<
              ContentSectionKey,
              { enabled?: unknown; label?: unknown } | undefined
            >
          >;
          postsEnabled?: unknown;
        };
        if (cancelled) return;
        disabled.current = new Set(
          CONTENT_SECTION_KEYS.filter((section) => {
            const configured = settings?.contentRoutes?.[section]?.enabled;
            if (typeof configured === 'boolean') return !configured;
            return section === 'posts' && settings?.postsEnabled === false;
          }),
        );
        for (const section of CONTENT_SECTION_KEYS) {
          const configured = settings?.contentRoutes?.[section]?.label;
          labels.current[section] =
            typeof configured === 'string' && configured.trim()
              ? configured.trim()
              : SECTION_GROUP_ANCHORS[section].label;
        }
      } catch {
        return;
      }
      apply();
    };

    void load();

    // The nav re-renders on navigation, which restores the links it built.
    const observer = new MutationObserver(apply);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [pathname]);

  return null;
}
