# Own Your Health connector

A read-only [MCP](https://modelcontextprotocol.io) connector over a household's
[medrec](https://github.com/piekstra/medrec-cli) records folder in Google Drive.
It runs as a Cloudflare Worker in the household's own Cloudflare account. An
assistant that accepts remote MCP connectors (Claude on the web, phone and
desktop, and others; see [Assistants](#assistants)) can then answer questions
from the records, with no computer left on to serve them.

It offers the four tools of `medrec mcp` 0.12.0 under the same names, with the
same descriptions and schemas (`spec/medrec-tools.json`). The answers are the
same too: `test/golden.test.ts` holds 917 recorded calls of `medrec mcp` to
this connector's answers, to the character. No answer says how many items are
private (below), as medrec 0.12.0 does not. What some of them need is in
medrec's views alone, and without those an answer differs as said below.

The connector reads the records and medrec's views. It does not read what
medrec's refresher writes beside them (`_status/status.json`, `_status/attempts/`
and `_requests/done/`). So it does not say when a source's latest import was
`partial` (medrec 0.11.0 and later) and what that `gap` left out, or that a
source waits on a person. `medrec --profile <NAME> refresh gaps` and
`medrec --profile <NAME> refresh status` on the refreshing machine do.

| Tool | What it answers |
|---|---|
| `medrec_summary` | The household's people; with `person`, their current medicines, conditions, allergies, vaccines, latest results, recent visits and bills |
| `medrec_search` | Every document, record, study and note holding all the query's words |
| `medrec_records` | One kind of record (medications, results, tests, visits, messages, claims, bills, documents, notes, the timeline…), filtered and paged; `events`: what happened, one per visit, ER trip, stay or fill, with what the household owes; `bills`: whether each is paid, or what is left; `schedule`: a person's vaccine schedule; `wearables`: a person's watch or band data |
| `medrec_document` | A document's extracted text, a part at a time, and what it labels: a bill's amount due, follow-ups and drugs |

Records, documents, events and imaging studies about mental health,
reproductive or sexual health or substance use are private: medrec marks them
in `private.json`, and the household can mark others. A document is private
when a private record links it, and a study when its report is. An answer
about the whole household leaves them out, and one of `medrec_records` or
`medrec_search` always warns `private-per-person`, "Private items show only in their person's own
answers.", the same whether or not anything is private: no answer says how
many items are private. An answer about one person includes them, and so does one
that names the item ("sertraline", not "tablets"). Each one it includes
carries `private`, its area. A study with no report is left out and
included the same way, but carries no area: nothing says what it is about.
An event that is not private can have a private record or document. Where an
event's `fields` list its members (with `response_format: "detailed"`, or by
its id), an answer about the whole household leaves those out of `members`,
which can then be empty, and names no private event it is linked to or could
join: `links` or `could_join` is absent when nothing is left of it. Nor do
the other members (`same_visit`) or the event's `differences` name a member left
out, and a difference with one value left goes.
No answer says how many members were left out. An answer about one person
lists all of that person's own. Another person's private document or event is
in no answer about the first. In an answer
that names no person, an event asked for by its id too, `in_error` and
`not_applied` name only what that answer may show, unless the event is private
itself. The place of
another person's stay, as of a birth, is an event's place only when that stay
holds nothing private.
A claim, a paper (a bill, a visit summary and the like) or an event can be open
with a private part: a service among others, a diagnosis, a line of the text,
such as one that prescribes a private drug. When medrec 0.9.9 or later has marked
those, an answer that names no person leaves them out, lists and finds the item
by what is left, and says what it left out, never how much: `not_shown`
("services and diagnoses not shown"), or a text's `(lines not shown)` and its
`hint`. `medrec_document` gives all of the text with
`person`, whose document it is. With no current `private.json` for that person
it gives all of it without `person` too, and its `hint` says so. What an item
cost stays.
This is discretion, not access control: anyone the connector lets in can ask
about one person.

All of that is the private rules, and they hold for everyone the household has
not said otherwise of. From medrec 0.9.21 the household says, per person, who
sees everything (`medrec people sees`) and which Google accounts sign in as
them; medrec's views carry it (`views.json` `viewers`). An account that signs
in as a person who sees everything gets every answer as one about its person
gives it: every private item with its area, nothing left out of a claim, an
event or a paper's text, every person's members, links and places in an event,
and no `private-per-person`. Every other account gets the rules above: one of
a person who keeps them, and one no person has. The connector has no
setting of its own for it (docs/views.md, "Who sees everything").

What a chart holds about somebody else (a screening a parent answers of
themselves in their child's chart, a result its source says is of another, or,
from medrec 0.9.10, a panel or report that lists none but those) is in no
answer, and no panel's `members` names it. A list of that person's results, tests, timeline or documents says
how many. Current views from before medrec 0.9.9 list it whatever the size of
the person's files, and nothing counts it.

A condition with a diagnosis code carries `plain_name` beside the source's
own words when medrec 0.9.4 or later has the code's published name
(`code-names.json`). Nothing is found, sorted or paged by it, and the source's
words are always shown too. An answer about the whole household gives none to a
private item, even one it names. Names that are missing or older than the
records are left out, with no warning.

A claim, document, bill or event that prints a provider, and any record asked
for in detail that does, carries `provider_labels` when medrec 0.9.7 or later
knows who that is (`providers.json`): a name, practice, role and phone, how
sure it is (`household`, `sure` or `likely`) and why, and where the phone is
from. They stand beside the source's own words. Nothing is found, sorted or
paged by one, and `medrec_search` and `medrec_summary` have none. An answer
about the whole household, and a document's text asked for without `person`,
give none to a private item, even one they name, and no reason that names one.
Labels that are missing or
older than the records are left out, with no warning. An item's labels that do
not fit a page beside it are left out with a `provider-labels-left-out`
warning, and those of a person whose file one answer has no room to read with a
`provider-labels-not-read` warning.

A condition, allergy or medicine carries `standing`, what all of its sources
make of it today, and `says`, each source's word with the day it was read, when
medrec 0.9.9 or later has prepared them (`standing.json`). They replace `status`
on it, and the `(status)` in a summary line's `detail`. `active` lists what
any source says is current, one line for each condition or allergy, then
medicines on hold and those whose end date has passed, and a person's summary
has those two as sections of their own, `medications_on_hold` and
`medications_ended_by_date`. Where sources differ, the line says so and gives
each word; none wins. A `no-problem-list` warning names the sources that send
only diagnoses from visits. Without a current `standing.json` (views from an
earlier medrec or from `npm run views`, or a person read from their files) they
are listed by each record's own `status`, which they keep, and nothing is said
of sources that differ.

A medicine's items carry what its fills work out to, `fields.derived`
(`runs_out`, `next_refill`, `gaps`, `paid_by_year`), and in a detailed answer
`fields.fills` and `fields.changes`, when medrec 0.9.18 or later has prepared
them (`medicines.json`). An answer about the whole household works them out
without private fills and lists none of them. medrec works these out; no
pharmacy says them, and the server's instructions ask the assistant to say so
and never call a refill due or overdue.

`kind: "wearables"` gives one person's watch or band data that medrec 0.9.23
or later imported from googlehealth: each daily value, reading and session
(sleep, exercise), with its value and unit. Without `since` or `until` it
covers the 31 days ending on the newest day with data, and its `window` warning
gives both days. No other answer has wearable data: not search, results,
tests, the timeline, events, the summary or the history. It is never part of
an answer about the household, and none of it is private. medrec writes it to
`wearables.json`; without that file, a small enough person's files are read.

`kind: "changes"` lists each data update medrec 0.9.19 or later kept: what an
import, a reindex, a mark or an edit added, changed and removed, and what that
moved (a bill settled, a medicine no longer current, a result flagged). An
answer about one person has each update whole; one about the whole household
has only its counts and lines without what is private, leaves out an update of
nothing else, and says only "Private items show only in their person's own
answers.", the same whether or not anything is private: never how many updates
held something back. A person's summary has a
`changes` line when there were updates in the last 30 days. Without a current
history (views from an earlier medrec or from `npm run views`), kind `changes`
says medrec has not prepared it, and the summary has no such line.

What is entered in error by every source that has it is in no list, event, bill
or total, and an `entered-in-error` warning says how many. A paper or an event
of it opens by its id, and says so. A record or paper that only some of its
sources say it of says `sources differ` and each word, from medrec's views.
Current views from before medrec 0.9.9 list what is entered in error, and
nothing counts it. Everyone else's is
told from their files, or from what medrec's or this version's views name.

A panel or a report names the results its source says it lists (`members`, in
its `fields`), when medrec 0.9.10 or later has read them. A panel with no value
of its own is a heading: its `detail` is `panel`, and it is in no latest results
and no `tests`. A value has the comparator its source gives (`<5`), from an index
medrec 0.9.10 wrote. Views an earlier medrec wrote from such an index can leave
it out of what they hold as text (the summary's latest results, the timeline's
details and a lab search's snippets), while the lists of results and tests have
it, until medrec 0.9.10 or later, or `npm run views`, writes them again.

A claim line that names a vaccine is listed among the person's immunizations,
and in their summary, as `from a claim` (its `detail`), from medrec 0.9.11. It
keeps the claim's id, so what is private of the claim is private of it. It is
listed once for each vaccine and day that no immunization of the person's
already has (one entered in error or not given does not count), it is no record
of its own, and it sets no status. A medicine's `standing` says `(from a claim)`
after the day of a fill that only a pharmacy claim tells of. medrec also names a
vaccine by a line's CPT code, with CDC's tables on the machine that writes the
views. Read from the files, or from views that `npm run views` wrote, only a
line's own CVX code names one. medrec's views leave out the vaccine of a claim
line that an answer about the whole household does not show, and name a line
with no text of its own by what the claim shows there. So from them, an answer
that names the person lacks that vaccine and that name, which `medrec mcp` gives
(medrec's data contract, "Records").

A document's `labeled` lines (from medrec 0.9.12, in place of `amount_due` and
`due_date`) say what its text says on the lines that label it: a bill's amount
due and due date (from medrec 0.9.13 an invoice's only amount may be its amount
due with no label, and the line says it is inferred), each follow-up with the day it tells and how, and each drug
with its directions, its codes and the id of the person's medicine of an equal
RxNorm code or NDC. There are at most 20, then a line that says how many more
the text has. They come from the paper's `fields`, which medrec 0.9.12 reads as
it files a paper, and `medrec reindex` reads for one filed before. An answer
about the whole household leaves out a field on a line `private.json` holds
back, and a medicine's id where it holds the medicine back. medrec's views
leave out a field private by what it says, so from them an answer that names
the person lacks it, which `medrec mcp` gives (medrec's data contract, "Fields
of a paper"). A drug is listed under its paper alone, never as a medicine.

`kind: "schedule"` (medrec 0.9.12) lists a person's vaccine schedule: one item
per vaccine group, its doses and the person's doses on file, then the doses on
file in no group. It takes `person`, and not `active`, `since` or `until`. It
says nothing of what is due. medrec makes it from CDC's CDSi tables on the
machine that writes the views (`medrec tables fetch cdsi`), and this connector
reads that alone (`schedule.json`). Without one, the answer has no item and a
`no-schedule` warning. From views of medrec 0.9.12 or later it is medrec's:
`medrec tables fetch cdsi` keeps CDC's tables. From the files, from views
`npm run views` wrote, or from an earlier medrec's, it says a schedule needs
medrec 0.9.12 or later on the household's computer as well. A person with no birth
date has no schedule (`no-birth-date`), and their doses on file are listed alone.
medrec makes `schedule.json` without what `private.json` holds back, so from
it an answer lacks a private dose, the vaccine of a claim line held back and
that line's name, and can fold more doses under "Before these records begin".
`medrec mcp` gives them, and marks the private ones (medrec's data contract,
"Schedule").

Not affiliated with Anthropic, Google, OpenAI or Cloudflare.

## How it keeps the records private

- **Read-only.** The Worker asks Google for `drive.file` (or, if you choose,
  `drive.readonly`), and its code has no path that writes.
- **Nothing stored.** Each call looks up the records folder's files with the
  caller's own Google token and reads what it needs. Parsed files are kept only in the
  isolate's memory, and only while their version in Drive is unchanged. Nothing
  goes to KV, D1, R2 or the cache API, and request logs are off
  (`observability` in `wrangler.jsonc`).
- **Only your accounts.** Signing in goes through Google, and only the
  accounts in `ALLOWED_ACCOUNTS` are admitted. The list is checked again on
  every call and every token refresh, so removing an account ends its
  connections.
- **Only your assistants.** Authorization codes go only to the callbacks of
  the assistants you turn on (`ASSISTANTS`). The consent page names where
  access goes, and asks you to continue only if you started connecting
  yourself.
- **Tokens encrypted.** Google's refresh token lives in the connection's grant,
  which [workers-oauth-provider](https://github.com/cloudflare/workers-oauth-provider)
  encrypts in KV with a key only that connection's tokens unlock.
- **An audit with no contents.** Each call records the time, the Google
  account, the connection, the assistant and the tool name in D1. It never
  records arguments or results.
- **Errors without contents.** Tool errors carry no record text, and none of
  Drive's own messages.
- **Public pages hold nothing of yours.** With no sign-in, `/` says what this
  is, `GET /terms` gives LOINC's notice, and `GET /version` gives the
  connector's version and the medrec contract it follows:
  `{"version": "0.1.0", "medrec_contract": "0.12.0"}`. None says anything of
  the folder, the accounts or the records.

What it cannot protect against: anyone who controls your Cloudflare account,
your Google account, or your assistant account. Your assistant's provider
sees what the tools return, as with any connector.

## Costs

Nothing. It runs on Cloudflare's **Workers Free** plan, which gives a request
10 ms of CPU and 50 subrequests, and allows 100,000 requests a day. A
request over a Free plan limit fails; nothing is ever charged.

A call fits because it reads **views** in the records folder: the same
records cut into small files, each in the order a tool lists them
([docs/views.md](docs/views.md)). A call reads only the few kilobytes its
answer needs, instead of parsing each person's megabytes of `index.json` and
`text.json`.

- **medrec 0.8.0 and later** write the views in the same pass as the records.
- **An earlier medrec** writes none. `npm run views -- <folder>` writes them
  into the folder on disk (for example through Google Drive for desktop), and
  has to run again after each refresh. Once medrec writes views there, the
  script leaves them alone unless given `--force`.
- **A person with 300,000 bytes or less** of those files is answered from
  their files, views or not, unless the views need a later medrec contract
  than this connector's ([Updating](#updating)): then no one is. Anyone
  larger needs current views. Without them, the tool says why it cannot
  answer (below), never answering from records that have since changed.

| Call, over a synthetic folder of six people with views, 6.0 MB of index and 6.5 MB of text, one record in 20 private, one claim or paper in 20 with a private part, every claim with a provider label (255 KB of them) | CPU, cold, least | CPU, cold, median | Requests to Google |
|---|---:|---:|---:|
| `tools/list` (sign-in check and MCP framing) | 0.2 ms | 0.4 ms | 0 |
| `medrec_summary` of one person | 2.5 ms | 3.2 ms | 14 |
| `medrec_search`, one word | 3.5 ms | 4.8 ms | 44 |
| `medrec_search`, one word, 100 hits | 5.1 ms | 8.5 ms | 44 |
| `medrec_search`, three words | 3.5 ms | 5.3 ms | 46 |
| `medrec_search` for one letter, 200 hits (the most a call returns) | 3.9 ms | 6.0 ms | 25 |
| `medrec_search` for "labs" (every lab record, by kind) | 3.6 ms | 5.8 ms | 46 |
| `medrec_records` results, 200 | 3.3 ms | 4.2 ms | 17 |
| `medrec_records` tests, everyone | 4.3 ms | 5.3 ms | 28 |
| `medrec_records` timeline of one person | 1.9 ms | 2.4 ms | 9 |
| `medrec_records` timeline, everyone, 200 | 3.6 ms | 4.1 ms | 23 |
| `medrec_records` claims, everyone, 200, with labels | 5.4 ms | 6.5 ms | 25 |
| `medrec_records` bills, everyone | 3.5 ms | 4.3 ms | 24 |
| `medrec_records` conditions, everyone, 200, with plain names | 3.5 ms | 4.1 ms | 22 |
| `medrec_records` conditions of one person, with plain names | 2.0 ms | 2.3 ms | 9 |
| `medrec_records` active medications, everyone, with each source's word | 3.7 ms | 4.3 ms | 21 |
| `medrec_records` events, everyone | 4.7 ms | 6.0 ms | 19 |
| `medrec_records` events of one person, detailed, 200 | 3.0 ms | 4.3 ms | 8 |
| `medrec_records` events with a name, everyone, 200 | 4.6 ms | 5.9 ms | 21 |
| `medrec_records` one event by `id` | 3.5 ms | 4.1 ms | 17 |
| `medrec_document`, a page | 3.2 ms | 3.8 ms | 10 |
| for scale: `JSON.parse` of 0.96 MB | 2.8 ms | 3.1 ms | — |

Measured with `npm run bench:cpu -- bench/views.cpu.ts` (2026-11-25, Apple
silicon, six runs of 15 calls each: the least of all, and the median of the
runs' medians). The Worker answered in Node, through its own OAuth check, MCP
framing, Drive client and views, with Node's own `fetch` work counted. Google
was a local fake on another thread, whose work is not counted. A cold call is
the first on a fresh isolate, which downloads and parses every file it needs.
The machine was busy (load 4 to 5): the scale row takes about 2.2 ms on a quiet
one, and the medians spread with the load. Cloudflare's dashboard shows the
deployed Worker's own CPU times.

At the limits:

- **More than 48 requests to Google.** The tool answers that the question
  needs more of the records than one request may read, and asks for one
  person, fewer dates or fewer words. `kind: "changes"` reads one file per month
  of each person's history, and only the months `since` and `until` touch;
  when those are more than the request may read, it asks for one person, or
  for `since` and `until` over fewer months.
- **Views older than the records.** For a person with 300,000 bytes or less,
  the connector reads their files whole. For anyone larger, the tool says
  that person's records changed after medrec last prepared them, and that
  medrec's next pass will. A question about another person by name still
  answers, and so does `medrec_document`. A search or list across everyone
  answers without that person, and its `warnings` (code
  `person-unavailable`) say whose records are missing and why. When no one
  can be read, it gives the error instead.
- **The people list meanwhile.** `medrec_summary` lists everyone. A large
  person whose views are stale appears with the counts and dates of their
  last prepared views, so one pending refresh does not fail every summary.
- **Views still arriving.** Drive may hold some of a new pass's views before
  the rest. A call that would read one of them says the records are being
  prepared and to ask again in a minute. It never mixes two passes.
- **Views from a newer medrec.** Views that need a later medrec contract
  than this connector's (`reader`) are not read at all, and neither are the
  files beside them: every call says the connector needs updating. A layout
  this connector does not know, in views it may read, reads like no views,
  and a large person's calls say the connector needs updating
  ([Updating](#updating)).
- **Views from an earlier layout.** A folder prepared by this connector's
  `npm run views` before this version, its first `medrec-views/v1` included,
  is not read at all: every call asks for one more run of it. medrec 0.8.0's
  next pass, or `npm run views`, writes the current layout.
- **Events.** Only medrec groups records into events, so `kind: "events"`
  reads the `events.json` medrec 0.9.0 and later write, for every person,
  small ones too. `npm run views` does not write it. A person whose events
  are missing, or older than their records, their `overrides.json` or a
  linked newborn's or guardian's records, is left out of a question about
  everyone with a warning, and a question about them says why.
- **Private items not known.** Only medrec marks private items, in the
  `private.json` medrec 0.9.5 and later write in full. A person whose
  `private.json` is missing, older than their records, `overrides.json`,
  `marks.json`, `provider-state.json` (medrec 0.9.7) or a linked person's
  records, in a layout this connector does not read, or from medrec 0.9.4 or
  earlier (which says nothing about studies, or of documents a private record
  links), has all their records, documents, events and studies held back from
  answers about everyone. Their notes stay, and a document asked for by its id is
  given whole, private lines included.
  A `private-not-prepared` warning names them and says why. An answer about
  that person includes everything, with the same warning, marked only as far
  as a `private.json` from medrec 0.9.1 to 0.9.4 says. A person
  whose `marks.json` or `provider-state.json` medrec could not read is held
  back the same way, with medrec's `private-marks-unreadable` or
  `private-labels-unreadable` warning. Once a computer with medrec 0.9.7 has
  written a `provider-state.json`, every computer that writes the folder needs
  0.9.7 or later: an earlier one's views are made without it. The
  `private-not-prepared` warning then asks for a pass by 0.9.7 or later, which
  ends it. Each person with any private
  item costs one more request to Google, and so does each other person whose
  document or event the events on a detailed page about one person name, or
  whose stay an event found has its place from. When
  that request fails, or that person's private items are not known, the page
  leaves out theirs with one of those warnings. An answer that names no person
  costs one more for each person with a private part among what a search finds,
  or with two claims of one day that it shows by one name; when that fails, the
  person is left out with a `person-unavailable` warning. A series of tests is private when
  any of its results is (medrec 0.9.3): finding a person's private results
  among their series costs one more request, and one per shard that holds
  two results of one date and name. When one of them cannot be found there,
  that person's tests are left out of an answer about everyone with a
  `person-unavailable` warning, and an answer about them says to ask again.
  A private heading, which is in no series, is not looked for: `private.json`
  from medrec 0.9.10 says which ones are.
- **Which source a record came from.** A CLI, an organization and a FHIR base
  do not name one. Views from medrec 0.9.6 and later label each record with
  the name of its source, or with the CLI when none is known. In earlier
  views, a list of records or tests names a source only where the person's
  own with those three all have one name. The timeline, the summary and events
  keep the name their writer gave, which can be another source's.
- **Plain names.** Each person with a coded condition on the page costs one
  more request to Google, and one for a summary with any. When that request
  fails, or would pass the limit, the answer comes without the names.
- **Provider labels.** Each person with a printed provider on the page (a
  claim, document, bill or event, and any record with
  `response_format: "detailed"`) costs one more request to Google, and so does
  a document's text. When that request fails or would pass the limit, the
  answer comes without their labels. An answer reads at most 256,000 bytes of
  `providers.json`, people in the household's order. Someone whose file has no
  room left comes without theirs, and a list says so; a question about that
  person alone reads up to 256,000 bytes of theirs.
- **Payments.** `bills.json` (medrec 0.9.1 and later) says which bills the
  household has paid and what is left. A settled bill is never past due, and
  the summary leaves it out. A person without a current `bills.json` has
  their bills listed as their statements asked, with a `bills-not-prepared`
  warning on `kind: "bills"`, and in the summary as medrec 0.9.0 showed
  them. From medrec 0.9.13 a bill whose payment equals the share of another
  visit's claim says so in its `detail`, naming that visit's event, paid or
  not (from 0.9.14: "what was paid equals the share of another visit's claim
  (<event>), so it may not be for this one"). An answer about the whole household that holds that event back says
  so without naming it, where `medrec mcp` names it.
- **A source's bills.** From medrec 0.9.15 a billing site that gives its bills
  as FHIR gives each as a `bill` record and each payment as a `payment`
  record. `kind: "bills"` lists such a bill by its record id, as kind
  `bill`, from its `bills.json` row: its `detail` is `bill` and then
  `, cancelled`, `, paid` or `, <left> <currency> left`, and `fields.papers`
  has the ids of the statements that name it. Such a statement is no bill of
  its own. The summary lists a source's bill by what it says is still owed,
  with the id of its first statement, else its record's. The timeline shows a
  bill as `owes 30.00 USD` and a payment as `paid 20.00 USD`, with
  `cancelled: ` before a cancelled one. Without a current `bills.json` (with the
  `bills-not-prepared` warning), `kind: "bills"` lists a source's bills by
  their records, as owing what each says. When the person is read from views
  (medrec's or `npm run views`'), whose records name no statements, they come
  with no `fields.papers` and those statements are listed as papers too.
- **Card charges.** From medrec 0.9.20 the household can keep card charges
  read from Huishouden Spending as evidence of what was paid at a visit
  (`medrec bills cards --write`). `kind: "bills"` lists each, with `doc_type`
  `payment` and its `c_` id, as kind `payment` titled `Card charge <amount>
  <currency>`, the shop as `source`, and in `detail` what it paid: `card
  charge, paid a visit (<event>)`, `paid one claim of a visit`, `payment
  pending at a visit`, `also fits another person's visits, so it pays none`,
  `fits more than one visit or claim, so it pays none`, `the same as the
  source's payment` or `paid no visit`. It never gives the card's digits. A
  charge is private with any visit of its shop in its window, and with the
  source's payment it is the same as. An answer about the whole household
  leaves out a private charge, and one near no visit or fitting another
  person's visits too, even one its `name` names, since every charge has the
  same title. It names a visit only where it would show it.
- **Payment plans.** From medrec 0.12.0 the household can record what they
  agreed with a biller (`medrec bills plan --write`). The bill's `detail` in
  `kind: "bills"` then says what is paid, left, next and missed, as of the day
  of the answer: `on a payment plan: 2 of 12 paid, 750.00 USD left, next 75.00
  on 2027-02-20`. A day medrec worked out is `about` that day, and one past
  with nothing seen is `no payment seen yet for`, never missed. Another bill
  the plan pays says the same: the two are one balance. A bill on a plan with
  no payment missed is not past due and not in the summary's `bills`. The
  summary lists each plan not paid in full in a section of its own,
  `payment_plans`. A card charge that paid one says `paid a bill's payment
  plan (<bill>)`, or `payment pending on` it, and names the bill only where the
  answer would show it. No answer gives the card's digits. Without a current
  `bills.json` no answer has a plan, and the `bills-not-prepared` warning says
  so.
- **Inferred amounts.** From medrec 0.9.13 an invoice no label gives an amount
  due for may take its only amount as one (`amount_due_from`). The connector
  says it is inferred, "the invoice's only amount", in the document's
  amount-due line, a bill's `detail` and the summary's bill line.
- **Over 10 ms of CPU.** Cloudflare ends the request, and the assistant
  reports a failed call. Asking again usually succeeds, as warm calls parse
  nothing.

## Set it up

You need: a Cloudflare account, a GitHub account, the Google Cloud project
your medrec signs in with, and Node 22.18 or newer.

### 1. Cloudflare

1. Create a Cloudflare account for the connector, on the Free plan. A
   separate one keeps its usage apart from anything else you run.
2. Open **Workers & Pages** once, so the account gets its `workers.dev`
   subdomain. Note the account id in the right-hand column.
3. Create an account API token: **Manage Account > Account API Tokens >
   Create Token**, with **Workers Scripts: Edit**, **Workers KV Storage:
   Edit** and **D1: Edit**, for this account only. The first deploy creates
   the connector's KV namespace and D1 database itself. Note the expiry date
   you give it (see [Renewing the deploy token](#renewing-the-deploy-token)).

### 2. GitHub

1. Fork this repository, or copy it into one of your own. The public
   repository holds no household's data, and yours never needs to.
2. **Settings > Environments > New environment**, named `production`. Under
   **Deployment branches and tags**, choose **Selected branches** and add
   `main`.
3. In that environment, add two **environment secrets**:
   `CLOUDFLARE_API_TOKEN` (the token from step 1.3) and
   `CLOUDFLARE_ACCOUNT_ID`. Paste the token straight from Cloudflare's page.
   Nothing else goes into GitHub.

Each push to `main` then runs the checks and deploys
(`.github/workflows/ci.yml`). A pull request runs the checks only, and never
sees the environment's secrets. Every action is pinned by commit, and the
workflow's token can only read. The first deploy prints the Worker's address,
`https://records-connector.<subdomain>.workers.dev`.

To deploy from your computer instead, fill in `connector.local.json` (below)
and run `npm ci && npm run deploy`. Wrangler signs you in on first use.

### 3. Google

The connector's own sign-in is a **Web client in the same Cloud project as
medrec's**. Under `drive.file`, the clients of one project share access to
the files any of them made. So the connector can read the records folder
medrec made, and nothing else in the account
([pk-cli-drive's test](https://github.com/piekstra/cli-common/blob/main/crates/pk-cli-drive/docs/google-drive.md#scope-drivefile-or-full-drive)).

That access belongs to the Google account medrec signs in with, which owns
the folder. So an assistant is connected by signing in with **that**
account. Another account on `allowed_accounts` can sign in, but cannot open
the folder.

1. In the Cloud console, **Google Auth Platform > Clients > Create client**,
   type **Web application**.
2. Under **Authorized redirect URIs**, add
   `https://records-connector.<subdomain>.workers.dev/google/callback`.
3. Create it, and click **Download JSON** without copying anything from the
   dialog. The file holds the client secret.
4. Under **Data Access**, the project needs `openid`, `.../auth/userinfo.email`
   and `.../auth/drive.file` (or `drive.readonly`, if your records folder was
   not made by medrec's client).

### 4. Settings

```sh
cp connector.example.json connector.local.json   # git ignores it; fill it in
npm ci
npm run setup -- ~/Downloads/client_secret_….json
rm ~/Downloads/client_secret_….json
```

`npm run setup` sends everything to the Worker in one
`wrangler secret bulk` over stdin. No value is printed or passed as an
argument. It sets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`ALLOWED_ACCOUNTS`, `FOLDER_ID` (once `folder_id` is filled in), and
optionally `TIME_ZONE` (for "past due"), `ASSISTANTS` and `DRIVE_SCOPE`. Deploys never change them. After editing
`connector.local.json`, run `npm run setup -- --settings-only`.

`FOLDER_ID` is the records folder's Drive id: the part after `/folders/` in
its link, in the folder holding `household.json`. Without it, assistants can
connect, and each tool call says it is not set.
Add it later with `npm run setup -- --settings-only`.

The scripts run wrangler on the account `account_id` names, and no other.
To keep this account's wrangler sign-in apart from one you use elsewhere,
set `wrangler_config` to a directory of its own (for example
`~/.config/records-connector/wrangler`). Wrangler then keeps the sign-in
there, and `npx wrangler login` with `XDG_CONFIG_HOME` set to it signs in.

### 5. Connect an assistant

The connector's address is `https://records-connector.<subdomain>.workers.dev/mcp`.

- **Claude** (web, desktop, phone): **Settings > Connectors > Add custom
  connector**, paste the address, then **Connect**. Sign in with the Google
  account that owns the records folder (step 3). A connector added on the
  web also appears in the phone and desktop apps.
- **Claude Code**: `claude mcp add --transport http records <address>`.
- **ChatGPT**: add `chatgpt` to `assistants`, run `npm run setup --
  --settings-only`, then add the address as a connector on chatgpt.com.
- **Gemini**: add `gemini` to `assistants` and run setup, then add the
  address at gemini.google.com in a browser. The app then reaches it with
  `@`.
- **Gemini CLI**: add `loopback`, and in `settings.json` under `mcpServers`,
  `"records": { "httpUrl": "<address>" }`.

## Assistants

| Assistant | `ASSISTANTS` entry | Callback | Tested |
|---|---|---|---|
| Claude (web, desktop, phone) | `claude` (default) | `https://claude.ai/api/mcp/auth_callback` | not yet |
| Claude Code, Gemini CLI, other programs on your computer | `loopback` (default) | `http://localhost:<port>/…`, `http://127.0.0.1:<port>/…` | not yet |
| ChatGPT | `chatgpt` | `https://chatgpt.com/connector/oauth/…`, `https://chatgpt.com/connector_platform_oauth_redirect` | not yet |
| Gemini (web; the phone app uses what the web added) | `gemini` | `https://oauth-redirect.googleusercontent.com/r/…` | not yet |
| Perplexity | `perplexity` | `https://www.perplexity.ai/rest/connections/oauth_callback` | not yet |

`EXTRA_REDIRECT_URIS` (comma-separated, matched exactly) allows any other.

## Updating

A fork updates from this repository: on GitHub, **Sync fork** on your
fork's main page, or `git pull` from this repository and push to your
`main`. Each push to `main` deploys. Settings and connections stay as they
are. A release's notes say when it reads a newer medrec's views: update the
connector before medrec is updated. One older than the views reads them as they
were, and can answer less, unless they need a later contract than it follows
(below): then it reads none of them. With views from medrec 0.9.10, a connector before it
says the records of each person with a private heading (a panel with no value of
its own) are being prepared when asked for their tests, and leaves that person
out of tests of everyone. A folder
prepared by `npm run views` needs one more run after an update that changes
what the script writes: the release's notes say so.

Views from medrec 0.9.11 and later name the oldest medrec contract a reader
must follow (`reader` in `views.json`; without it, the medrec that wrote them).
This version follows 0.12.0's. Of views that name a later one, or a value it
cannot read, it reads nothing: every tool says the connector needs updating,
and none falls back to the folder's own files. Views that `npm run views` wrote
before 0.9.11's contract name none, and every tool asks for one more run of it.
`GET /version` gives the contract a deployment follows (`medrec_contract`), so
a script can check it before a newer medrec writes the views. medrec 0.12.0's
views name 0.12.0: a connector of an earlier contract would call a bill on a
payment plan unpaid or past due, so it reads none of them and asks to be
updated. medrec 0.10.0 to
0.11.1 changed nothing in the views or the records a reader reads, and their
views name 0.9.23, as 0.9.23's do. medrec 0.9.23's
views name 0.9.23: a connector of an earlier contract that read a person's own
files would show their wearable records as plain records everywhere, so it
reads none of them and asks to be updated. medrec 0.9.21's
views name 0.9.21: a connector of an earlier contract would not know who sees
everything (`viewers`) and would give every account the private rules, so it
reads none of them and asks to be updated. medrec 0.9.20's
views name 0.9.20: a connector of an earlier contract would show card charges
to the whole household with no visit's privacy reaching them, so it reads none
of them and asks to be updated. medrec 0.9.19's
views name 0.9.19: a connector of an earlier contract would not leave the
private ids out of a history of data updates, so it reads none of them and asks
to be updated. medrec 0.9.18's
views name 0.9.18: a connector of an earlier contract would not leave a
medicine's private fills out of `medicines.json`, so it reads none of them and
asks to be updated. Views from `npm run views` name 0.9.15, as it writes no `medicines.json` and no
history, so a connector of 0.9.15's to 0.9.18's contract still reads them. medrec 0.9.16's
and 0.9.17's views name 0.9.15, as neither adds anything a reader must not ignore. medrec 0.9.15's
views name 0.9.15: a connector of an earlier contract would not find a
source's bills, which `bills.json` keys by record id, so it reads none of them
and asks to be updated. medrec 0.9.14's
views name 0.9.14: a connector of an earlier contract would name a member it
leaves out of an event in the others' `same_visit` and in a `place`
difference, and would list a portal's messages without their rules, so it
reads none of them and asks to be updated. medrec 0.9.13's views name 0.9.13: a connector of an earlier contract would show an inferred
amount due as one the paper labels, and a bill paid another visit's share as
its own visit's, so it reads none of them and asks to be updated. Update the
connector before the household's medrec. medrec 0.9.12's views name 0.9.11, so
a connector of 0.9.11's contract reads them: it gives a bill's `amount_due` and
`due_date` and no other `labeled` line, and has no `kind: "schedule"`. A
connector from before 0.9.11's contract reads 0.9.11's
views, and shows a vaccine that only a claim tells of as a record of it, and a
claim's fill as the pharmacy's: update the connector first.

## Renewing the deploy token

An account API token can carry an expiry. Once it passes, the deploy job
fails at `wrangler deploy` with an authentication error. The Worker keeps
serving, and nothing changes until the next deploy. To renew it, create a
token as in step 1.3, then replace `CLOUDFLARE_API_TOKEN` in the
`production` environment, pasting it straight from Cloudflare's page. Delete
the old token in Cloudflare.

## Revoking, and seeing who used it

```sh
npm run grants                    # every connection: account, assistant, when, id
npm run grants -- revoke <id>     # end one connection
npm run grants -- revoke --all    # end them all
npm run audit                     # who called what, the last 7 days
npm run audit -- --since 2026-11-01 --limit 500
```

These run wrangler against the account in `connector.local.json`. Ending a
connection deletes its grant and tokens from KV, along with the Google
refresh token inside. A connection also ends on its own after 60 days unused.

The connector never revokes anything at Google: every client of the Cloud
project shares one grant, so a revoke would also sign you out of medrec and
the web app. To cut off the connector's own client entirely, delete it in the
Cloud console.

## Development

```sh
npm ci
npm test            # parity with medrec, the Worker end to end, the pieces
npm run verify      # what CI runs: types, tests, pinned copies, no personal data, bundle
npm run golden      # re-record medrec's answers (needs a debug medrec first on PATH: cargo build in medrec-cli, then PATH=<medrec-cli>/target/debug:$PATH)
npm run bench:cpu   # CPU per call in Node: bench/views.cpu.ts (views), parts.cpu.ts (files read whole), request.cpu.ts
npm run bench       # CPU per call in workerd under wrangler dev (its local KV and D1 add CPU)
npm run views -- <folder>   # write the reference views into a records folder on disk; --force replaces medrec's
npm run dev         # the Worker on 127.0.0.1:8787
```

The views a tool reads are in `src/views` (the reference writer, and the
store that reads them); docs/views.md is their layout, for medrec's writer.
The goldens run twice, over the files and over the views. The calls of the
folders in `scripts/own-folder.mjs`, about what medrec's views alone hold, run
over medrec's own views of them, and not over their files.

Every record in the tests is invented. `test/fixtures/records` is the web
app's demo folder; `scripts/synth.mjs` grows it to a large family's size.
Google is `test/fake-google.ts`. The Drive client is a pinned copy of
[own-your-health/app](https://github.com/own-your-health/app)'s
(`src/records/app/PIN.json`, checked by `scripts/check-copies.mjs`).

## License

Copyright (C) 2026 Own Your Health contributors. Licensed under the GNU Affero General Public License, version 3 only (AGPL-3.0-only); see LICENSE.

### LOINC

This material contains content from LOINC (http://loinc.org). LOINC is copyright © Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under the license at http://loinc.org/license. LOINC® is a registered United States trademark of Regenstrief Institute, Inc.

The connector gives the same notice at `/terms`, which its home page and its
consent page link to. Each LOINC code in its own code and tests has its LOINC
long common name beside it, from the National Library of Medicine's Clinical
Table Search Service (read 2026-11-29). Codes inside the sample records'
laboratory results and observations are used as LOINC's license allows
without the notice. The sample records' documents are labelled by three more
codes: 11369-6, "History of Immunization note"; 11502-2, "Laboratory report";
and 34133-9, "Summary of Episode Note" (also the code of a sample visit
summary's XML).
