/**
 * Import-map plumbing for the admin panel.
 *
 * Payload's generator only probes the framework conventions it knows
 * (`app/(payload)/admin`, `src/app/(payload)/admin`). A site that groups its
 * backend inside another route group (for example `src/app/(core)/(payload)/`)
 * had to spell out `admin.importMap.importMapFile` in its payload config and
 * keep it in sync with the folder layout.
 *
 * Core now finds the admin route folder itself and fills `importMapFile` and
 * `baseDir`, so a site config carries no import-map path at all. Generation
 * itself stays with Payload's `payload generate:importmap` command, which reads
 * the same resolved config.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { SiteAdminConfig } from '../site.js';

/** Framework roots Payload writes an app into. */
const APP_ROOTS = [path.join('app'), path.join('src', 'app')];

/** Directories that never contain admin routes. */
const SKIPPED_DIRECTORIES = new Set(['node_modules', '.next', '.git', 'dist', 'build']);

/** Bound the scan so a config import stays cheap on large repositories. */
const MAX_SCAN_DEPTH = 6;

function isDirectory(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isDirectory();
  } catch {
    return false;
  }
}

function isFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

/** Rank candidates: a real `(payload)/admin` folder wins over a stray file. */
function rank(candidate: string): number {
  const normalized = candidate.replace(/\\/g, '/');
  if (/\/\(payload\)\/admin\/importMap\.js$/.test(normalized)) return 0;
  if (/\/admin\/importMap\.js$/.test(normalized)) return 1;
  return 2;
}

/**
 * Locate the import map file Payload should generate for this project, walking
 * the app roots so route groups nested around `(payload)` are found too.
 * Returns undefined when the project has no admin folder yet.
 */
export function findAdminImportMap(
  rootDir: string = process.env.ROOT_DIR?.trim() || process.cwd(),
): string | undefined {
  const roots = APP_ROOTS.map((relative) => path.resolve(rootDir, relative)).filter(
    isDirectory,
  );
  if (!roots.length) return undefined;

  const found: string[] = [];
  const queue = roots.map((dir) => ({ dir, depth: 0 }));
  const visited = new Set<string>();

  while (queue.length) {
    const next = queue.shift();
    if (!next) break;
    const { dir, depth } = next;
    if (visited.has(dir) || depth > MAX_SCAN_DEPTH) continue;
    visited.add(dir);

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    if (entries.some((entry) => entry.isFile() && entry.name === 'importMap.js')) {
      found.push(path.join(dir, 'importMap.js'));
      continue;
    }

    for (const entry of entries) {
      if (!entry.isDirectory() || SKIPPED_DIRECTORIES.has(entry.name)) continue;
      queue.push({ dir: path.join(dir, entry.name), depth: depth + 1 });
    }
  }

  found.sort((left, right) => rank(left) - rank(right) || left.length - right.length);
  return found[0];
}

/**
 * Fill the import map settings a site omitted. An explicit site value always
 * wins, so a project with an unusual layout can still point Payload elsewhere.
 */
export function withAdminImportMap(
  admin: SiteAdminConfig = {},
  rootDir: string = process.env.ROOT_DIR?.trim() || process.cwd(),
): SiteAdminConfig {
  const importMapFile = admin.importMap?.importMapFile ?? findAdminImportMap(rootDir);
  return {
    ...admin,
    importMap: {
      baseDir: admin.importMap?.baseDir ?? rootDir,
      ...(importMapFile ? { importMapFile } : {}),
    },
  };
}

/** Whether the project already has an admin import map file to generate into. */
export function hasAdminImportMap(rootDir?: string): boolean {
  const file = findAdminImportMap(rootDir);
  return Boolean(file && isFile(file));
}
