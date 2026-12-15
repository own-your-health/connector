// Writes the folder of test/fixtures/words, test/fixtures/errors,
// test/fixtures/given, test/fixtures/questionnaires, test/fixtures/parts,
// test/fixtures/vaccines, test/fixtures/fills, test/fixtures/papers (medrec's
// own fixtures for what each source says of a condition, an allergy or a
// medicine, for what is entered in error, for what a source gave and no item
// shows, for what a questionnaire asks, for what of an open item is private, for
// the vaccines and the fills that claims tell of, and for the follow-ups and
// drugs papers label), test/fixtures/invoices (an invoice's only amount and
// a bill paid another visit's share), test/fixtures/messages (a portal's
// messages, and one visit from two sources) or test/fixtures/payments (a
// source's own bills and payments) or test/fixtures/history (a household of
// its own: each person's files and medrec's history of their data updates, one
// of which does not read) or test/fixtures/viewers (a household of its own whose
// adults are viewers: one sees everything, one keeps the private rules) or
// test/fixtures/wearables (a household of its own whose child has a watch's
// data, from medrec's invented googlehealth stream) or test/fixtures/plans (a
// household of its own, one with payment plans on their bills) as medrec reads it, with the views medrec
// wrote for it when `views`. All are of the household in test/fixtures/words. `child` is
// test/fixtures/questionnaires in a child's chart, born as in medrec's own tests,
// and `schedule` test/fixtures/vaccines of a person born as in medrec's own test
// of a schedule. The folders in TABLED are read by a medrec that keeps the
// invented vaccine schedule of medrec's tests (scripts/cdsi.mjs).

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FIXTURES = join(import.meta.dirname, '../test/fixtures');
const HOUSEHOLD = join(FIXTURES, 'words/household.json');

export const OWN = ['words', 'errors', 'given', 'questionnaires', 'child', 'parts', 'vaccines', 'fills', 'papers', 'schedule', 'invoices', 'messages', 'payments', 'refills', 'history', 'viewers', 'wearables', 'plans'];
export const TABLED = ['vaccines', 'schedule'];
/** The folders of a household of their own, each person's files in their own folder. */
const HOUSEHOLDS = ['history', 'viewers', 'wearables', 'plans'];

/** The fixtures a folder's files are, and when its people were born. */
const BORN = { child: ['questionnaires', '2015-02-03'], schedule: ['vaccines', '2020-02-02'] };

/** The fixtures whose files a folder holds. */
export const filesOf = (name) => BORN[name]?.[0] ?? name;

export function ownFolder(name, out, { views = false } = {}) {
  const [files, born] = BORN[name] ?? [name];
  const from = join(FIXTURES, files);
  // A folder of its own household keeps each person's files, and their history, in their own folder.
  const own = HOUSEHOLDS.includes(name);
  const h = JSON.parse(readFileSync(own ? join(from, 'household.json') : HOUSEHOLD, 'utf8'));
  mkdirSync(out, { recursive: true });
  if (born) for (const p of h.people) p.birth_date = born;
  writeFileSync(join(out, 'household.json'), JSON.stringify(h, null, 1));
  for (const p of h.people) {
    mkdirSync(join(out, p.folder));
    const theirs = own ? join(from, p.folder) : from;
    for (const f of ['index.json', 'text.json', 'marks.json', 'overrides.json']) if (existsSync(join(theirs, f))) cpSync(join(theirs, f), join(out, p.folder, f));
    if (own && existsSync(join(theirs, 'changes'))) cpSync(join(theirs, 'changes'), join(out, p.folder, 'changes'), { recursive: true });
  }
  if (views) cpSync(join(FIXTURES, name, 'views'), join(out, 'views'), { recursive: true });
  return out;
}
