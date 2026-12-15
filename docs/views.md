# Views: the records folder cut small for assistants

A records folder keeps each person's records in two files, `index.json` and
`text.json`, of a few megabytes each for an adult with years of records.
This connector runs on Cloudflare's Workers Free plan. That plan gives a
request 10 ms of CPU, and parsing 2.5 MB of JSON alone takes about 6 ms. So
medrec, from 0.8.0, also writes **views** beside those files: the same
records, cut into small files, each in the order a tool lists them. A call
parses only the few kilobytes its answer needs. For a folder no such medrec
prepares, `npm run views -- <folder>` writes them.

Each view is derived from `household.json` and a person's `index.json` and
`text.json`. `notes.md` has no view. It is small, and the app may change it,
so readers read it as it is.

The reference writer is `src/views/write.ts`. Its output for the demo folder,
the large synthetic folder and medrec's own folder for provider labels, with
the views only medrec makes as it wrote them for each (`events.json`,
`bills.json`, `private.json`, `code-names.json`, `providers.json`,
`standing.json`, `medicines.json` and `changes.json`, in `test/fixtures`), and all of medrec's own views for its eighteen
other folders (`words`, `errors`, `given`, `questionnaires`, `child`, `parts`,
`vaccines`, `fills`, `papers`, `schedule`, `invoices`, `messages`, `payments`,
`refills`, medrec's `medicines`, `history`, a household medrec 0.9.19 kept a
history of, `viewers`, one whose adults are viewers (medrec 0.9.21),
`wearables`, one whose child has a watch's data (medrec 0.9.23), and `plans`,
one with payment plans on their bills (medrec 0.12.0)), answer all the recorded calls
exactly as `medrec mcp` does (`test/golden.test.ts`, "from the views"). The
exceptions are what medrec's views do not hold, in an answer that names the
person: of a claim's vaccines (Records, below), of a paper's fields private by
what they say (`documents.json`), of a schedule's doses on file
(`schedule.json`), and of the file named in the error for a history that does
not read (`changes.json`, below). Over the reference writer's views, the `no-schedule` warning
also says a schedule needs medrec 0.9.12 or later (`schedule.json`). Another
writer is right when its views pass the same calls. For medrec's
(`scripts/medrec-views.sh`, from a throwaway profile; `MEDREC` names the binary,
else the one on `PATH`), the `no-schedule` warning is medrec's own:

```sh
VIEWS_WRITER='sh scripts/medrec-views.sh {folder}' npx vitest run test/golden.test.ts
```

The test copies each folder, runs the command with `{folder}` replaced by the
copy's path, and then answers every call from what it wrote. The command
above is an example; use whatever command your writer has.
`npm run views -- <folder>` writes the reference views into the folder
holding `household.json`, replacing views it wrote before. Views medrec wrote
are replaced only with `--force`.

## Where they are

```
views/views.json                          what was written, and from what
views/<person id>/summary.json
views/<person id>/records-<kind>-<n>.json
views/<person id>/records-<kind>-undated.json
views/<person id>/names-<kind>.json
views/<person id>/tests.json
views/<person id>/timeline-<n>.json
views/<person id>/timeline-undated.json
views/<person id>/documents.json
views/<person id>/text-<n>.bin
views/<person id>/search-<hex>.json
views/<person id>/search-1-<hex>.json
views/<person id>/search-items.bin
views/<person id>/search-hay-<n>.bin
views/<person id>/search-labs-<n>.json
views/<person id>/events.json             medrec 0.9.0 on; medrec's own, below
views/<person id>/bills.json              medrec 0.9.1 on; medrec's own, below
views/<person id>/private.json            medrec 0.9.1 on; medrec's own, below
views/<person id>/code-names.json         medrec 0.9.4 on; medrec's own, below
views/<person id>/providers.json          medrec 0.9.7 on; medrec's own, below
views/<person id>/standing.json           medrec 0.9.9 on; medrec's own, below
views/<person id>/search-parts.json       medrec 0.9.9 on; medrec's own, below
views/<person id>/schedule.json           medrec 0.9.12 on; medrec's own, below
views/<person id>/medicines.json          medrec 0.9.18 on; medrec's own, below
views/<person id>/changes.json            medrec 0.9.19 on; medrec's own, below
views/<person id>/changes-YYYY-MM.json    medrec 0.9.19 on; medrec's own, below
views/<person id>/wearables.json          medrec 0.9.23 on; below
```

`views/` is at the top of the records folder, beside `household.json`. A
person's directory is named by their id in `household.json`, not their name.

These are the views' **names**. Each is **stored** under its name with the
first 12 hex digits of its MD5 before the extension:
`records-result-7.json` with MD5 `0a1b2c3d4e5f…` is stored as
`records-result-7.0a1b2c3d4e5f.json`. `views.json` alone keeps its plain
name. A reader finds a view's stored name from the MD5 that `views.json`
gives it (`files`, below). So a stored file's content never changes, and a
reader holding one `views.json` reads that pass's files or finds them gone.

JSON files are compact, UTF-8, without a byte-order mark. Binary integers are
little-endian unsigned 32-bit. Strings compare as UTF-8 bytes, as Rust's
`str` compares them. "Newest first" sorts by the date string, descending.
Undated items come last, since a missing date sorts before any string and
the order is reversed.

## When they are written, and when they are stale

Write the views whenever `index.json`, `text.json` or `household.json`
changes, in the same pass. Write `views/views.json` **last**. It records the
MD5 (hex) of each source file, exactly as stored, that the views were made
from, and of every view it describes:

```json
{"schema":"medrec-views/v2","medrec":"0.9.19","reader":"0.9.19","household":"<md5>",
 "people":{"p_…":{"index":"<md5>","text":"<md5>", …,
                  "files":{"summary.json":"<md5>","records-result-0.json":"<md5>", …}}}}
```

`index` or `text` is `null` when that file is absent. `files` names every
file in the person's directory, `views/<person id>/`, with its MD5.
From medrec 0.9.10, `build` is the commit medrec was built from, and medrec
makes again all views another build wrote, those of `npm run views` too. A reader
does not need it.

