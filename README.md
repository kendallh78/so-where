# So… Where?

[![CI](https://github.com/kendallh78/so-where/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/kendallh78/so-where/actions/workflows/ci.yml) · [Try the sample portfolio](https://kendallh78.github.io/so-where/)

**Away for less.** So… Where? builds a multi-country trip from Boston and prices the return home. It compares departure dates, stop orders, stays and transport modes under a traveler's constraints. The private flight search spends a limited number of provider requests to find a discounted outbound flight and verify the rest of the journey.

| Mode | Data | What the price means |
| --- | --- | --- |
| Portfolio and default local preview | Bundled sample fares and schedules | Illustrative transport total. Booking buttons preview the handoff. |
| Private **Check current prices** | Exact flights for a selected sample itinerary | A seller quote when available. This check has its own budget. |
| Private **Search live deals** | Google Flights Deals, Explore, calendars, flights and booking options via SerpApi | A seller-priced round trip with a verified outbound discount of at least 35%. |

## Run locally

Use Node.js 22 and npm. There are no production package dependencies. The static build uses esbuild.

```sh
npm ci
npm start
```

Open [localhost:4175](http://127.0.0.1:4175/) and choose **Let’s find out**. The default search covers anywhere, 2–3 countries and 14 nights with two nights of flexibility. **Describe your trip** translates supported phrases into editable filters using a local parser.

Live access requires a separate server launch with `--live` and a private `SERPAPI_API_KEY`. The live controls require confirmation. Normal searches, the portfolio and **What if…** use sample data even when a key exists. Keep credentials and the `.fare-usage/` directory outside the published site.

## Architecture

```mermaid
flowchart TD
    UI["Browser · search, map and itinerary cards"]
    UI -->|GitHub Pages| Bundle["sample-api.js · browser bundle"]
    UI -->|Local preview| Server["server-core.mjs · local API"]
    Bundle --> Samples["sample-trips.mjs · sample search"]
    Server --> Samples
    Samples --> Planner["planner.mjs · route and schedule optimization"]
    Samples --> Alternatives["What if… · constraint changes and operator evidence"]
    Alternatives --> Planner
    Server -->|Confirmed private search| Budget["live-verify.mjs · request limits and reuse"]
    Budget --> Discovery["anchor-discovery.mjs · candidate selection"]
    Discovery <--> Index["fare-cache.mjs · private observation index"]
    Discovery --> Planner
    Discovery --> Provider["serpapi.mjs · fare and seller checks"]
    Budget -->|Individual price check| Provider
    Provider --> Fares["SerpApi · Google Flights and Travel"]
    Planner --> Results["Eligible itineraries"]
    Discovery --> Results
    Results --> Cards["site/discoveries.js · ranking and grouping"]
    Cards --> UI
```

The [Pages builder](scripts/build-pages.mjs) copies `site/`, bundles the sample entry point and marks the HTML as sample mode. The browser uses the bundle for settings, searches and alternatives. The local server exposes private endpoints only when explicitly configured.

## How the optimizer works

### Sample search

[The planner](planner.mjs) generates ordered loops through the supported catalog of 48 destinations in 14 subregions. It checks all eligible departures in the requested window, including rolling three- and six-month windows. A required stop, minimum stay, return deadline, baggage choice, transport budget or mode restriction can eliminate a candidate. With nearby destinations enabled, a loop can add one supported outside stop if most destination nights remain in the selected regions.

For each route and departure, a dynamic program expands feasible legs and stay lengths. It keeps the cheapest partial schedule for each combination of arrival day, transport sequence, regional night balance and overnight status. A lower bound on the remaining legs prunes schedules that would exceed the price ceiling. Local timestamps are converted through the airports’ time zones. Equal totals favor the requested duration.

The planner retains the best schedule per route and mode sequence. The sample search passes that pool to the ranking step before limiting the display to five cards. The bundled fare model varies flight prices by date, trip length and baggage. Bus, train and ferry examples use curated connections.

### Private flight discovery

1. **Find candidates.** [Anchor discovery](anchor-discovery.mjs) starts with one-way Google Flights Deals and compatible regional observations. It prioritizes continental Deals queries where qualifying evidence is missing. Explore supplies potential onward destinations in promising regions. The engine filters out domestic airports and dates outside the requested window.
2. **Verify the outbound flight.** [Seller verification](serpapi.mjs) requires a positive provider comparison price and a matching dated one-way economy fare for one adult in USD. It checks airline and stop count when supplied, rejects mismatched fare conditions and requires an eligible seller handoff. The seller price must be at most 65% of the comparison price. A requested bag must be confirmed on the ticket.
3. **Build a complete loop.** [Route generation](discovery.mjs) retains up to 48 partial routes per depth, combining low-cost and discount-aware candidates. The search checks return calendars early, updates estimates as prices arrive and fixes the verified outbound leg in the dated planner. An internal fare above twice its estimate and more than half the projected total can eliminate the route. Internal flights must fit the user's time limit and the larger of 12 hours or three times the estimated flight time.
4. **Price the full journey.** Every remaining flight needs a seller quote and booking handoff. The engine rechecks the schedule, budget and baggage, counts the anchor once and includes the return. Separate tickets carry a warning. A search can finish with zero qualifying trips.

The discount is `(Google typical fare − verified outbound fare) / Google typical fare`. The badge rounds down to a whole percentage. Google describes a comparison using the median of the cheapest fares over the preceding year for similar trips. Shorter observed price history is supporting evidence. [Google’s comparison method](https://support.google.com/travel/answer/16497283?hl=EN) · [Deals fields](https://serpapi.com/google-flights-deals-api)

### Ranking and presentation

[Best discoveries](site/discoveries.js) balances total transport cost, outbound savings and travel time. A lower score wins.

```text
score = total − 0.45 × outbound savings in USD − 200 × discount fraction + 2 × travel hours
```

The savings terms are zero when a comparison is missing. For **Anywhere**, repeated subregions incur a growing penalty. Overlapping destinations add another penalty. The result set retains the cheapest qualifying trip, and opposite directions share a card. **Lowest price** and **Shortest travel time** rank the eligible pool directly. **Biggest discount** appears when verified comparisons are available.

**What if…** explores changes beyond the initial constraints. It compares a proposal with the corresponding constrained optimum and surfaces meaningful changes, such as savings of at least $25 and 3%. Budget questions test single changes before combining a different month with another constraint. The [evidence catalog](travel-evidence.mjs) distinguishes published connections from unknown or seasonal schedules.

## Request budget and caching

| Operation | Limit | Reuse |
| --- | --- | --- |
| Private discovery | 16 fare attempts per search, 200 per UTC month | Identical results for ten minutes. Explicit continuation can retain valid offers. |
| Individual price check | 5 attempts per check, 25 per UTC month | Identical checks for ten minutes in the same process. |
| Portfolio, sample preview, tests and CI | 0 fare attempts | Bundled data or deterministic fixtures. |

[Budget enforcement](live-verify.mjs) reserves a monthly slot before each new provider attempt, including failures. Identical concurrent lookups share an in-flight request within a process. A minimum two-country loop reserves two outbound lookups and three calls for each remaining leg, eight in total. The rest of the allowance funds discovery and additional candidates. The search records progress at 9, 12 and 16 requests.

The [private index](docs/persistent-fare-index.md) persists timestamped discovery observations, directional calendars and route hints. `FARE_DISCOVERY_TTL_MS` defaults to six hours and `FARE_CALENDAR_TTL_MS` to ten minutes. Reuse requires compatible fare parameters and covering date ranges. A changed stay length can reuse one-way discovery while the planner recomputes the schedule. `refreshFares: true` bypasses stored estimates. A restart or expired quote requires new seller evidence.

[Credit reconciliation](fare-accounting.mjs) compares local reservations with provider account balances before and after the search. Overlapping activity, delayed billing and monthly renewal can make the account delta ambiguous. The ledger keeps the original reservations.

## Evaluation

### Sample data

With a reference date of December 18, 2026, the January 2027 Europe search for three countries and 14 ± 2 nights returned **$754** for Boston → Lisbon → Barcelona → Paris → Boston, using flights, bus and train. The earlier weekly date shortlist returned $841. The $800 target already fits. Reaching $700 required reducing the trip to two countries ($681). Reaching $670 required two countries and a February departure ($666). [Schedule and counterfactual tests](alternatives.test.mjs)

For Anywhere, the January sample contained 645 travel options. The five cheapest options shared three Caribbean destinations. The current selection retained the $475 minimum and represented five subregions across five cards. A 12-month sample sweep retained the cheapest trip in every month with zero reverse duplicates. [Discovery tests](discoveries.test.mjs)

### Synthetic benchmarks

The historical benchmark compares four policies under a **35% complete-itinerary discount** rule. It requires at least seven shared historical dates and checks the typical price range. The current private search uses the outbound anchor rule described above. Its evidence comes from [focused offline tests](anchor-discovery.test.mjs) and the live observations below.

The [fixture generator](benchmarks/fixtures.mjs) supplies seven controls, 40 development seeds (1000–1039) and 80 evaluation seeds (7000–7079). The [independent reference](benchmarks/exhaustive-reference.mjs) enumerates feasible route orders and schedules in each finite market. Each strategy sees the same simulated offers at 9, 12 and 16 requests. The progressive comparison reuses the earlier evaluation cohort.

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

The focused anchor fixture returned one Caribbean trip on a cold search. Reopening the index saved seven discovery requests and retained that trip while adding two more, including a European route. A separate restart fixture reduced total requests from ten to seven and repriced the seller quote from $426 to $432. [Cache measurements](docs/persistent-fare-index.md)

[Adaptive report](benchmarks/RESULTS-discount-adaptive.md) · [Hybrid report](benchmarks/RESULTS.md) · [Progressive report](benchmarks/RESULTS-progressive.md) · [Paired market data](benchmarks/paired-markets-progressive.csv)

### Historical live experiments

These Boston searches used different discovery scopes and qualification rules. Credits are historical account observations. The table includes the separate history follow-up in the first experiment. No checkout or purchase was verified.

| Experiment | Gateways | Attempts / credits | Outcome |
| --- | ---: | ---: | --- |
| Dec 19, 2026 · January 2027 · complete-trip rule | 275 | 20 / 18 | $430 via Saint Martin and Santo Domingo. The 60-day mean was $505.13, so 14.87% failed the threshold. |
| Dec 20 · January · progressive | 13 | 16 / 14 | Two complete quotes, cheapest $515. Insufficient historical evidence to qualify. |
| Dec 21 · January · anchor-first | 344 | 16 / 13 | One $489 itinerary via Anguilla and Saint Martin. The $196 outbound against Google's $373 comparison qualified at 47%. The other tickets cost $93 and $200. |
| Dec 22 · March 2027 · cold index | 223 | 8 / 7 | No qualifying anchor or complete quote. The targeted North America Deals query returned 77 of 88 rows outside the requested month. |

An earlier discovery comparison found 68 distinct airports in three searches, including 55 from a targeted Europe query. The March audit used a previous allocation with six Explore queries. The current Deals-first allocation has offline coverage, and its live yield remains unknown. The [partial archive replay](benchmarks/RESULTS.md#cache-reuse-and-partial-real-data-replay) lacks many alternate fares and raw history series. Missing records limit what the replay can establish.

## Reproduce the checks

```sh
npm ci
npm test
npm run benchmark:check
out=$(mktemp -d)
node scripts/build-pages.mjs "$out"
node scripts/verify-pages.mjs "$out"
```

The regression command checks both comparisons against recorded per-market measurements, summary statistics and reuse results. It skips private archive replay and leaves the baselines untouched. Historical offers are compared by route, price, seller, departure timestamp, arrival date, flight numbers and ticket type. Local arrival clocks can differ across time-zone database versions. Each run still checks exact times and elapsed durations against the fixture and compares full offer identities across budgets.

To generate new JSON and CSV reports in a separate directory, use the commands below. These report runs can also replay existing local archives when available.

```sh
reports=$(mktemp -d)
node benchmarks/run-discovery.mjs --output-dir="$reports"
node benchmarks/run-discovery.mjs --progressive --output-dir="$reports"
```

[GitHub Actions](.github/workflows/ci.yml) validates every push and pull request. Dependency installation uses the lockfile. The test suite, benchmarks, static build and bundle check run in a network-disabled Node container with a read-only checkout, no fare credentials and no private data mount. Only a successful push to `main` uploads the validated sample artifact. The Pages job deploys that artifact directly, with no second build.

## Limitations and sources

- Boston is the fixed origin. Sample schedules and prices are illustrative. Live discovery covers flights only. Accommodation, meals and local expenses are outside the totals.
- A bounded route shortlist, missing calendars, expensive connections and scarce seller evidence can hide a cheaper trip. A cache hit can also omit leads that a new query would surface. The 16-request ceiling can leave longer loops unverified.
- The exhaustive reference establishes an optimum only in its simulated markets. The live experiments are sparse, and seller handoffs can expire or change price.
- Airport coordinates and time zones come from [airportsdata](https://github.com/mborsetti/airportsdata) ([license](data/airports.LICENSE)). Regions use [UN M49](https://unstats.un.org/unsd/methodology/m49/overview/). The map uses [Natural Earth boundaries](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/). Destination illustrations are AI-generated.

[Original product research](docs/project-plan.md) · [Anchor policy history](docs/anchor-flight-discovery-plan.md) · [Persistent index details](docs/persistent-fare-index.md)
