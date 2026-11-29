// An invoice's only amount as its amount due, and a bill whose payment equals
// another visit's claim (medrec 0.9.13, its data contract's "An invoice's only
// amount" and "Bills"). test/golden.test.ts holds every answer over medrec's own
// views of test/fixtures/invoices to medrec's. These are the same papers read
// from their files and from this connector's own views script, which have no
// bills.json and so no conflict, and the pieces.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ownFolder } from '../scripts/own-folder.mjs';
import { dueLine, inferred } from '../src/records/fields';
import { ParsedCache } from '../src/records/folder';
import { parseExact } from '../src/records/numbers';
import { RawStore, type Store } from '../src/records/store';
import { callTool } from '../src/records/tools';
import { bills } from '../src/records/views';
import { writeViewsAt } from '../src/views/local';
import { ViewsStore, billsOf, type BillsView } from '../src/views/store';
import type { Privacy } from '../src/records/private';
import { folderAt } from './support';

interface Result {
  folder: string;
  name: string;
  arguments?: Record<string, unknown>;
  answer: { result: { structuredContent: Record<string, unknown> } };
}
const golden = parseExact(readFileSync(join(import.meta.dirname, 'golden/medrec.json'), 'utf8')) as { as_of: string; results: Result[] };
const ofInvoices = golden.results.filter((g) => g.folder === 'invoices');
const INFERRED = "inferred: the invoice's only amount";
const PAID = 'd_invoicepaidaaaaaaaaa';
const OPEN = 'd_invoiceopenaaaaaaaaa';
const APPLIED = 'd_invoiceappliedaaaaaa';
const LABELLED = 'd_statementaaaaaaaaaaa';

describe("an invoice's only amount", () => {
  const scratch = mkdtempSync(join(tmpdir(), 'oyh-invoices-'));
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));
  const files = ownFolder('invoices', join(scratch, 'files'));
  const own = ownFolder('invoices', join(scratch, 'own'));
  writeViewsAt(own);
  const stores: [string, () => Store][] = [
    ['the files', () => new RawStore(folderAt(files, new ParsedCache()))],
    ["this connector's own views", () => new ViewsStore(folderAt(own, new ParsedCache()))],
  ];
  const call = async (store: Store, name: string, args: Record<string, unknown>) => (await callTool(name, args, { store, today: golden.as_of }))!.structuredContent as Record<string, unknown>;

  it("is in medrec's answers, with the conflict", () => {
    const labeled = (id: string) => ofInvoices.find((g) => g.name === 'medrec_document' && g.arguments?.id === id && g.arguments.person === undefined)!.answer.result.structuredContent.labeled;
    expect(labeled(PAID)).toEqual([`Amount due: 60.00 USD (${INFERRED})`]);
    expect(labeled(APPLIED)).toBeUndefined();
    expect(labeled(LABELLED)).toEqual(['Amount due: 35.00 USD, by 2025-05-31']);
    const list = ofInvoices.find((g) => g.name === 'medrec_records' && g.arguments?.kind === 'bills' && g.arguments.person === 'Robin')!;
    const detail = (id: string) => (list.answer.result.structuredContent.items as { id: string; detail: string }[]).find((x) => x.id === id)?.detail;
    expect(detail(PAID)).toMatch(new RegExp(`^Bill, amount due ${INFERRED}, what was paid equals the share of another visit's claim \\(e_[a-z2-7]{20}\\), so it may not be for this one, paid$`));
    expect(detail(OPEN)).toMatch(new RegExp(`^Bill, amount due ${INFERRED}`));
    expect(detail(LABELLED)).not.toMatch(/inferred/);
  });

  for (const [over, store] of stores) {
    it(`gives medrec's labeled lines, read from ${over}`, async () => {
      const documents = ofInvoices.filter((g) => g.name === 'medrec_document');
      expect(documents).toHaveLength(8);
      for (const g of documents) expect((await call(store(), 'medrec_document', g.arguments!)).labeled, JSON.stringify(g.arguments)).toEqual(g.answer.result.structuredContent.labeled);
    });

    it(`is said in a bill's detail and the summary, read from ${over}, which say nothing of a conflict`, async () => {
      const items = (await call(store(), 'medrec_records', { kind: 'bills', person: 'Robin' })).items as { id: string; detail: string }[];
      const detail = (id: string) => items.find((x) => x.id === id)?.detail;
      expect(detail(PAID)).toBe(`Bill, amount due ${INFERRED}`);
      expect(detail(OPEN)).toBe(`Bill, amount due ${INFERRED}`);
      expect(detail(LABELLED)).toMatch(/^Bill(, past due)?$/);
      const summary = JSON.stringify(await call(store(), 'medrec_summary', { person: 'Robin' }));
      expect(summary).toContain(`80.00 USD due (${INFERRED})`);
      expect(summary).toContain('35.00 USD due 2025-05-31');
    });
  }
});

