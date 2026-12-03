/**
 * Announcement scheduling shared by every site.
 *
 * Core stores the schedule in Settings; a consuming site renders the bar. The
 * boundary rules live here so every site agrees on timezone-independent ISO
 * dates and invalid values never hide a notice.
 */

/** The schedule fields an announcement may carry. */
export interface AnnouncementSchedule {
  startAt?: unknown;
  endAt?: unknown;
}

/** Parse an optional ISO date into milliseconds, or NaN when absent/invalid. */
function boundary(value: unknown): number {
  if (value === null || value === undefined || value === '') return Number.NaN;
  return Date.parse(String(value));
}

/**
 * Whether the schedule includes this instant.
 *
 * An absent or invalid boundary is treated as open-ended. Callers that cache
 * the rendered page must re-evaluate this in the browser at the boundary.
 */
export function announcementIsLive(
  announcement: AnnouncementSchedule | null | undefined,
  now = Date.now(),
): boolean {
  const start = boundary(announcement?.startAt);
  const end = boundary(announcement?.endAt);
  if (!Number.isNaN(start) && start > now) return false;
  if (!Number.isNaN(end) && end < now) return false;
  return true;
}

/**
 * The next future boundary in the schedule, or null when no boundary remains.
 * A browser can use this to wake exactly when a notice should appear or retire.
 */
export function nextAnnouncementBoundary(
  announcement: AnnouncementSchedule | null | undefined,
  now = Date.now(),
): number | null {
  const candidates = [boundary(announcement?.startAt), boundary(announcement?.endAt)]
    .filter((value) => !Number.isNaN(value) && value > now)
    .sort((left, right) => left - right);
  return candidates[0] ?? null;
}
