# Evaluating So… Where?

## Final routing decision

The [private search dispatcher](../live-discovery.mjs) selects a policy from the requested country bounds before the first fare lookup. Both policies require a verified 35% outbound discount and a seller quote for every ticket. The 24-request limit, progressive search, regional preferences and display ranking are shared. The two policies are frozen.

The [budget comparison](../benchmarks/RESULTS-budget.md) informed the change from 16 to 24. At 24, the engine found 139 of 145 eligible markets excluding five-country requests, plus all 20 five-country cases. The [ten-search session](../benchmarks/RESULTS-cache-session.md) used 152 monthly slots at 24 and 178 at 32. These results are synthetic. The historical comparisons below retain the original 16-request planning ceiling because changing it can alter the request order even at earlier checkpoints.

| Requested countries | Policy |
| --- | --- |
| Exactly 2 or 2–3 | Affordability-first |
| Exactly 3, 4 or 5 | Anchor-first |
| Any range reaching 4 or 5 | Anchor-first |

The initial held-out decision compared two single-policy deployments. The four-country losses ruled out using affordability-first for every search. The final split preserves the anchor-first policy for longer trips and for exact three-country requests, where only eight eligible markets were available.

The [runner](../benchmarks/run-discovery.mjs) executes the dispatcher on each of the 660 frozen market-budget pairs and compares its full provider request sequence, dated offers and metrics with the expected policy. All matched. The split was chosen after inspecting these results, so this is a retrospective validation on synthetic markets. The original two-policy comparison below records the held-out decision.

| Cap | Eligible markets found | Exact minima | Median gap | Mean gap | Simulated requests |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 9 | 5 / 165 | 3 | 0% | 2.8% | 1,544 |
| 12 | 84 / 165 | 53 | 0% | 8.1% | 1,936 |
| 16 | 131 / 165 | 86 | 0% | 6.6% | 2,295 |

At 16 requests, the split gained 11 markets and lost none relative to anchor-first. In the 118 shared successes where the policy changed, 49 prices fell, 61 tied and eight rose. The largest increase was $237. Across all 120 shared successes, the mean saving was $111.77. Mean geographic coverage fell from 2.51 to 2.40 discovered areas. The separate four-country sample retained 19 of 20 successes. At 12 requests the split gained 76 markets and lost one, seed 1102621748.

All 440 adjacent budget comparisons preserved the request prefix. The 89 comparisons with prior offers retained every offer. The 20 flexible 2–3 searches returned only two-country trips. No cold five-country search verified a complete itinerary. The synthetic cohort has no wider ranges, so [routing tests](../live-verify.test.mjs) cover those boundaries and the retention of fresh tickets when the country range expands. No live fares were requested.

## Anchor-first baseline

The benchmark runs the private discovery engine against a simulated provider. It uses the same 127 markets as the historical experiments, with dated Google Flights Deals listings and modeled comparison prices. Each market runs from a cold cache at 9, 12 and 16 requests. The 7 controls, 40 development markets and 80 regression markets produce 381 market-budget pairs. The engine sees only the responses to its queries.

The [fixture generator](../benchmarks/fixtures.mjs) exposes regional listings only through matching searches. A lead without a discount signal has no Deals listing. Listed fares use the fixture's typical price for the comparison. Explore can supply destinations. The [exhaustive reference](../benchmarks/exhaustive-reference.mjs) reads the entire modeled inventory, including regional listings, and independently checks ordered country loops and feasible schedules for each advertised departure. It shares airport metadata, normalized search criteria and fixture fares with the engine. It uses no production shortlist, route scores or request ceiling.

For a trip to qualify, the advertised outbound and its matching seller quote must each cost at most 65% of the comparison price. The reference checks dates, stays, geography, travel time, baggage, seller availability and total budget. It sums individual tickets through the return to Boston. For constant fares, a single feasible schedule establishes the price for that order and outbound date. The [runner](../benchmarks/run-discovery.mjs) checks returned offers against the fixture, including leg prices, discount attribution and simulated booking handoffs.

