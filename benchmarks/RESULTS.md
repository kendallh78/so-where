# Affordability-first discovery benchmark

## Decision

The hybrid resolves both reported affordability regressions and achieves the strongest held-out discovery and request yield at all three budgets. At 16 requests it finds the exhaustive minimum in 20 held-out markets, compared with 13 for the original and 2 for the discount-adaptive policy. It is still possible for either frozen policy to discover a cheaper route or for the hybrid to miss a qualifying market. The 9- and 12-request paired price results favor the original policy on average. Live validation has not been performed.

## Policy and experiment design

- The original cost-oriented algorithm and the preceding discount-adaptive algorithm are frozen in [baseline-discovery.mjs](baseline-discovery.mjs) and [adaptive-discovery.mjs](adaptive-discovery.mjs). Their earlier [benchmark report](RESULTS-discount-adaptive.md) and [results](results-discount-adaptive.json) are preserved.
- The hybrid ranks estimated complete transportation cost, retains cost-oriented and discount-aware route prefixes, makes the discount bonus bounded, and uses a strong discount lead when affordable candidates provide weak evidence. Before spending the last viable quote budget it checks whether a moderately discounted candidate is available within a limited cost premium. It prioritizes lower estimated total cost after a qualifying incumbent, learns from observed calendar costs, explores other regions when the first region fails to qualify, and rejects routes with unavailable directional fares early.
- The planner selects the lowest calendar-priced feasible schedule it finds for each investigated route. A discount-bearing date can break a price tie. The mandatory 35% historical discount, compatible dates, minimum stay, permitted geography, budget, bag, travel-time and seller requirements are unchanged. A compatible dated gateway observation may seed a restricted calendar if the remaining request budget cannot cover its full calendar. A complete seller quote and adequate historical evidence are still required.
- Seven targeted controls and 120 additional deterministic markets were evaluated independently at caps of 9, 12 and 16 requests per search. Market seeds 1000–1039 (40 markets) were used for development. Seeds 7000–7079 (80 markets) were reserved for evaluation. The final policy was selected using development results before the held-out run. Each split contains all ten market types, including adversarial pricing, missing returns, unavailable dates, constrained baggage and history, required destinations and five-country routes.
- The benchmark prohibits network access and clears the API key from its process. Every policy sees the same finite market and starts with an empty cache for each market/cap, except for the explicitly identified cache experiment. Actual provider-call counts, including unsuccessful simulated lookups, are recorded. There were zero live API requests.

### Independent exhaustive reference

The [reference enumerator](exhaustive-reference.mjs) visits every eligible ordered distinct-country circuit through the finite simulated airport universe, and every feasible departure and stay-date combination for variable-price markets. It uses the market’s explicit directional price, schedule, seller, baggage and historical observations for package and individual tickets. Qualification independently checks the full itinerary cost against the mean of at least seven shared daily historical observations and the typical lower bound. The original constant-price control fixtures need only one feasible schedule per route because their price, history and seller availability are invariant across dates. The reference uses shared airport metadata and request parsing, with its own enumeration, eligibility and discount calculations. It does not invoke the production planner or quoting policy.

The development cohort contained 1,636 geographically eligible route orders and 184,079 feasible schedules, with 1,274 qualifying route orders. The held-out cohort contained 3,994 geographically eligible route orders and 349,137 feasible schedules, with 3,090 qualifying route orders. The same reference is used for each budget. The reference describes the finite simulated market, including routes that the discovery service did not advertise.

## Known affordability regressions

| Scenario | Cap | Exhaustive minimum | Original | Discount-adaptive | Hybrid | Hybrid requests | Gap to minimum |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| missing return calendar | 12 | $325 | $330 | $555 | **$330** | 10 | 1.54% |
| missing return calendar | 16 | $325 | $330 | $370 | **$325** | 16 | 0.00% |
| control — exact five countries | 16 | $700 | $700 | $740 | **$700** | 15 | 0.00% |

In the missing-return control the previous adaptive rank preferred BOS → NAS → MBJ → BOS ($555) on its discount signal. The hybrid first investigates BOS → SXM → AXA → BOS. Its return calendar is unavailable, so the policy checks the reverse circuit and verifies BOS → AXA → SXM → BOS for $330 in ten requests. The exhaustive minimum is $325, a gap of $5 at 12 requests. At 16 requests the hybrid finds a different circuit tied for that minimum.

