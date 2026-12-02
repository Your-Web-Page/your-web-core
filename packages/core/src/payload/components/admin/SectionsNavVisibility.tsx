'use client';

/**
 * Keeps disabled content collections out of the admin chrome.
 *
 * Payload builds its nav and dashboard cards from a static config, so a
 * Settings switch cannot hide a collection on its own. Core passes the site's
 * declared groups (collection, taxonomies and landing global) and this reads
 * the public settings global to hide whatever belongs to a switched-off
 * section. Core itself names no sections.
 */

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/** One declared content group, as core resolved it for this site. */
export interface SectionsNavVisibilityGroup {
  key: string;
  label: string;
  collectionSlug: string;
  pageSlug: string;
  /** Collections the group's entries reference, such as its taxonomies. */
  related: string[];
}

export interface SectionsNavVisibilityProps {
  groups?: SectionsNavVisibilityGroup[];
}

/** Admin paths that belong to one declared group. */
function groupHrefs(group: SectionsNavVisibilityGroup): string[] {
  return [
    `/admin/collections/${group.collectionSlug}`,
    ...group.related.map((slug) => `/admin/collections/${slug}`),
    `/admin/globals/${group.pageSlug}`,
  ];
}

/** Set text only when it changes so the mutation observer does not loop. */
function setText(element: Element | null | undefined, text: string): void {
  if (element && element.textContent !== text) element.textContent = text;
}

/** Hide or restore the nav and dashboard entries for disabled sections. */
export function SectionsNavVisibility({ groups = [] }: SectionsNavVisibilityProps) {
  const pathname = usePathname();
  const disabled = useRef(new Set<string>());
  const labels = useRef<Record<string, string>>(
    Object.fromEntries(groups.map((group) => [group.key, group.label])),
  );

  useEffect(() => {
    let cancelled = false;

    /** Apply the current switches to whatever the admin has rendered. */
    const apply = () => {
      for (const group of groups) {
        const selector = groupHrefs(group)
          .map((href) => `a[href^="${href}"]`)
          .join(', ');
        document.querySelectorAll<HTMLAnchorElement>(selector).forEach((link) => {
          // Sidebar entries and dashboard/recently-viewed cards each need their
          // own wrapper hidden; a bare document link is hidden directly.
          const card = link.closest<HTMLElement>('.card');
          const target = link.closest<HTMLElement>('.nav__link-wrapper') ?? card ?? link;
          target.style.display = disabled.current.has(group.key) ? 'none' : '';
        });

        // A switched-off section should remove its whole admin group, not
        // leave an empty heading with its page and taxonomies hidden.
        const anchorHref = `/admin/collections/${group.collectionSlug}`;
        const groupToggle = document.querySelector<HTMLAnchorElement>(
          `.nav-group a[href^="${anchorHref}"]`,
        );
        const navGroup = groupToggle?.closest<HTMLElement>('.nav-group');
        if (navGroup) {
          navGroup.style.display = disabled.current.has(group.key) ? 'none' : '';
        }

        const dashboardCard = document.querySelector(
          `.card.card-${group.collectionSlug}`,
        );
        const dashboardGroup = dashboardCard?.closest<HTMLElement>('.collections__group');
        if (dashboardGroup) {
          dashboardGroup.style.display = disabled.current.has(group.key) ? 'none' : '';
        }

        // Payload's admin.group is static, so the group heading uses the
        // section alias here while the collection and page labels themselves
        // come from the Settings-backed label functions.
        setText(navGroup?.querySelector('.nav-group__label'), labels.current[group.key] ?? group.label);
        setText(
          dashboardGroup?.querySelector('h2'),
          labels.current[group.key] ?? group.label,
        );
      }
    };

    const load = async () => {
      try {
        const response = await fetch('/api/globals/settings?depth=0', {
          credentials: 'include',
        });
        const settings = (await response.json()) as {
          contentRoutes?: Partial<
            Record<string, { enabled?: unknown; label?: unknown } | undefined>
          >;
        };
        if (cancelled) return;
        disabled.current = new Set(
          groups
            .filter((group) => settings?.contentRoutes?.[group.key]?.enabled === false)
            .map((group) => group.key),
        );
        for (const group of groups) {
          const configured = settings?.contentRoutes?.[group.key]?.label;
          labels.current[group.key] =
            typeof configured === 'string' && configured.trim()
              ? configured.trim()
              : group.label;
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
  }, [pathname, groups]);

  return null;
}
