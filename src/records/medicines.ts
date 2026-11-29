// What medrec's medicine view (medicines.json, medrec-medicines/v1, medrec
// 0.9.18 and later) says of each medicine, as medrec_records gives it on a
// medicine's items: medrec's src/mcp.rs `medicine_fields`.

import type { Json, JsonObject } from './model';
import { isObject } from './numbers';

/** medicines.json as a reader needs it. */
export interface MedicinesView {
  schema?: string;
  medicines?: Json;
}

export const MEDICINES_SCHEMA = 'medrec-medicines/v1';

/** serde_json's `Map::remove` with `preserve_order`: the last key moves into the removed key's place. */
export function swapRemove(o: JsonObject, key: string): JsonObject {
  const entries = Object.entries(o);
  const at = entries.findIndex(([k]) => k === key);
  if (at === -1) return o;
  const last = entries.pop()!;
  if (at < entries.length) entries[at] = last;
  return Object.fromEntries(entries);
}

const ids = (v: Json | undefined): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/**
 * The fields each of a person's medicines adds to its items, by the id of
 * each of its records and fills: `derived` always, `fills` and `changes` in
 * a detailed answer. An answer about the whole household (`household`) has
 * what the view works out without private fills and prescriptions
 * (`derived.open`), lists none of them, and says nothing of a medicine that
 * is private whole. `held` says whether the answer holds an id back, for a
 * fill a mark made private since the view was written.
 */
export function medicineFields(view: MedicinesView | null, household: boolean, detailed: boolean, held: (id: string) => boolean): Map<string, JsonObject> {
  const out = new Map<string, JsonObject>();
  const medicines = Array.isArray(view?.medicines) ? view.medicines : [];
  for (const m of medicines) {
    if (!isObject(m)) continue;
    if (household && m.private === true) continue;
    let derived: Json | undefined = m.derived;
    let changes: Json | undefined = m.changes;
    if (household) {
      const open = isObject(derived) ? derived.open : undefined;
      changes = isObject(open) ? open.changes : undefined;
      derived = isObject(open) ? swapRemove(swapRemove(open, 'changes'), 'name') : open;
    } else if (isObject(derived)) {
      derived = swapRemove(derived, 'open');
    }
    const f: JsonObject = {};
    if (isObject(derived) && Object.keys(derived).length > 0) f.derived = derived;
    if (detailed) {
      // A prescription the view marks private, as one a private fill contains, is named by no fill of the household's answer.
      const privateRx = new Set((Array.isArray(m.prescriptions) ? m.prescriptions : []).flatMap((x) => (isObject(x) && x.private === true && typeof x.record === 'string' ? [x.record] : [])));
      // The view marks a private fill; its ids are checked too, for a fill a mark made private since the view was written.
      const shown = (x: JsonObject) => !household || (x.private !== true && [x.record, x.claim].filter((id): id is string => typeof id === 'string').concat(ids(x.also_claims)).every((id) => !held(id)));
      f.fills = (Array.isArray(m.fills) ? m.fills : []).flatMap((x): Json[] => {
        if (!isObject(x)) return [x];
        if (!shown(x)) return [];
        const named = typeof x.prescription === 'string' ? x.prescription : undefined;
        return [household && named !== undefined && (held(named) || privateRx.has(named)) ? swapRemove(x, 'prescription') : x];
      });
      if (Array.isArray(changes) && changes.length > 0) f.changes = changes;
    }
    if (Object.keys(f).length === 0) continue;
    const fills = (Array.isArray(m.fills) ? m.fills : []).map((x) => (isObject(x) ? x.record : undefined));
    for (const id of [...ids(m.records), ...ids(fills as Json)]) out.set(id, f);
  }
  return out;
}
