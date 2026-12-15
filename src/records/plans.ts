// Payment plans on bills (medrec 0.12.0 and later, its data contract's "Payment
// plans"): what a bill's `plan` in bills.json comes to, in medrec's words
// (src/plans.rs `said`), and which bills a plan pays with none missed
// (src/bills.rs `agreed`), which are neither unpaid nor past due. The card's
// digits (`card_last4`) are in no answer.

import type { Json, JsonObject } from './model';
import { isExact, isObject } from './numbers';
import { cmpStr } from './text';

const text = (v: JsonObject, k: string): string => (typeof v[k] === 'string' ? v[k] : '');
/** A count as medrec writes it. */
const count = (v: Json | undefined): string => (v === undefined ? 'null' : isExact(v) ? v.rawJSON : JSON.stringify(v));

/**
 * What a bill's `plan` comes to on the day `today`: `on a payment plan: 2 of
 * 12 paid, 750.00 USD left, next 75.00 on 2027-02-20`. A day medrec worked
 * out is `about` that day.
 */
export function saidPlan(plan: JsonObject, today: string): string {
  if (plan.complete === true) return 'payment plan paid in full';
  let out = `on a payment plan: ${count(plan.paid_count)} of ${count(plan.payments)} paid, ${text(plan, 'left')} ${text(plan, 'currency')} left`;
  const rows = (Array.isArray(plan.schedule) ? plan.schedule : []).filter(isObject);
  const due = (r: JsonObject) => (r.derived === true ? `about ${text(r, 'due')}` : text(r, 'due'));
  const open = rows.filter((r) => !Object.hasOwn(r, 'paid') && !Object.hasOwn(r, 'pending'));
  const before = (r: JsonObject) => cmpStr(text(r, 'due'), today) < 0;
  const next = open.find((r) => !before(r));
  if (next) out += `, next ${text(next, 'amount')} ${next.derived === true ? '' : 'on '}${due(next)}`;
  const missed = rows.filter((r) => r.missed === true);
  if (missed.length > 0) out += `, missed: ${missed.map(due).join(', ')}`;
  const unseen = open.filter((r) => r.missed !== true && before(r));
  if (unseen.length > 0) out += `, no payment seen yet for ${unseen.map(due).join(', ')}`;
  return out;
}

/** The plan that pays the bill `id` of bills.json's `bills`: that of the bill it is `plan_on`, else its own; nothing when none does. */
export function planOf(bills: Readonly<Record<string, { plan?: unknown; plan_on?: unknown }>>, id: string): JsonObject | undefined {
  const on = bills[id]?.plan_on;
  const plan = (typeof on === 'string' ? (Object.hasOwn(bills, on) ? bills[on] : undefined) : bills[id])?.plan as Json | undefined;
  return isObject(plan) ? plan : undefined;
}

/** Whether a plan has no payment missed: a bill it pays is agreed on, and neither unpaid nor past due. */
export const kept = (plan: JsonObject | undefined): boolean => plan?.missed === 0;
