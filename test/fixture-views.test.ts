// The binary views in test/fixtures (search-items, search-hay and text packs,
// docs/views.md) come only from each fixture's own synthetic records: medrec
// 0.9.23 wrote them over those records, and this connector's writer, run here
// over the same records, writes every one of them again byte for byte. A
// committed .bin that the records do not produce fails here. The search-items
// packs are not committed: test/global-setup.ts writes them from the records
// before the tests, and each fixture's views.json names exactly the files there. Each fixture's
// folder is scripts/own-folder.mjs's; `node scripts/golden.mjs` writes its
// views again with the medrec on PATH (`medrec views write`, in a scratch HOME).

import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { OWN, ownFolder } from '../scripts/own-folder.mjs';
import { VIEWS_INDEX, storedName, type ViewsIndex } from '../src/views/format';
import { writeViewsAt } from '../src/views/local';
import { ITEMS } from './global-setup';

const FIXTURES = join(import.meta.dirname, 'fixtures');
const scratch = mkdtempSync(join(tmpdir(), 'oyh-fixture-views-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** Every file under `dir`, relative to it. */
function files(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)));
}

const prepared = OWN.filter((f) => existsSync(join(FIXTURES, f, 'views', 'views.json')));

describe('the fixtures binary views', () => {
  it('are in more than one fixture', () => {
    expect(prepared.length).toBeGreaterThan(1);
  });

  it.each(prepared)('%s: views.json names exactly the files there', (fixture) => {
    const views = join(FIXTURES, fixture, 'views');
    const index = JSON.parse(readFileSync(join(views, VIEWS_INDEX.replace(/^views\//, '')), 'utf8')) as ViewsIndex;
    const named = Object.entries(index.people)
      .flatMap(([pid, p]) => Object.entries(p.files).map(([name, md5]) => join(pid, storedName(name, md5))))
      .sort();
    const there = files(views).filter((f) => f !== 'views.json').sort();
    expect(there).toEqual(named);
    expect(there.some((f) => ITEMS.test(f.split('/').pop()!))).toBe(true);
  });

  it.each(prepared)('%s: each .bin is what its records give', (fixture) => {
    const committed = join(FIXTURES, fixture, 'views');
    const bins = files(committed).filter((f) => f.endsWith('.bin'));
    expect(bins.length).toBeGreaterThan(0);
    // The folder medrec wrote them over (scripts/own-folder.mjs), without them.
    const again = ownFolder(fixture, join(scratch, fixture));
    writeViewsAt(again);
    for (const bin of bins) {
      const written = join(again, 'views', bin);
      expect(existsSync(written), `${fixture}/views/${bin} is not what the records give`).toBe(true);
      expect(readFileSync(written).equals(readFileSync(join(committed, bin))), `${fixture}/views/${bin}`).toBe(true);
    }
  });
});
