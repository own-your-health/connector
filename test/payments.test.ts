// A source's own bills and payments (medrec 0.9.15, its data contract's "Bills
// and payments from a source" and "Bills"). test/golden.test.ts holds every
// answer over medrec's own views of test/fixtures/payments to medrec's. These
// are what those answers say, the same bills and payments read from their
// files and from this connector's own views script, and the pieces.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ownFolder } from '../scripts/own-folder.mjs';
import { ParsedCache } from '../src/records/folder';
import type { DocumentEntry, RecordEntry } from '../src/records/model';
import { parseExact } from '../src/records/numbers';
import { RawStore, type Store } from '../src/records/store';
import { callTool, cardPaid } from '../src/records/tools';
import { Gate } from '../src/records/private';
import { bills, recordDetail, sourceBills } from '../src/records/views';
import { writeViewsAt } from '../src/views/local';
import { ViewsStore, billsOf, privacyOf } from '../src/views/store';
import { folderAt } from './support';

interface Result {
  folder: string;
  name: string;
  arguments?: Record<string, unknown>;
  answer: { result: { isError?: boolean; content: { text: string }[]; structuredContent: Record<string, unknown> } };
}
interface Item {
  kind: string;
  id: string;
  private?: string;
  title: string;
  detail?: string;
  amount_due?: string;
  fields?: Record<string, unknown>;
}
interface Section {
  section: string;
  items: { id?: string; detail?: string; private?: string }[];
}
const golden = parseExact(readFileSync(join(import.meta.dirname, 'golden/medrec.json'), 'utf8')) as { as_of: string; results: Result[] };
const answer = (folder: string, name: string, args: Record<string, unknown>) => golden.results.find((g) => g.folder === folder && g.name === name && JSON.stringify(g.arguments) === JSON.stringify(args))!.answer.result;
const items = (args: Record<string, unknown>) => answer('payments', 'medrec_records', args).structuredContent.items as Item[];
const billSection = (args: Record<string, unknown>) => ((answer('payments', 'medrec_summary', args).structuredContent.summary as { sections: Section[] }).sections.find((s) => s.section === 'bills')!);

describe("medrec's answers", () => {
  it("list a source's bills by their records, with what is left and their statements", () => {
    const rows = items({ kind: 'bills', person: 'Robin' }).filter((i) => i.kind === 'bill').map((i) => [i.kind, i.detail, i.amount_due, i.fields?.papers]);
    expect(rows).toEqual([
      ['bill', 'bill, 45.00 USD left', '45.00 USD', undefined],
      ['bill', 'bill, cancelled', '25.00 USD', undefined],
      ['bill', 'bill, 30.00 USD left', '30.00 USD', [expect.stringMatching(/^d_/)]],
      ['bill', 'bill, paid', '0.00 USD', undefined],
    ]);
  });

  it('leave a private bill out of an answer about the whole household', () => {
    const [held] = items({ kind: 'bills', person: 'Robin' }).filter((i) => i.private !== undefined);
    expect(held!.detail).toBe('bill, 45.00 USD left');
    expect(items({ kind: 'bills' }).map((i) => i.id)).not.toContain(held!.id);
  });

  it("put a source's bill, its statement and its payments in the visit's event, and leave a private payment out of an answer about the whole household", () => {
    type Member = { role?: string; kind: string; record?: string; document?: string };
    const event = (args: Record<string, unknown>) => items(args).find((e) => (e.fields?.members as Member[]).some((m) => m.role === 'bill'))!;
    const person = event({ kind: 'events', person: 'Robin', response_format: 'detailed' });
    const roles = (e: Item) => (e.fields!.members as Member[]).map((m) => m.role);
    expect(roles(person).filter((r) => r === 'bill' || r === 'payment')).toEqual(['bill', 'payment', 'payment']);
    const bill = items({ kind: 'bills', person: 'Robin' }).find((i) => Array.isArray(i.fields?.papers))!;
    const [statement] = bill.fields!.papers as string[];
    expect((person.fields!.members as Member[]).find((m) => m.document === statement)).toMatchObject({ role: 'paper', kind: 'bill' });
    expect((person.fields!.members as Member[]).find((m) => m.record === bill.id)).toMatchObject({ role: 'bill' });
    const whole = event({ kind: 'events', response_format: 'detailed' });
    expect(roles(whole).filter((r) => r === 'payment')).toEqual(['payment']);
    expect(whole.fields!.private_members).toBeUndefined();
    const held = items({ kind: 'timeline', person: 'Robin' }).find((i) => i.kind === 'payment' && i.private !== undefined)!;
    expect((whole.fields!.members as Member[]).map((m) => m.record)).not.toContain(held.id);
  });

  it('show bills and payments on the timeline by their amounts', () => {
    const details = items({ kind: 'timeline', person: 'Robin' })
      .filter((i) => i.kind === 'bill' || i.kind === 'payment')
      .map((i) => i.detail);
    expect(details).toEqual(expect.arrayContaining(['owes 45.00 USD', 'cancelled: owes 25.00 USD', 'owes 30.00 USD', 'owes 0.00 USD', 'paid 20.00 USD', 'paid 10.00 USD', 'paid 99.00 USD']));
  });

  it("list a source's bills in the summary by their statement, else their record", () => {
    const ids = billSection({ person: 'Robin' }).items.map((i) => i.id);
    expect(ids).toEqual([expect.stringMatching(/^r_/), expect.stringMatching(/^d_/)]);
  });

  it('page messages with a hint that does not name active', () => {
    expect(answer('messages', 'medrec_records', { kind: 'messages', person: 'Robin', limit: 2 }).structuredContent.hint).toMatch(/narrow with person, since\/until or name\.$/);
  });
});

