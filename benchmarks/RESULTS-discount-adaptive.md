# Offline discovery strategy benchmark

## Experiment setup

No live provider requests were made. The benchmark replaces network access with a failing function and feeds both discovery strategies deterministic responses in process. The baseline is the frozen discovery policy immediately preceding the redesign. Both strategies use the same itinerary optimizer, seller verification and mandatory 35% complete-itinerary discount rule, including at least seven comparable historical observation dates and the typical-range condition.

The comparison includes seven targeted synthetic cases, 24 seeded synthetic fare markets evaluated at three request ceilings, a repeat-search cache experiment, and a partial replay of saved real discovery and booking observations. A qualifying route is a distinct complete route and set of dated legs that passes the actual quote and history validation. Multiple seller or booking options for the same dated route count once. Requests are simulated provider calls after compatible local cache reuse. These are offline scenario measurements, not estimates of live market success rates.

## Results

| Evaluation | Baseline qualifying routes | Adaptive qualifying routes | Baseline requests | Adaptive requests | Baseline searches with a deal | Adaptive searches with a deal |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Seven controlled cases | 4 | 7 | 95 | 96 | 3/7 | 6/7 |
| 24 seeded cases, 16-request ceiling | 10 | 43 | 338 | 383 | 10/24 | 24/24 |

Controlled scenarios yielded 4.21 to 7.29 qualifying routes per 100 simulated calls, a **1.73× increase**. In the seeded markets at the 16-request ceiling, the corresponding yield was 2.96 to 11.23 qualifying routes per 100 calls, a **3.79× increase**. The redesigned strategy used 45 more simulated requests across those 24 searches while remaining within each individual ceiling. No below-threshold seller quote entered the results.

### Controlled cases

Each strategy's column is qualifying dated routes / requests.

| Case | Request cap | Baseline | Adaptive |
| --- | ---: | ---: | ---: |
| discount signal versus cheapest gateway | 10 | 0 / 10 | 1 / 9 |
| missing return calendar | 12 | 1 / 12 | 1 / 9 |
| regional diversification after a weak first lead | 16 | 0 / 14 | 1 / 16 |
| control — broadly discounted market | 16 | 2 / 16 | 2 / 15 |
| control — ordinary prices only | 16 | 0 / 14 | 0 / 16 |
| split sellers with missing history | 16 | 0 / 14 | 1 / 16 |
| control — exact five countries | 16 | 1 / 15 | 1 / 15 |

The redesigned policy diversified the investigated gateways into two areas in the weak-first-lead case. It saved requests in the missing-return case while finding a different qualifying trip. The ordinary-fare control remained at zero qualifying trips. The five-country control still produced a qualifying five-destination loop under the 16-request cap.

### Request budget sensitivity

The same 24 generated markets were tested at each ceiling. The markets use fixed random seeds, a deterministic directional price model, varying historical discount factors and occasional unavailable return legs. The results at different ceilings are repeated measurements of the same markets.

| Cap per search | Baseline searches with a deal | Adaptive searches with a deal | Baseline qualifying routes / requests | Adaptive qualifying routes / requests |
| --- | ---: | ---: | ---: | ---: |
| 9 | 9/24 | 23/24 | 9 / 212 | 23 / 216 |
| 12 | 9/24 | 23/24 | 9 / 284 | 23 / 216 |
| 16 | 10/24 | 24/24 | 10 / 338 | 43 / 383 |

At the 12-request ceiling the adaptive strategy conserved the extra three calls when another complete route could not be priced. At 16 requests it could frequently evaluate another route in a different region.

### Compatible reuse

Two otherwise comparable Europe searches used successively narrower trip lengths (16 nights followed by 14). The second searched a calendar window contained within the first.

| Run | Baseline requests | Adaptive requests | Adaptive reuse hits | Baseline qualifying routes | Adaptive qualifying routes |
| --- | ---: | ---: | ---: | ---: | ---: |
| First | 16 | 15 | 0 | 2 | 2 |
| Second | 16 | 14 | 7 | 2 | 3 |

Seven compatible discovery/calendar results were reused on the second adaptive search. Seller checks were fresh. The strategy completed an additional qualifying itinerary while using fewer simulated provider calls.

## Archived observations

The replay uses stored observations from the December 19 Boston-to-anywhere experiments. The archive report retains gateway fares, selected dated fares, seller handoffs and historical aggregates. It does not retain all returned daily calendars or historical series, and there were no saved responses for most alternative airport pairs.

| Metric | Baseline | Adaptive |
| --- | ---: | ---: |
| Provider requests simulated | 13 | 11 |
| Route orders investigated | 2 | 8 |
| Gateway areas investigated | 1 | 6 |
| Archived responses unavailable | 2 | 8 |
| Complete seller quotes reproduced | 1 | 0 |
| Qualifying itineraries | 0 | 0 |

The baseline's first investigated order was BOS → SXM → AXA → BOS. The adaptive first order was BOS → AXA → SXM → BOS. The latter gave priority to Anguilla's reported outbound deal signal and attempted a wider geographic set. Most of its requested pairs are absent from the archive, so the replay could not verify their market prices. A missing archived response is an evidence gap and cannot establish that a flight is unavailable in the real market.

The earlier verified Saint Martin–Santo Domingo trip cost $430, with $505.13 mean historical transport cost over 60 shared observations and a 14.87% discount. It remains below the required threshold. Neither replay returned a qualifying deal. We do not infer improved real-world success from this incomplete archive.

## Strategy and limitations

- The redesigned ranking uses the discount-bearing gateway observation's own date and price, with its reported or implied comparison price. Estimated onward and return costs temper the signal. The ranking score is heuristic and has no authority to qualify a deal.
- After discovery, the policy reserves enough calls for a complete itinerary and seller quote, checks return calendars first, and re-ranks remaining candidates using observations, geography and reusable calendars. Separate-ticket checks stop when shared historical coverage cannot reach seven observations.
- Completed discovery and directional calendar responses are reusable for ten minutes in private server memory. Calendar reuse requires identical fare parameters and a covering date window. Exact dated offers are reused only within the current search. Partial overlapping calendar windows are not combined, and concurrent cache misses can still result in duplicate requests.
- The beam-limited route shortlist and heuristic return/internal costs can miss viable routes or a cheaper qualifying option. In the missing-return control, the baseline found a $330 qualifying itinerary and the redesigned policy found one at $555 while using fewer calls. In the five-country control, the prices were $700 and $740 respectively. More qualifying discoveries do not guarantee a lower minimum price in every search.
- Synthetic providers contain deliberately informative gateway discount signals and controlled failure modes. Their prices, historical series, route availability and successful booking handoffs are generated, so the high success rates do not establish expected live performance.
- The archive lacks raw daily history and responses for the wider routes investigated by the new policy. Real seller availability, provider timeouts, date-specific variance and separately priced ground transportation remain outside this offline evaluation. No live validation was performed.

## Reproducibility

Run `node benchmarks/run-discovery.mjs` from the project root. The benchmark reads local saved reports under `.fare-usage/discovery/experiments/` and writes [machine-readable results](results-discount-adaptive.json). If those private reports are absent, it records archive replay as unavailable while still running the controlled and seeded fixtures. The frozen baseline policy is in [baseline-discovery.mjs](baseline-discovery.mjs).