### Regression results

The reference found 1,445 qualifying route orders across 61 of 80 markets. Discovery measures how often the engine found at least one qualifying trip in those 61 markets. The price gap is `(best found − reference minimum) / reference minimum` for markets with a result. An empty search counts as a miss and has no price gap.

| Request cap | Found / 61 | Exact minima | Median gap | Mean gap | Missed orders | Simulated requests |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 9 | 0 | 0 | — | — | 1,445 | 616 |
| 12 | 1 | 1 | 0% | 0% | 1,444 | 766 |
| 16 | 41 | 15 | 10.2% | 39.1% | 1,404 | 916 |

At 16 requests the engine found 67.2% of eligible markets and 4.48 qualifying orders per 100 simulated requests. The 90th percentile gap was 86.1%. Three markets had gaps above 100%. The controls returned 4 of 5 eligible markets and the development set returned 27 of 34.

**Where the budget runs out.** A cold two-country itinerary can require eight calls after discovery. With seven discovery requests, a 12-call search may stop before pricing the return. All eight eligible five-country markets went undiscovered. One discovery call, two outbound checks and three calls for each of five remaining legs would require 18 calls without reuse.

**Largest price gap.** In market 7001 the engine investigated two routes via Langkawi and found a $1,657 itinerary with a 75% anchor discount. It spent seven requests on discovery and three each on calendars, flights and sellers. The $244 reference trip via Nassau and Anguilla had a 42.95% outbound discount. The engine never investigated that order. The resulting gap was 579.1%.

**Retention and validity.** Across all 127 markets, the 254 adjacent budget comparisons preserved every request prefix. Four comparisons started with an offer to retain. All four kept every prior offer. All 381 runs stayed within budget and returned zero invalid results under the modeled rules. In the separate warm-cache control, changing the stay from 16 to 14 nights reused eight lookups. The search made 15 new calls and found $400, following a 16-call search that found $420 for the longer stay.

[Per-market CSV](../benchmarks/paired-markets-anchor.csv) · [Full results and request counts](../benchmarks/results-anchor.json) · [Focused tests](../anchor-discovery.test.mjs)

## Affordability experiment

The [offline comparison](../benchmarks/affordability.mjs) reuses the 80 regression markets, including the known failure in market 7001. These markets informed policy development. The results measure regression behavior under synthetic fares, with limited evidence about performance in new markets. The server now reuses the frozen affordability policy for two-country and 2–3 searches.

The experiment keeps the 35% anchor threshold, seller requirements, route generation and 16-request ceiling. It orders eligible routes by estimated complete cost before applying regional preferences. If the global search already has qualifying leads in multiple areas, it moves directly to route investigation. With one area it can continue regional discovery while reserving the verification allowance and three extra calls. It spends spare requests on up to three return calendars when a lower return fare could change the ranking. A cold five-country search stops before spending a request because it needs at least 18. Cached calendars and revalidation can change that calculation.

### Price and discovery at each budget

| Cap | Policy | Found / 61 | Exact minima | Median gap | Mean gap | Worst gap | Requests |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 9 | Current | 0 | 0 | — | — | — | 616 |
| 9 | Affordability | 1 | 1 | 0% | 0% | 0% | 591 |
| 12 | Current | 1 | 1 | 0% | 0% | 0% | 766 |
| 12 | Affordability | 32 | 18 | 0% | 10.3% | 115.2% | 741 |
| 16 | Current | 41 | 15 | 10.2% | 39.1% | 579.1% | 916 |
| 16 | Affordability | 45 | 29 | 0% | 7.9% | 115.2% | 872 |
| 16 | Affordability without regional priority | 46 | 30 | 0% | 7.5% | 115.2% | 878 |

At 16 requests, the experiment shifted calls from discovery (482 to 168) to calendars (130 to 284), flights (153 to 211) and sellers (151 to 209). It returned 66 qualifying route orders across 45 markets, up from 41 orders in 41 markets. The mean number of discovered areas fell from 2.53 to 2.30. The mean number of areas investigated rose from 0.73 to 0.74.