In the five-country control, the adaptive policy’s stronger implied savings led it to FCO as the first stop and a $740 circuit. Complete-cost ranking restores LIS → BCN → CDG → AMS → DUB and a $700 seller quote. This matches the reference minimum and uses the same 15 requests. The general ranking policy applies to all routes. Regression tests assert the measured prices for all three policies.

## Held-out results

Only markets with a qualifying exhaustive reference contribute to the discovery-rate denominator (66 of 80). Gap statistics include markets where that policy found a result, and consequently can describe different case mixes. Gaps are `(best verified price − exhaustive minimum) / exhaustive minimum`. A missed market has a qualifying reference but no returned deal. The missed-deals metric counts qualifying **route orders** absent from the policy output, deduplicating multiple dates and seller options for the same order. It is a coverage metric, rather than a count of individual dated offers.

| Cap | Policy | Markets found / 66 | Discovery rate | Exact minimum | Mean gap | Median gap | P90 gap | Max gap | Invalid |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 9 | Original | 18/66 | 27.3% | 7 | 22.0% | 12.1% | 80.1% | 132.1% | 0 |
| 9 | Discount-adaptive | 17/66 | 25.8% | 0 | 149.1% | 102.8% | 329.4% | 642.6% | 0 |
| 9 | Hybrid | 33/66 | 50.0% | 7 | 33.8% | 24.0% | 80.5% | 132.1% | 0 |
| 12 | Original | 23/66 | 34.8% | 8 | 21.5% | 14.5% | 50.4% | 132.1% | 0 |
| 12 | Discount-adaptive | 28/66 | 42.4% | 0 | 136.7% | 102.8% | 266.1% | 642.6% | 0 |
| 12 | Hybrid | 38/66 | 57.6% | 7 | 38.1% | 22.8% | 83.0% | 266.1% | 0 |
| 16 | Original | 33/66 | 50.0% | 13 | 18.1% | 5.9% | 50.4% | 132.1% | 0 |
| 16 | Discount-adaptive | 43/66 | 65.2% | 2 | 112.3% | 76.4% | 225.7% | 642.6% | 0 |
| 16 | Hybrid | 45/66 | 68.2% | 20 | 15.3% | 5.7% | 36.6% | 132.1% | 0 |

### Request efficiency and geographic coverage

Gateway coverage counts observed discovery areas. Investigated areas counts distinct gateway areas of routes selected for calendar investigation, and countries counts all destination countries in those routes. All coverage columns are means per market, including markets with no qualifying itinerary. Route-order yield is qualifying route orders per 100 simulated requests.

| Cap | Policy | Missed markets | Qualifying routes | Missed routes | Total requests | Requests / market | Yield / 100 | Gateway areas | Investigated areas | Countries |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 9 | Original | 48 | 18 | 3072 | 478 | 5.97 | 3.77 | 2.56 | 0.86 | 1.73 |
| 9 | Discount-adaptive | 49 | 17 | 3073 | 477 | 5.96 | 3.56 | 2.56 | 0.86 | 1.73 |
| 9 | Hybrid | 33 | 33 | 3057 | 629 | 7.86 | 5.25 | 2.56 | 0.86 | 1.76 |
| 12 | Original | 43 | 23 | 3067 | 696 | 8.70 | 3.30 | 2.66 | 0.90 | 1.94 |
| 12 | Discount-adaptive | 38 | 28 | 3062 | 694 | 8.68 | 4.03 | 2.61 | 1.19 | 2.62 |
| 12 | Hybrid | 28 | 38 | 3052 | 692 | 8.65 | 5.49 | 2.61 | 0.90 | 1.96 |
| 16 | Original | 33 | 35 | 3055 | 1082 | 13.53 | 3.23 | 2.67 | 1.00 | 3.09 |
| 16 | Discount-adaptive | 23 | 53 | 3037 | 1082 | 13.53 | 4.90 | 2.62 | 1.44 | 3.86 |
| 16 | Hybrid | 21 | 70 | 3020 | 1157 | 14.46 | 6.05 | 2.62 | 1.16 | 3.33 |

### Paired affordability and discovery comparisons