describe('the bills and payments', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'oyh-payments-'));
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));
  const files = ownFolder('payments', join(scratch, 'files'));
  const own = ownFolder('payments', join(scratch, 'own'));
  writeViewsAt(own);
  const stores: [string, () => Store][] = [
    ['the files', () => new RawStore(folderAt(files, new ParsedCache()))],
    ["this connector's own views", () => new ViewsStore(folderAt(own, new ParsedCache()))],
  ];
  // Neither has medrec's private.json, so neither says which are private.
  const open = <T extends { private?: string }>(xs: T[]) => xs.map(({ private: _, ...x }) => x);
  for (const [from, store] of stores) {
    it(`are on the timeline from ${from} as medrec has them`, async () => {
      const args = { kind: 'timeline', person: 'Robin' };
      const got = (await callTool('medrec_records', args, { store: store(), today: golden.as_of }))!.structuredContent as { items: Item[] };
      expect(got.items).toEqual(open(items(args)));
    });
    it(`are listed as bills from ${from}, without medrec's bills.json, by their records`, async () => {
      const args = { kind: 'bills', person: 'Robin' };
      const got = (await callTool('medrec_records', args, { store: store(), today: golden.as_of }))!.structuredContent as { items: Item[]; warnings?: { code: string }[] };
      // Without bills.json there are no card charges (medrec 0.9.20), which only it lists.
      const want = open(items(args)).filter((i) => i.kind !== 'payment');
      // The views' records name no statements, so there the statement is listed too, as a paper.
      if (from === 'the files') expect(got.items).toEqual(want);
      else expect(got.items.filter((i) => i.kind === 'bill')).toEqual(want.map(({ fields: _, ...i }) => i));
      const [warning] = (got.warnings as { code: string; message: string }[]).filter((w) => w.code === 'bills-not-prepared');
      expect(warning!.message).toMatch(/a statement may list the same bill again, so do not add the two\. Tell the user medrec 0\.9\.15 or later prepares them/);
    });
    it(`are in the summary from ${from} as medrec lists them`, async () => {
      const got = (await callTool('medrec_summary', { person: 'Robin' }, { store: store(), today: golden.as_of }))!.structuredContent as { summary: { sections: Section[] } };
      expect(got.summary.sections.find((s) => s.section === 'bills')).toEqual({ ...billSection({ person: 'Robin' }), items: open(billSection({ person: 'Robin' }).items) });
    });
  }
});

describe('the pieces', () => {
  const rec = (kind: string, status: string, fields: Record<string, unknown>) => ({ id: 'r_example', kind, key: 'k', display: 'Example', status, fields }) as unknown as RecordEntry;

  // medrec's src/views.rs a_bill_or_payment_says_its_amount_and_whether_cancelled.
  it("give a bill's and a payment's detail as medrec's record_detail", () => {
    expect(recordDetail(rec('bill', 'issued', { owed: { amount: '30.0', currency: 'USD' } }))).toBe('owes 30.00 USD');
    expect(recordDetail(rec('bill', 'cancelled', { owed: { amount: '30.0', currency: 'USD' } }))).toBe('cancelled: owes 30.00 USD');
    expect(recordDetail(rec('payment', 'cancelled', { amount: { amount: '12', currency: 'USD' } }))).toBe('cancelled: paid 12.00 USD');
    expect(recordDetail(rec('payment', 'active', { amount: { amount: '1.2345' } }))).toBe('paid 1.2345 USD');
    expect(recordDetail(rec('bill', 'issued', { owed: { amount: 'about 5', currency: 'EUR' } }))).toBe('owes about 5 EUR');
    expect(recordDetail(rec('bill', 'issued', { owed: { amount: 30 } }))).toBeUndefined();
    expect(recordDetail(rec('payment', 'active', {}))).toBeUndefined();
  });

  it("list a source's bill among the statements by its date, and not a statement it lists", () => {
    const doc = (id: string, date: string) => ({ id, path: `${id}.pdf`, doc_type: 'bill', date, organization: id, statement: { amount_due: { amount: '10.00', currency: 'USD' } } }) as unknown as DocumentEntry;
    const bill = (id: string, date: string, status: string, owed: string, documents: string[] = []) => ({ ...rec('bill', status, { owed: { amount: owed, currency: 'USD' }, provider: 'Example Health' }), id, date, documents }) as unknown as RecordEntry;
    const records = [bill('r_new', '2025-03-01', 'issued', '5', ['d_paper']), bill('r_gone', '2025-04-01', 'cancelled', '5'), bill('r_done', '2025-04-01', 'balanced', '5'), bill('r_zero', '2025-04-01', 'issued', '0')];
    const got = bills([doc('d_old', '2025-01-01'), doc('d_paper', '2025-03-01'), doc('d_late', '2025-05-01')], sourceBills(records, new Set()), '2025-06-01');
    expect(got.map((b) => [b.document, b.record, b.amount_due, b.statements])).toEqual([
      ['d_late', undefined, '10.00 USD', 1],
      ['d_paper', 'r_new', '5.00 USD', 1],
      ['d_old', undefined, '10.00 USD', 1],
    ]);
    expect(bills([], sourceBills(records, new Set(['d_paper'])), '2025-06-01')[0]!.document).toBeUndefined();
    expect(bills([], sourceBills(records, new Set()), '2025-06-01', new Set(['r_new']))).toEqual([]);
  });

  it("read a source's bill rows from bills.json, and only those with record", () => {
    const got = billsOf({ bills: { d_x: { settled: false }, r_x: { record: 'r_x', title: 'Example Health', date: '2025-03-01', currency: 'USD', status: 'issued', amount_due: '5.00', left: '5.00', settled: false, papers: ['d_y'] } } });
    expect(got.sources).toEqual([{ id: 'r_x', settled: false, date: '2025-03-01', title: 'Example Health', currency: 'USD', status: 'issued', left: '5.00', amount_due: '5.00', papers: ['d_y'] }]);
  });
});

