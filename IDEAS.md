# Puzzle ideas

Classic SQL and data problems, each with a reason in the warehouse. None of these are built yet.
A week could be Monday for basics, three problems drawn from this list, then a Friday that combines them.

| Problem | In the warehouse | Fix |
|---|---|---|
| Duplicate keys | The scanner beeped twice, so one box is in the table twice with different scan times | `row_number()` per box, keep the latest. `distinct` isn't enough |
| Cartesian join | No join condition, so every box gets a ticket for every order | Join on the right columns |
| Useful cross join | Every lane needs a slot for every hour | `cross join` to build the schedule |
| Missing days | The scanner was offline, so some days have no rows at all | List all days, left join, find the gaps |
| History | Prices changed. What did this cost on the day it was ordered? | Join on item and date range, or `asof join` |
| Numbers stored as text | '9' sorts above '10', so the wrong box goes in first | `cast` |
| Nulls | Some boxes have no label, so `color <> 'red'` skips them and `not in` can return nothing | `is distinct from`, `not exists` |
| Messy keys | 'Lamp', 'lamp ' and 'LAMP' don't match | `lower`, `trim` |
| Orders nobody shipped | Which orders have no box? | `left join ... is null` or `not exists` |
| Left join that turns inner | A condition in `where` drops customers without orders | Move it to `on` |
| Double billing | A join repeats the order total, so the invoice is too high | Aggregate before joining |
| Ties | Two boxes weigh the same | `row_number`, `rank` or `dense_rank` |
| Date edges | `between` misses most of the last day | `>=` start and `<` day after |
| Neighbors | A forklift takes a row of boxes in one trip if they're side by side | Gaps and islands |
| Mixed units | Some weights are in pounds | `case` |