From medrec 0.9.11, `reader` is the oldest medrec release whose contract a
reader must follow to read the views: `MAJOR.MINOR.PATCH`, three decimal
integers, compared as numbers part by part (`0.9.9` is older than `0.9.10`).
Where it is absent, `medrec` stands in its place. medrec raises it in a release
that adds a field a reader must not ignore: from 0.9.11, `from_claim` of a
vaccine and of a fill, below; from 0.9.13, `amount_due_from` of a bill's
statement and `conflict` of a bill (`documents.json`, `bills.json` and
`summary.json`, below); from 0.9.14, `same_visit` and `place` differences in
`events.json`, and `message` records; from 0.9.15, a source's bills in
`bills.json`, keyed by record id; from 0.9.18, `medicines.json`, whose private
fills a reader leaves out one by one; from 0.9.19, the history of data updates,
whose entries name private ids; from 0.9.20, card charges in `bills.json`,
private by `private.json` `cards` and `unjudged_cards`; from 0.9.21, `viewers` in
`views.json` (Who sees everything, below); from 0.9.23, `wearable` records in
`index.json`, which a reader that falls back to it leaves out of every answer
but their own (`wearables.json`, below); from 0.12.0, `plan` and `plan_on` of a
bill in `bills.json`, which is then neither unpaid nor past due, and a card
charge that paid a bill's plan and no event. medrec 0.9.12 added none, and named
0.9.11; 0.9.16 and 0.9.17 added none, and named 0.9.15; 0.9.22 added none, and named 0.9.21; 0.10.0 to 0.11.1 added none, and named 0.9.23. This connector follows 0.12.0's contract (`MEDREC_CONTRACT` in `src/version.ts`,
which `GET /version` gives). Of views that name a later one, or a value it
cannot parse, it reads nothing, not even a small person's own files, and every
tool says the connector needs updating. This version's `npm run views` writes
`reader` 0.9.15 (`VIEWS_READER`): the oldest contract whose content it writes.
It writes no `medicines.json`, no history, no `bills.json` (so no card charges
and no payment plans) and no `viewers`,
so its views name none of 0.9.18 to 0.9.21, nor 0.12.0, and a connector of 0.9.15's
contract or later still reads them. It writes `wearables.json` as medrec does,
and no wearable record in any other view, so a connector of an earlier contract
reading them shows no wearable anywhere. Without `viewers`, every account gets the
private rules.
Views it wrote before 0.9.11's contract have `medrec: "connector"` and no
`reader`, and every tool asks for one more run of it. `vaccine_tables`, per
person (medrec 0.9.11), says which of CDC's tables made the person's vaccines
from claims. `schedule_tables` (medrec 0.9.12) says which schedules made the
person's `schedule.json`, `<id> <SHA-256>` each, and is absent when the views
have none. A reader need not check either.

A reader compares these with the MD5s Drive reports (`md5Checksum`), all of
which one listing of the folder gives.
- **A person whose `index` or `text` MD5 differs has stale views.** The
  connector then reads that person's own files when they total 300,000 bytes
  or less. Otherwise it answers with an error that says the records changed
  after medrec last prepared them, and that the next pass will.
- **A different `household` MD5 makes every person's views stale.**
- **A view that is missing, or whose MD5 is not the one `files` gives,**
  belongs to a pass still arriving, or to one that replaced it. Uploaders
  send files in any order. When the new views arrive first, they sit beside
  the old ones under new names, and the old `views.json` still reads its
  own. When the new `views.json` arrives first, the views it names are not
  there yet. The connector then answers "being prepared right now, ask
  again in a minute". It never reads two passes together.
- **A person's stale views still give their row** in `medrec_summary`'s
  people list, as last prepared, so one pending refresh does not fail
  everyone's summary.

A pass writes only the stored names the folder lacks, and never changes a
stored file. A view that did not change keeps its name, so it is not
written again. Write `views.json` after the views it names. Then remove the
stored files it no longer names, including every view of a person who left
`household.json`. Remove only files with the stored-name shape, so nothing
else in `views/` is touched. A left person's directory may stay, empty: a
reader lists only the directories of the people `household.json` names.

### The schema

A reader checks `reader` first (above): views it may not read are not read at
all, and neither are the files beside them, whatever their schema.

`schema` names the layout. A change that a reader of the current layout
would misread takes the next number (`medrec-views/v3`). A field that
readers may ignore does not. A reader that meets a later number than it
knows reads small people's files whole. For anyone larger, it says the
connector needs updating. Meeting an earlier number, it says the writer's
next pass prepares the current layout. A writer moves to a new number only
in a release whose notes name the connector version that reads it.

This is `medrec-views/v2`. `v1` was written only by the connector's own
`npm run views`, before medrec wrote views: plain names, and one
`search-hay.bin`. A writer that finds a `v1` `views.json` also removes the
files it names (the keys of each person's `files`).

## `views.json`, per person

| Field | What |
|---|---|
| `index`, `text` | the MD5s above |
| `row` | `documents`, `records`, `studies`, and `newest` and `last_import` when there are any: the person's line in `medrec_summary`'s people list, without `notes` |
| `records` | for each record kind, `{"shards": [[newest day, oldest day, count], …], "undated": count}`: its dated shards by number, and how many records its undated file holds |
| `timeline` | the timeline's shards, the same way |
| `search` | `items` (how many search items) and `labs` (how many `search-labs-<n>.json`) |
| `files` | every file in `views/<person id>/` with its MD5, above |

## Records: `records-<kind>-<n>.json`

`<kind>` is a record's `kind` (`result`, `medication`, …). Each shard is a
JSON array of that kind's records, in the records tool's concise order:
- date, newest first, by **day** (the first 10 characters);
- then by name (`display`, clipped to 200 characters with `…`), ascending;
- then as `index.json` holds them.

Every record keeps its `index.json` fields `id`, `kind`, `date`, `code`,
`display`, `status` and `fields` as they are, when present, each number in
them as that file writes it (`4.10`, not `4.1`). `provenance` is
cut to its first entry's `source`, keeping only `fhir_base`, `cli` and
`organization_id` (`null` when it has none), and from medrec 0.9.6 `label`:
what the record came through, as `medrec mcp` shows it, or `null`. A reader
shows the `label`. A result that is a heading has `heading: true` (medrec 0.9.10
and later): a panel that lists results and has no value of its own. It is listed
with `panel` for its `detail`, and is in no series of tests and no latest results.
From medrec 0.9.14 a portal's message is a record of kind `message`
(`records-message-<n>.json`), listed by `kind: "messages"`, which refuses
`active`. Its `detail` is `from <sender>: <line>`, the line being the first of
its first text with any words, trimmed and clipped at 80 characters with `…`;
without a sender it is the line alone, and without a text `from <sender>`.
From medrec 0.9.15 a source's bill is a record of kind `bill` and its payment
one of kind `payment` (`records-bill-<n>.json`, `records-payment-<n>.json`).
Their `detail` is `owes <owed>` and `paid <amount>`, the amount with two
places (four when it has them) and its currency, after `cancelled: ` when its
status is `cancelled`.

`records-immunization-<n>.json` also holds the vaccines the person's claims tell
of (medrec 0.9.11 and later). Each is the claim's `id` and `provenance`, `kind`
`immunization`, `date` the line's day (its `serviced`, else the claim's date),
`display` the line's service text, else the claim's, `status` `completed`, and
`fields` `{"from_claim": true, "cvx": [codes]}`, with `code` the CVX code where
there is exactly one. It is no record. What is private of the claim is private
of it, by the id. Of the claim's entry in `private.json`'s `parts`, only `says`
applies: an answer that names no person gives it as the vaccine's `not_shown`,
as `medrec mcp` does. Its `display` and `lines` do not. A counted line names a
vaccine by its own CVX code (one of its `codes`, else its `service`), never 998
or 999, or, with CDC's tables on medrec's machine, by its CPT code. One is
listed for each vaccine and day that no immunization of the person's has, by its
CVX code, or by its kind of vaccine where that immunization has none, and once
for two claims of it. An immunization entered in error, or not given
(`not-done`, a refusal), does not count. A claim that is cancelled, planned,
entered in error, or denied with nothing of it paid tells of none. A reader
shows it with `from a claim` for its `detail`. medrec's views leave out the
vaccine of a line `parts` leaves out of an open claim, and name a line with no
text of its own by the claim's `display` as an answer about the whole household
shows it; `medrec mcp`'s answers that name the person list the first and name
the second by the whole claim. The reference writer here has no tables: it names
a vaccine by a line's own CVX code alone, and leaves nothing out.

