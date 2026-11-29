// A medicine's prescriptions and fills, and what they work out to (medrec
// 0.9.18, its data contract's "Medicines"). test/fixtures/refills is medrec's
// own tests/fixtures/medicines, and test/golden.test.ts holds every answer
// over medrec's own views of it to medrec's. These are what those answers
// say, mirroring medrec's tests/mcp.rs
// a_medicine_has_what_its_fills_work_out_to_and_private_fills_stay_out, what
// a stale medicines.json gives, and the pieces.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ownFolder } from '../scripts/own-folder.mjs';
import { ParsedCache } from '../src/records/folder';
import { medicineFields, swapRemove, type MedicinesView } from '../src/records/medicines';
import type { JsonObject } from '../src/records/model';
import { parseExact } from '../src/records/numbers';
import { callTool } from '../src/records/tools';
import { ViewsStore } from '../src/views/store';
import { folderAt } from './support';

interface Result {
  folder: string;
  name: string;
  arguments?: Record<string, unknown>;
  answer: { result: { structuredContent: Record<string, unknown> } };
}
interface Item {
  id: string;
  fields?: { derived?: Record<string, unknown>; fills?: { record: string }[]; changes?: unknown[] };
}
const golden = parseExact(readFileSync(join(import.meta.dirname, 'golden/medrec.json'), 'utf8')) as { as_of: string; results: Result[] };
const answer = (args: Record<string, unknown>) => golden.results.find((g) => g.folder === 'refills' && g.name === 'medrec_records' && JSON.stringify(g.arguments) === JSON.stringify(args))!.answer.result.structuredContent;
const one = (args: Record<string, unknown>) => (answer(args).items as Item[]).find((i) => i.fields?.derived !== undefined)!;
const fills = (m: Item) => (m.fields!.fills ?? []).map((f) => f.record);

describe("medrec's answers", () => {
  it('work out a medicine without its private fill in an answer about the whole household, and list none of it', () => {
    const m = one({ kind: 'medications', response_format: 'detailed' });
    expect(m.fields!.derived!.runs_out).toBe('2024-03-15');
    expect(m.fields!.derived!.open).toBeUndefined();
    expect(m.fields!.derived!.gaps).toEqual([expect.objectContaining({ days: 9 })]);
    expect(fills(m)).toEqual(['r_fillfirstaaaaaaaaaa', 'r_claimfillaaaaaaaaaa']);
    expect(JSON.stringify(answer({ kind: 'medications', response_format: 'detailed' }))).not.toContain('r_fillcontainedaaaaaa');
    expect(m.fields!.changes).toHaveLength(2);
  });

  it('give all of it in an answer about its person, and no fills in a short one', () => {
    const m = one({ kind: 'medications', person: 'Robin', response_format: 'detailed' });
    expect(m.fields!.derived!.runs_out).toBe('2024-04-08');
    expect(fills(m)).toHaveLength(3);
    expect(one({ kind: 'medications', person: 'Robin' }).fields!.fills).toBeUndefined();
  });
});

describe('a stale medicines.json', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'oyh-refills-'));
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));
  it('adds nothing to a medicine once a mark changed after medrec wrote it', async () => {
    const root = ownFolder('refills', join(scratch, 'marked'), { views: true });
    const marks = join(root, 'Robin Example/marks.json');
    const v = JSON.parse(readFileSync(marks, 'utf8')) as { private: unknown[] };
    v.private.push({ id: 'o_examplemarkaaaaaaaa', item: 'r_prescriptionaaaaaaa', private: true, at: '2024-07-06T12:00:00Z' });
    writeFileSync(marks, JSON.stringify(v));
    const store = new ViewsStore(folderAt(root, new ParsedCache()));
    const got = (await callTool('medrec_records', { kind: 'medications', person: 'Robin', response_format: 'detailed' }, { store, today: golden.as_of }))!.structuredContent as { items: Item[] };
    expect(got.items.length).toBeGreaterThan(0);
    expect(got.items.every((i) => i.fields?.derived === undefined && i.fields?.fills === undefined)).toBe(true);
  });
});

describe('the pieces', () => {
  const view = (medicine: JsonObject): MedicinesView => ({ schema: 'medrec-medicines/v1', medicines: [medicine] });
  const derived = { runs_out: '2024-04-08', next_refill: '2024-04-01', next_refill_rule: 'runs_out_less_7', open: { runs_out: '2024-03-15', changes: [{ what: 'dose' }], name: 'Example', gaps: [] } };
  const none = () => false;

  it("say nothing of a medicine private whole in an answer about the whole household, and all of it in one about its person", () => {
    const v = view({ private: true, records: ['r_a'], derived, fills: [] });
    expect(medicineFields(v, true, true, none).size).toBe(0);
    expect(medicineFields(v, false, false, none).get('r_a')).toEqual({ derived: { runs_out: '2024-04-08', next_refill: '2024-04-01', next_refill_rule: 'runs_out_less_7' } });
  });

  it("take derived.open for the household, without its changes and name, keeping medrec's key order", () => {
    const got = medicineFields(view({ records: ['r_a'], derived, fills: [] }), true, true, none).get('r_a')!;
    expect(got).toEqual({ derived: { runs_out: '2024-03-15', gaps: [] }, fills: [], changes: [{ what: 'dose' }] });
    expect(Object.keys(swapRemove({ a: 1, b: 2, c: 3, d: 4 }, 'b'))).toEqual(['a', 'd', 'c']);
  });

  it("leave out of the household's fills one private by the view or by a mark since, and a private prescription a fill names", () => {
    const held = (id: string) => id === 'r_lateclaim';
    const v = view({
      records: ['r_a'],
      prescriptions: [{ record: 'r_rx', private: true }],
      fills: [{ record: 'r_f1', private: true }, { record: 'r_f2', claim: 'r_c2', also_claims: ['r_lateclaim'] }, { record: 'r_f3', prescription: 'r_rx', date: '2024-01-01' }],
    });
    const got = medicineFields(v, true, true, held);
    expect(got.get('r_a')!.fills).toEqual([{ record: 'r_f3', date: '2024-01-01' }]);
    // Every record and fill of the medicine carries the same fields.
    expect([...got.keys()]).toEqual(['r_a', 'r_f1', 'r_f2', 'r_f3']);
    expect(medicineFields(v, false, true, held).get('r_a')!.fills).toHaveLength(3);
  });

  it('add nothing without a view, or to a medicine with nothing to add', () => {
    expect(medicineFields(null, false, true, none).size).toBe(0);
    expect(medicineFields(view({ records: ['r_a'], derived: {} }), false, false, none).size).toBe(0);
  });
});
