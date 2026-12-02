/**
 * Guards the paths that are strings until something resolves them at install or
 * import-map time: the admin component specifiers and the package's `exports`
 * targets. A casing slip in either passes `tsc` on Windows and only breaks on a
 * case-sensitive filesystem, so walk the real directory entries instead.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { coreAdminComponents } from '../src/payload/components/paths';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(path.join(packageRoot, 'package.json'), 'utf8')) as {
  name: string;
  exports: Record<string, Record<string, string>>;
};

/** Resolve a path only when every segment matches its on-disk spelling. */
function existsWithExactCase(target: string): boolean {
  const relative = path.relative(packageRoot, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return false;

  let current = packageRoot;
  for (const segment of relative.split(path.sep)) {
    let entries: string[];
    try {
      entries = readdirSync(current);
    } catch {
      return false;
    }
    if (!entries.includes(segment)) return false;
    current = path.join(current, segment);
  }
  return true;
}

/** The source file a dist subpath came from, if it exists under the same case. */
function sourcePath(subpath: string): string | null {
  for (const extension of ['.ts', '.tsx']) {
    const candidate = path.join(packageRoot, 'src', `${subpath}${extension}`);
    if (existsWithExactCase(candidate)) return candidate;
  }
  return null;
}

test('every admin component specifier names a real source file and export', () => {
  for (const [key, specifier] of Object.entries(coreAdminComponents)) {
    assert.ok(
      specifier.startsWith(`${manifest.name}/payload/components/`),
      `${key} is not a package component specifier: ${specifier}`,
    );

    const [subpath, exportName] = specifier.slice(manifest.name.length + 1).split('#');
    assert.ok(exportName, `${key} names no export: ${specifier}`);

    const file = sourcePath(subpath);
    assert.ok(file, `${key} points at ${subpath}, which has no source file with that exact case`);

    const source = readFileSync(file, 'utf8');
    assert.match(
      source,
      new RegExp(`export\\s+(?:const|function|class)\\s+${exportName}\\b`),
      `${key} points at ${exportName}, which ${subpath} does not export`,
    );
  }
});

test('every package export target names a source file with exact case', () => {
  for (const [subpath, conditions] of Object.entries(manifest.exports)) {
    for (const [condition, target] of Object.entries(conditions)) {
      // Wildcard exports resolve any matching file; the files they cover are
      // checked by the imports themselves.
      if (target.includes('*')) continue;
      assert.ok(
        target.startsWith('./dist/'),
        `${subpath} (${condition}) is not under dist: ${target}`,
      );

      const base = target.slice('./dist/'.length).replace(/\.(?:js|d\.ts)$/, '');
      const found = ['.ts', '.tsx'].some((extension) =>
        existsWithExactCase(path.join(packageRoot, 'src', `${base}${extension}`)),
      );
      assert.ok(
        found,
        `${subpath} (${condition}) -> ${target} has no matching source file with exact case`,
      );
    }
  }
});