Views written by medrec 0.9.5 and earlier have no `label`. A CLI, an
organization and a FHIR base do not name a source, and a view does not hold
the import runs that say which patient a record was read as. So this connector
takes the person's own sources (`sources` of `household.json`) with the
record's CLI, organization and FHIR base. The name they all have is the label.
Where they differ, or one has none, or there are none, it is the CLI.

medrec 0.9.3 and earlier leave `organization_id` out too. For such a record,
this connector takes the organization of the person's only sign-in with that
CLI and FHIR base. When the person has several there, it names only the CLI.

A small person's files are read whole, with the import runs: a record is then
of the source whose `patient_id` is that of the run that filed it
(`imported_at` is the record's `filed_at`), else of the run that read it
(`pulled_at` is its `fetched_at`). This is medrec 0.9.6's rule ("Which source"
in its data contract), and `npm run views` writes each `label` by it.

`summary.json`, `timeline-<n>.json` and the `place` in `events.json` hold the
name their writer gave, as they keep no `provenance`. Written by medrec 0.9.5
and earlier, that can be another source's. medrec 0.9.6 rewrites every
person's views on its first pass, and they are right from then on.

Shards are cut from the **oldest** end. `records-<kind>-0.json` holds the
oldest days. A shard closes once it holds 48,000 bytes or more, never inside
a day. The highest-numbered shard is the newest, and the only one still
filling. Inside a shard, records stay in the concise order, newest first. A
reader picks shards by their spans and reads them from the highest number
down.

New records are nearly always the newest, so a pass that adds a few touches
only the newest shard, or starts the next one. Backfilled history reshapes
more, which is rare.

Undated records go in `records-<kind>-undated.json`, in the same order,
outside the numbered run. They come after every dated record, and a date
range leaves them out.

## `names-<kind>.json`

Every distinct name the kind's records carry, as
`[code, display, code display, [shard numbers]]`. `code` and `code display`
are `code.code` and `code.display`, or `null`. Shard `-1` is the undated
file. A reader filtering by name opens only the shards a matching name is
in.

## `tests.json`

Each test series (records of kind `result` with one `seriesKey`: the code's
`system|code`, or else the folded name), in the order of its newest result.

```json
{"names":[[code, display, code display], …],
 "entries":[[date, name number, shard, place in shard, rank], …]}
```

`entries` lists every result of the series that is not entered in error (medrec
0.9.9 and later) and no heading (medrec 0.9.10 and later), newest first.
- `shard` and `place` locate the record in `records-result-<shard>.json`
  (`-1`: `records-result-undated.json`).
- `rank` is the result's place among all those results of the person, newest
  first, stable over `index.json`'s order.

## `timeline-<n>.json`

The person's documents, records and studies as timeline events. Each event is
`{date, kind, id, title, detail, source}`, keys absent when empty, without
`person`.

The order is newest first by full date, then:
- by title clipped to 200 characters,
- then kind,
- then the full title,
- then documents, records and studies in their `index.json` order.

Shards are cut as record shards are: from the oldest end, with undated
events in `timeline-undated.json`.

## `summary.json`

`medrec_summary`'s summary of the person without `person` and `as_of`:
`counts`, `sources`, `medications`, `conditions`, `allergies`,
`immunizations`, `latest_results`, `recent_visits` and `bills`. Each list is
`{items, more}`, at most 25 items. Readers recompute each bill's `past_due`
against the day they answer, so its value here does not matter. A result's
`value` there has its comparator (`<5`) when medrec 0.9.10 or later, or this
version's writer, made it from an index that has one. An earlier writer left it
out there, in a timeline event's `detail` and in a lab search's snippet, though
the records' shards keep it.

From medrec 0.9.11, `immunizations` also lists the vaccines claims tell of
(Records, above), one dose each with `"from_claim": true`, by their day among
the others, newest first. A reader gives such a line `from a claim` for its
`detail`, in place of its doses.

## `documents.json` and `text-<n>.bin`

`documents.json` is `index.json`'s `documents`, each without its `given` (what
a source gave and no item shows, which is in no view) and with these fields
added:
- `text_at`: where its text is, as `[pack, byte offset, byte length,
  characters]`. Absent when the document has no text.
- `linked`: the names (`display`) of the first 20 records that list it in
  their `documents`, in `index.json` order, but those entered in error (medrec
  0.9.9 and later). Absent when none do.
- `linked_ids`: the same records' ids, in the same order (medrec 0.9.9 and
  later). `medrec_document` without `person` is an answer about the whole
  household: unless the document is private it leaves out the names whose record
  the person's `private.json` holds back, and all of them when there are no ids
  and any record of theirs is private or may be. With `person`, whose document
  it is, it is an answer about them and has every name.
- `statement`: a bill's or receipt's statement, as `index.json` has it. From
  medrec 0.9.13, `amount_due_from` (`only_amount`) says its `amount_due` is an
  invoice's only amount, which no label gives. A reader says it is inferred,
  and so takes any value it does not know: `medrec_document`'s amount-due line
  adds `(inferred: the invoice's only amount)`, and a bill's `detail` in a list
  `amount due inferred: the invoice's only amount`.
