// A watch's or band's data (googlehealth's stream, medrec 0.9.23 and later):
// records of kind `wearable` in a person's index.json, which show in no answer
// but their own, kind `wearables` of medrec_records. medrec writes them to
// views/<pid>/wearables.json (medrec-wearables/v1); this builds the same view
// from index.json for a reader of the files (ported from medrec's
// src/wearables.rs and the records tool's kind `wearables` in src/mcp.rs).

import type { Json, JsonObject, PersonIndex, RecordEntry } from './model';
import { isExact, isObject } from './numbers';
import { cmpOpt, cmpStr } from './text';

export const WEARABLE = 'wearable';
export const WEARABLES_FILE = 'wearables.json';
export const WEARABLES_SCHEMA = 'medrec-wearables/v1';
const BYTES = new TextEncoder();

/** Days a wearables answer covers when it is given none. */
export const WEARABLE_DAYS = 31;

/** wearables.json as a reader needs it. */
export interface WearablesView {
  schema: string;
  person: string;
  series: JsonObject[];
  sessions: JsonObject[];
}

/** What a person with none has: medrec writes this, so a reader knows it by its MD5. */
export const noWearables = (person: string): WearablesView => ({ schema: WEARABLES_SCHEMA, person, series: [], sessions: [] });

/** The index without its wearables: for everything but their own answer. */
export function withoutWearables(idx: PersonIndex): PersonIndex {
  const records = idx.records ?? [];
  return records.some((r) => r.kind === WEARABLE) ? { ...idx, records: records.filter((r) => r.kind !== WEARABLE) } : idx;
}

/** As serde_json's `Value::get`: a key of an object, null when present as null, undefined otherwise. */
function get(v: Json | undefined, k: string): Json | undefined {
  return v !== undefined && isObject(v) && k in v ? v[k] : undefined;
}

/** A JSON value with no undefined left in it: what serde_json writes as null. */
const orNull = (v: Json | undefined): Json => (v === undefined ? null : v);

const strOf = (r: RecordEntry, k: string): string | undefined => {
  const v = r.fields?.[k];
  return typeof v === 'string' ? v : undefined;
};

/** The view of a person's wearable records, all of them: medrec's `wearables::build` with nothing asked. */
export function buildWearables(person: string, idx: PersonIndex): WearablesView {
  const series = new Map<string, RecordEntry[]>();
  const sessions: RecordEntry[] = [];
  for (const r of idx.records ?? []) {
    if (r.kind !== WEARABLE) continue;
    if (r.fields?.session === true) sessions.push(r);
    else {
      const ty = strOf(r, 'data_type') ?? 'unknown';
      let s = series.get(ty);
      if (!s) series.set(ty, (s = []));
      s.push(r);
    }
  }
  const value = (r: RecordEntry) => orNull(get(get(r.fields, 'value'), 'value'));
  const unit = (r: RecordEntry) => orNull(get(get(r.fields, 'value'), 'unit'));
  const parts = (r: RecordEntry): JsonObject[] => {
    const list = r.fields?.components;
    return (Array.isArray(list) ? list : []).flatMap((p) => {
      const code = get(p, 'code');
      const name = get(code, 'display') ?? get(code, 'code');
      const v = get(p, 'value');
      if (name === undefined || v === undefined) return [];
      return [{ name, value: get(v, 'value') ?? v, unit: orNull(get(v, 'unit')) }];
    });
  };
  // Oldest first: by day, then time, then id.
  const order = (a: RecordEntry, b: RecordEntry) => cmpOpt(a.date, b.date) || cmpOpt(strOf(a, 'when'), strOf(b, 'when')) || cmpStr(a.id, b.id);
  const out: JsonObject[] = [...series.entries()]
    .sort(([a], [b]) => cmpStr(a, b))
    .map(([type, rs]) => {
      rs.sort(order);
      const first = rs[0]!;
      const points = rs.map((r) => {
        const p: JsonObject = { id: r.id, date: orNull(r.date), value: value(r) };
        const when = strOf(r, 'when');
        if (when !== undefined && BYTES.encode(when).length > 10) p.time = when;
        const ps = parts(r);
        if (ps.length > 0) p.parts = ps;
        return p;
      });
      return { type, code: orNull(first.code as Json | undefined), name: first.display, unit: unit(first), points };
    });
  sessions.sort(order);
  return {
    schema: WEARABLES_SCHEMA,
    person,
    series: out,
    sessions: sessions.map((r) => {
      const period = r.fields?.period;
      const s: JsonObject = {
        id: r.id,
        type: orNull(strOf(r, 'data_type')),
        name: r.display,
        date: orNull(r.date),
        start: orNull(get(period, 'start')),
        end: orNull(get(period, 'end')),
        value: value(r),
        unit: unit(r),
      };
      const note = strOf(r, 'note');
      if (note !== undefined) s.note = note;
      const ps = parts(r);
      if (ps.length > 0) s.parts = ps;
      return s;
    }),
  };
}

