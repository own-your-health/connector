# Messages

A portal's messages and one visit from two sources, for medrec 0.9.14's `message` records, kind `messages`, and the `same_visit` and `place` differences of `events.json` (medrec-cli docs/data-contract.md, "Messages" and "Events"), of the household in `test/fixtures/words`. Every value is invented.

- `streams/north.ndjson` and `streams/east.ndjson`: two `records-stream/v1` streams of the household's sources `north` and `east`. North gives two office visits and five messages: one that names the first visit, with blank lines before its first line, which is over 80 characters, and an attachment; one that names no visit; one with no sender and no topic; one that names the second visit and says a medicine of an area; and one with only an untitled attachment. East gives a visit at the first visit's place, worded another way, 40 minutes later.
- `index.json`: what medrec 0.9.14's `medrec import --from fakeprov` filed from them, north first, through a provider CLI that prints each stream.
- `marks.json`: medrec 0.9.14's `medrec private mark` of the first north visit, then `medrec private unmark` of the event it and the east visit are in. The message that names that visit is private by it (`from: record`). So the event is open, and an answer about the whole household leaves out the visit and its message, the visit's id from the east visit's `same_visit`, and the `place` difference.

`views/` is what `medrec views write` wrote for it; `node scripts/derived.mjs` rebuilds it.
