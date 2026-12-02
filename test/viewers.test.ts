// Who sees everything (medrec 0.9.21, its data contract's "Who sees what").
// test/fixtures/viewers is a household medrec made: two adults and a child,
// each with a condition marked private, where Alex sees everything and Sam
// keeps the private rules, each with an account. test/golden.test.ts holds
// every answer over its views to medrec's, as each viewer. These are how an
// account is matched to a viewer, and what makes none match.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ownFolder } from '../scripts/own-folder.mjs';
import { ParsedCache } from '../src/records/folder';
import type { Account } from '../src/records/store';
import { callTool } from '../src/records/tools';
import { VIEWS_INDEX, type ViewsIndex } from '../src/views/format';
import { ViewsStore } from '../src/views/store';
import { folderAt } from './support';

const scratch = mkdtempSync(join(tmpdir(), 'oyh-viewers-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const fresh = () => ownFolder('viewers', join(scratch, `v${n++}`), { views: true });
const storeAt = (root: string) => new ViewsStore(folderAt(root, new ParsedCache()));
const google = (email: string): Account => ({ provider: 'google', email });
const index = (root: string) => JSON.parse(readFileSync(join(root, VIEWS_INDEX), 'utf8')) as ViewsIndex;
const accountOf = (root: string, name: string) => {
  const v = index(root);
  const id = Object.keys(v.viewers ?? {}).find((pid) => JSON.parse(readFileSync(join(root, 'household.json'), 'utf8')).people.find((p: { id: string; name: string }) => p.id === pid)?.name === name);
  return v.viewers![id!]!.accounts![0]!.email!;
};

describe('an account', () => {
  const root = fresh();
  const alex = accountOf(root, 'Alex Example');
  const sam = accountOf(root, 'Sam Example');

  it("is the viewer whose accounts hold it, without regard to case, and sees what that viewer's sees says", async () => {
    const s = storeAt(root);
    const h = await s.household();
    expect(await s.seesEverything(h, google(alex))).toBe(true);
    expect(await s.seesEverything(h, google(alex.toUpperCase()))).toBe(true);
    expect(await s.seesEverything(h, google(alex.toLowerCase()))).toBe(true);
    expect(await s.seesEverything(h, google(sam))).toBe(false);
    expect(await s.seesEverything(h, google('nobody@example.com'))).toBe(false);
  });

  it('gets every private item, tagged and with no private-per-person, only when it sees everything', async () => {
    const ask = async (email: string) => (await callTool('medrec_records', { kind: 'conditions' }, { store: storeAt(root), today: '2026-11-25', account: google(email) }))!.structuredContent as { items: { person: string; private?: string }[]; warnings?: { code: string }[] };
    const all = await ask(alex.toUpperCase());
    expect(all.items.map((i) => [i.person, i.private !== undefined])).toEqual([
      ['Robin Example', true],
      ['Alex Example', true],
      ['Sam Example', true],
    ]);
    expect(all.warnings ?? []).toEqual([]);
    for (const email of [sam, 'nobody@example.com']) {
      const rules = await ask(email);
      expect(rules.items).toEqual([]);
      expect(rules.warnings!.map((w) => w.code)).toEqual(['private-per-person']);
    }
  });

  it('that two viewers both hold, or of views made from another household.json, or of views without viewers, sees what the private rules show', async () => {
    const shared = fresh();
    const v = index(shared);
    for (const w of Object.values(v.viewers!)) w.accounts = [{ provider: 'google', email: alex }];
    writeFileSync(join(shared, VIEWS_INDEX), JSON.stringify(v));
    const changed = fresh();
    writeFileSync(join(changed, 'household.json'), `${readFileSync(join(changed, 'household.json'), 'utf8')}\n`);
    const none = fresh();
    const w = index(none);
    delete w.viewers;
    writeFileSync(join(none, VIEWS_INDEX), JSON.stringify(w));
    for (const r of [shared, changed, none]) {
      const s = storeAt(r);
      expect(await s.seesEverything(await s.household(), google(alex))).toBe(false);
    }
  });
});
