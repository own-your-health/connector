// Private items (medrec 0.9.1 and later): records, documents, events and, from
// medrec 0.9.5, imaging studies (private when their report is) about
// mental health, reproductive or sexual health or substance use, from each
// person's private.json. It is discretion, not access control. An answer about
// the whole household leaves them out unless the question names the item, and
// always warns `private-per-person`, never how many. An answer about one person includes them.
// Each one an answer includes carries `private`, its area. medrec-cli
// docs/data-contract.md, "Private" and "Readers"; medrec's src/private.rs
// `names` and src/mcp.rs `PrivateItems`.

import type { Warning } from './partial';
import type { JsonObject, Person } from './model';
import type { Parts } from './parts';
import { billsInError, inError } from './errors';
import type { Why } from './store';
import { fold } from './text';

/** What a household-wide answer says of what is private, whether or not anything is: never how many. */
export const PRIVATE_PER_PERSON: Warning = { code: 'private-per-person', message: "Private items show only in their person's own answers." };

/**
 * What a reader knows of one person's private items. `areas` gives each
 * private item's area by id. `unjudged` names the imaging studies no report
 * judges, held back without an area. `unknown` says why any of their items may be
 * private beyond those: medrec could not read their marks.json
 * (`marks-unreadable`) or their provider-state.json (`labels-unreadable`,
 * medrec 0.9.7), or this connector has no current private.json for
 * them (`not-prepared`, with why, and the medrec that makes it when a later
 * one than usual is needed). Either way their items are held back from
 * answers about the whole household. `parts` gives what of an open item is
 * private, and `clear` the open events with a link that hold nothing private
 * of theirs (medrec 0.9.9 and later).
 */
export interface Privacy {
  areas: ReadonlyMap<string, string>;
  unjudged?: ReadonlySet<string>;
  parts?: Parts;
  clear?: ReadonlySet<string>;
  /** Those of `areas` that are headings (panels.ts), which no series of tests has. */
  headings?: ReadonlySet<string>;
  unknown?: { why: 'marks-unreadable' | 'labels-unreadable' } | { why: 'not-prepared'; detail: string; needs?: string };
}

export const NO_PRIVATE: Privacy = { areas: new Map() };

/** medrec's: words that name no item on their own, as forms, units, kinds of record and visit, what questionnaires share, and the words between them. */
const GENERIC = new Set([
  'tablet', 'tablets', 'capsule', 'capsules', 'oral', 'solution', 'suspension', 'injection', 'cream', 'patch',
  'extended', 'release', 'delayed', 'chewable', 'hcl', 'mg', 'mcg', 'ml', 'unit', 'units', 'dose', 'visit',
  'office', 'encounter', 'appointment', 'telehealth', 'video', 'follow', 'hospital', 'clinic', 'test', 'tests',
  'result', 'results', 'lab', 'labs', 'panel', 'screen', 'screening', 'report', 'note', 'notes', 'letter', 'bill',
  'statement', 'summary', 'record', 'records', 'document', 'total', 'serum', 'blood', 'urine', 'level', 'disorder',
  'unspecified', 'other', 'episode', 'single', 'recurrent', 'moderate', 'mild', 'severe', 'major', 'minor',
  'history', 'chronic', 'acute', 'score', 'scale', 'risk', 'use', 'status', 'survey', 'assessment', 'questionnaire',
  'inventory', 'checklist', 'index', 'item', 'patient', 'health', 'doing', 'things', 'having', 'feeling', 'trouble',
  'little', 'often', 'days', 'with', 'without', 'type', 'the', 'and', 'for', 'from',
]);

/** The ids private.json can name: records, documents, events, studies and (medrec 0.9.20 and later) card charges. */
const HELD = /^[rdemc]_/;

const words = (s: string) => fold(s).split(/[^\p{Alphabetic}\p{N}]+/u).filter((w) => w !== '');

/**
 * Whether a question names an item: every word of it starts a word of the
 * item's title, and one of those title words is its own (not a form, unit or
 * kind of record), so "tablets" names no medicine and "sertraline" does.
 */
export function names(title: string, query: string): boolean {
  const asked = new Set(words(query));
  const inTitle = new Set(words(title));
  const starts = (w: string) => [...inTitle].filter((t) => t.startsWith(w));
  if (asked.size === 0) return false;
  for (const w of asked) if (starts(w).length === 0) return false;
  for (const w of asked) {
    if ([...w].length >= 3 && starts(w).some((t) => !GENERIC.has(t) && /\p{Alphabetic}/u.test(t))) return true;
  }
  return false;
}