Price comparisons use the same market and cap, counting only pairs where both policies returned a result. The mean and worst price change are hybrid minus baseline. Gains and losses count markets that only one of the policies found. The [paired per-market CSV](paired-markets.csv) records all 381 market/cap rows (seven targeted, 40 development, 80 held-out), including every regression, missed route count, gap, coverage and request count. The [full JSON](results.json) includes exact route orders, dates for the reference, request stage counts, invalid-result details and aggregate comparisons.

| Cap | Baseline | Both found | Hybrid cheaper | Tied | Hybrid more expensive | Mean price change | Worst increase | Lost markets | Gained markets |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 9 | Original | 18 | 1 | 13 | 4 | +22.72 USD | $251 | 0 | 15 |
| 9 | Discount-adaptive | 17 | 13 | 4 | 0 | -312.59 USD | $0 | 0 | 16 |
| 12 | Original | 23 | 2 | 14 | 7 | +47.65 USD | $509 | 0 | 15 |
| 12 | Discount-adaptive | 26 | 20 | 5 | 1 | -290.73 USD | $63 | 2 | 12 |
| 16 | Original | 33 | 7 | 23 | 3 | -7.06 USD | $114 | 0 | 12 |
| 16 | Discount-adaptive | 36 | 30 | 5 | 1 | -306.39 USD | $25 | 7 | 9 |

At 16 requests the hybrid has 15.3% average optimality gap, 6.05 qualifying route orders per 100 requests and 45 of 66 qualifying markets uncovered. The original has 18.1% gap and 3.23-route yield, while adaptive has 112.3% gap and 4.90-route yield. Among the 36 held-out markets where both hybrid and adaptive found a deal at 16 requests, hybrid is cheaper in 30, ties five, and is $25 more expensive in one. Among 33 pairs with the original, seven are cheaper, 23 tie and three are more expensive. The hybrid uses 75 more simulated requests than either baseline in this cohort.

At 9 and 12 requests the original has a smaller conditional mean gap and smaller paired average price. The hybrid improves discovery substantially at these caps, but a scarce request budget can make following a discount clue expensive. Lower gap on a subset of found markets cannot be interpreted as overall improvement when missed markets differ.

### Every held-out affordability regression

| Cap | Baseline | Seed | Market type | Baseline | Hybrid | Increase |
| ---: | --- | ---: | --- | ---: | ---: | ---: |
| 9 | Original | 7000 | balanced | $327 | $385 | $58 |
| 9 | Original | 7002 | missing return | $316 | $388 | $72 |
| 9 | Original | 7041 | expensive gateway discount | $362 | $613 | $251 |
| 9 | Original | 7070 | balanced | $299 | $342 | $43 |
| 12 | Original | 7000 | balanced | $327 | $385 | $58 |
| 12 | Original | 7002 | missing return | $316 | $388 | $72 |
| 12 | Original | 7041 | expensive gateway discount | $362 | $613 | $251 |
| 12 | Original | 7043 | regional hidden gateway | $449 | $634 | $185 |
| 12 | Original | 7050 | balanced | $355 | $393 | $38 |
| 12 | Original | 7063 | regional hidden gateway | $355 | $864 | $509 |
| 12 | Original | 7070 | balanced | $299 | $342 | $43 |
| 12 | Discount-adaptive | 7050 | balanced | $330 | $393 | $63 |
| 16 | Original | 7043 | regional hidden gateway | $449 | $486 | $37 |
| 16 | Original | 7047 | five countries | $572 | $686 | $114 |
| 16 | Original | 7063 | regional hidden gateway | $355 | $378 | $23 |
| 16 | Discount-adaptive | 7050 | balanced | $330 | $355 | $25 |

The original never found a held-out qualifying market that the hybrid missed. The adaptive policy did at 12 and 16 requests:

| Cap | Seed | Market type | Adaptive price | Hybrid |
| ---: | ---: | --- | ---: | --- |
| 12 | 7022 | missing return | $824 | No qualifying result |
| 16 | 7022 | missing return | $824 | No qualifying result |
| 16 | 7025 | sparse dates and overnight restrictions | $434 | No qualifying result |
| 16 | 7026 | baggage and seller constraints | $466 | No qualifying result |
| 16 | 7029 | missing package or ticket history | $571 | No qualifying result |
| 16 | 7032 | missing return | $667 | No qualifying result |
| 12 | 7042 | missing return | $1082 | No qualifying result |
| 16 | 7042 | missing return | $941 | No qualifying result |
| 16 | 7053 | regional hidden gateway | $1231 | No qualifying result |

