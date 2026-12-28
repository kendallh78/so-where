# Persistent fare discovery and worldwide diversification

Implemented locally with no live fare requests. The private anchor-first engine still requires a matching seller price at least 35% below the provider's explicit comparison price, plus a complete eligible route and a valid seller handoff for every ticket.

## Private index

Live discovery and the live audit runner share `.fare-usage/discovery/index/`. The index stores a versioned, timestamped observation for each compatible provider query. It retains the airport, date, price, comparison, airline/stop conditions, and directional calendar fields the planner actually consumes. It also stores regional investigation timestamps and previously qualifying route/date/price hints. Seller booking tokens, raw booking responses, credentials, and independently unverified itineraries are excluded from the index.

Each snapshot is written to a private temporary file, atomically published under a unique name, and older versions of the same query are removed. Separate concurrent writers can publish independently, and a later read selects the most recent observation. The index refreshes its in-memory view when a search begins. The existing same-process in-flight request deduplication and filesystem reservation ceiling remain in place.

- `FARE_DISCOVERY_TTL_MS` defaults to six hours. `FARE_CALENDAR_TTL_MS` defaults to ten minutes. Freshness is measured from the provider observation time when supplied and otherwise from local receipt. Expired data is excluded from lookup. No scheduled paid refresh occurs.
- Exact query matches preserve origin, direction, currency, ticket type, passenger class/count, filters, and regional query scope. A wider one-way Deals date range or directional calendar can supply compatible narrower dates. Independently stored regional Deals rows can supply candidate leads across destination selections, subject to the current geography and fare conditions. Duration is absent from the one-way discovery query, so changing stay length can reuse observations while the planner recomputes feasible dated schedules.
- An explicit private API request may include `refreshFares: true` to bypass cached discovery/calendar observations and request fresh ones within the same 16-request limit. The audit runner accepts `--refresh` for that purpose. A refresh does not delete other regional entries.
- An explicitly repeated live search uses `exploreMore: true` through the existing confirmed live-search button. Compatible fresh observations are reused, still-valid prior quotes are retained, and remaining requests explore distinct routes. An ordinary identical API request continues to reuse its ten-minute verified-result cache. Expired or restarted searches can reprice previous route hints after matching the current qualifying anchor. Hints never constitute a current quote. Every newly returned itinerary requires fresh seller verification.

The index directory and accounting records are Git-ignored and outside `site/`, which is the public build input. The public portfolio continues to use sample fares.

## Worldwide ranking

Anywhere searches retain candidates per geographic subregion. Within each subregion the leading candidate balances estimated complete price, anchor dollar savings, percentage savings and estimated travel time. The global selection considers these regional leaders. Previously explored regions receive a bounded preference adjustment, with additional weight for regions where an itinerary has already qualified. A modest continuation preference helps finish a promising region rather than scatter its partial requests. The adjustment applies to every region equally and cannot override eligibility, the maximum request count, or the mandatory discount. No region is guaranteed a result.

The dollar-equivalent ranking heuristic is estimated total minus 0.45 times anchor dollar savings minus twice the anchor percentage discount, plus twice estimated travel hours. A region with a qualifying result receives a penalty of up to $320 (`min(320, 100 + 0.5 × estimated total)`), and a recently investigated or unsuccessful region receives up to $120 (`min(120, 0.25 × estimated total)`). The current unfinished region receives a $55 continuation preference. The values are transparent ranking parameters and may need calibration with future real observations. Targeted searches retain the existing cost-first behavior.

The [shared presentation ranking](../site/discoveries.js) groups reverse directions, keeps the cheapest trip in the initial five cards and increases the repeat-region penalty for Anywhere. Sample fares use the same score with zero savings terms. The sort control offers Best discoveries, Lowest price, Shortest travel time and, when verified comparisons are available, Biggest discount.

## Offline measurements

Reproduce with `node --test fare-cache.test.mjs anchor-discovery.test.mjs fare-accounting.test.mjs live-verify.test.mjs`. These are deterministic fixture responses. No additional synthetic market suite was generated.

### Worldwide two-region fixture

| Metric | Cold index | Reopened index, continue search |
| --- | ---: | ---: |
| New provider requests | 16 | 15 |
| New discovery requests | 7 | **0** |
| Reused observations | — | 8 |
| Previously validated trips retained | — | 1 |
| Newly qualifying itineraries | 1 | 2 |
| Displayed qualifying itineraries | 1 | **3** |
| Distinct anchor regions | 1 | **2** |

The cold search returned a $298 Caribbean itinerary. The continuation retained that result, found another Caribbean route at $307 and a Europe route at $426, and placed the European itinerary ahead of the second Caribbean result in Best discoveries. Seven discovery requests were avoided and the remaining budget was used predominantly for seller verification and additional route calendars. The continuation made one fewer total provider request while returning two additional verified itineraries. No result was synthesized from cached seller data.

### Targeted restart fixture

A two-country Europe search required ten provider requests with an empty index. A fresh engine instance with the persisted index required seven, including fresh anchor and ticket verification. It revalidated the prior itinerary from $426 to $432 after the simulated anchor seller price changed. That is **30% fewer total requests** in this fixture. A separately simulated repricing above the 35% anchor threshold correctly returned no qualifying trip. Explicit refresh bypassed stored discovery and calendars.

### Credit reconciliation

Independent local attempt reservations remain conservative. For an explicit private search the free provider account snapshot is collected before and after the fare activity, and an account-interval reconciliation record is persisted in `.fare-usage/discovery/accounting/`. A fixture with three reserved calls and two reported credits demonstrated the distinction between attempted requests and charged credits. A restart using only discovery-cache hits recorded zero new reservations and zero credit change. Overlapping intervals are flagged and must not be added together. Monthly renewal or unavailable balance evidence leaves the credit delta unknown. Reconciliation never refunds local reservations based on unsettled or global account figures.

## Remaining limitations before live validation

- The cached provider result is a finite set of leads. Narrowing a wider observation supplies compatible fares but may omit leads a fresh narrower query would return. Use the explicit refresh or later compatible discovery to widen available evidence.
- Cold-cache worldwide searches still need several discovery requests. Even warm searches require exact fresh seller lookups, so 16 calls may not suffice for longer trips or every qualifying anchor.
- The index can coordinate concurrent atomic storage operations across processes. In-flight provider deduplication is scoped to the running service instance; independent server processes can still issue identical paid calls.
- Distinct query files are retained until replaced or manually cleared, while expired records are excluded from active retrieval. Regional recency and route hints are bounded by discovery expiry. The in-memory estimate view is capped at 256 entries.
- The diversity coefficients were validated on focused offline examples. They are not calibrated on live worldwide fare distributions, and no region or price improvement is guaranteed. Prior qualifying offers retained in a search depend on their existing quote freshness; expired prices must be repriced.
- Provider-account deltas can include external searches or delayed billing, especially during overlapping activity. They cannot reliably identify the charged status of each individual request. Actual seller checkout prices and live request savings have not been tested for the persistent index.
