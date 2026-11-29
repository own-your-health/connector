# Payments

A source's own bills and payments, for medrec 0.9.15's `bill` and `payment` records, their place in events from 0.9.17, a source's bills in `kind: "bills"`, `bills.json` and `summary.json`, and the timeline's bills and payments (medrec-cli docs/data-contract.md, "Bills and payments from a source" and "Bills"), of the household in `test/fixtures/words`. Every value is invented.

- `streams/north.ndjson`: medrec's own `tests/fixtures/stream/synthetic.ndjson` with `tests/fixtures/stream/payments.ndjson` added before its end, as medrec's `testdata::stream_with_payments` adds it, given as the household's source `north` (Example Health). It has a visit and its claim, a bill for that visit's day with a statement that names it, a payment of that bill, and a payment that names the visit.
- `streams/east.ndjson`: the household's source `east` (Sample Clinic East). It gives three bills, one cancelled, one still owed and one balanced, and a payment for the year that names no visit or bill.
- `index.json` and `text.json`: what medrec 0.9.17's `medrec import --from fakeprov` filed from them, north first, through a provider CLI that prints each stream.
- `marks.json`: medrec 0.9.17's `medrec private mark` of the east bill that is still owed, then of the north payment that names the visit. So an answer about the whole household leaves out that bill, and that payment from the visit's event, whose members (from medrec 0.9.17) include the north bill, its statement and both north payments.

`views/` is what `medrec views write` wrote for it; `node scripts/derived.mjs` rebuilds it.