/** A value as medrec says it in a detail: a string as it is, null as nothing, anything else as its JSON. */
function said(v: Json | undefined): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v;
  if (isExact(v)) return v.rawJSON;
  return JSON.stringify(v);
}

const amount = (value: Json | undefined, unit: Json | undefined) => {
  const u = said(unit);
  const n = said(value);
  return u === '' ? n : `${n} ${u}`;
};

/** The day number of a date's first ten characters, as medrec's `events::day`; undefined when they are no date. */
function dayNumber(s: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return undefined;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // setUTCFullYear keeps a year below 100 as it is, where Date.UTC would not.
  const back = new Date(0);
  back.setUTCFullYear(y, mo - 1, d);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return undefined;
  return Math.floor(back.getTime() / 86_400_000);
}

function isoOf(n: number): string {
  return new Date(n * 86_400_000).toISOString().slice(0, 10);
}

/** The newest day a person's view has data of. */
function newestOf(v: WearablesView): string | undefined {
  let newest: string | undefined;
  const see = (d: Json | undefined) => {
    if (typeof d === 'string' && (newest === undefined || cmpStr(d, newest) > 0)) newest = d;
  };
  for (const s of v.series) for (const p of Array.isArray(s.points) ? s.points : []) see(get(p, 'date'));
  for (const s of v.sessions) see(s.date);
  return newest;
}

export interface WearableItem {
  date?: string;
  end?: string;
  title: string;
  detail: string;
  id: string;
  code?: string;
  fields: JsonObject;
}

/**
 * A person's wearable items between two days (each included; none asked, the
 * 31 days ending on the newest day with data), each series' points then the
 * sessions, as medrec gives them before its sort, and the `window` warning
 * that says the days. `named` matches a title; `name` may be a type too.
 */
export function wearableItems(v: WearablesView, since: string | undefined, until: string | undefined, named: (title: string) => boolean, name: string | undefined): { items: WearableItem[]; window: string } {
  let from = since;
  let to = until;
  if (since === undefined && until === undefined) {
    to = newestOf(v);
    const n = to === undefined ? undefined : dayNumber(to);
    from = n === undefined ? undefined : isoOf(n - (WEARABLE_DAYS - 1));
  }
  const window =
    from === undefined && to === undefined
      ? 'no wearable data'
      : since === undefined && until === undefined
        ? `${from ?? ''} to ${to ?? ''}: the 31 days ending on the newest day with wearable data`
        : `${from ?? 'the first day'} to ${to ?? 'the newest day'}`;
  // As medrec's `build` asks: an undated one is of no day, before any.
  const within = (d: Json | undefined) => {
    const day = typeof d === 'string' ? d : '';
    return !(from !== undefined && cmpStr(day, from) < 0) && !(to !== undefined && cmpStr(day, to) > 0);
  };
  const fieldsOf = (x: JsonObject, type: string): JsonObject => {
    const m: JsonObject = { type };
    for (const k of ['value', 'unit', 'time', 'start', 'parts', 'note']) {
      const f = x[k];
      if (f !== undefined && f !== null) m[k] = f;
    }
    return m;
  };
  const items: WearableItem[] = [];
  for (const ser of v.series) {
    const type = said(ser.type);
    const title = said(ser.name);
    if (!(named(title) || name === type)) continue;
    const code = get(ser.code, 'code');
    for (const pt of Array.isArray(ser.points) ? ser.points : []) {
      if (!isObject(pt) || !within(pt.date)) continue;
      const x: JsonObject = { ...pt, unit: orNull(ser.unit) };
      items.push({ date: typeof pt.date === 'string' ? pt.date : undefined, title, detail: amount(x.value, x.unit), id: said(pt.id), code: typeof code === 'string' ? code : undefined, fields: fieldsOf(x, type) });
    }
  }
  for (const x of v.sessions) {
    if (!within(x.date)) continue;
    const type = said(x.type);
    const title = said(x.name);
    if (!(named(title) || name === type)) continue;
    items.push({ date: typeof x.date === 'string' ? x.date : undefined, end: typeof x.end === 'string' ? x.end : undefined, title, detail: amount(x.value, x.unit), id: said(x.id), fields: fieldsOf(x, type) });
  }
  return { items, window };
}