**Paired outcomes.** Of the 40 markets with a result from both policies, 19 were cheaper, 18 tied and three cost more. The mean saving was $119.63, or $86.46 excluding market 7001. The experiment gained five markets (7032, 7043, 7046, 7059 and 7066) and lost the $275 trip in 7036. Prices rose in 7009 ($533 to $612), 7013 ($785 to $806) and 7015 ($544 to $617). The largest remaining gap was $721 versus $335 in 7011. The experiment skipped the North America query that could reveal the Anguilla anchor. The current engine found that lead but spent its verification budget on Morocco and Cape Verde.

**Market 7001.** The current engine estimated $1,644 via Langkawi and Bangkok. The outbound savings lowered its investigation score to about 164, ahead of a $319 Nassau–Santo Domingo route scoring about 243. Lower scores win. The engine ultimately quoted $1,657 via Langkawi and Singapore. The experiment used one global Deals request and checked three returns before committing to Nassau–Anguilla. It verified the $244 minimum and a second $333 trip via Santo Domingo using 16 requests.

**Cost of regional priority.** A third policy disabled regional priority during route investigation, keeping the same discovery rules, calendar probes and final card ranking. At 16 requests the geographically weighted policy tied in 44 of 45 jointly successful markets and cost $45 more in 7071, a mean premium of $1. In 7036 it pursued San Salvador → Nassau first and failed the return seller check. The price-only policy verified Nassau → Anguilla for $275 first. The price-only policy investigated multiple areas in two markets. The geographically weighted policy did so in zero. Neither produced a multi-area set of verified offers in this cold cohort. This comparison isolates the investigation preference and leaves the cost of worldwide discovery outside the estimate.

### Discovery by requested country count

| Request | Eligible markets | Current | Affordability | Without regional priority |
| --- | ---: | ---: | ---: | ---: |
| Exactly 2 | 44 | 33 (75.0%) | 37 (84.1%) | 38 (86.4%) |
| 2–3 | 7 | 7 (100%) | 7 (100%) | 7 (100%) |
| Exactly 3 | 2 | 1 (50%) | 1 (50%) | 1 (50%) |
| Exactly 4, supplemental | 8 | 8 (100%) | 6 (75%) | 6 (75%) |
| Exactly 5 | 8 | 0 | 0 | 0 |

The 2–3 group returned exclusively two-country trips. The exact three-country group is small. The original cohort has no four-country searches, so the supplemental check changed only the requested count on the eight five-country fixtures at 16 calls. Those runs sit outside the 381 pairs. The experiment lost 7027 and 7067 and raised 7057 from $802 to $946. In both losses, skipping Explore left the engine with weaker destination evidence. It selected an unavailable connection to Barcelona in 7027 and Amsterdam in 7067. A cold four-country search needs 15 requests for discovery and verification, leaving one spare. Both runs spent that spare on an alternative return before the missing connection surfaced.

All three policies maintained the request prefix in 254 adjacent comparisons each. Anchor-first had four comparisons with prior offers, affordability-first had 54 and the price-only variant had 53. Every prior offer survived. All runs passed the validity and request ceiling checks. The four-country losses and the missed $275 deal informed the final split.

[Paired prices and country counts](../benchmarks/paired-markets-affordability.csv) · [Full regression results](../benchmarks/results-affordability.json)

## Final held-out evaluation

The [protocol](../benchmarks/holdout.mjs) freezes both policies, the generator, reference and airport data with a source digest. A randomly chosen master seed generates 200 new markets, 20 of each existing scenario type. A separate sample of 20 new markets uses the five-country generator with the requested count set to four. The generator rejects duplicate seeds and duplicate fare inventories within the new sample and against the 127 earlier markets.

Each policy starts with a cold cache and receives the same fares and search constraints at 9, 12 and 16 requests. The reference enumerates the full feasible inventory. Any invalid itinerary, budget violation, lost offer or change to an earlier request prefix fails the run.

