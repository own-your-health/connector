// A person's history of data updates, as medrec's views give it
// (changes.json, medrec-changes-index/v1, and changes-YYYY-MM.json,
// medrec-changes/v1, medrec 0.9.19 and later): medrec's src/history.rs
// `title` and `said`, and the items medrec_records kind `changes` lists
// (src/mcp.rs).

import { ToolError } from '../mcp/errors';
import type { Json, JsonObject, Person } from './model';
import { isObject, removed } from './numbers';
import { printable } from './text';

export const CHANGES_INDEX_SCHEMA = 'medrec-changes-index/v1';
export const CHANGES_SCHEMA = 'medrec-changes/v1';

/** A person's history: its entries, newest first, or that it does not read. */
export type History = { unreadable: true } | { entries: JsonObject[] };

/** What made an entry, in words: `import by mychart`, `upgrade from 0.9.17, backfilled from a count`. */
export function title(by: Json | undefined): string {
  const b = isObject(by) ? by : {};
  let who = typeof b.kind === 'string' ? b.kind : '';
  if (typeof b.cli === 'string') who = `${who} by ${printable(b.cli)}`;
  if (typeof b.from === 'string') who = `${who} from ${printable(b.from)}`;
  if (b.backfilled !== undefined && b.backfilled !== null) who = `${who}, backfilled from a count`;
  return who;
}

const sum = (m: Json | undefined) => (isObject(m) ? Object.values(m).reduce<number>((n, v) => n + (typeof v === 'number' ? v : 0), 0) : 0);

/** Counts in words: `2 added, 1 changed, 0 removed, 1 bill settled`. */
export function said(counts: Json | undefined): string {
  const c = isObject(counts) ? counts : {};
  const out = [`${sum(c.added)} added`, `${sum(c.changed)} changed`, `${sum(c.removed)} removed`];
  const derived = isObject(c.derived) ? c.derived : {};
  for (const what of Object.keys(derived).sort()) out.push(`${sum(derived[what])} ${what.replaceAll('_', ' ')}`);
  return out.join(', ');
}

/** Whether counts count nothing. */
export const countsNothing = (counts: Json | undefined) => !isObject(counts) || ['added', 'changed', 'removed', 'derived'].every((k) => !isObject(counts[k]) || Object.keys(counts[k] as JsonObject).length === 0);

/** Two counts the same, as medrec compares them. */
export function sameCounts(a: Json | undefined, b: Json | undefined): boolean {
  const norm = (c: Json | undefined): string => {
    const o = isObject(c) ? c : {};
    const flat = (m: Json | undefined): [string, unknown][] => (isObject(m) ? Object.keys(m).sort().map((k) => [k, isObject(m[k]) ? flat(m[k]) : m[k]]) : []);
    return JSON.stringify(['added', 'changed', 'removed', 'derived'].map((k) => flat(o[k])).map((x) => x.filter(([, v]) => !(Array.isArray(v) && v.length === 0))));
  };
  return norm(a) === norm(b);
}

/** An entry as an answer about its person gives it: all of it but its id, time and `open`, in medrec's key order. */
export function entryFields(e: JsonObject): JsonObject {
  return removed(removed(removed(e, 'open'), 'id'), 'at');
}

/** The error of an answer about a person whose history does not read. */
export function historyUnreadable(p: Person): ToolError {
  return ToolError.upstream(`${p.name}'s history in medrec does not read`)
    .withFix('Tell the user to move their changes/ folder aside on the Mac that runs medrec, or to upgrade medrec there when a later one wrote it, then ask again')
    .personUnavailable(p.id);
}

/** The error for a history of more months than one request may read: a person, or since and until, read fewer. */
export function historyTooLong(): ToolError {
  return ToolError.usage('the history of data updates asked for is more than one request may read').withFix('Ask about one person, or with since and until over fewer months');
}

/** The error for someone whose history medrec has not prepared, or prepared before their records changed. */
export function historyNotPrepared(p: Person, why: string): ToolError {
  return ToolError.upstream(`medrec has not prepared ${p.name}'s history of data updates for assistants: ${why}`)
    .withFix("Tell the user medrec 0.9.19 or later prepares it on its next pass on the household's computer (medrec refresh), then ask again")
    .personUnavailable(p.id);
}

/** Counts summed, as medrec adds them. */
export function addCounts(all: readonly (Json | undefined)[]): JsonObject {
  const out: Record<string, Record<string, unknown>> = {};
  const add = (into: Record<string, unknown>, m: Json | undefined) => {
    if (!isObject(m)) return;
    for (const [k, n] of Object.entries(m)) if (typeof n === 'number') into[k] = ((into[k] as number | undefined) ?? 0) + n;
  };
  for (const c of all) {
    if (!isObject(c)) continue;
    for (const k of ['added', 'changed', 'removed'] as const) add((out[k] ??= {}), c[k]);
    if (isObject(c.derived)) for (const [what, m] of Object.entries(c.derived)) add(((out.derived ??= {})[what] ??= {}) as Record<string, unknown>, m);
  }
  return out as JsonObject;
}
