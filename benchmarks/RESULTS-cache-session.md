# Request reuse across ten searches

## Decision

**24 requests per private search** with 200 monthly discovery slots. The [budget comparison](RESULTS-budget.md) found qualifying itineraries in 139 of 145 comparable eligible markets (95.9%) and in all 20 five-country markets. The default 2–3 country search verified trips in multiple areas in 13 of 20 markets at 24 requests. At 16, none of those searches verified trips in multiple areas.

## Session with verified ticket reuse

| Ceiling | Attempts before → after | Simulated credits before → after | Credits saved | Reused flight and seller lookups |
| ---: | ---: | ---: | ---: | ---: |
| 16 | 131 → 97 | 128 → 94 | 34 (26.6%) | 20 |
| 24 | 197 → 152 | 194 → 149 | 45 (23.2%) | 26 |
| 32 | 260 → 178 | 256 → 174 | 82 (32.0%) | 56 |

At 24, the session used **152 of 200 slots**, leaving 48. The 32-request setting left 22. The 24-request run used nine discovery calls, 43 calendars, 50 flight lookups and 50 seller lookups. Three calendar requests hit the simulated provider cache. The 24- and 32-request baselines used extra monthly headroom to measure demand before the reuse changes. At 32, the original monthly limit interrupted search seven.

| Minute | Search change | 16 attempts | 24 attempts | 32 attempts |
| ---: | --- | ---: | ---: | ---: |
| 0 | Jan, Anywhere, 14 nights, 2–3 countries | 13 | 22 | 31 |
| 1 | 12 nights | 12 | 20 | 15 |
| 2 | Exactly 3 countries | 14 | 17 | 21 |
| 3 | South America | 10 | 21 | 28 |
| 4 | $900 budget | 0 | 0 | 0 |
| 5 | March | 13 | 21 | 27 |
| 6 | 2–3 countries | 10 | 16 | 14 |
| 7 | 14 nights | 9 | 13 | 14 |
| 8 | Back to the original search | 0 | 0 | 0 |
| 12 | Repeat after quote expiry | 16 | 22 | 28 |

The $900 budget edit filtered fresh offers locally. At 32, this saved 26 calls and kept three previously verified itineraries. The earlier search found a fourth itinerary while checking new fares. The cheapest price stayed at $658. At all ceilings, the best price for each search matched its pre-change counterpart.

## Reproduction

Run `node benchmarks/cache-session.mjs` for the updated session and isolated cold controls. The harness uses a temporary directory, a simulated clock and a one-hour exact-query provider cache. The fixture has 12 discounted gateways across the Americas and Europe, constant directional fares, available sellers and different dated outbound prices for January and March. It checks returned itineraries, quote freshness, monthly reservations and each request ceiling. No live fare requests were made.

## Original audit

The original 16-request session used 131 attempts and 128 simulated credits. The 32-request session used 200 monthly slots by search seven. It could still return the original cached quote at minute eight, but the budget blocked fresh seller checks after expiration. With extra headroom the full session used 260 attempts and 256 simulated credits. Ten isolated cold searches at 32 used 289 attempts. The engine saved 45 discovery and calendar calls and spent 16 more on verification.

The original 32-request session repeated 98 of 202 flight and seller calls. Twenty occurred after the initial quote expired. The updated session repeated only those 20 expired lookups. Each reuse takes its original planning slot, preserving the search allowance for the same candidate sequence. The server checks the flight, baggage, fare conditions, seller and schedule again when assembling trips. The oldest verification determines expiry.

The [request ledger](../live-verify.mjs) reserves a slot before every provider call. [SerpApi's documented cache](https://serpapi.com/google-flights-api) provides free results for identical parameters within an hour. Provider hits still reserve local slots. Ticket lookups bypass the provider cache. The private index persists discovery and calendar observations only. These synthetic measurements describe one browsing pattern.