- `fields` (medrec 0.9.12 and later): what the paper's text says on the lines
  that label it, `follow_up` and `drugs` (medrec's data contract, "Fields of a
  paper"), as `index.json` has them but without any field whose lines are among
  the paper's private places (Private parts, below). Each drug has `medicine`,
  the id of the person's medicine of an equal RxNorm code or NDC, where there is
  one. Absent where no field is left. `medrec_document` gives them as `labeled`
  lines, after a bill's amount due: at most 20, then one that says how many more
  the text has. Without `person` it leaves out a field any of whose lines is in
  the paper's `text` part, and the id of a medicine `private.json` holds back.
  With `person` it gives every field `documents.json` has. A field private by
  what it says is in `index.json` alone, so an answer from the views lacks it
  where `medrec mcp` gives it. `npm run views` marks nothing private, and writes
  every field.

`text-<n>.bin` holds the documents' texts as UTF-8, one after another, in
document order. A pack closes before a text would take it past 1,000,000
bytes. A text is never split.

## Search

Search items are what `medrec_search` searches, notes aside:
- **Documents.** The text is the title, then the organization and the
  document type, then the document's text.
- **Records.** The name, then the record's fields flattened: every text and
  number, each with a space after it, but the ids of other items (medrec 0.9.9
  and later).
- **Studies.** The description, then the modalities, body part, facility and
  series.

These are the same strings medrec searches. `src/records/views.ts`
`searchables` spells them out.

**Item numbers** run in the reverse of medrec's order for hits of equal
score. medrec's order is: date, newest first by the full date string, undated
last, then documents, records and studies in their `index.json` order.
Reversed, undated items take the lowest numbers, then dated items follow from
the oldest. The highest number is the newest. Within one date, later
`index.json` entries get lower numbers.

Hits rank by score, then by item number, highest first. Every date range is
one run of numbers. A new item, nearly always the newest, takes a new number,
and only the shards of its own words change.

### `search-<hex>.json` and `search-1-<hex>.json`

Postings by word. Fold each item's text as medrec does (`fold`). Then for
each distinct word, record `[item, occurrences, byte offset of its first
occurrence in the item's text]`, flattened into one array per word, by item
number:

```json
{"cholesterol":[12,3,40,57,1,0, …],"cholera":[…]}
```

`<hex>` is the lowercase hex of the UTF-8 bytes of the word's first two
characters (Unicode scalar values), or of the whole word when it has only
one. `search-1-<hex>.json` holds the same postings keyed by the first
character only, for one-character terms like the "d" in "vitamin d". A
shard exists only for characters some word starts with: a reader that finds
no shard in `files` knows no word matches.

### `search-items.bin`

| Bytes | What |
|---|---|
| 4 | `n`, the number of items |
| 4 × (n + 1) | `text[i]`: item *i*'s text runs from `text[i]` to `text[i + 1]`, counted over every hay pack in order |
| 4 × (n + 1) | `meta[i]`: item *i*'s details run from `meta[i]` to `meta[i + 1]` in the region below |
| the rest | each item's details, `[date or null, kind, id, title]` as JSON, one after another |

A record's `date` and `title` are its `date` and `display` as `index.json` has
them, unclipped, the same as its entry's and name's in `tests.json`: a reader
matches the two on them.

### `search-hay-<n>.bin`

Every item's text, UTF-8, in item order, with no separators, in packs of 512
items. Pack *n* holds items 512 × *n* to 512 × *n* + 511, so item *i* is in
pack ⌊*i* / 512⌋, starting `text[i] − text[512 × n]` bytes into it. A count
rather than a size keeps a pass's rewrites small: a changed item rewrites
its own pack, and a new newest item only the last. A reader fetches only
the byte ranges its snippets need.

### `search-labs-<n>.json`

For the lab queries (`blood test`, `blood tests`, `bloodwork`, `blood work`,
`labs`, `lab work`, `lab test`, `lab tests`, `lab results`), medrec also finds
every lab record by its kind, with score 0.
These are results, reports, and claims with a lab line. Each row is
`[item, date, kind, id, title, snippet]`, where `snippet` is the record's
detail line. Rows are by item number, lowest first, 256 to a file. A reader
reads them from the last file back.

## `events.json` (medrec 0.9.0 and later)

What happened, one event per visit, ER trip, stay, test or fill: medrec
groups each person's claims, encounters, results and papers by its own
matching rules. Its layout, `medrec-events/v1`, is medrec's, in medrec's
`docs/data-contract.md`. The reference writer here does not write it.

It is stored and listed in `files` like every view. Each person's entry in
`views.json` also gives what else their events were made from, and only the
views medrec makes itself (`events.json`, `bills.json`, `private.json`,
`code-names.json`, `providers.json`, `schedule.json`, `medicines.json`, `changes.json`
and its months) depend on these:

| Field | What |
|---|---|
| `overrides` | the MD5 of `<person folder>/overrides.json`, the household's "not the same visit" and "attach to this visit" decisions; `null` when there is none |
| `linked` | for each person whose records the newborn rules read (a newborn's guardians, a guardian's newborns), `{"index": <md5>, "text": <md5>}` of their files, each `null` when absent |

Both are present whenever `files` lists `events.json`: `overrides` as
`null` and `linked` as `{}` when there is nothing to name. A reader refuses
events listed without them. It serves a person's events only when their
views are current and both still match. A reader that does not read `events.json`
ignores them. Every person has an `events.json`, even with no events, so a
missing one means medrec has not prepared them.

## `bills.json` and `private.json` (medrec 0.9.1 and later)

Two more views only medrec makes, in its layouts `medrec-bills/v1` and
`medrec-private/v1` (medrec's `docs/data-contract.md`, "Bills" and
"Private"). The reference writer here does not write them.

- **`bills.json`**, by document id: what was paid against each bill and
  what is left, from receipts and the household's payments. A reader shows
  a `settled` bill as paid and never past due, leaves it out of the
  summary, and shows `left` when it differs from what the statement asked.
  From medrec 0.9.13 a bill carries the statement's `amount_due_from`, and
  `conflict` (`{reason, claim, event}`, `reason` `paid_equals_another_claim`)
  where what was paid equals the share of a claim of another visit and not of
  its own. A reader says so, whatever the `reason` and settled or not: a bill's
  `detail` adds (medrec 0.9.14 wording) `what was paid equals the share of
  another visit's claim (<event>), so it may not be for this one`. An answer about the whole household that holds the event back
  (`private.json`) leaves out `(<event>)`. From medrec 0.9.15 a source's
  bill is a row by its record id, with `record`. `kind: "bills"` lists it
  as kind `bill` from the row's `title` (else `Bill`), `date`,
  `organization`, `amount_due` and `currency` (else `USD`), with `detail`
  `bill` and then `, cancelled` (its `status`), `, paid` (`settled`) or
  `, <left> <currency> left`, and the row's `papers` as `fields.papers`, less
  those an answer about the whole household holds back. A statement in
  `papers` has no row of its own. `payments`, `self_paid`,
  `marked_on_source` and a `not_billed` row's `paid_total` and `paid_from`
  are in no answer. From medrec 0.9.20, `cards` lists the card charges the
  household kept, each with its `c_` id (`card`), `provider` (the shop),
  `on`, `amount`, `currency`, the `events` of its shop in its window, and
  `same_as`, `applied`, `conflict` or `other_person` for what it paid.
  `kind: "bills"` lists each as kind `payment` (README, "Card charges"). Its
  `evidence`, the card's digits among it, is in no answer.
  From medrec 0.12.0 a bill can have a `plan`, the payment plan the household
  recorded on it, or `plan_on`, the id of the bill whose plan pays it. Unless
  it is `settled`, its `detail` says what that plan comes to on the day of the
  answer, from `paid_count`, `payments`, `left`, `currency` and `schedule`, in
  place of what is left. A `schedule` row with `derived` is `about` its day.
  One before the day of the answer with no `paid`, `pending` or `missed` is `no
  payment seen yet for` it. While the plan's `missed` is 0, the bill is not
  past due and is left out of the summary's `bills` as a settled one is. The
  summary's `payment_plans`, after `bills`, has a line for each bill with a
  `plan` of its own that is not settled, so `summary.json` does not have it. A
  card charge whose first `applied` entry has `plan` paid the plan of its
  `bill`, and no event. `card_last4`, the plan's `id`, `also` and `agreement`,
  and `worth_a_call` are in no answer.
- **`private.json`**, by id within `records`, `documents`, `events` and, from
  medrec 0.9.5, `studies`, and from 0.9.20 `cards`: the person's private items, each with its `area`
  and why (`from`). `marks_unreadable` says medrec could not read the
  household's marks, so any of the person's records, documents, events and
  studies may be private. `labels_unreadable` (medrec 0.9.7 and later, with
  `marks_unreadable`) says the same of what the person's provider labels make
  private. From medrec 0.9.5, `unreported_studies` lists the
  imaging studies with no report to judge them by (absent when there are
  none). A reader holds those back from an answer about the whole household
  as it does private items, and shows them in an answer about their person
  with no area. From medrec 0.9.20, `unjudged_cards` does the same for card
  charges near no visit, or fitting another person's visits too; and no name
  brings a card charge back into an answer about the whole household, since
  every charge has the same title. From
  medrec 0.9.9, `parts` has what of an open item is private (Private parts,
  below), `{}` when there is none. `clear_events` has the open events whose stay
  another's event may name ("An event's members, links and `could_join`",
  below), and is absent when there are none. Every answer about the whole
  household of `medrec_records` and `medrec_search` warns `private-per-person`, "Private items show only in their
  person's own answers.", once, whether or not it held anything back. It never
  says how many items it held back (medrec 0.9.19's `private-left-out` did).

### Who sees everything (medrec 0.9.21 and later)

`views.json` `viewers` holds, by person id, each person who reads the records:
`{"sees": "everything" | "private-rules", "accounts": [{"provider": "google",
"email": "…"}]}`, set with `medrec people sees` and absent when no one is a
viewer. The connector matches the signed-in Google account to the one viewer
whose `accounts` hold its address, without regard to case. A viewer who sees
`everything` gets every answer as an answer about its person gives it: every
private item with its `private` area, nothing left out of a claim, an event or
a paper's text, every person's members, links and places in an event, totals
over every item, and no `private-per-person`. Everyone else gets the private
rules above: a viewer with `private-rules`, an account no viewer holds (or
that more than one does), and anyone when `views.json` was made from another
`household.json` than the folder's or has no `viewers`. Who is admitted at all
is still `ALLOWED_ACCOUNTS`; `viewers` only says what an admitted account sees.
The Worker has no setting of its own for it.

Both are made from the person's views, their `overrides.json`, the
`linked` people's records, and their `marks.json` (the household's payments
and private marks). `private.json` is made from their `provider-state.json`
too (medrec 0.9.7 and later). The person's entry in `views.json` gives these:

