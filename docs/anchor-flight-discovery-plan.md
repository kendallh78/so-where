# So… where? — deal-anchored discovery plan

This design record explains the move from complete-trip discounts to outbound anchors. The [final routing decision](evaluation.md#final-routing-decision) describes the current implementation. The [live experiments](evaluation.md#historical-live-experiments) include the $489 January route and the later March search with no verified anchors.

## Product direction

Find an exceptionally discounted flight from the traveler's home airport and build the lowest-cost feasible multi-country trip around it, including the journey home.

The proposed default is a verified outbound anchor flight at least 35% below the matching typical fare reported by Google Flights Deals. Every returned itinerary must include that exact dated anchor, complete transportation prices, a return journey, valid connections, and the selected duration, destination, baggage, overnight and budget constraints. The search compares feasible alternatives by total transportation cost and travel time. If there are no verified anchors or no viable complete circuits, it returns no qualifying trips.

A card can show an anchor flight's percentage discount, dollar savings and verified price alongside the full trip's transportation total. Complete-trip historical savings are optional additional evidence whenever they can independently be established. The existing strict complete-itinerary qualification policy remains available for offline comparison while we evaluate the new direction.

## Why change the order of investigation

The two live experiments produced complete transportation quotes of $430 and $515 but no qualifying historical discounts. Together they consumed 32 credits, with 201 remaining as recorded after the December 20 experiment. The searches had different geographic inputs and cannot establish a fair comparison of the algorithms.

The existing archives expose three separate constraints.

| Evidence | Observed result | Implication |
| --- | --- | --- |
| Worldwide discovery without continental scans | 13 unique gateways, North America and Caribbean only | A worldwide query can return limited geographic coverage. |
| Earlier continental and worldwide discovery | 275 unique gateways across 13 supported subregions | Targeted coverage adds meaningful breadth. |
| Exact-date one-way history probes | Four of five supplied at least seven daily observations | Promising evidence, but too small and geographically concentrated a sample to establish provider-wide availability. |
| Three investigated multi-city price sequences | No daily history in their recorded flight responses | Complete-trip history is frequently missing in this narrow sample. |
| $515 Saint Martin–Santo Domingo circuit | Required historical average at least $792.31. No comparable complete history was established. | Complete price alone cannot establish a qualifying discount. |
| $1,130 Anguilla–Santo Domingo circuit | The internal flight cost $710 and took 30h 26m. | Re-rank expensive or impractical circuits before buying further seller checks. |

An especially important finding is the distinction between advertised savings and the available short-term historical observations.

| Outbound anchor | Advertised lead | Exact dated seller price | Comparable mean | Verified historical discount | Decision |
| --- | --- | ---: | ---: | ---: | --- |
| Boston → Anguilla, Jan 1 | $198, 46% reported | $196 | $201.11 (61 observations) | 2.54% | Below threshold using the short-term mean |
| Boston → Saint Martin, Jan 22 | No matching dated discount lead preserved | $98 | $103.68 (60 observations) | 5.48% | Below threshold using the short-term mean |
| Boston → Saint Martin, Jan 6 | $98, 9% reported | $98 | Exact-date one-way history unavailable in this archive | Unknown | Unverified |

Google documents its Deals comparison as a median based on the lowest fares over the preceding twelve months, adjusted for similar travel conditions. Our short-term mean uses a different statistic and window. Both comparisons can therefore be valid. The archived Anguilla lead lacks the original explicit `average_price` field, so the 46% advertised discount and $196 seller quote alone cannot establish the precise revised qualification. An illustrative provider comparison of $367 would yield 46.59% at the $196 seller price. The $710 onward flight would still fail the connecting-cost screening. [Google Flights calculation method](https://support.google.com/travel/answer/16497283?hl=EN) · [SerpApi Deals fields and parameters](https://serpapi.com/google-flights-deals-api)

The observations come from the private December 19 and 20, 2026 discovery comparison and worldwide audits. The existing offline tests and progressive benchmark remain valid for their original complete-itinerary objective.

## Discovery pipeline

### 1. Discover globally and reuse geographic observations

For Anywhere, begin with worldwide Deals and compatible cached regional Deals. Prioritize new Deals queries across North America (including Central America and the Caribbean), South America, Europe, Asia (including the Middle East), Africa and Oceania where qualifying anchors have not yet been observed. Track actual returned subregions, missing coverage, freshness and query cost. Preserve capacity for a complete itinerary while gathering comparison evidence.

- Use worldwide and regional Deals first for explicit comparison evidence. Explore selectively expands complementary destinations in regions with a qualifying advertised anchor, subject to the remaining verification allowance. Explore prices remain estimates.
- Store normalized, dated observations with raw-response provenance available for auditing. Cache identity includes origin, target area, departure window, one-way fare parameters, currency, passenger and cabin settings, and any baggage settings that affect the fare basis. Filter a wider cached window only when its provider response is compatible with the narrower query.
- Retain the existing ten-minute quote freshness policy. Evaluate a longer lead-observation lifetime, for example six to 24 hours, during offline design. Older discovery observations are leads that require exact seller and date rechecks. Do not reuse an old seller booking token as proof of availability.
- Share regional snapshots, directional calendars and in-flight lookups across compatible searches. Prefer an already-covered compatible region to an unnecessary repeat request. For a narrow regional search, reuse and scan only relevant areas. No background paid refresh process is authorized in this phase.
- Rank across regions using observed gateway price, reported discount evidence, plausible return affordability, country coverage, and date flexibility. Diversify the shortlist so a single strong advertised lead does not monopolize the inspection budget.

### 2. Verify the anchor before constructing expensive routes

Use a matching dated one-way economy search for the highest-priority candidate. The provider's explicit `average_price` is the comparison price. Reject a missing or nonpositive comparison, a round-trip or mismatching origin/date/fare response, a listed fare above 65% of the comparison, and a seller price that no longer meets the threshold. When included in the lead, matching airline and stop count are also checked. The current implementation accepts an explicit comparison even when the advertised percentage is absent. An advertised percentage without the actual comparison price remains an unqualified lead.

After the seller check, recompute the percentage and dollar difference against the original Google comparison price. The search requests the same one-way economy, one-adult, USD fare basis and requires the seller to explicitly include any requested luggage. Short-term `dailyPriceHistory` remains optional supporting evidence. Its arithmetic mean, coverage and calculated difference are recorded without controlling the Google-attributed qualification. Persist the anchor date, route, seller price, comparison price, savings, source, and verification time. Reuse the exact verified anchor ticket when checking the remaining legs.

Worldwide discovery uses compatible regional Deals and Explore observations cached in the private persistent fare index for six hours by default, alongside ten-minute directional calendars and result caching. The allocation retains two calls for anchor quotation plus three calls per remaining leg of a minimum-country route. Cached responses cost no requests, and actual candidate verification also accounts for available directional calendars and verified anchors. The audit records requested and returned Deals date ranges, returned query/fare basis, and out-of-window row counts. Geographic coverage reflects the returned observations.

### 3. Build and screen affordable multi-country circuits

Lock each qualifying anchor flight into the existing dated route optimizer. Build distinct-country trips around it, with the required length, stops and return home. Keep the optimizer's existing search regions and geographic proximity preferences. Use verified flight transport first, then extend to supported ground and ferry routes when their complete prices and schedules can be checked reliably.

- Estimate the remaining cost of onward and return legs before seller quotation. Check return feasibility early. Query the most uncertain or expensive connecting leg while the candidate can still be abandoned cheaply.
- After each calendar result, compare the revised complete-cost estimate and travel-time implications across all retained candidates. For the Anguilla example, an internal calendar minimum of $582 would redirect exploration toward cheaper alternatives before a $710 flight is quoted.
- Use the user's hard budget, maximum leg hours, minimum stays, date bounds and other eligibility constraints. An unavailable directional calendar or an infeasible dated connection prevents a circuit from qualifying. When there is a sound price lower bound for the relevant ticket product, prune circuits that cannot beat the budget or a comparable verified incumbent. Treat uncertain calendar or modeled costs as ranking evidence, since package prices can differ from sums of separate fares.
- Under an unrestricted transport budget, rank by total verified transportation cost, retain viable cost/time tradeoffs, and prefer circuits without disproportionately expensive or time-consuming legs when cheaper feasible alternatives exist. Compare the incremental cost of adding a country with alternatives. Anchor savings are evidence for prioritization and explaining results. The implemented internal-calendar heuristic rejects a connection above twice its estimated cost that also represents more than half the projected total. A late connecting seller price jump is screened against the same disproportionate-cost principle. Internal flights are screened using the user’s maximum and a limit of the larger of twelve hours or three times the estimated block time. These are transparent candidate-quality heuristics, and may exclude otherwise feasible routes.
- Verify the actual selected flights and complete seller handoffs. A multi-city offer can be used if its anchor component is independently attributable and still matches the qualifying fare. Otherwise prefer verifying the anchor as an individual ticket and price the remaining segments separately. The total displayed price must include every required transport segment and the verified anchor price, counting each ticket once. Recheck requested bags and travel dates before returning any result.

### 4. Preserve the progressive search guarantees

Keep the existing request checkpoints, in-flight deduplication, compatible fare reuse, and verified result retention. Additional credits extend the same candidate investigation sequence and can uncover cheaper qualifying alternatives. Retain every prior qualifying itinerary while its quote remains valid, and revalidate expired prices separately. If an anchor's price changes, recompute its discount and invalidate the qualifying badge if that fare no longer meets the threshold.

## Request budget design

A hard 16-request maximum includes discovery, anchor checks, calendars and seller verification. Cached hits reduce provider calls. The planner may finish earlier if the evidence is insufficient or no complete feasible verification fits the remaining budget.

The following historical example predates Deals-first allocation. The current engine reserves two calls for the anchor and three per remaining flight of a minimum-country loop. For two countries, that leaves at most eight discovery requests on a cold search. The actual allocation depends on matching observations and remaining capacity.

| Stage | Calls | Purpose |
| --- | ---: | --- |
| Worldwide Deals + six continental Explore queries | 7 | Broad initial geographic evidence |
| Up to two exact anchor listing checks | 2 | Reject nonmatching or insufficiently discounted listings early |
| Qualifying anchor seller verification | 1 | Confirm final anchor price and booking handoff |
| One internal flight and one homeward flight | 6 | Two calendars, two flight searches, two seller checks |
| Maximum | 16 | One complete two-country circuit if evidence and availability permit |

When the first history probe passes, one call may remain for another promising check. When the listings fail, reserve remaining calls for other promising anchors only when a complete circuit can still fit. Stop without quoting an ineligible full itinerary when further investigation cannot fit. If three destination countries are required, an additional internal flight would put the cold-cache allocation above 16 requests. Use compatible cached observations, a verified multi-city quote with an identifiable anchor cost, or a later explicitly approved search allocation. Never silently reduce a required country count. Once regional observations are warm, the saved discovery calls can fund more anchor probes, dates and complete three-country circuits. These allocations describe a possible policy, rather than a guaranteed number of live results or credits charged.

## Offline implementation and validation

The production private endpoint now invokes the anchor engine. The original complete-itinerary progressive engine and its previous benchmark remain available for historical comparison. Focused offline fixtures check source compatibility, missing comparisons, recalculated seller discounts, contradictory short-term history, baggage, seller repricing, early connecting-fare and journey-time rejection, six continental scans, cache expiry, progressive prefix retention, and the 16-request ceiling. The broad synthetic benchmark expansion is deferred until operator data confirms that the revised comparison fields and seller handoffs support genuinely qualifying anchors.

The first approved live evaluation should report explicit provider comparison fields and exact seller prices, the number of qualifying anchors and complete circuits, geographical coverage, absolute transportation costs, travel times, request allocation, and actual booking handoff behavior. The existing regression benchmarks remain relevant to their previous objective rather than establishing the new policy's success.

## Historical validation plan

No SerpApi calls were made during implementation. After the offline work is complete and the user approves a new budget, run a staged real experiment. Begin with a small set of compatible, high-discount archived gateway leads and verify the exact anchor history first. If there is no qualifying anchor, stop without purchasing a complete itinerary quotation. If an anchor qualifies, price at least one viable circuit through its return home within the approved overall allowance of at most 16 requests. Report the exact number of new calls and credits, the anchor evidence, complete transportation price, travel times, geographic coverage, and seller handoff/checkout evidence. An absence of qualifying anchors is a valid experiment outcome, and is evidence against the source or the proposed qualification policy.

The decision to release the anchor-first product depends on evidence of genuinely qualifying anchor fares and at least one complete, bookable, cost-competitive itinerary. The anchor-first policy produced a qualifying $489 circuit in the December 21 live experiment. The subsequent [persistent fare index and diversification](persistent-fare-index.md) are implemented and await separately approved live validation. The prior strict progressive policy remains in the offline benchmark path.