/**
 * The private items of the people an answer covers, and their records and
 * papers entered in error (medrec 0.9.9 and later), as it is built in the tool's order.
 * `keep` decides each item: one held back from an answer about the whole
 * household that does not name it is counted and left out, and so is one
 * entered in error from any answer. The count a page reports for each reason
 * is the items left out after the previous page's last item, up to its own
 * last item; the last page counts to the end.
 */
export class Gate {
  private readonly out: Record<Why, number> = { private: 0, error: 0, paid: 0 };
  /** For each item kept, how many were left out before it. */
  private readonly before: Readonly<Record<Why, number>>[] = [];

  constructor(
    /** Whether the answer is about the whole household. */
    private readonly household: boolean,
    private readonly people: ReadonlyMap<string, Privacy>,
    /** Each person's records and papers entered in error. */
    private readonly errors: ReadonlyMap<string, ReadonlySet<string>> = new Map(),
  ) {}

  /** A gate over the same answer that judges these people's items too. */
  judging(others: ReadonlyMap<string, Privacy>): Gate {
    return new Gate(this.household, new Map([...this.people, ...others]), this.errors);
  }

  /** Whether it is entered in error. */
  inError(p: Person, id: string): boolean {
    return this.errors.get(p.id)?.has(id) ?? false;
  }

  /** The person's records and papers entered in error. */
  errorsOf(p: Person): ReadonlySet<string> | undefined {
    return this.errors.get(p.id);
  }

  /** The item's area when it is private; a test series' is its latest result's, else the first of its other results' (`members`, newest first). */
  area(p: Person, id: string, members: readonly string[] = []): string | undefined {
    const areas = this.people.get(p.id)?.areas;
    if (!areas) return undefined;
    return areas.get(id) ?? members.map((m) => areas.get(m)).find((a) => a !== undefined);
  }

  /** What an answer that names no person leaves out of the person's open items; undefined when it shows them whole. */
  parts(p: Person): Parts | undefined {
    return this.household ? this.people.get(p.id)?.parts : undefined;
  }

  /** What such an answer leaves out of an item. */
  part(p: Person, id: string): JsonObject | undefined {
    return this.parts(p)?.get(id);
  }

  /** Whether an event is open, holds nothing private of its person's, and is linked to another's. */
  clear(p: Person, event: string): boolean {
    const v = this.people.get(p.id);
    return v?.unknown === undefined && (v?.clear?.has(event) ?? false);
  }

  /** The ids of the person's private records not entered in error, for a test series to find among its results. */
  records(p: Person): ReadonlySet<string> {
    const of = this.people.get(p.id);
    return new Set([...(of?.areas.keys() ?? [])].filter((id) => id.startsWith('r_') && !this.inError(p, id) && !of!.headings?.has(id)));
  }

  /**
   * Whether the item is one an answer about the whole household holds back:
   * a private one, a study no report judges, or any record, document, event
   * or study of a person whose private items are not known (notes are never
   * private).
   */
  heldBack(p: Person, id: string): boolean {
    const v = this.people.get(p.id);
    if (v === undefined) return false;
    return v.areas.has(id) || (v.unjudged?.has(id) ?? false) || (v.unknown !== undefined && HELD.test(id));
  }

  /** As `heldBack`, of an id that may be another person's the answer covers. */
  heldBackOf(p: Person, id: string): boolean {
    return this.heldBack(p, id) || [...this.people.values()].some((v) => v.areas.has(id) || (v.unjudged?.has(id) ?? false));
  }

  /**
   * Whether the item stays in the answer: `named` says whether the question
   * names it. A test series is held back when any of its results is
   * (`members`), and counted once. `wrong` is why else one is left out.
   */
  keep(p: Person, id: string, named: () => boolean, members: readonly string[] = [], wrong: Why | undefined = this.inError(p, id) ? 'error' : undefined): boolean {
    // A card charge is never opened by a name: every one has the same title (medrec 0.9.20).
    const held = this.household && (this.heldBack(p, id) || members.some((m) => this.heldBack(p, m))) && (id.startsWith('c_') || !named());
    const why = held ? 'private' : wrong;
    if (why) this.skipped(why);
    else this.kept();
    return why === undefined;
  }

