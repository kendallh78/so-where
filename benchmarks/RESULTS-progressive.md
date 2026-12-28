# Progressive discovery and concurrent request reuse

## Result

The progressive policy resolves the four reported budget-dependent affordability regressions. Across the existing 127 markets and all 254 adjacent checkpoint comparisons, the larger allowance preserves the exact prior request sequence and every previously verified qualifying offer. The earlier hybrid is frozen in [hybrid-discovery.mjs](hybrid-discovery.mjs), alongside the original and discount-adaptive baselines. The prior [affordability benchmark](RESULTS.md) remains available.

## Implementation

- Fixed 9-, 12- and 16-request checkpoints share the same discovery observations, calendars, attempted routes, seller quotes, and completed history checks. More credits extend the same sequence. A budget between checkpoints limits execution of that same sequence. Additional discovery can refresh the shortlist without deleting previously verified offers.
- Deferred split-ticket historical checks and worthwhile individual-ticket alternatives are revisited when their required calls fit the next checkpoint. A qualifying seller quote remains in the result set and a lower price takes precedence only after it independently qualifies. Results retain distinct verified itinerary and seller-price options.
- Exact concurrent requests share one in-flight promise before reserving a monthly fare-request slot. The key includes all fare parameters, dates, tokens and freshness flags. Different requests, sequential fresh seller checks and failed-request retries retain their existing behavior. A failed provider attempt remains counted in the monthly ledger. Per-search limits conservatively count shared lookups toward each participating search.
- The existing ten-minute live-result cache retains quotes for identical requests. An explicit repeat after expiration checks the previous dated routes with fresh seller and historical evidence within the new search allowance, then continues discovery. Expired prices cannot qualify on the old evidence alone. A rechecked itinerary follows the same baggage, schedule, seller and 35% complete-price discount conditions. No background fare checks were added.

## Reported regressions

| Market | Previous hybrid 9 | Previous hybrid 12 | Previous hybrid 16 | Progressive 9 | Progressive 12 | Progressive 16 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 7001 | $326 | $326 | $330 | $326 | $326 | $324 |
| 7025 | $385 | $385 | No result | $385 | $385 | $335 |
| 7026 | $451 | $451 | No result | $451 | $451 | $392 |
| 7063 | $425 | $864 | $378 | $425 | $425 | $418 |

The progressive minimum for 7063 at 16 requests is $40 higher than the frozen hybrid’s 16-request result. It nevertheless keeps the earlier $425 offer and improves it to $418 within this progressive sequence. The result retention guarantee does not imply that the new sequence always outperforms a different one.

## Evaluation on the existing markets

The same seven targeted controls, 40 development markets and 80 previously held-out markets were replayed. No new synthetic markets were added. The independent exhaustive reference and all validation rules are unchanged. The frozen hybrid reproduced every previous minimum. The 80-market cohort is reused after the budget-regression investigation, so these results are a regression comparison on known evaluation data. There are 66 reference-qualifying markets in that cohort.

| Cap | Policy | Found / 66 | Discovery rate | Mean optimality gap | Exact minima | Qualifying routes | Missed routes | Simulated requests | Routes / 100 requests | Invalid |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 9 | Hybrid | 33/66 | 50.0% | 33.8% | 7 | 33 | 3057 | 629 | 5.25 | 0 |
| 9 | Progressive | 33/66 | 50.0% | 33.8% | 7 | 33 | 3057 | 631 | 5.23 | 0 |
| 12 | Hybrid | 38/66 | 57.6% | 38.1% | 7 | 38 | 3052 | 692 | 5.49 | 0 |
| 12 | Progressive | 38/66 | 57.6% | 33.3% | 7 | 38 | 3052 | 673 | 5.65 | 0 |
| 16 | Hybrid | 45/66 | 68.2% | 15.3% | 20 | 70 | 3020 | 1157 | 6.05 | 0 |
| 16 | Progressive | 51/66 | 77.3% | 23.2% | 17 | 75 | 3015 | 1150 | 6.52 | 0 |

Gaps are conditional on finding a qualifying result. Missed routes count qualifying route orders absent from the results. At 16 requests, progressive discovery finds six more qualifying markets than the frozen hybrid and five additional qualifying route orders, using seven fewer simulated requests. Average gap increases from 15.3% to 23.2%, and exact minima fall from 20 to 17.

### Paired price tradeoffs

| Cap | Both found | Progressive cheaper | Tied | More expensive | Mean change | Worst increase | Lost compared with hybrid | Gained |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 9 | 33 | 0 | 33 | 0 | +0.00 USD | $0 | 0 | 0 |
| 12 | 38 | 1 | 36 | 1 | -11.26 USD | $11 | 0 | 0 |
| 16 | 43 | 1 | 33 | 9 | +21.86 USD | $254 | 2 | 8 |

At 16 requests, the frozen hybrid finds two markets missed by the progressive policy (7045 at $290 and 7066 at $264). Eight other markets are found only by progressive discovery. Neither lost market had a qualifying offer in the progressive policy’s earlier checkpoints. All previously discovered alternatives were retained across progressive budgets.

| Cap | Seed | Frozen hybrid | Progressive | Increase |
| ---: | ---: | ---: | ---: | ---: |
| 12 | 7030 | $346 | $357 | $11 |
| 16 | 7000 | $320 | $327 | $7 |
| 16 | 7020 | $373 | $554 | $181 |
| 16 | 7030 | $346 | $357 | $11 |
| 16 | 7041 | $362 | $573 | $211 |
| 16 | 7043 | $486 | $599 | $113 |
| 16 | 7055 | $373 | $627 | $254 |
| 16 | 7060 | $327 | $419 | $92 |
| 16 | 7063 | $378 | $418 | $40 |
| 16 | 7070 | $260 | $297 | $37 |

See [all paired market results](paired-markets-progressive.csv) for the individual prices, gap, route coverage, request counts, prefix-preservation flags and prior-offer loss counts. The [complete data](results-progressive.json) also includes development and control metrics, quote signatures, request checkpoint summaries, geographic coverage, and the incomplete archived replay.

### Reuse

The existing compatible-cache experiment reproduced 15 requests and two qualifying routes for the first search, then 14 requests, seven reuse hits and three qualifying routes when the calendar window narrowed. Both hybrid and progressive produced a $400 minimum. Concurrent deduplication is verified separately by the test suite, since the simulated market benchmark executes one search at a time.

## Verification and live validation

- All 48 tests passed. Tests cover exact-prefix retention at every integer cap from one to 16 on the four flagged markets, expired-seller repricing, and concurrent request reservation, rejection and retry.
- The static portfolio build completed. The existing UI, required historical discount and seller verification are retained.
- The optional `--worldwide-only` audit mode caps a single explicitly authorized worldwide live search at 16 fare requests, without the five separate continental scans. Live seller availability and booking handoffs have yet to be checked against fresh provider data.
- Zero SerpApi credits were consumed in this work. The local monthly discovery ledger still contains the original 23 reservations.

Reproduce the comparison with `node benchmarks/run-discovery.mjs --progressive --check`. The runner rejects network requests, independently validates every returned simulated itinerary and checks the recorded measurements without reading private archives. See the [README](../README.md#reproduce-the-checks) for report generation.