describe('card charges (medrec 0.9.20)', () => {
  const card = { card: 'c_example', otherPerson: false, conflict: false };
  const shown = () => true;

  it('say what they paid in medrec\'s words, naming the visit only where the answer may', () => {
    expect(cardPaid({ ...card, sameAs: 'r_x' }, shown)).toBe("the same as the source's payment");
    expect(cardPaid({ ...card, otherPerson: true, conflict: true }, shown)).toBe("also fits another person's visits, so it pays none");
    expect(cardPaid({ ...card, conflict: true }, shown)).toBe('fits more than one visit or claim, so it pays none');
    expect(cardPaid(card, shown)).toBe('paid no visit');
    expect(cardPaid({ ...card, paid: { event: 'e_x', pending: false, claim: false } }, shown)).toBe('paid a visit (e_x)');
    expect(cardPaid({ ...card, paid: { event: 'e_x', pending: false, claim: true } }, shown)).toBe('paid one claim of a visit (e_x)');
    expect(cardPaid({ ...card, paid: { event: 'e_x', pending: true, claim: false } }, () => false)).toBe('payment pending at a visit');
  });

  it('are read from bills.json without the card\'s digits', () => {
    const { cards } = billsOf({
      cards: [
        { card: 'c_one', provider: 'Example Health', on: '2026-03-06', amount: '25.00', currency: 'USD', evidence: { card_last4: '0000' }, events: ['e_x'], applied: [{ event: 'e_x', claims: ['r_x'], amount: '25.00', by: 'card', equals: 'claim', pending: true }] },
        { card: 'c_two', other_person: true, conflict: true, events: [] },
        { provider: 'no id' },
      ],
    });
    expect(cards).toEqual([
      { card: 'c_one', provider: 'Example Health', on: '2026-03-06', amount: '25.00', currency: 'USD', otherPerson: false, conflict: false, paid: { event: 'e_x', pending: true, claim: true } },
      { card: 'c_two', otherPerson: true, conflict: true },
    ]);
    expect(JSON.stringify(cards)).not.toContain('0000');
  });

  it('are private by private.json, and held back unjudged, and never opened by a name in an answer about the whole household', () => {
    const privacy = privacyOf({ records: {}, documents: {}, events: {}, studies: {}, unreported_studies: [], cards: { c_private: { area: 'household' } }, unjudged_cards: ['c_unjudged'] });
    expect(privacy.areas.get('c_private')).toBe('household');
    expect(privacy.unjudged?.has('c_unjudged')).toBe(true);
    const p = { id: 'p_one', name: 'Robin Example', folder: 'Robin Example' } as Parameters<Gate['keep']>[0];
    const gate = new Gate(true, new Map([[p.id, privacy]]));
    expect(gate.keep(p, 'c_private', () => true)).toBe(false);
    expect(gate.keep(p, 'c_unjudged', () => true)).toBe(false);
    expect(gate.keep(p, 'c_open', () => false)).toBe(true);
    // A record a name opens, as before.
    const named = new Gate(true, new Map([[p.id, privacyOf({ records: { r_x: { area: 'mental_health' } }, documents: {}, events: {}, studies: {}, unreported_studies: [] })]]));
    expect(named.keep(p, 'r_x', () => true)).toBe(true);
  });

  it('are all held back from an answer about the whole household when the person\'s marks do not read', () => {
    const p = { id: 'p_one', name: 'Robin Example', folder: 'Robin Example' } as Parameters<Gate['keep']>[0];
    const gate = new Gate(true, new Map([[p.id, privacyOf({ marks_unreadable: true })]]));
    expect(gate.keep(p, 'c_any', () => false)).toBe(false);
  });
});
