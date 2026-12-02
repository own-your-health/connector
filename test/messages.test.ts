// A portal's messages and one visit from two sources (medrec 0.9.14, its data
// contract's "Messages" and "Events"). test/golden.test.ts holds every answer
// over medrec's own views of test/fixtures/messages to medrec's. These are what
// those answers say, the same messages read from their files and from this
// connector's own views script, and the pieces.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ownFolder } from '../scripts/own-folder.mjs';
import { ParsedCache } from '../src/records/folder';
import type { RecordEntry } from '../src/records/model';
import { parseExact } from '../src/records/numbers';
import { RawStore, type Store } from '../src/records/store';
import { callTool, namingKept } from '../src/records/tools';
import { recordDetail } from '../src/records/views';
import { writeViewsAt } from '../src/views/local';
import { ViewsStore } from '../src/views/store';
import { folderAt } from './support';

interface Result {
  folder: string;
  name: string;
  arguments?: Record<string, unknown>;
  answer: { result: { isError?: boolean; content: { text: string }[]; structuredContent: Record<string, unknown> } };
}
interface Item {
  id: string;
  private?: string;
  title: string;
  detail?: string;
  fields?: Record<string, unknown>;
}
const golden = parseExact(readFileSync(join(import.meta.dirname, 'golden/medrec.json'), 'utf8')) as { as_of: string; results: Result[] };
const ofMessages = golden.results.filter((g) => g.folder === 'messages');
const answer = (args: Record<string, unknown>) => ofMessages.find((g) => g.name === 'medrec_records' && JSON.stringify(g.arguments) === JSON.stringify(args))!.answer.result;
const items = (args: Record<string, unknown>) => answer(args).structuredContent.items as Item[];
const LONG = 'Example reply about the visit, with a first line long enough that a list row clips it short.';

describe("medrec's answers", () => {
  it('list each message with who sent it and its first line', () => {
    const details = items({ kind: 'messages', person: 'Robin' }).map((i) => [i.title, i.detail]);
    expect(details).toContainEqual(['Example follow-up question', `from Dana Sample, MD: ${Array.from(LONG).slice(0, 80).join('')}…`]);
    expect(details).toContainEqual(['Message', 'from Example Health: Example reminder with no visit named.']);
    expect(details).toContainEqual(['Message', 'Example note with no sender.']);
    expect(details).toContainEqual(['Example attachment only', 'from Example Health']);
  });

  it('refuse active of kind messages', () => {
    const r = answer({ kind: 'messages', active: true });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toMatch(/active does not apply to kind `messages`: a message is not current or ended/);
  });

  it("leave a member out of the others' same_visit and of a place difference in an answer about the whole household", () => {
    const person = items({ kind: 'events', person: 'Robin', response_format: 'detailed' }).find((e) => e.fields?.differences !== undefined)!;
    const whole = items({ kind: 'events', response_format: 'detailed' }).find((e) => e.id === person.id)!;
    const visits = (e: Item) => (e.fields!.members as { kind: string; same_visit?: string[] }[]).filter((m) => m.kind === 'encounter');
    expect(visits(person)).toHaveLength(2);
    expect(visits(person).every((m) => m.same_visit?.length === 1)).toBe(true);
    expect(person.fields!.differences).toEqual([expect.objectContaining({ field: 'place', rule: 'E2' })]);
    expect(visits(whole)).toHaveLength(1);
    expect(visits(whole)[0]!.same_visit).toBeUndefined();
    expect(whole.fields!.differences).toBeUndefined();
    // medrec 0.9.20 says nothing of how many members it left out.
    expect(whole.fields!.private_members).toBeUndefined();
  });
});

describe('the messages', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'oyh-messages-'));
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));
  const files = ownFolder('messages', join(scratch, 'files'));
  const own = ownFolder('messages', join(scratch, 'own'));
  writeViewsAt(own);
  const stores: [string, () => Store][] = [
    ['the files', () => new RawStore(folderAt(files, new ParsedCache()))],
    ["this connector's own views", () => new ViewsStore(folderAt(own, new ParsedCache()))],
  ];
  it("are private in medrec's answer by their words and by their visit", () => {
    const areas = Object.fromEntries(items({ kind: 'messages', person: 'Robin' }).map((i) => [i.title, i.private]));
    expect(areas['Example medicine question']).toBe('mental_health');
    expect(areas['Example follow-up question']).toBe('household');
    expect(items({ kind: 'messages' }).map((i) => i.title)).not.toContain('Example medicine question');
  });
  const args = { kind: 'messages', person: 'Robin' };
  for (const [from, store] of stores) {
    it(`are listed from ${from} as medrec lists them`, async () => {
      const got = (await callTool('medrec_records', args, { store: store(), today: golden.as_of }))!.structuredContent as { items: Item[] };
      // Neither has medrec's private.json, so neither says which are private.
      expect(got.items).toEqual(items(args).map(({ private: _, ...i }) => i));
    });
  }
});

describe('the pieces', () => {
  const message = (fields: Record<string, unknown>) => ({ id: 'r_aaaaaaaaaaaaaaaaaaaa', kind: 'message', display: 'Message', fields }) as unknown as RecordEntry;

  it("give a message's detail as medrec's record_detail", () => {
    expect(recordDetail(message({ from: 'Example Clinician', text: ['Example reply about the visit.'] }))).toBe('from Example Clinician: Example reply about the visit.');
    expect(recordDetail(message({ from: 'Example Clinician' }))).toBe('from Example Clinician');
    expect(recordDetail(message({ text: ['\r\n  \n  Example line  \r\nnext'] }))).toBe('Example line');
    expect(recordDetail(message({ from: 'Example Clinician', text: ['  '] }))).toBe('from Example Clinician: ');
    expect(recordDetail(message({ text: [7, 'Example'] }))).toBeUndefined();
    expect(recordDetail(message({}))).toBeUndefined();
    // 80 characters, not UTF-16 units.
    const line = '😀'.repeat(81);
    expect(recordDetail(message({ text: [line] }))).toBe(`${'😀'.repeat(80)}…`);
    expect(recordDetail(message({ text: ['😀'.repeat(80)] }))).toBe('😀'.repeat(80));
  });

  // medrec's src/mcp.rs a_held_back_member_is_named_by_no_other_member_or_difference.
  it("leave the ids and values of members left out, and keep a member's keys in medrec's order", () => {
    const a = 'r_aaaaaaaaaaaaaaaaaaaa';
    const b = 'r_bbbbbbbbbbbbbbbbbbbb';
    const date = { field: 'date', rule: 'T2', values: [{ from: 'portal', value: '2024-06-10' }, { from: 'claims', value: '2024-06-11' }] };
    const place = { field: 'place', rule: 'E2', values: [{ from: 'portal', record: a, value: 'Sample Place' }, { from: 'portal', record: b, value: 'SAMPLE PLACE LLC' }] };
    const whole = { members: [{ record: a, same_visit: [b] }, { record: b, same_visit: [a] }], differences: [place, date] };
    expect(namingKept(whole)).toEqual(whole);
    const left = namingKept({ members: [{ record: a, same_visit: [b], kind: 'encounter', title: 'Visit' }], money: null, differences: [place, date] });
    expect(left).toEqual({ members: [{ record: a, title: 'Visit', kind: 'encounter' }], money: null, differences: [date] });
    expect(Object.keys((left.members as object[])[0]!)).toEqual(['record', 'title', 'kind']);
    expect(Object.keys(namingKept({ members: [], differences: [place], links: [] }))).toEqual(['members', 'links']);
  });
});