  /** Counts an item left out that the answer never asked `keep` about: search's, skipped where it ranks. */
  skipped(why: Why): void {
    this.out[why]++;
  }

  /** Records a kept item that `keep` did not see: search's, at its rank. */
  kept(): void {
    this.before.push({ ...this.out });
  }

  /**
   * How many items the page of kept items from `offset`, `returned` long, left
   * out for `why`: those after the previous page's last item, up to its own last item,
   * or to the end of what was read when `last`. A page past the kept items (a
   * cursor from before the list shrank) follows the true last page, which
   * counted the rest (medrec's views::LeftOut::on_page).
   */
  leftOut(why: Why, offset: number, returned: number, last: boolean): number {
    if (offset > 0 && offset >= this.before.length) return 0;
    // Left out before the kept item `i`; past the kept items read, every one left out so far.
    const below = (i: number) => (i >= 0 && i < this.before.length ? this.before[i]! : this.out)[why];
    const from = offset > 0 ? this.before[offset - 1]![why] : 0;
    const to = last ? this.out[why] : below(offset + returned - 1);
    return to - from;
  }

  /**
   * The page's warnings, medrec's first: how many it left out entered in
   * error, the `private-per-person` line of a household-wide answer, and for each of the people whose marks.json or
   * provider-state.json does not read, or who have no current private.json
   * here, that their items are held back. `paid`, of a page of bills, is how
   * many more it left out, entered in error with a payment the household marked.
   */
  warnings(people: Person[], household: boolean, errors: number, paid?: number): Warning[] {
    const out: Warning[] = [];
    const n = errors + (paid ?? 0);
    if (n > 0) out.push({ code: 'entered-in-error', message: paid === undefined ? inError(n) : billsInError(n, paid) });
    // Never how many are private: the same line whether or not any are.
    if (household) out.push(PRIVATE_PER_PERSON);
    for (const p of people) {
      const why = this.people.get(p.id)?.unknown?.why;
      if (why === 'marks-unreadable') {
        out.push({
          code: 'private-marks-unreadable',
          message: `${p.name}'s marks.json does not read, so the household's private marks are not applied: ${p.name}'s items are left out of household-wide answers until it is fixed`,
        });
      } else if (why === 'labels-unreadable') {
        out.push({
          code: 'private-labels-unreadable',
          message: `${p.name}'s provider-state.json does not read, so which items provider labels make private is not known: ${p.name}'s items are left out of household-wide answers until medrec tables fetch nppes, then medrec views write, run on one machine (a newer medrec's file needs this one updated)`,
        });
      }
    }
    for (const p of people) {
      const u = this.people.get(p.id)?.unknown;
      if (u?.why !== 'not-prepared') continue;
      out.push({
        code: 'private-not-prepared',
        message: `medrec has not marked ${p.name}'s private items for assistants (${u.detail}): ${p.name}'s items are left out of household-wide answers until it does, and may not all be marked in answers about ${p.name}. Tell the user medrec ${u.needs ?? '0.9.5'} or later marks them on its next pass on the household's computer (medrec refresh)${u.needs ? `, and every computer that writes the folder needs medrec ${u.needs} or later` : ''}`,
      });
    }
    return out;
  }

  /** Of people the answer is not about, whose items on the page it left out for not knowing which are private. */
  warningsOfOthers(people: Person[]): Warning[] {
    return people.flatMap((p) => {
      const u = this.people.get(p.id)?.unknown;
      if (!u) return [];
      const detail = u.why === 'not-prepared' ? u.detail : `their ${u.why === 'marks-unreadable' ? 'marks.json' : 'provider-state.json'} does not read`;
      const code = u.why === 'not-prepared' ? 'private-not-prepared' : `private-${u.why}`;
      return [{ code, message: `Which of ${p.name}'s items are private is not known (${detail}): the events on this page leave out ${p.name}'s documents and events. Ask about ${p.name} for them` }];
    });
  }

  /**
   * The people held back for want of a current private.json, for a cursor to
   * bind: a later page asked once they have one would not line up. Those whose
   * marks.json or provider-state.json does not read are medrec's own case, and
   * its cursors do not say.
   */
  notPreparedIds(people: Person[]): string[] {
    return people.filter((p) => this.people.get(p.id)?.unknown?.why === 'not-prepared').map((p) => `private:${p.id}`);
  }
}
