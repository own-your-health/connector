// A person's history of data updates (medrec 0.9.19, its data contract's
// "Changes"). test/fixtures/history is a household medrec 0.9.19 kept a
// history of: two imports of Robin's records, with a condition marked private
// since, and Alex's history unreadable. test/golden.test.ts holds every answer
// over its views to medrec's. These are what those answers say, what a stale
// history gives, and the pieces.

import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ownFolder } from '../scripts/own-folder.mjs';
import { Folder, ParsedCache } from '../src/records/folder';
import { addCounts, entryFields, said, title } from '../src/records/history';
import { parseExact } from '../src/records/numbers';
import { RawStore, type Store } from '../src/records/store';
import { callTool } from '../src/records/tools';
import { VIEWS_INDEX, personDir, storedName, type ViewsIndex } from '../src/views/format';
import { ViewsStore } from '../src/views/store';
import { LocalSource, folderAt } from './support';

interface Item {
  id: string;
  title: string;
  detail: string;
  fields: Record<string, unknown>;
}
interface Answer {
  items: Item[];
  warnings?: { code: string; message: string }[];
}
const golden = parseExact(readFileSync(join(import.meta.dirname, 'golden/medrec.json'), 'utf8')) as { as_of: string };
const scratch = mkdtempSync(join(tmpdir(), 'oyh-history-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const views = () => new ViewsStore(folderAt(ownFolder('history', join(scratch, `h${n++}`), { views: true }), new ParsedCache()));
const ask = async (args: Record<string, unknown>, store: Store = views()) => (await callTool('medrec_records', args, { store, today: golden.as_of }))!;

describe('kind changes', () => {
  it('gives each update whole about its person, newest first', async () => {
    const got = (await ask({ kind: 'changes', person: 'Robin' })).structuredContent as unknown as Answer;
    expect(got.items.map((i) => i.title)).toEqual(['Data update: import by fakeprov', 'Data update: import by fakeprov']);
    expect(got.items.every((i) => i.id.startsWith('g_') && i.fields.records !== undefined && i.fields.open === undefined && i.fields.at === undefined)).toBe(true);
  });

  it('gives the household what is open, one line of what is private that counts nothing, and whose history does not read', async () => {
    const got = (await ask({ kind: 'changes' })).structuredContent as unknown as Answer;
    expect(got.items.every((i) => Object.keys(i.fields).join() === 'by,open')).toBe(true);
    expect(got.warnings!.map((w) => w.code)).toEqual(['history-unreadable', 'private-per-person']);
    expect(got.warnings!.at(-1)!.message).toBe("Private items show only in their person's own answers.");
    expect(got.warnings!.find((w) => w.code === 'history-unreadable')!.message).toContain('Alex Example');
  });

  it("is an error about a person whose history does not read, saying what to do on the household's computer", async () => {
    const got = await ask({ kind: 'changes', person: 'Alex' });
    expect(got.isError).toBe(true);
    expect(got.content[0]!.text).toMatch(/Alex Example's history in medrec does not read.*changes\/ folder aside/s);
  });

  it('says the same of what is private when nothing is held back', async () => {
    const got = (await ask({ kind: 'changes', since: '2000-01-01', until: '2000-12-31' })).structuredContent as unknown as Answer;
    expect(got.items).toEqual([]);
    expect(got.warnings!.map((w) => w.code)).toEqual(['history-unreadable', 'private-per-person']);
  });

  it('refuses active', async () => {
    const got = await ask({ kind: 'changes', active: true });
    expect(got.content[0]!.text).toMatch(/active does not apply to kind `changes`/);
  });

  it('says medrec has not prepared it once a mark changed after medrec wrote it, and the summary has no line of it', async () => {
    const root = ownFolder('history', join(scratch, 'marked'), { views: true });
    const marks = join(root, 'Robin Example/marks.json');
    const v = JSON.parse(readFileSync(marks, 'utf8')) as { private: unknown[] };
    v.private.push({ id: 'o_examplemarkaaaaaaaa', item: 'r_examplerecordaaaaa', private: true, at: '2026-01-02T12:00:00Z' });
    writeFileSync(marks, JSON.stringify(v));
    const store = new ViewsStore(folderAt(root, new ParsedCache()));
    const got = await ask({ kind: 'changes', person: 'Robin' }, store);
    expect(got.isError).toBe(true);
    expect(got.content[0]!.text).toMatch(/medrec has not prepared Robin Example's history of data updates for assistants/);
    const s = (await callTool('medrec_summary', { person: 'Robin' }, { store, today: golden.as_of }))!.structuredContent as { summary: { sections: { section: string }[] } };
    expect(s.summary.sections.some((x) => x.section === 'changes')).toBe(false);
  });

  it('is not prepared from the files alone', async () => {
    const store = new RawStore(folderAt(ownFolder('history', join(scratch, 'files')), new ParsedCache()));
    const got = await ask({ kind: 'changes', person: 'Robin' }, store);
    expect(got.content[0]!.text).toMatch(/has not prepared Robin Example's history/);
  });
});

/** The views of test/fixtures/history with Robin's one month as each of `months`, and Alex's history readable and empty. In the index, a month of `closed` changed only what is private: its `open` counts nothing and it has no `at`, as medrec 0.9.20 writes it. */
function longHistory(at: string, months: string[], closed: readonly string[] = []): string {
  const root = ownFolder('history', at, { views: true });
  const index = JSON.parse(readFileSync(join(root, VIEWS_INDEX), 'utf8')) as ViewsIndex;
  const md5 = (b: string) => createHash('md5').update(b).digest('hex');
  for (const [pid, v] of Object.entries(index.people)) {
    const name = (f: string) => join(root, personDir(pid) + storedName(f, v.files[f]!));
    const was = JSON.parse(readFileSync(name('changes.json'), 'utf8')) as { months: { month: string }[]; unreadable?: boolean };
    const one = was.months[0];
    const body = one === undefined ? undefined : readFileSync(name(`changes-${one.month}.json`), 'utf8');
    const idx = JSON.stringify({ schema: 'medrec-changes-index/v1', person: pid, months: body === undefined ? [] : months.map((month) => (closed.includes(month) ? { month, open: {} } : { ...one, month })) });
    v.files['changes.json'] = md5(idx);
    writeFileSync(join(root, personDir(pid) + storedName('changes.json', md5(idx))), idx);
    if (body === undefined) continue;
    for (const month of months) {
      const text = body.replace(`"month":"${one!.month}"`, `"month":"${month}"`);
      v.files[`changes-${month}.json`] = md5(text);
      writeFileSync(join(root, personDir(pid) + storedName(`changes-${month}.json`, md5(text))), text);
    }
  }
  writeFileSync(join(root, VIEWS_INDEX), JSON.stringify(index));
  return root;
}

/** A local folder that refuses a request past `budget`, as Drive's source does. */
class Budgeted extends LocalSource {
  constructor(root: string, private readonly budget: number) {
    super(root);
  }
  remaining(): number {
    return Math.max(0, this.budget - this.reads);
  }
}

describe('a long history', () => {
  // 18 months, newest first, as medrec keeps them: 2026-06 back to 2025-01.
  const months = Array.from({ length: 18 }, (_, i) => new Date(Date.UTC(2026, 5 - i, 1)).toISOString().slice(0, 7));
  it('reads only the months since and until touch', async () => {
    const root = longHistory(join(scratch, 'long'), months);
    const source = new LocalSource(root);
    const store = new ViewsStore(new Folder(source, new ParsedCache(), root));
    await ask({ kind: 'changes', person: 'Robin', since: '2025-03-01', until: '2025-04-30' }, store);
    expect([...new Set(source.readPaths.filter((x) => /changes-\d{4}-\d{2}/.test(x)).map((x) => x.match(/changes-(\d{4}-\d{2})/)![1]))].sort()).toEqual(['2025-03', '2025-04']);
  });

  it('reads, for the whole household, no month in which only what is private changed, so such months cost no request', async () => {
    const closed = months.filter((_, i) => i % 3 !== 0);
    const root = longHistory(join(scratch, 'closed'), months, closed);
    const source = new LocalSource(root);
    const store = new ViewsStore(new Folder(source, new ParsedCache(), root));
    const read = () => [...new Set(source.readPaths.flatMap((x) => x.match(/changes-(\d{4}-\d{2})/)?.[1] ?? []))].sort();
    const household = await ask({ kind: 'changes' }, store);
    expect(household.isError).toBeFalsy();
    expect(read()).toEqual(months.filter((m) => !closed.includes(m)).sort());
    // An answer about the person reads every month.
    await ask({ kind: 'changes', person: 'Robin' }, store);
    expect(read()).toEqual([...months].sort());
  });

  it('asks for a person or fewer months when its months are more than the call may read', async () => {
    const root = longHistory(join(scratch, 'budget'), months);
    const store = new ViewsStore(new Folder(new Budgeted(root, 12), new ParsedCache(), root));
    const got = await ask({ kind: 'changes' }, store);
    expect(got.isError).toBe(true);
    expect(got.content[0]!.text).toMatch(/more than one request may read.*one person, or with since and until/s);
  });
});

describe('the pieces', () => {
  it('say what made an update and its counts in words, as medrec does', () => {
    expect(title({ kind: 'upgrade', from: '0.9.18', backfilled: 'a count' })).toBe('upgrade from 0.9.18, backfilled from a count');
    expect(said({ added: { result: 2, claim: 1 }, derived: { result_flagged: { result: 1 }, bill_settled: { bill: 1 } } })).toBe('3 added, 0 changed, 0 removed, 1 bill settled, 1 result flagged');
  });

  it('sum counts by what they count', () => {
    expect(addCounts([{ added: { a: 1 } }, { added: { a: 2 }, derived: { now_current: { c: 1 } } }])).toEqual({ added: { a: 3 }, changed: {}, removed: {}, derived: { now_current: { c: 1 } } });
  });

  it("take an entry's id, time and open out in medrec's key order", () => {
    const e = { id: 'g_x', at: '2026-01-01T00:00:00Z', medrec: '0.9.19', by: { kind: 'edit' }, records: {}, counts: {}, open: {} };
    expect(Object.keys(entryFields(e))).toEqual(['counts', 'records', 'medrec', 'by']);
  });
});
