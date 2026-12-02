import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { findAdminImportMap, withAdminImportMap } from '../src/payload/import-map.js';

/** Create a throwaway project tree containing the given relative files. */
function makeTree(files: string[]): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yourweb-import-map-'));
  for (const file of files) {
    const full = path.join(root, ...file.split('/'));
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, 'export {};\n');
  }
  return root;
}

function removeTree(root: string): void {
  fs.rmSync(root, { recursive: true, force: true });
}

test('the admin import map is found through nested route groups', () => {
  const root = makeTree([
    'src/app/(core)/(payload)/admin/importMap.js',
    'src/app/(frontend)/page.tsx',
  ]);

  try {
    assert.equal(
      findAdminImportMap(root),
      path.join(root, 'src', 'app', '(core)', '(payload)', 'admin', 'importMap.js'),
    );
  } finally {
    removeTree(root);
  }
});

test('a payload admin folder is preferred over a stray import map', () => {
  const root = makeTree([
    'app/other/importMap.js',
    'app/(payload)/admin/importMap.js',
  ]);

  try {
    assert.equal(
      findAdminImportMap(root),
      path.join(root, 'app', '(payload)', 'admin', 'importMap.js'),
    );
  } finally {
    removeTree(root);
  }
});

test('withAdminImportMap fills the discovered file and keeps explicit values', () => {
  const root = makeTree(['app/(payload)/admin/importMap.js']);

  try {
    const discovered = withAdminImportMap({}, root);
    assert.equal(discovered.importMap?.baseDir, root);
    assert.equal(
      discovered.importMap?.importMapFile,
      path.join(root, 'app', '(payload)', 'admin', 'importMap.js'),
    );

    const explicit = withAdminImportMap(
      { importMap: { baseDir: '/custom', importMapFile: '/custom/map.js' } },
      root,
    );
    assert.equal(explicit.importMap?.baseDir, '/custom');
    assert.equal(explicit.importMap?.importMapFile, '/custom/map.js');
  } finally {
    removeTree(root);
  }
});

test('a project without an app tree gets no importMapFile', () => {
  const root = makeTree(['package.json']);

  try {
    assert.equal(findAdminImportMap(root), undefined);
    const admin = withAdminImportMap({}, root);
    assert.equal(admin.importMap?.baseDir, root);
    assert.equal(admin.importMap?.importMapFile, undefined);
  } finally {
    removeTree(root);
  }
});
