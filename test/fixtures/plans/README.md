# Payment plans

A household with payment plans on their bills, for medrec 0.12.0's `plan` and `plan_on` in `bills.json` (medrec-cli docs/data-contract.md, "Payment plans"). Every value is invented. medrec 0.12.0 made every file but `cards.json` and this one.

- Robin's papers are eight bills and one agreement, PDFs of invented text that `medrec intake` filed. Their other bills are those of `test/fixtures/payments/streams/east.ndjson`, which `medrec import` filed.
- `marks.json` has the plans `medrec bills plan --write` recorded: one of 60 payments with its agreement, and a later statement of the same account that it pays too; one with a payment missed; one paid in full; one that pays a second biller's bill (`--also`), with a pending charge and a payment missed; one with no card, whose later payments are only not seen yet; and one on a source's bill. One bill has no plan.
- `cards.json` is an invented read of Huishouden Spending of ten charges, each of a plan. `medrec bills cards --transactions cards.json --since 2026-05-01 --write` kept them in `marks.json`.
- `medrec private mark` marked the bill whose plan has no card, so an answer about the whole household leaves out that bill and its charge.
- Alex has no bills.

`views/` is what `medrec views write` wrote for it; `node scripts/derived.mjs` rebuilds it.