### Adversarial market breakdown at 16 requests

Each type contains eight held-out markets. The table reports searches that returned a qualifying itinerary against the number of qualifying markets established by the exhaustive reference.

| Market type | Qualifying reference | Original | Adaptive | Hybrid |
| --- | ---: | ---: | ---: | ---: |
| balanced | 8 | 7 | 8 | 8 |
| expensive gateway discount | 8 | 6 | 8 | 8 |
| missing return | 8 | 4 | 8 | 5 |
| regional hidden gateway | 8 | 4 | 6 | 5 |
| ordinary market | 0 | 0 | 0 | 0 |
| sparse dates and overnight restrictions | 8 | 3 | 3 | 5 |
| baggage and seller constraints | 7 | 1 | 1 | 2 |
| five countries | 8 | 5 | 5 | 7 |
| required destinations and budget | 3 | 3 | 2 | 3 |
| missing package or ticket history | 8 | 0 | 2 | 2 |

## Development results

Development markets guided the ranking adjustment. These measurements are included for transparency and have no claim to held-out generalization. The reference found 36 qualifying markets among 40.

| Cap | Policy | Found / 36 | Exact minimum | Mean gap | Qualifying route orders | Missed routes | Requests | Yield / 100 | Areas investigated | Countries investigated | Invalid |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 9 | Original | 11/36 | 3 | 29.2% | 11 | 1263 | 229 | 4.80 | 0.85 | 1.70 | 0 |
| 9 | Discount-adaptive | 15/36 | 0 | 111.9% | 15 | 1259 | 246 | 6.10 | 0.85 | 1.70 | 0 |
| 9 | Hybrid | 19/36 | 6 | 44.5% | 19 | 1255 | 318 | 5.97 | 0.85 | 1.73 | 0 |
| 12 | Original | 12/36 | 3 | 28.6% | 12 | 1262 | 338 | 3.55 | 0.90 | 1.93 | 0 |
| 12 | Discount-adaptive | 19/36 | 1 | 93.8% | 19 | 1255 | 351 | 5.41 | 1.12 | 2.52 | 0 |
| 12 | Hybrid | 22/36 | 6 | 37.9% | 22 | 1252 | 354 | 6.21 | 0.90 | 1.88 | 0 |
| 16 | Original | 20/36 | 6 | 22.8% | 22 | 1252 | 560 | 3.93 | 1.02 | 3.12 | 0 |
| 16 | Discount-adaptive | 22/36 | 1 | 70.6% | 31 | 1243 | 568 | 5.46 | 1.43 | 3.67 | 0 |
| 16 | Hybrid | 26/36 | 9 | 25.2% | 36 | 1238 | 602 | 5.98 | 1.20 | 3.23 | 0 |

| Cap | Baseline | Cheaper / tied / more expensive | Mean price change | Worst increase | Lost / gained markets |
| ---: | --- | ---: | ---: | ---: | ---: |
| 9 | Original | 2 / 5 / 3 | +38.40 USD | $291 | 1 / 9 |
| 9 | Discount-adaptive | 13 / 1 / 0 | -242.00 USD | $0 | 1 / 5 |
| 12 | Original | 3 / 5 / 3 | +32.64 USD | $291 | 1 / 11 |
| 12 | Discount-adaptive | 16 / 1 / 0 | -209.47 USD | $0 | 2 / 5 |
| 16 | Original | 6 / 12 / 1 | -12.05 USD | $48 | 1 / 7 |
| 16 | Discount-adaptive | 20 / 1 / 1 | -164.23 USD | $121 | 0 / 4 |

## Targeted controls at 16 requests

| Scenario | Reference | Original | Adaptive | Hybrid | Hybrid requests |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| discount signal versus cheapest gateway | $430 | None | $605 | $440 | 16 |
| missing return calendar | $325 | $330 | $370 | $325 | 16 |
| regional diversification after a weak first lead | $425 | None | $425 | $425 | 16 |
| control — broadly discounted market | $400 | $410 | $400 | $400 | 15 |
| control — ordinary prices only | None | None | None | None | 16 |
| split sellers with missing history | $425 | None | $425 | $425 | 16 |
| control — exact five countries | $700 | $700 | $740 | $700 | 15 |