| Field | What |
|---|---|
| `marks` | the MD5 of `<person folder>/marks.json`; `null` when there is none |
| `provider_state` | the MD5 of `<person folder>/provider-state.json`, what a provider directory gave; absent when there is none |

A reader uses either only when the person's views are current and
`overrides`, `marks` and `linked` still match, and for `private.json` (and
`code-names.json`, `providers.json`, `schedule.json`, `medicines.json` and the
history, below) `provider_state` too. `events.json` does not depend
on `marks`, and neither it nor `bills.json` on `provider_state`. A
`provider-state.json` that is not the one named, one where none is named, and
one that is gone are each a difference. The file is medrec's own: a reader
compares its MD5, and never reads or serves it. medrec 0.9.6 and earlier leave
the file and make the views without it, so every computer that writes the
folder needs 0.9.7 or later once one has. A pass by 0.9.7 or later makes any
of these current again.

medrec writes both views for every person, even with nothing in them.

`summary.json` is made without the payments: its bills are cut to 25 before
a reader leaves the settled ones out. When it holds more than it lists and
any bill is settled, or on a payment plan with none missed (medrec 0.12.0), this connector makes the bills section again from
`documents.json`, by medrec's rule (the newest statement of each account
with an amount due). From medrec 0.9.13 a bill whose amount due is an
invoice's only amount carries `amount_due_from`, as its statement does, and
its line says `(inferred: the invoice's only amount)` after the amount.
From medrec 0.9.15 a source's bill that is not cancelled or balanced and
still owes is listed by its `owed`, with `record` and, when a statement names
it, `document`; its line's `id` is the document's, else the record's, and
`bills.json` settles it under `record`. In that remade section a source's
bills come from their `bills.json` rows, since the views' records do not say
which statements name them.

## `code-names.json` (medrec 0.9.4 and later)

The published ICD-10-CM name of each diagnosis code the person's conditions
and claims use, in medrec's layout `medrec-code-names/v1` (medrec's
`docs/data-contract.md`, "Code names"). `codes` has the codes an item that is
not private uses, `private_codes` those only private items use. A key is
`icd10cm|` and the code in capitals, dotted after its third character; each
condition in `summary.json` carries its key as `name_key`. A person with no
named code has no file. The reference writer here does not write it, and
writes `name_key` in `summary.json`.

It depends on the same files as `private.json`, and a reader uses it only when
current by the same rule. A reader only labels with it: it looks a name up for
a condition it is already showing, and never lists, searches or serves the
file. It shows the source's own words too, and by those alone filters,
searches, sorts, pages, and decides whether a question names a private item.
An answer about the whole household uses `codes` only, and gives no name to a
private item or to one whose person's private items are not known. An answer
about one person uses `codes`, then `private_codes`. Missing, stale or
unreadable, it changes nothing else and gives no warning. This connector reads
it for `kind: "conditions"` and a person's summary, after the page is cut, for
the people with a coded condition on it.

## An event's members, links and `could_join`

An event in `events.json` is private with a private claim or portal visit, or
when all its own members are private. One that is not can still have a private
member, and any event can name another person's document (a member with
`person`) or event (a link with `person`). A reader judges each by its own
person's `private.json`:

| Named in an event | Answer about the whole household | Answer about the event's person |
|---|---|---|
| the person's own private member | left out, unless the event is private and the question names it | listed |
| another person's private document | left out | left out |
| a private event in `links` or `could_join` | left out | left out when it is another person's |

