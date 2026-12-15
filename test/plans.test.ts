// Payment plans on bills (medrec 0.12.0, its data contract's "Payment plans").
// test/golden.test.ts holds every answer over medrec's views of
// test/fixtures/plans to medrec's. These hold the words on other days than the
// recorded one, what the answers leave out, and a person without bills.json.

import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ownFolder } from '../scripts/own-folder.mjs';
import { ParsedCache } from '../src/records/folder';
import type { JsonObject } from '../src/records/model';
import { saidPlan } from '../src/records/plans';
import { callTool, cardPaid } from '../src/records/tools';
import { VIEWS_INDEX } from '../src/views/format';
import { ViewsStore, billsOf, type BillsView } from '../src/views/store';
import { folderAt } from './support';

const scratch = mkdtempSync(join(tmpdir(), 'oyh-plans-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const root = ownFolder('plans', join(scratch, 'plans'), { views: true });
const index = JSON.parse(readFileSync(join(root, 'Robin Example/index.json'), 'utf8')) as { person: string; documents: { id: string; organization?: string; date?: string }[] };
const bill = (organization: string, date: string) => index.documents.find((d) => d.organization === organization && d.date === date)!.id;
const STAY = bill('Example Harbor Hospital', '2026-09-20');
const LATER = bill('Example Harbor Hospital', '2026-11-20');
const SCAN = bill('Sample Imaging Center', '2026-07-20');
const EYE = bill('Sample Eye Room', '2026-05-20');
const PLAIN = bill('Example Walk-in Clinic', '2026-06-01');
const HELD = bill('Example Quiet Clinic', '2026-09-01');

interface Item {
  id: string;
  detail: string;
  source?: string;
}
interface Answer {
  items: Item[];
  warnings?: { code: string; message: string }[];
  summary: { sections: { section: string; items: Item[] }[] };
}
const ask = async (name: string, args: Record<string, unknown>, today = '2026-12-15', at = root) => {
  const r = (await callTool(name, args, { store: new ViewsStore(folderAt(at, new ParsedCache())), today }))!;
  expect(r.isError, JSON.stringify(r.content)).not.toBe(true);
  return r.structuredContent as unknown as Answer;
};
const bills = async (args: Record<string, unknown> = { person: 'Robin' }, today?: string) => (await ask('medrec_records', { kind: 'bills', limit: 50, ...args }, today)).items;
const detail = async (id: string, today?: string) => (await bills(undefined, today)).find((i) => i.id === id)!.detail;
const section = async (name: string, today?: string) => (await ask('medrec_summary', { person: 'Robin' }, today)).summary.sections.find((s) => s.section === name)?.items;

describe('a bill on a payment plan', () => {
  it('says what is paid, left and next on the day of the answer, and is not past due', async () => {
    expect(await detail(STAY)).toBe('Bill, on a payment plan: 2 of 60 paid, 1160.00 USD left, next 20.00 about 2026-12-15');
    expect(await detail(STAY, '2026-12-16')).toBe('Bill, on a payment plan: 2 of 60 paid, 1160.00 USD left, next 20.00 about 2027-01-15, no payment seen yet for about 2026-12-15');
  });

  it('has the same words on a later statement the plan pays', async () => {
    expect(await detail(LATER)).toBe(await detail(STAY));
  });

  it('is past due once a payment was missed, and paid once every one is', async () => {
    expect(await detail(SCAN)).toBe('Bill, past due, on a payment plan: 2 of 3 paid, 30.00 USD left, missed: about 2026-09-15');
    expect(await detail(EYE)).toBe('Bill, paid');
    expect(await detail(PLAIN)).toBe('Bill, past due');
  });

  it('is in payment_plans of the summary, and in its bills only with a payment missed', async () => {
    const unpaid = (await section('bills'))!.map((i) => i.id);
    expect(unpaid).toEqual(expect.arrayContaining([SCAN, PLAIN]));
    for (const id of [STAY, LATER, EYE]) expect(unpaid).not.toContain(id);
    const plans = (await section('payment_plans'))!;
    expect(plans.map((i) => i.id)).toEqual(expect.arrayContaining([STAY, SCAN, HELD]));
    for (const id of [LATER, EYE, PLAIN]) expect(plans.map((i) => i.id)).not.toContain(id);
    expect(plans.find((i) => i.id === STAY)!.detail).toBe('on a payment plan: 2 of 60 paid, 1160.00 USD left, next 20.00 about 2026-12-15');
  });

  it('is left out of an answer about the whole household when private, with the charge that paid it', async () => {
    const all = await bills({});
    expect(all.map((i) => i.id)).toContain(STAY);
    expect(JSON.stringify(all)).not.toContain(HELD);
    expect(all.map((i) => i.source)).not.toContain('Example Quiet Clinic');
    expect((await bills()).filter((i) => i.source === 'Example Quiet Clinic').map((i) => i.detail)).toEqual([`card charge, paid a bill's payment plan (${HELD})`, expect.stringMatching(/no payment seen yet for about 2026-11-01, about 2026-12-01$/)]);
  });

  it("never has the card's digits", async () => {
    const marks = readFileSync(join(root, 'Robin Example/marks.json'), 'utf8');
    expect(marks).toContain('"card_last4"');
    for (const [name, args] of [['medrec_summary', { person: 'Robin' }], ['medrec_records', { kind: 'bills', person: 'Robin', limit: 50, response_format: 'detailed' }], ['medrec_document', { id: STAY }]] as const) {
      expect(JSON.stringify(await ask(name, args)), name).not.toMatch(/last4|"0000"|\b0000\b/);
    }
  });

  it('has no plan where bills.json is not prepared, and the warning says so', async () => {
    const at = ownFolder('plans', join(scratch, 'without'), { views: true });
    const v = JSON.parse(readFileSync(join(at, VIEWS_INDEX), 'utf8')) as { people: Record<string, { files: Record<string, string> }> };
    for (const p of Object.values(v.people)) delete p.files['bills.json'];
    writeFileSync(join(at, VIEWS_INDEX), JSON.stringify(v));
    const got = await ask('medrec_records', { kind: 'bills', person: 'Robin', limit: 50 }, undefined, at);
    expect(JSON.stringify(got.items)).not.toContain('payment plan');
    const warning = got.warnings!.find((w) => w.code === 'bills-not-prepared')!.message;
    expect(warning).toContain('payment plans may be missing');
    expect(warning).toContain('payment plans: 0.12.0 or later');
    expect((await ask('medrec_summary', { person: 'Robin' }, undefined, at)).summary.sections.map((s) => s.section)).not.toContain('payment_plans');
  });
});

describe("a plan in medrec's words", () => {
  // As medrec's own test of src/plans.rs `said`.
  const plan = (missed?: string): JsonObject => ({
    paid_count: 0, payments: 3, left: '90.00', currency: 'USD', complete: false, missed: missed === undefined ? 0 : 1,
    schedule: ([{ due: '2024-01-15', amount: '30.00' }, { due: '2024-02-15', amount: '30.00', derived: true }, { due: '2024-03-15', amount: '30.00' }] as JsonObject[]).map((r) => (r.due === missed ? { ...r, missed: true } : r)),
  });
  const on = 'on a payment plan: 0 of 3 paid, 90.00 USD left';

  it('say the next payment, a day worked out as about then, and those not seen', () => {
    expect(saidPlan(plan(), '2024-01-15')).toBe(`${on}, next 30.00 on 2024-01-15`);
    expect(saidPlan(plan(), '2024-01-16')).toBe(`${on}, next 30.00 about 2024-02-15, no payment seen yet for 2024-01-15`);
    expect(saidPlan(plan(), '2024-02-16')).toBe(`${on}, next 30.00 on 2024-03-15, no payment seen yet for 2024-01-15, about 2024-02-15`);
    expect(saidPlan(plan('2024-02-15'), '2024-03-01')).toBe(`${on}, next 30.00 on 2024-03-15, missed: about 2024-02-15, no payment seen yet for 2024-01-15`);
    expect(saidPlan({ ...plan(), complete: true }, '2024-04-01')).toBe('payment plan paid in full');
  });

  it('count a payment pending as neither next nor not seen', () => {
    const rows = plan().schedule as JsonObject[];
    const pending = { ...plan(), schedule: [{ ...rows[0]!, pending: { from: 'card' } }, ...rows.slice(1)] };
    expect(saidPlan(pending, '2024-01-10')).toBe(`${on}, next 30.00 about 2024-02-15`);
    expect(saidPlan(pending, '2024-01-20')).toBe(`${on}, next 30.00 about 2024-02-15`);
  });
});

describe("a card charge of a plan", () => {
  it('names the bill only where the answer may', () => {
    const [paid, pending] = billsOf({
      cards: [
        { card: 'c_one', applied: [{ bill: 'd_x', plan: 'o_x', amount: '30.00', by: 'card', equals: 'plan' }] },
        { card: 'c_two', applied: [{ bill: 'd_x', plan: 'o_x', amount: '30.00', by: 'card', equals: 'plan', pending: true }] },
      ],
    }).cards;
    const asked: string[] = [];
    expect(cardPaid(paid!, (id) => asked.push(id) > 0)).toBe("paid a bill's payment plan (d_x)");
    expect(asked).toEqual(['d_x']);
    expect(cardPaid(paid!, () => false)).toBe("paid a bill's payment plan");
    expect(cardPaid(pending!, () => true)).toBe("payment pending on a bill's payment plan (d_x)");
  });
});

it('a plan_on that names no bill is no plan', () => {
  const view: BillsView = { bills: { d_x: { settled: false, plan_on: 'd_gone' } } };
  expect(billsOf(view).standing.get('d_x')!.plan).toBeUndefined();
});

it("medrec's bills.json has each kind of plan the tests need", () => {
  const dir = join(root, 'views', index.person);
  const view = JSON.parse(readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith('bills.'))!), 'utf8')) as { bills: Record<string, { plan?: { complete: boolean; missed: number; agreement?: string; schedule: { pending?: unknown }[] }; plan_on?: string; record?: string }> };
  const rows = Object.values(view.bills);
  const plans = rows.flatMap((b) => (b.plan ? [b.plan] : []));
  expect(plans.length).toBe(6);
  expect(plans.some((p) => p.complete)).toBe(true);
  expect(plans.some((p) => p.missed > 0)).toBe(true);
  expect(plans.some((p) => p.agreement)).toBe(true);
  expect(plans.some((p) => p.schedule.some((r) => r.pending))).toBe(true);
  expect(rows.filter((b) => b.plan_on).length).toBe(2);
  expect(rows.some((b) => b.record && b.plan)).toBe(true);
});
