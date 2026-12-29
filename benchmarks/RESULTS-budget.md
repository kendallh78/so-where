# Request-budget sensitivity

The final hybrid ran at five ceilings on the existing 200 primary markets and 20 separate four-country markets. Each run started with a cold cache. The [offline harness](budget-sensitivity.mjs) changes only the shared request ceiling in temporary copies. The results informed the choice of 24 as the live default. No fare API requests were made.

All 220 baseline runs matched the saved 16-request results, including dated offers, request counts and geographic coverage. All 1,100 runs stayed within their cap and passed the independent itinerary and price checks. [Per-market results](paired-markets-budget.csv)

## Comparable searches

The comparison excludes five-country requests to match the earlier price analysis. Of 180 markets, 145 had a qualifying itinerary in the exhaustive reference. Exact and within-$25 rates use those 145 markets, including misses. The mean premium uses only successful searches. Geographic coverage averages across all 180 markets, including markets without a qualifying trip. Discovered areas are observed destination subregions. Verified areas count distinct outbound subregions with complete qualifying trips.

| Cap | Found | Exact | Within $25 | Mean premium | Discovered areas | Verified areas | Mean requests |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 16 | 131 | 86 (59.3%) | 100 (69.0%) | 6.60% · $26.81 | 2.55 | 0.73 | 12.64 |
| 20 | 134 | 93 (64.1%) | 104 (71.7%) | 6.07% · $25.13 | 2.57 | 1.00 | 15.51 |
| 24 | 139 | 101 (69.7%) | 111 (76.6%) | 6.02% · $25.10 | 2.57 | 1.11 | 18.46 |
| 32 | 141 | 113 (77.9%) | 118 (81.4%) | 4.22% · $17.97 | 2.57 | 1.26 | 24.30 |
| 48 | 144 | 121 (83.4%) | 123 (84.8%) | 4.29% · $18.61 | 2.57 | 1.42 | 34.99 |

The number of markets with verified trips in multiple areas rose from 0 to 46, 61, 78 and 91. Between 32 and 48, the engine used 1,925 more simulated requests for eight more exact minima. Twenty prices improved and none worsened. Three new successes entered the mean, which rose slightly. Eight successful searches still exceeded the minimum by more than 25% at 48.

## Default 2–3 country searches

All 20 markets produced a qualifying trip at every ceiling. The sample is small and the 16-request results were all two-country trips.

| Cap | Exact | Within $25 | Mean premium | Discovered areas | Verified areas | Mean requests |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 16 | 10 | 13 | 9.85% · $35.35 | 2.70 | 1.00 | 15.15 |
| 20 | 10 | 13 | 9.19% · $32.80 | 2.70 | 1.60 | 18.50 |
| 24 | 11 | 13 | 8.94% · $32.20 | 2.70 | 1.65 | 21.75 |
| 32 | 14 | 15 | 6.68% · $23.45 | 2.70 | 1.95 | 30.05 |
| 48 | 14 | 15 | 5.79% · $20.35 | 2.70 | 2.00 | 45.40 |

At 20 requests, 12 markets had verified offers from multiple areas. At 32 and 48, 15 did. The default search gained no additional exact or within-$25 results beyond 32.

## Longer trips and the full cohort

The 20 five-country markets are part of the primary cohort. The separate 20 four-country markets sit outside it. Both samples use single-region searches, so each had one discovered area per market at every ceiling.

| Cap | All primary found / 165 | Exact / 165 | Within $25 / 165 | Mean premium | Discovered areas | Verified areas | Four-country found / 20 | Five-country found / 20 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 16 | 131 | 86 | 100 | 6.60% | 2.40 | 0.66 | 19 | 0 |
| 20 | 154 | 93 | 106 | 7.67% | 2.41 | 1.00 | 20 | 20 |
| 24 | 159 | 106 | 118 | 6.99% | 2.41 | 1.10 | 20 | 20 |
| 32 | 161 | 118 | 126 | 5.08% | 2.41 | 1.23 | 20 | 20 |
| 48 | 164 | 127 | 133 | 4.86% | 2.41 | 1.38 | 20 | 20 |

The 20 newly feasible five-country searches averaged 18.40% above the minimum at 20 requests. At 48, that premium fell to 8.97%, with six exact matches and ten within $25. The four-country sample reached five exact matches and 12 within $25 at 48.

## Regressions

Changing the planning ceiling changes allocation from the first request. These runs measure independent searches with different ceilings. The existing progressive checks cover budget increases within a fixed planning ceiling.

| Increase | Lost results in 200 primary markets | Higher prices among shared successes | Lower prices among shared successes |
| --- | ---: | ---: | ---: |
| 16 → 20 | 1 | 5 | 9 |
| 20 → 24 | 0 | 6 | 18 |
| 24 → 32 | 1 | 2 | 25 |
| 32 → 48 | 0 | 0 | 20 |

Market 2237975635 lost a $710 itinerary at 20. Market 4052179476 lost a $1,453 itinerary at 32. Both recovered by 48. Market 3353733686 remained undiscovered at 48 despite a $312 qualifying minimum.

Reproduce with `node benchmarks/budget-sensitivity.mjs`. The script regenerates the CSV from the frozen synthetic fixtures.
