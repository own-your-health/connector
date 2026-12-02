// A watch's or band's data (medrec 0.9.23, its data contract's "Wearables").
// test/fixtures/wearables is a household medrec made: Robin's stream carries
// medrec's invented googlehealth stream, Alex's has none. test/golden.test.ts
// holds every answer over its views to medrec's. These hold the same answers
// from the files alone (index.json read whole, as for a person whose views are
// missing or stale), the view this connector's own script writes to medrec's,
// and that no other answer has a wearable.

import { readFileSync, readdirSync, rmSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ownFolder } from '../scripts/own-folder.mjs';
import { ParsedCache } from '../src/records/folder';
import { parseExact } from '../src/records/numbers';
import { RawStore, type Store } from '../src/records/store';
import { callTool } from '../src/records/tools';
import { WEARABLE } from '../src/records/wearables';
import { VIEWS_INDEX, type ViewsIndex } from '../src/views/format';
import { writeViewsAt } from '../src/views/local';
import { ViewsStore } from '../src/views/store';
import { folderAt } from './support';

interface Golden {
  as_of: string;
  results: { folder: string; viewer?: string; name: string; arguments?: Record<string, unknown>; answer: { result?: { structuredContent?: unknown; isError?: boolean } } }[];
}
const golden = parseExact(readFileSync(join(import.meta.dirname, 'golden/medrec.json'), 'utf8')) as Golden;
const ours = golden.results.filter((g) => g.folder === 'wearables');
const asked = ours.filter((g) => g.arguments?.kind === 'wearables' && g.answer.result?.isError !== true);
const others = ours.filter((g) => g.arguments?.kind !== 'wearables' && g.answer.result?.isError !== true);

const scratch = mkdtempSync(join(tmpdir(), 'oyh-wearables-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const fresh = (views = false) => ownFolder('wearables', join(scratch, `w${n++}`), { views });
const call = async (store: Store, g: Golden['results'][number]) => (await callTool(g.name, g.arguments, { store, today: golden.as_of }))!;
/**
 * The answer without the connector's own warning where no private.json is
 * (the files, and its own script's views), which every answer about one person
 * carries whatever its kind.
 */
const withoutNotPrepared = (s: unknown) => {
  const x = s as { warnings?: { code: string }[] };
  if (!x?.warnings) return s;
  const warnings = x.warnings.filter((w) => w.code !== 'private-not-prepared');
  const { warnings: _, ...rest } = x;
  return warnings.length > 0 ? { ...rest, warnings } : rest;
};

/** The ids of Robin's wearable records. */
const worn: string[] = (() => {
  const idx = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures/wearables/Robin Example/index.json'), 'utf8')) as { records: { id: string; kind: string }[] };
  return idx.records.filter((r) => r.kind === WEARABLE).map((r) => r.id);
})();

describe('wearables from the files', () => {
  it('has the wearable records to test with', () => {
    expect(worn.length).toBe(26);
    expect(asked.length).toBeGreaterThan(10);
  });

  const root = fresh();
  for (const g of asked) {
    it(`answers as medrec does: ${JSON.stringify(g.arguments)}`, async () => {
      const got = await call(new RawStore(folderAt(root, new ParsedCache())), g);
      expect(withoutNotPrepared(got.structuredContent)).toEqual(g.answer.result!.structuredContent);
    });
  }

  for (const g of others) {
    it(`leaves them out of every other answer: ${g.name} ${JSON.stringify(g.arguments)}`, async () => {
      // Events and the history are medrec's alone: from the files, an error that says so.
      const text = JSON.stringify(await call(new RawStore(folderAt(root, new ParsedCache())), g));
      for (const id of worn) expect(text).not.toContain(id);
    });
  }
});

describe("the connector's own views", () => {
  const root = fresh();
  writeViewsAt(root);
  const medrec = join(import.meta.dirname, 'fixtures/wearables/views');
  const pids = readdirSync(medrec).filter((f) => f.startsWith('p_'));
  const fileOf = (dir: string, pid: string) => readdirSync(join(dir, pid)).find((f) => f.startsWith('wearables.'))!;

  it("write each person's wearables.json as medrec writes it, byte for byte", () => {
    expect(pids.length).toBe(2);
    for (const pid of pids) expect(readFileSync(join(root, 'views', pid, fileOf(join(root, 'views'), pid)), 'utf8')).toBe(readFileSync(join(medrec, pid, fileOf(medrec, pid)), 'utf8'));
  });

  it('hold no wearable in any other view', () => {
    for (const pid of pids) {
      for (const f of readdirSync(join(root, 'views', pid)).filter((f) => !f.startsWith('wearables.'))) {
        const text = readFileSync(join(root, 'views', pid, f), 'latin1');
        for (const id of worn) expect(text, f).not.toContain(id);
      }
    }
  });

  for (const g of asked) {
    it(`answer as medrec does: ${JSON.stringify(g.arguments)}`, async () => {
      expect(withoutNotPrepared((await call(new ViewsStore(folderAt(root, new ParsedCache())), g)).structuredContent)).toEqual(g.answer.result!.structuredContent);
    });
  }
});

describe("medrec's views", () => {
  const first = asked.find((g) => g.arguments?.person === 'Robin' && Object.keys(g.arguments).length === 2)!;
  const none = asked.find((g) => g.arguments?.person === 'Alex')!;

  it('know a person with none by the MD5 of their wearables.json, without reading it', async () => {
    const root = fresh(true);
    const v = JSON.parse(readFileSync(join(root, VIEWS_INDEX), 'utf8')) as ViewsIndex;
    const h = JSON.parse(readFileSync(join(root, 'household.json'), 'utf8')) as { people: { id: string; name: string }[] };
    const alex = h.people.find((p) => p.name === 'Alex Example')!.id;
    expect(v.people[alex]!.files['wearables.json']).toBeDefined();
    rmSync(join(root, 'views', alex, readdirSync(join(root, 'views', alex)).find((f) => f.startsWith('wearables.'))!));
    expect((await call(new ViewsStore(folderAt(root, new ParsedCache())), none)).structuredContent).toEqual(none.answer.result!.structuredContent);
  });

  it("read a person's files when their views have no wearables.json (a medrec before 0.9.23)", async () => {
    const root = fresh(true);
    const v = JSON.parse(readFileSync(join(root, VIEWS_INDEX), 'utf8')) as ViewsIndex;
    for (const p of Object.values(v.people)) delete p.files['wearables.json'];
    writeFileSync(join(root, VIEWS_INDEX), JSON.stringify(v));
    expect((await call(new ViewsStore(folderAt(root, new ParsedCache())), first)).structuredContent).toEqual(first.answer.result!.structuredContent);
  });
});
