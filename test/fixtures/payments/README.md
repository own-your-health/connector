# Payments

A source's own bills and payments, for medrec 0.9.15's `bill` and `payment` records, their place in events from 0.9.17, a source's bills in `kind: "bills"`, `bills.json` and `summary.json`, and the timeline's bills and payments (medrec-cli docs/data-contract.md, "Bills and payments from a source" and "Bills"), of the household in `test/fixtures/words`. Every value is invented.

- `streams/north.ndjson`: medrec's own `tests/fixtures/stream/synthetic.ndjson` with `tests/fixtures/stream/payments.ndjson` added before its end, as medrec's `testdata::stream_with_payments` adds it, given as the household's source `north` (Example Health). It has a visit and its claim, a bill for that visit's day with a statement that names it, a payment of that bill, and a payment that names the visit.
- `streams/east.ndjson`: the household's source `east` (Sample Clinic East). It gives three bills, one cancelled, one still owed and one balanced, and a payment for the year that names no visit or bill.
- `index.json` and `text.json`: what medrec 0.9.17's `medrec import --from fakeprov` filed from them, north first, through a provider CLI that prints each stream.
- `marks.json`: medrec 0.9.17's `medrec private mark` of the east bill that is still owed, then of the north payment that names the visit. So an answer about the whole household leaves out that bill, and that payment from the visit's event, whose members (from medrec 0.9.17) include the north bill, its statement and both north payments.

- `cards.json`: an invented read of Huishouden Spending (`huishouden.spending_transactions/1`, as medrec-cli's `src/cards.rs` reads it) of six card transactions at Example Health in March 2026: a charge of the visit's share, two the same as the source's payments, an alert, and a charge with its refund. medrec 0.9.20's `medrec bills cards --transactions cards.json --since 2026-03-01 --write` keeps four in `marks.json` `cards`: the share, the two payments (one the same as the private payment, so private too) and the alert, which pays nothing.
- `index.json`, `text.json` and `marks.json` are now what medrec 0.9.20 filed and marked the same way, with those charges.

`views/` is what `medrec views write` wrote for it; `node scripts/derived.mjs` rebuilds it.
