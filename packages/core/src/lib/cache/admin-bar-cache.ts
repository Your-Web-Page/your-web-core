/**
 * Remembers browsers that answered "no Payload session" so public pages stop
 * calling /api/core/admin/session on every navigation. The flag is written by the
 * toolbar probe and cleared from the admin sidebar (ClearAdminBarCache) once an
 * authenticated user loads the CMS.
 */
const ANONYMOUS_KEY = 'ywp:admin-bar:anonymous';

/** Returns true when a previous probe confirmed there is no active Payload session in this browser. */
export function hasAnonymousAdminSession(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    return window.localStorage.getItem(ANONYMOUS_KEY) === '1';
  } catch {
    return false;
  }
}

/** Writes the anonymous flag to localStorage so future navigations skip the session probe. */
export function rememberAnonymousAdminSession(): void {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(ANONYMOUS_KEY, '1');
  } catch {
    /* Storage can be unavailable (private mode, blocked site data). */
  }
}

/** Clears the anonymous flag; called when an authenticated user loads the CMS admin. */
export function forgetAnonymousAdminSession(): void {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.removeItem(ANONYMOUS_KEY);
  } catch {
    /* Storage can be unavailable (private mode, blocked site data). */
  }
}