**Decision rule fixed before evaluation.** At 16 requests, adopt the affordability policy only if it wins more paired price comparisons than it loses with a one-sided exact sign test at the 5% level, finds more exact minima, and maintains discovery counts both overall and in the separate four-country sample. Tied prices and one-sided misses are excluded from the price test. Misses count toward discovery. The smaller budgets provide secondary results.

### Single-policy decision

**Anchor-first won the single-policy comparison.** The affordability improvement generalized to fresh markets from this generator. The candidate passed three of four decision criteria. In the separate four-country sample, discovery fell from 19 of 20 to 14 of 20.

| Request cap | Policy | Found / 165 | Exact minima | Median gap | Mean gap | Worst gap | Simulated requests |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 9 | Current | 0 | 0 | — | — | — | 1,554 |
| 9 | Affordability | 5 | 3 | 0% | 2.8% | 12.5% | 1,521 |
| 12 | Current | 9 | 5 | 0% | 6.5% | 34.2% | 1,948 |
| 12 | Affordability | 84 | 53 | 0% | 8.1% | 103.1% | 1,917 |
| 16 | Current | 120 | 45 | 7.6% | 35.6% | 454.4% | 2,356 |
| 16 | Affordability | 132 | 88 | 0% | 6.5% | 103.1% | 2,274 |

Of the 200 primary markets, 165 had a qualifying itinerary. Price gaps measure the premium over the exhaustive minimum among each policy's successes. At 16 requests, the candidate gained 13 markets and lost one. In the 119 shared successes, it was cheaper in 49, tied in 62 and cost more in eight. The exact sign test gave a one-sided probability of 0.0000000136 under equal chances of a price win or loss. The average paired saving was $112.71. The largest increase was $237, from $358 to $595 against a $293 minimum.

The candidate spent 432 calls on discovery, down from 1,197. It used 704 calendar checks, 573 flight lookups and 565 seller checks. The current engine used 334, 414 and 411 respectively. The candidate discovered fewer geographic areas per market on average (2.30 versus 2.51). Neither policy verified trips from multiple areas in a single primary market.

| Requested countries | Eligible | Current found | Affordability found |
| --- | ---: | ---: | ---: |
| Exactly 2 | 117 | 98 | 109 |
| 2–3 | 20 | 20 | 20 |
| Exactly 3 | 8 | 2 | 3 |
| Exactly 4, separate sample | 20 | 19 | 14 |
| Exactly 5 | 20 | 0 | 0 |

Both policies returned only two-country itineraries for the flexible 2–3 request. Neither could verify a cold five-country trip within 16 requests. In the four-country sample, three candidate misses ended after a single discovery request with no route to investigate. Two more encountered unavailable connections after checking alternative returns. The current engine found all five. Among the 14 shared four-country successes, the candidate was cheaper in six, tied in three and cost more in five, with a maximum increase of $201.

All 660 market-budget pairs passed the validity and budget checks for both policies. For each policy, all 440 comparisons between adjacent budgets preserved the earlier sequence of requests. Anchor-first retained every prior offer in the 9 comparisons that started with an offer. Affordability-first did the same in 89 comparisons. These results establish performance on unseen draws from the same synthetic generator. They leave real-world fare availability, seller changes and other market distributions unmeasured.

[Paired prices, gaps and request counts](../benchmarks/paired-markets-holdout.csv) · [Seeds, decision criteria and full results](../benchmarks/results-holdout.json)

## Reproduce the benchmarks

```sh
node benchmarks/run-discovery.mjs --anchor --check
node benchmarks/run-discovery.mjs --affordability --check
node benchmarks/run-discovery.mjs --holdout --check
npm run benchmark:check
```

The first command checks the anchor-first baseline. The second checks the offline experiment, including the supplemental four-country runs. The third reproduces the frozen held-out evaluation and verifies the live routing decision with fixture responses. The npm command runs the four CI comparisons, including the routing check. All checks skip private archives and leave the baselines untouched. The runner verifies exact flight times and duration against each fixture. For comparisons across environments, it uses arrival dates because local clocks can vary with the time-zone database.

