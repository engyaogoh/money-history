# Money 2020-2026 — spending, correlations and FIRE

Static dashboard built from `Expense history-2020 to 2026.xlsx` (8,836 bank / card / CPF / FSM lines).

- `index.html`, `styles.css`, `app.js` — the dashboard (no dependencies, hand-rolled SVG charts)
- `data.json` — all aggregates computed in Python (annual, monthly, Group 1→2→3 tree, insights, FIRE inputs)
- `expense_history_standardised.csv` — the row-level standardised ledger (Date · Flow · Group 1 · Group 2 · Group 3 · Amount)

Flow = Income | Expense | Investment | Transfers (transfers and investments excluded from spending).
Group 1 = 15 standard buckets, Group 2 = sub-bucket, Group 3 = merchant.