At 9 and 12 requests the hybrid finds three of six qualifying controls, compared with four for adaptive. At 16 it finds all six. All three correctly exclude the ordinary-price control. The full paired file includes the lower-cap controls.

## Cache reuse and partial real-data replay

Two otherwise comparable Europe searches used a shared cache with a 16-night followed by 14-night trip. Provider calls count after compatible cache reuse. Seller quotes are refreshed.

| Policy | First requests | First qualifying routes | Second requests | Second reuse hits | Second qualifying routes | Second cheapest |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 16 | 2 | 16 | 0 | 2 | $410 |
| Discount-adaptive | 15 | 2 | 14 | 7 | 3 | $400 |
| Hybrid | 15 | 2 | 14 | 7 | 3 | $400 |

The partial historical replay uses previously saved local December 19 observations (no network). The archive is incomplete, so an unavailable response is an evidence gap. Exhaustive-reference and invalid-result metrics are unavailable for this replay.

| Policy | Simulated requests | Investigated route orders | Investigated gateway areas | Missing archived responses | Complete quotes | Qualifying deals |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 13 | 2 | 1 | 2 | 1 | 0 |
| Discount-adaptive | 11 | 8 | 6 | 8 | 0 | 0 |
| Hybrid | 13 | 4 | 1 | 3 | 1 | 0 |

The saved BOS → SXM → SDQ → BOS seller price of $430 had a 14.87% historical discount, short of the required 35%. No replay returned a qualifying itinerary. The hybrid and original reproduced a complete quote, while the discount-adaptive policy investigated more geography with missing responses. The partially observed market cannot establish any live affordability improvement.

## Remaining limitations before any live validation

- Lower prices and broader discovery remain competing objectives under tight request ceilings. In the held-out set the largest price regression against the original is $509 (seed 7063 at 12 requests), and seven markets found by adaptive at 16 requests are missed by the hybrid. The remaining exploration gap is concentrated in unavailable returns, seller/baggage restrictions, sparse dates and missing package history. The hybrid has narrower investigated geographic breadth than adaptive at 16 requests.
- Budget-aware exploration can change the first route and therefore does not guarantee monotonic improvement as the request cap increases. For example, the discount-signal versus cheapest-gateway control found a $430 deal at the lower cap and $440 at 16. In the held-out cohort four markets with a hybrid result at nine requests were more expensive or missing at a subsequent higher cap (seeds 7001, 7025, 7026, 7063).
- The exhaustive reference establishes correctness only within modeled flight markets. A production route shortlist, uncertain onward and return estimates, calendar availability, provider order, date selection from estimated fares, package markups, missing directional histories and limited seller requests can all prevent global optimality. The generated cases have finite airport sets, simulated fare distributions, one modeled flight per directional date and synthesized history. They do not represent all worldwide live routes, ground transport pricing or multiple flight choices. A five-country search generally requires more requests than the 9- or 12-request caps allow.
- Zero invalid returned results were observed for all three strategies across the 381 paired searches (1,143 policy executions) and the cache experiment. This validates modeled eligibility and seller handoffs, including the mandatory discount rule, but cannot establish real seller availability or live fare accuracy. The archive is too sparse to independently check all quotes or measure the missed-deal rate in an actual market.
- Compatible reuse is retained in server memory. Cached calendar and discovery responses have their existing coverage and expiration requirements. Concurrent misses and partial overlapping calendar windows still have the existing limitations.
- The held-out results support the hybrid at the 16-request ceiling while exposing residual affordability and coverage regressions. No user-facing UI changes, new live validation, credit consumption or deployment were made for this benchmark.

## Reproducibility

Run `node benchmarks/run-discovery.mjs --development-only` for development or `node benchmarks/run-discovery.mjs` for the complete benchmark. The latter writes [results.json](results.json) and [paired-markets.csv](paired-markets.csv). If local saved evidence is absent, the replay is marked unavailable. `npm test` runs the eligibility, caching, seller verification, exhaustive-reference and affordability regression tests. All 45 tests passed and the static portfolio build succeeded.