To write new reports to a temporary directory, run the following commands. The two historical modes also attempt local archive replay when available.

```sh
reports=$(mktemp -d)
node benchmarks/run-discovery.mjs --anchor --output-dir="$reports"
node benchmarks/run-discovery.mjs --affordability --output-dir="$reports"
node benchmarks/run-discovery.mjs --output-dir="$reports"
node benchmarks/run-discovery.mjs --progressive --output-dir="$reports"
```

## Sample data

With a reference date of December 18, 2026, the January 2027 Europe search for three countries and 14 ± 2 nights returned **$754** for Boston → Lisbon → Barcelona → Paris → Boston, using flights, bus and train. The earlier weekly date shortlist returned $841. The $800 target already fits. Reaching $700 required reducing the trip to two countries ($681). Reaching $670 required two countries and a February departure ($666). [Schedule and counterfactual tests](../alternatives.test.mjs)

For Anywhere, the January sample contained 645 travel options. The five cheapest options shared three Caribbean destinations. The current selection retained the $475 minimum and represented five subregions across five cards. A 12-month sample sweep retained the cheapest trip in every month with zero reverse duplicates. [Discovery tests](../discoveries.test.mjs)

## Historical synthetic benchmarks

The historical benchmark compares four policies under a **35% complete-itinerary discount** rule. It requires at least seven shared historical dates and checks the typical price range. The current private search uses the outbound anchor rule described above. The two rules produce different eligible markets and price minima.

The [fixture generator](../benchmarks/fixtures.mjs) supplies seven controls, 40 development seeds (1000–1039) and 80 evaluation seeds (7000–7079). The [independent reference](../benchmarks/exhaustive-reference.mjs) enumerates feasible route orders and schedules in each finite market. Each strategy sees the same simulated offers at 9, 12 and 16 requests. The progressive comparison reuses the earlier evaluation cohort.

Of the 80 evaluation markets, 66 contained a qualifying trip. Discovery counts those markets where the policy returned a qualifying itinerary. Mean gap measures the price above the exhaustive minimum only where the policy found a deal. The policies can therefore have different gap denominators.

| Request cap | Policy | Found / 66 | Mean gap | Exact minima | Qualifying routes | Simulated calls |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 9 | Hybrid | 33 | 33.8% | 7 | 33 | 629 |
| 9 | Progressive | 33 | 33.8% | 7 | 33 | 631 |
| 12 | Hybrid | 38 | 38.1% | 7 | 38 | 692 |
| 12 | Progressive | 38 | 33.3% | 7 | 38 | 673 |
| 16 | Original | 33 | 18.1% | 13 | 35 | 1,082 |
| 16 | Discount-adaptive | 43 | 112.3% | 2 | 53 | 1,082 |
| 16 | Hybrid | 45 | 15.3% | 20 | 70 | 1,157 |
| 16 | Progressive | 51 | 23.2% | 17 | 75 | 1,150 |

**Trade-offs.** The adaptive policy raised the missing-return control from $330 to $555 at 12 calls and the five-country control from $700 to $740 at 16. Hybrid restored both prices. Hybrid still lost seven markets to adaptive at 16 calls, and seed 7063 cost $509 more than the original at 12.

Progressive retained every prior offer and request prefix across 254 adjacent budget comparisons, fixing the budget regressions in seeds 7001, 7025, 7026 and 7063. At 16 calls it gained eight markets and lost two relative to hybrid. Nine of 43 paired results cost more, with a worst increase of $254. Seed 7063 improved from $425 to $418 within the progressive sequence, while hybrid reached $378. All policies returned zero invalid results in the modeled runs.

## Pricing and request controls