No answer says how many members it left out (medrec 0.9.19 gave
`private_members`), and `members` stays, empty or not. `links` or `could_join` is absent when nothing is
left of it. From medrec 0.9.14 a portal visit's member has `same_visit`, the
other members that are the same visit from another source, and `differences`
can hold a `place` (rule `E2`) whose `values` each name their member
(`record`). Whatever is left out, a reader takes the ids of members it does not
list out of each `same_visit` (and the key, when none is left), and their
values out of each difference, which goes when fewer than two values are left
(and `differences`, when no difference is). A member's keys keep medrec's
order, which moves its last key into the place of a `same_visit` it removes.
From medrec 0.9.17 a source's bill and payment are members too, with `role`
`bill` and `payment` (rules `B1` and `B3`), a cancelled bill's with
`cancelled: true`, and a statement such a bill lists is in its event. They are
held back as any member is.

Items of someone whose private items are not known, or who is no longer in the
household, are left out the same way. In an answer about the event's person the
reader reads the other's `private.json` only to decide this: when it cannot, it
leaves theirs out, answers the rest, and names them in a warning
(`private-not-prepared`, `private-marks-unreadable` or
`private-labels-unreadable`).

An event whose `place_from` is `linked` has the place of another person's stay.
A reader shows it, in an answer about the event's person too, only when the
event has a `born_during` link, each of them is to an event in that person's
`clear_events`, and what is private of theirs is known. Otherwise the event has
no place: no name finds it by that, no provider label is of it, and nothing
takes its place.

## Private parts (medrec 0.9.9 and later)

A claim of several services, a paper or an event can be open with a private
part: a service, a diagnosis or a payer's note in a claim, a line of a paper's
text (from medrec 0.9.12, of any type, such as a line that prescribes a private
drug), and what such a claim or a private paper says of an event. `private.json` has each in `parts`, by the item's id:

| Item | Its part |
|---|---|
| claim | `lines`, `diagnoses` and `payer_notes`: places from 0 in its `items`, `diagnoses` and `payer_notes`, each absent when there is none; `display`, the name it is shown by; `date`, its date; `category` when the lines that are left have another, `null` when none has |
| paper | `text`: `[offset, length]` of each private line, in bytes of its text; from medrec 0.9.12, also the lines of each of its `fields` private by what it says (`documents.json`) |
| event | any of `kind`, `title`, `what`, `what_from`, `place`, `place_from`, `clinicians`, `money`, `differences` and `expected`, to take the event's own place, `null` for none |

