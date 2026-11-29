# Invoices

Bills for medrec 0.9.13's `amount_due_from` and `bills.json` `conflict` (medrec-cli docs/data-contract.md, "An invoice's only amount" and "Bills"), of the household in `test/fixtures/words`. Every value is invented.

- `text.json`: four papers' text. Three invoices: one whose only amount is its amount due, one that prints its only amount twice, and one with a payment line, which gives none. Then a statement whose amount due is labelled.
- `index.json`: the four papers as medrec 0.9.13's `medrec reindex` wrote them from that text, with each statement, then two claims of two office visits, one paying 60.00 and one 20.00. The papers were reindexed before the claims were added, since `medrec reindex` reads a claim from its raw file.
- `marks.json`: medrec 0.9.13's `medrec bills paid` of 60.00 on the first invoice. The invoice's visit is the 20.00 one, so `bills.json` gives that bill a `conflict` naming the 60.00 claim.

`views/` is what `medrec views write` wrote for it; `node scripts/derived.mjs` rebuilds it.