The private engine checks a matching one-way economy fare for one adult in USD. It verifies the date, airports, fare conditions, requested baggage and seller handoff, plus airline and stop count when supplied. The discount is `(Google typical fare − verified outbound fare) / Google typical fare`. The badge rounds down to a whole percentage. Shorter observed price history provides supporting evidence. [Google’s comparison method](https://support.google.com/travel/answer/16497283?hl=EN) · [Deals fields](https://serpapi.com/google-flights-deals-api)

The [display ranker](../site/discoveries.js) starts with `total − 0.45 × outbound savings in USD − 200 × discount fraction + 2 × travel hours`. Lower scores rank first. Missing discount evidence contributes zero savings. The Anywhere ranking adds penalties for repeated subregions and overlapping destinations. The benchmark measures the cheapest verified offer before the display limit.

| Operation | Limit | Reuse |
| --- | --- | --- |
| Private discovery | 24 attempts per search, 200 per UTC month | Identical results for up to ten minutes. Verified tickets retain their original expiry. |
| Individual price check | 5 attempts per check, 25 per UTC month | Identical checks for ten minutes in the same process. |
| Portfolio, sample preview, tests and CI | 0 fare attempts | Bundled data or deterministic fixtures. |

## Cache experiments

The focused anchor fixture returned one Caribbean trip on a cold search. Reopening the index saved seven discovery requests and retained that trip while adding two more, including a European route. A separate restart fixture reduced total requests from ten to seven and repriced the seller quote from $426 to $432. [Cache measurements](persistent-fare-index.md)

[Adaptive report](../benchmarks/RESULTS-discount-adaptive.md) · [Hybrid report](../benchmarks/RESULTS.md) · [Progressive report](../benchmarks/RESULTS-progressive.md) · [Paired market data](../benchmarks/paired-markets-progressive.csv)

## Historical live experiments

These Boston searches used different discovery scopes and qualification rules. Credits are historical account observations. The table includes the separate history follow-up in the first experiment. No checkout or purchase was verified.

| Experiment | Gateways | Attempts / credits | Outcome |
| --- | ---: | ---: | --- |
| Dec 19, 2026 · January 2027 · complete-trip rule | 275 | 20 / 18 | $430 via Saint Martin and Santo Domingo. The 60-day mean was $505.13, so 14.87% failed the threshold. |
| Dec 20 · January · progressive | 13 | 16 / 14 | Two complete quotes, cheapest $515. Insufficient historical evidence to qualify. |
| Dec 21 · January · anchor-first | 344 | 16 / 13 | One $489 itinerary via Anguilla and Saint Martin. The $196 outbound against Google's $373 comparison qualified at 47%. The other tickets cost $93 and $200. |
| Dec 22 · March 2027 · cold index | 223 | 8 / 7 | No qualifying anchor or complete quote. The targeted North America Deals query returned 77 of 88 rows outside the requested month. |

An earlier discovery comparison found 68 distinct airports in three searches, including 55 from a targeted Europe query. The March audit used a previous allocation with six Explore queries. The current Deals-first allocation has offline coverage, and its live yield remains unknown. The [partial archive replay](../benchmarks/RESULTS.md#cache-reuse-and-partial-real-data-replay) lacks many alternate fares and raw history series. Missing records limit what the replay can establish.

## Limitations and sources

- Boston is the fixed origin. Sample schedules and prices are illustrative. Live discovery covers flights only. Accommodation, meals and local expenses are outside the totals.
- A bounded route shortlist, missing calendars, expensive connections and scarce seller evidence can hide a cheaper trip. A cache hit can also omit leads that a new query would surface. The 24-request ceiling can leave longer loops unverified.
- The exhaustive reference establishes an optimum only in its simulated markets. The live experiments are sparse, and seller handoffs can expire or change price.
- Airport coordinates and time zones come from [airportsdata](https://github.com/mborsetti/airportsdata) ([license](../data/airports.LICENSE)). Regions use [UN M49](https://unstats.un.org/unsd/methodology/m49/overview/). The map uses [Natural Earth boundaries](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/). Destination illustrations are AI-generated.

[Original product research](project-plan.md) · [Anchor policy history](anchor-flight-discovery-plan.md) · [Persistent index details](persistent-fare-index.md)