`says` is how much is left out ("1 service not shown"); an event whose open
claims have no private line has none. A reader gives what it names without the
numbers ("services not shown", "services and diagnoses not shown", "lines not
shown"), the plural of each kind. An item with a part is not private.

Only an answer that names no person leaves the parts out; one about the person
gives the items whole. Where it leaves them out, an item is listed, filtered by
name, sorted and paged by what is left of it:

- a list of claims, the timeline and events carry `says` as `not_shown`. A
  claim's `fields` lose the lines, diagnoses and notes, and a list with nothing
  left its key. An event calls a claim among its `members` by the claim's
  `display`.
- a paper's text has `(lines not shown)` in place of each private line, or of
  lines that follow one another on a page, and its size and pages are those of
  what is given.
- a search hit carries `not_shown`, whatever its kind.

Claims of one day that are shown by one name are in the files' order. A shard has
those with one name of their own in it, and search items' numbers, which run the
other way, those of one date. Of two claims of one day, one with a time, that
neither says the order of, a reader gives the later by its full date first.

Places are those of the `index.json` and `text.json` the view was made from. A
list they are not places of is left out, and a text they are not places of is
empty.

A search answers from the postings, which hold the whole text, so it needs to
know what of it is left. `search-parts.json` says that, by search item number,
and is current when `private.json` is. A person with no part has `{}`:

```json
{"12": {"cuts": [[0, 41], [58, 9]], "words": {"form": [1, 6], "quick": [0]}, "lab": false}}
```

- `cuts` are the bytes of the item's text that are left out, in order. The text
  that is left is the rest, after the part's `display` and a line break when the
  first cut starts at 0.
- `words` are those that are there another number of times, or first at another
  place, than the postings say: `[times, offset of the first]`, or `[0]` for one
  that is gone. Any other word is there as often as the postings say, its first
  place moved by the cuts before it and by the `display`.
- `lab: false` is an item no lab query finds without its part.

An item whose whole text holds every term, or that a lab query finds, is a hit
when what is left does too, ranked and excerpted by that. Otherwise it is held
back as a private item is. An item with a part that
`search-parts.json` does not name, or of a person whose views have no such file,
is held back from every search that names no person.

`private.json` from an earlier medrec has neither key, as it judged no parts: its
open items are shown whole until a later medrec makes the views again, and no
place is taken from a linked stay.

## `providers.json` (medrec 0.9.7 and later)

Who the providers a person's items print are, in medrec's layout
`medrec-providers/v1` (medrec's `docs/data-contract.md`, "Provider labels"):
each label's name, practice, role and phone, with how sure medrec is
(`confidence`) and why (`evidence`). `labels`, `by_name`, `by_item`, `claims`
and `overrides` have what the person's open items say, and `private` the same
of what only private ones do. A person with no labelled provider may have no
file. The reference writer here does not write it.

It depends on the same files as `private.json`, and a reader uses it only when
current by the same rule. A reader only labels with it: it looks up, exactly
as printed and by the item first, what an item it is already showing prints,
and never lists, searches, sorts or filters by a label, or serves the file.
The label stands beside the source's own words. A likely one whose every
reason is left out (below) is left out too, a confidence the reader does not
know is likely, and a phone is shown only with where it is from.

A label that a first name told apart (`first_name`, medrec 0.9.8 and later)
says which printed text did, once for each text that shares the label. A reader
shows a text its own, and all of them for a text that has none. A claim on the
timeline has no fields, so this connector takes the one of the label's texts
that the claim's title ends with.

An answer about the whole household uses nothing of `private`. It gives no
label to a private item, even one it names, to one whose person's private items
are not known, or to anything an event prints when that event is such an item.
It leaves out a reason or a phone from such an item's paper, and one from what
the household said of private items only. An answer about one person looks a
private item up in `private` alone, and takes its label from `private.labels`,
then `labels`. `medrec_document` answers by the first rule without `person`, and
by the second with it.

Missing, stale or unreadable, it changes nothing else and gives no warning.
This connector reads at most 256,000 bytes of them for one answer, since the
CPU of more could cost the answer: people's files in the household's order, each
that has room. Its own `provider-labels-not-read` warning names everyone whose
file had none and who has an item with a printed provider on the page. It reads
them before the page is cut, for the people with a printed provider among the
items that fit the page without labels: claims, documents, bills and events, and
any record in detail. The labels count in the page's size. An item keeps the
first of its labels that fit a page beside it, and the
`provider-labels-left-out` warning counts the items that lost any.

## `standing.json` (medrec 0.9.9 and later)

What each of a person's sources says of their conditions, allergies and
medicines, and what that makes of each, in medrec's layout
`medrec-standing/v1` (medrec's `docs/data-contract.md`, "Standing"). No
source's word wins over another's. The reference writer here does not write it.

It is made from `household.json` and the person's `index.json` alone, so it is
current whenever the person's views are. Two other views come with it:

- **`views.json`** has `people.<id>.in_error`, the same object as
  `standing.json`'s: the ids of the person's records entered in error, by kind,
  and of their papers, as `document`; it is absent when there are none. A reader
  that leaves them out of an answer opens no other view for it.
- **`summary.json`** has `standing`: each medicine, condition and allergy that
  is current or on hold, uncut, for a reader to make the summary's lists of.
  `medications`, `conditions` and `allergies` beside it are by each record's
  own `status`, for a reader without `standing.json`.

A medicine's `filled` lists its fills, `{record, date}`. From medrec 0.9.11 a
pharmacy claim is one too, with `"from_claim": true` and the claim for its
`record`: a reader says `(from a claim)` after its day, and shows it only where
it may show that claim.

This connector makes the lists by medrec's rules ("As a reader lists them"), on
the day it answers and of the records the answer may show: a private one it may
not show makes no line current and no line differ. It reads `standing.json` for
`kind: "conditions"`, `"allergies"` and `"medications"` and for a person's
summary. With `active`, it reads all of the person's records of the kind, since
a line's records may be of any date. Without a current `standing.json` it lists
by status, as views from 0.9.8 and earlier are, and says nothing of sources
that differ.

## `medicines.json` (medrec 0.9.18 and later)

Each of a person's medicines with its prescriptions and fills, and what they
work out to, in medrec's layout `medrec-medicines/v1` (medrec's
`docs/data-contract.md`, "Medicines"). The reference writer here does not write
it. It is current as `private.json` is: by `overrides`, `linked`, `marks` and
`provider_state`.

On each `kind: "medication"` item of `medrec_records` (asked with
`kind: "medications"`) whose record is one of a medicine's
`records` or fills, the connector adds medrec's fields after the record's own:
`derived` (`runs_out`, `next_refill`, `gaps`, `paid_by_year`), and in a
detailed answer `fills` (always, even empty) and `changes` (when there are
any). An answer about the whole household takes `derived.open` without its
`changes` and `name` as `derived` and its `changes` as `changes`, says nothing
of a medicine with `private: true`, leaves out a fill the view marks private or
whose `record`, `claim` or `also_claims` it holds back, and removes a fill's
`prescription` that names a private prescription or one it holds back. An
answer about one person has them all, without `derived.open`. Keys removed keep
medrec's order, which moves the last key into the removed key's place. Without
a current `medicines.json` the items have none of these fields.

## `changes.json` and `changes-YYYY-MM.json` (medrec 0.9.19 and later)

A person's history of data updates, in medrec's layouts
`medrec-changes-index/v1` and `medrec-changes/v1` (medrec's
`docs/data-contract.md`, "Changes"): what each write added, changed and removed
among their records and papers, and what that moved, for its 18 newest months.
`changes.json` lists the months, newest first; each month's file holds its
entries, newest first. The reference writer here does not write them. Both
are current as `private.json` is: by `overrides`, `linked`, `marks` and
`provider_state`. medrec takes the ids about another person out of every
entry and counts again without them, so a reader recounts nothing.

`medrec_records` with `kind: "changes"` lists each entry as an item of kind
`change`: `id` the entry's `g_` id, `date` the day of its `at`, `title` `Data
update: ` and what made it (`import by <cli>`, `upgrade from <version>`, `,
backfilled from a count`), and `detail` its counts in words (`2 added, 1
changed, 0 removed, 1 bill settled`). `since`, `until` and `name` (on what made
it) narrow it; `active` is refused. An answer about one person has the whole
entry as `fields`, without its `id`, `at` and `open`, in medrec's key order. An
answer about the whole household has only `by` and `open`, counts in words what
is open, and leaves out an entry whose `open` counts nothing. It always warns
`private-per-person`, "Private items show only in their person's own
answers.", whether or not anything is private, and never says how many entries
held something back: a count would tell that private items exist and when they
changed. Every other household-wide answer of `medrec_records` and
`medrec_search` carries the same line (`bills.json` and `private.json`,
above), as medrec 0.9.20 gives it; 0.9.19 warned `private-left-out` with that
number. From medrec 0.9.20 a month of `changes.json` is `{month, at, open}`
with no `counts`, and `at` is absent when nothing in it is open. An answer
about the whole household reads no month whose `open` counts nothing, since
only what is private changed then, so such a month costs it no request. One
about the person reads every month. A person's summary has a `changes` section of
one line, `<n> data updates since <day>` with their summed counts, when there
were updates in the 30 days before the answer's day.

A history that does not read has a `changes.json` with `unreadable: true` and
no month. An answer about the whole household leaves its person out with the
warning `history-unreadable`; one about that person is an error saying to move
their `changes/` folder aside on the household's computer, or to upgrade medrec
there. medrec names the file by its path on that computer, which the views do
not hold. The person's summary has a `changes` section of no line and a note
saying so. Without a current history, the summary has no `changes` section and
kind `changes` says medrec has not prepared it.

## `wearables.json` (medrec 0.9.23 and later)

A person's watch or band data, in medrec's layout `medrec-wearables/v1`
(medrec's `docs/data-contract.md`, "Wearables"): `series`, one per googlehealth
data type, by type, each with its points oldest first, and `sessions` (sleep and
exercise), oldest first. Every person has one, with empty lists when they have
none, made from the whole of `index.json`: its records of kind `wearable`, which
no other view has. The reference writer writes it the same way, byte for byte.

Only `medrec_records` with `kind: "wearables"` reads it. It takes `person` and
refuses `active`, and gives one item per point or session: `kind: "wearable"`,
`title` the series' or session's name, `detail` its value and unit, `date`,
`end` of a session, `code` of a series, and `fields` (`type`, `value`, `unit`,
`time`, `start`, `parts`, `note`, each where it has one). Without `since` or
`until` it covers the 31 days ending on the newest day with data. Its `window`
warning gives the days, or says there is no wearable data. `name` matches a
title's words or a type. Wearables are never in an answer about the household,
and none is private: like any answer about one named person, they are shown to
whoever asks about that person.

A reader uses it when the person's views are current, and knows the file of a
person with none by its MD5 without reading it. Without one (views of a medrec
before 0.9.23, or the person's records changed since), it reads the person's
`index.json` whole when it is small enough, and otherwise the answer is an
error that says medrec 0.9.23 or later prepares it on its next pass, or
`npm run views` does. Views an earlier release of `npm run views` wrote over an
`index.json` that already holds wearable records carry them in the other views
too, and name the same `reader`: the missing `wearables.json` is what tells
them apart, and one more run of it writes both. medrec's own answer reads
the records themselves and takes a series' name, unit and code from its first
point in the days asked. The view gives those of the series' first point of
all, so the two differ only where a type's name or unit changed over time.

## `schedule.json` (medrec 0.9.12 and later)

A person's vaccine schedule, in medrec's layout `medrec-schedule/v1` (medrec's
`docs/data-contract.md`, "Schedule"): each vaccine group's doses by CDC's CDSi
supporting data, and the person's doses on file under each group, never paired
with a dose of the schedule. Nothing in it says a dose is due. medrec writes it
on a machine that keeps those tables (`medrec tables fetch cdsi`), and
`schedule_tables` in `views.json` names them. Without them the views have no
`schedule.json`. The reference writer here does not write it, and this connector
keeps no tables. Without one, `medrec_records` with `kind: "schedule"` has no
item and a `no-schedule` warning. Where medrec 0.9.12 or later wrote the views
(their `medrec`), the warning is medrec's own: no schedule is kept, and `medrec
tables fetch cdsi` keeps CDC's. Where there are no views, `npm run views` wrote
them, or an earlier medrec did, the tables alone give none, and the warning
says a schedule needs medrec 0.9.12 or later as well.

It is made from the same files as `private.json`, and a reader uses it only when
the person's `overrides`, `marks`, `linked` and `provider_state` match. When it
is not current, the answer is an error that says medrec prepares the schedule on
its next pass. While it is still arriving, the error says the records are being
prepared, and to ask again in a minute. In another layout, it says the connector
needs updating.

A reader lists each group as an item, in the file's order, then the doses on file
in no group (`not_placed`), by the words of the contract. A person without a
birth date has no groups, and the answer warns `no-birth-date`. medrec writes it
for assistants with what `private.json` holds back: no private record is a dose
on file, a claim line held back gives no vaccine, a claim is named without its
held lines, and the doses before the person's records begin are those before the
earliest open record or paper. `medrec mcp` naming the person reads all of it.
So from the views, that answer lacks those doses and that name, can fold other
doses under "Before these records begin", and marks no item private.

## What is entered in error (medrec 0.9.9 and later)

A record or paper is entered in error when every source of it says so. medrec's
views hold it, and make everything else without it: events, bills, totals,
labels, and the summary's other lists. A reader shows it in no list, the
timeline or the search, and counts it (an `entered-in-error` warning, or a
summary list's `note`). What the household decided of it is kept, and is not
applied while it is. These views say what they leave out, by id:

- **`events.json`**: `in_error` on an event (a list of the person's own items it
  would have) and `not_applied` (the decisions naming one), `events_in_error`
  (the events that are none without it), and the document's own `in_error` (an
  object, by item). An event says how many of its own there are, of those the
  answer may show. One in `events_in_error` is listed for nobody, and shown as
  `entered in error` when it is asked for by its id.
- **`bills.json`**: `in_error`, by document id, with what each is (`as`) and the
  payments kept on it. A bill is all the papers that are one statement, so one
  whose first paper is entered in error is its next copy's, and this connector
  lists as bills those in `bills`, counting those that are `bill` in `in_error`.
  Without a current `bills.json` it works that out from `documents.json`. A page
  that leaves out a bill with a payment the household marked says so.
- **`providers.json`**: `applied: false` on what the household said of one.
- **`documents.json` and the records' shards**: `says`, what each source says, on
  one that some source says is entered in error. One its sources differ on
  stays, and an answer shows it with `sources differ` and those words. A
  condition, allergy or medicine has its words in `standing.json` instead.

The reference writer here judges the same from `index.json` alone, by medrec's
rule (medrec's `docs/data-contract.md`, "Entered in error";
`src/records/errors.ts`). It writes `people.<id>.in_error` and leaves those out
of `tests.json`, the summary's lists and documents' `linked`. It writes no
`says`, and none of the views above that it does not write. This connector
judges so where it reads a person's `index.json` whole. Views from before medrec
0.9.9 name none: what they list, it lists, and counts none.

`medrec_document` of a paper entered in error says so first in its `hint`, with
how many decisions, payments and corrections are kept. For those alone it reads
`events.json`, `bills.json` and `providers.json`, and leaves out what it cannot
read. One its sources differ on says what each says.

## What is about another person (medrec 0.9.9 and later)

A person's chart can hold what is about somebody else: a screening a parent
answers of themselves, a result its source says is of another, or (medrec 0.9.10
and later) a panel or report that lists none but those. medrec's views
leave it out of everything, and `people.<id>.about_another` in `views.json` has
the ids, records and documents, in order; it is absent when there is none. A
reader says how many on the first page of that person's results, tests, timeline
or documents (an `about-another` warning), and nothing else of it.

The reference writer here does the same, by medrec's rule (medrec's
`docs/data-contract.md`, "About another person"; `src/records/about.ts`). So does
this connector where it reads a person's `index.json` whole, and it leaves out
the ids `views.json` names there too, though the person's files changed since.
Both leave those ids out of the `members` of a panel or report too. Views from
before medrec 0.9.9 leave out nothing.

## Without a current `private.json` or `bills.json`

A reader without a current `private.json` for a person (none yet, stale, or
in a layout it does not read) holds back all their records, documents, events
and studies from answers about the whole household, with a
`private-not-prepared` warning naming them, and includes them unmarked, with
the same warning, in answers about that person. A `private.json` without
`studies` (medrec 0.9.4 and earlier; the layout's name did not change, so
this is the sign) is handled the same way, as it names no private study and no
document for being linked by a private record. What it does mark stays marked
in answers about the person. An `unreported_studies` that is not a list of ids
counts as missing too. `marks_unreadable` comes before either: the person's
items are held back with the `private-marks-unreadable` warning, whichever
medrec wrote the file. With `labels_unreadable`, which medrec never writes
without it, the warning is `private-labels-unreadable` alone, as medrec's own
is. Without a current
`bills.json`, bills are shown by their statements with a
`bills-not-prepared` warning. A source's bills (medrec 0.9.15 and later) are
then listed by their `bill` records: each is `cancelled` when its status
says so, else `paid` when balanced or owing nothing, else it owes what it says
(`left`). Read from the files, the
statements they name are not listed as bills; the views' records name no
statements, so from views those are listed too, and the warning says not to
add the two. medrec's own reader judges from the files, so
it gives neither warning.

A series of tests (`kind: "tests"`) is private when any of its results in
the answer's range is (medrec 0.9.3 and later, whose own reader does the
same), and takes the area of its latest result, else of its newest private
one. `tests.json` locates each result by shard and place, not id. This
connector finds a private result's entry by its date and name in
`search-items.bin`, and reads a shard only when two entries share both. A
private record that `search-items.bin` does not list, or a private result
that has no entry, cannot hold its series back: the person's tests then
answer as views still arriving do, leaving them out of an answer about
everyone with a `person-unavailable` warning. A heading, which `private.json`
says one is (`heading: true`, medrec 0.9.10 and later), has none to find. A
connector before medrec 0.9.10's does not read `heading`, and answers so for
every person with a private heading in views from medrec 0.9.10: update the two
together.