describe("a conflict's other visit", () => {
  const scratch = mkdtempSync(join(tmpdir(), 'oyh-conflict-'));
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));
  const root = ownFolder('invoices', join(scratch, 'medrec'), { views: true });
  const store = new ViewsStore(folderAt(root, new ParsedCache()));
  const detail = async (privacy: Privacy | undefined, args: Record<string, unknown>) => {
    const s = privacy === undefined ? store : (Object.assign(Object.create(store), { privacy: async () => privacy }) as ViewsStore);
    const items = ((await callTool('medrec_records', { kind: 'bills', ...args }, { store: s, today: golden.as_of }))!.structuredContent as { items: { id: string; detail: string }[] }).items;
    return items.find((x) => x.id === PAID)?.detail;
  };

  it('is named unless an answer about the whole household holds its event back', async () => {
    const event = (await detail(undefined, {}))!.match(/another visit's claim \((e_[a-z2-7]{20})\)/)![1]!;
    const held: Privacy = { areas: new Map([[event, 'mental_health']]) };
    expect(await detail(held, {})).toBe(`Bill, amount due ${INFERRED}, what was paid equals the share of another visit's claim, so it may not be for this one, paid`);
    expect(await detail(held, { person: 'Robin' })).toBe(`Bill, amount due ${INFERRED}, what was paid equals the share of another visit's claim (${event}), so it may not be for this one, paid`);
    // Whose private items are not known has every bill held back with its event.
    expect(await detail({ areas: new Map(), unknown: { why: 'marks-unreadable' } }, {})).toBeUndefined();
  });
});

describe('the pieces', () => {
  it('say any amount_due_from is inferred, and none without one', () => {
    for (const from of ['only_amount', 'a_later_way', '']) expect(inferred({ amount_due_from: from })).toBe(INFERRED);
    for (const s of [{ amount_due_from: null }, {}, null, undefined]) expect(inferred(s)).toBeUndefined();
    expect(dueLine({ amount: '60.00', currency: 'USD' }, undefined, INFERRED)).toBe(`Amount due: 60.00 USD (${INFERRED})`);
    expect(dueLine({ amount: '60.00', currency: 'USD' }, '2025-01-31', INFERRED)).toBe(`Amount due: 60.00 USD (${INFERRED}), by 2025-01-31`);
    expect(dueLine(undefined, '2025-01-31', INFERRED)).toBe('Due by 2025-01-31');
  });

  it("carry a summary bill's amount_due_from from its statement", () => {
    const doc = (id: string, from?: string) => ({ id, path: `${id}.pdf`, doc_type: 'bill', date: '2025-01-02', organization: id, statement: { amount_due: { amount: '10.00', currency: 'USD' }, ...(from === undefined ? {} : { amount_due_from: from }) } });
    const [a, b] = bills([doc('d_a', 'only_amount'), doc('d_b')] as never, [], '2025-01-01');
    expect([a!.amount_due_from, b!.amount_due_from]).toEqual(['only_amount', undefined]);
  });

  it("take a bill's conflict by its event, whatever its reason", () => {
    const view = (conflict: unknown): BillsView => ({ bills: { d_x: { settled: true, conflict } as never } });
    expect(billsOf(view({ reason: 'paid_equals_another_claim', claim: 'r_c', event: 'e_v' })).standing.get('d_x')).toEqual({ settled: true, conflict: 'e_v' });
    expect(billsOf(view({ reason: 'a_later_reason', event: 'e_v' })).standing.get('d_x')?.conflict).toBe('e_v');
    for (const c of [undefined, null, {}, { event: 7 }, 'e_v']) expect(billsOf(view(c)).standing.get('d_x')?.conflict, JSON.stringify(c)).toBeUndefined();
  });
});
