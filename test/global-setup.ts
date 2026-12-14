// Writes each fixture's search-items packs (views/<person id>/search-items.*.bin)
// before any test reads them. They are not committed: this connector's writer
// makes them from the fixture's own synthetic records byte for byte as medrec
// 0.9.23 wrote them (test/fixture-views.test.ts holds the other packs to that),
// so they are made here, from the folder medrec wrote its views over
// (scripts/own-folder.mjs), into the fixture tree, where .gitignore keeps them.

import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OWN, ownFolder } from '../scripts/own-folder.mjs';
import { writeViewsAt } from '../src/views/local';

export const FIXTURES = join(import.meta.dirname, 'fixtures');
export const ITEMS = /^search-items\.[0-9a-f]{12}\.bin$/;

/** Writes the search-items packs of every prepared fixture; returns how many. */
export function writeFixtureItems(): number {
  const scratch = mkdtempSync(join(tmpdir(), 'oyh-fixture-items-'));
  let n = 0;
  try {
    for (const fixture of OWN) {
      const views = join(FIXTURES, fixture, 'views');
      if (!existsSync(join(views, 'views.json'))) continue;
      const folder = ownFolder(fixture, join(scratch, fixture));
      writeViewsAt(folder);
      for (const pid of readdirSync(join(folder, 'views'))) {
        if (!pid.startsWith('p_') || !existsSync(join(views, pid))) continue;
        for (const f of readdirSync(join(folder, 'views', pid))) {
          if (!ITEMS.test(f)) continue;
          copyFileSync(join(folder, 'views', pid, f), join(views, pid, f));
          n++;
        }
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  return n;
}

export function setup(): void {
  writeFixtureItems();
}
