/**
 * Process-local public paths owned by site collections.
 *
 * Payload builds collection config before a request reaches Settings, and the
 * Pages slug hook needs to reject a page that would shadow a fixed collection
 * route. The config factory registers these paths once during startup.
 */
const roots = new Set<string>();

/** Normalize a public path to its first URL segment. */
export function siteCollectionRoot(path: string): string {
  return path.split('/').filter(Boolean)[0] ?? '';
}

/** Replace the registered site-collection paths for this process. */
export function registerSiteCollectionPaths(paths: readonly string[]): void {
  roots.clear();
  for (const path of paths) {
    const root = siteCollectionRoot(path);
    if (root) roots.add(root);
  }
}

/** The first path segments reserved by site collections. */
export function siteCollectionPathRoots(): string[] {
  return [...roots];
}

/** Whether a Pages slug would be shadowed by a site-collection route. */
export function shadowsSiteCollection(slug: string): boolean {
  return siteCollectionPathRoots().some(
    (root) => slug === root || slug.startsWith(`${root}/`),
  );
}
