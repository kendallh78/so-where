# So, Where?

**Away for less.**

A multi-country trip planner that searches for standout transport deals and builds a route back to Boston. It runs on Node 22 with no runtime dependencies. [Project plan](docs/project-plan.md)

[Open the app on GitHub Pages](https://kendallh78.github.io/so-where/)

## Run it

```sh
npm start
```

Open [the local preview](http://127.0.0.1:4175) and click **Let’s find out** to see sample fares, routes, and itinerary details. Edit files in `site/` and refresh to see your changes. Preview searches use zero SerpApi credits, even with a key in your environment.

Select one or more broad regions or expand them to choose individual areas. **Anywhere** clears the geographic selection. The selected regions form the preferred area, and a request such as “visit both Europe and North Africa” requires a stop in each.

**Countries** defaults to **2–3**. Choose an inclusive range or an exact count. A trip request can set the same preference with phrases such as “2–4 countries” or “at least three countries.” The planner respects the minimum and limits the upper end to the stops supported by the selected regions and minimum stay.

**Include nearby stops** lets a loop add one destination outside the selected areas when a supported connection fits and most destination nights stay inside the selection. **Stay within selected regions** keeps all stops inside the selected areas. The initial cross-region flight links include Lisbon and Barcelona to Casablanca, Rome to Istanbul, Istanbul to Cairo, Mexico City to Guatemala City, Tokyo and Seoul to Ho Chi Minh City, and Sydney to Phuket. These links seed calendar searches with estimated flight blocks. Exact dates, times, and seller prices still come from live quotes. [Royal Air Maroc](https://www.royalairmaroc.com/en/flights-from-lisbon-to-casablanca) · [Turkish Airlines](https://www.turkishairlines.com/en/flights-from-istanbul-to-cairo) · [Avianca](https://www.avianca.com/mx/es/vuelos-desde-ciudad-de-mexico-a-ciudad-de-guatemala) · [Vietnam Airlines](https://www.vietnamairlines.com/en-kr/flights-from-seoul-to-ho-chi-minh-city) · [Singapore Airlines](https://www.singaporeair.com/en-au/flights-from-sydney-to-phuket)

The dotted world map stays full-width while you choose regions. Lime marks the selection and soft green dots identify nearby candidates with a supported connection. Search frames the supported gateways and opens the split results layout. Regional views use bundled public-domain [Natural Earth 1:110m country boundaries](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/). Routes connect the selected stops schematically.

## Worldwide sample coverage

The portfolio includes 48 destinations across all 14 subregions, with a local flight fare model based on approximate flight times and regional distances to supplement the original example fares. Illustrative date-dependent price factors and per-flight baggage fees allow comparison across departure windows, trip lengths and bag selections. The sample planner minimizes total transport cost across the permitted trip-length range, all eligible departure dates, stop orders, stay allocations and allowed transportation modes. Equal-cost options favor the requested trip length. All of these fares, connections and schedules are illustrative. The planner evaluates the supported departure windows against that model, including specific months, three- and six-month windows, and Whenever. Ground transport examples are limited to the curated connections. Requests may return no results when the constraints are infeasible.

Every catalog destination has a bundled AI-generated travel illustration. The trip thumbnails cycle through the selected stops without contacting an image service.

## What if…

The initial search optimizes within the chosen requirements. **What if…** tests constraint sensitivity by changing one requirement at a time: a neighboring departure month, a trip length outside the allowed range, more or fewer countries, nearby regions, overnight transport, excluded transportation modes or a specifically requested destination. Every proactive proposal must actually require the indicated constraint change. Other requirements, including baggage and the return deadline, remain in effect.

The panel appears only when it finds a meaningful opportunity. The sample significance rules include savings of at least $25 and 3% against the comparable constrained optimum, an additional country with a modest transport-price premium, extra nights with at most $25 in additional transport, or at least six hours saved with a modest premium. The modest premium is 10% of the comparable trip price, bounded between $75 and $150. Transport costs exclude accommodation and other travel expenses. Select a suggestion to compare the trips and ask a follow-up question.

Ask a follow-up question about a different month, duration, region, price or connection. Questions within the original constraints remain available for comparing explicitly requested options. Budget analysis first checks the original optimum, then explores individual relaxations, and only tests combinations of a different month and another requirement if the single changes fall short. Preview a proposed change on the map, accept it or keep your current trip, and undo accepted changes. The selected itinerary retains its revised requirements.

Ask whether the connections are realistic to retrieve dated, direction-specific operator evidence for the Lisbon–Barcelona bus, Barcelona–Paris train, and Phuket–Koh Lipe–Langkawi ferry connection. The source catalog distinguishes a published route or connection from exact ticket availability. Flights and other uncovered services report that their schedule evidence is unknown.

All investigations run on sample data and consume zero SerpApi credits. The portfolio uses an offline rule-based question parser to interpret supported itinerary requests and invokes the optimizer or retrieves bundled connection evidence.

### Sample evaluation

For a reproducible 14-night target (two nights of flexibility), three-country Europe search departing in January 2027, with a reference date of December 18, 2026, the cheapest sample loop costs $754. Earlier in development, the weekly date sampling and route shortlist returned $841.

| Request | Best tested sample outcome |
| --- | --- |
| Optimize within January and three countries | $754 |
| Stay under $800 | The initial itinerary already qualifies |
| Stay under $700 | $681, allowing two countries |
| Stay under $670 | $666, allowing February and two countries |

The tests compare the initial result against every feasible route and departure date in the fixture, and independently enumerate stay allocations for a smaller route. They verify that proactive suggestions actually violate an original preference and that tighter budgets trigger combined constraint investigations only when necessary. These are sample model outcomes.

## Live discovery deal rules

- The exact outbound anchor seller fare must be at least **35% below Google's reported typical fare** for the same one-way economy journey. Recalculate the discount using the provider's explicit comparison price and the matching current seller quote. A missing comparison price or nonmatching fare cannot receive the anchor badge. Google describes its comparison as a seasonally adjusted median of the cheapest fares over twelve months. The available shorter price history is separate supporting evidence. [Google Flights Deals methodology](https://support.google.com/travel/answer/16497283?hl=EN)
- Show only feasible, fully seller-priced transportation circuits containing a qualifying anchor, including the return home. A selected transport budget is a hard ceiling. The anchor badge applies only to that dated flight, and complete transportation is priced separately.
- Choose **No bag**, **Carry-on**, or **Checked bag** in the toolbar. Every requested allowance must be explicitly included in each eligible seller ticket. The anchor is quoted on the unfiltered comparison fare basis; its seller must confirm any requested baggage is included. Remaining carry-on searches use the provider’s bag filter. [Flight search parameters](https://serpapi.com/google-flights-api) · [Booking options](https://serpapi.com/google-flights-booking-options) · [Price history](https://serpapi.com/google-flights-price-insights)

## Check a live flight quote

For a dedicated live test, stop the preview and start the server with `--live` and `SERPAPI_API_KEY` in your local `.env`.

```sh
node --env-file=.env server.mjs --live
```

The portfolio and local preview calculate itineraries from sample fares. In private mode, click an all-flight trip with up to three destinations to expand it, then confirm **Check current prices**. The verifier checks that itinerary's exact flights and dates and shows a seller quote when available. A quote can differ from the sample price. [Booking options](https://serpapi.com/google-flights-booking-options)

Private mode reserves at most five outbound requests per check and 25 per UTC calendar month for this checkout. Reservations persist under the Git-ignored `.fare-usage/` directory across server restarts. The allowance counts attempted provider requests conservatively, and identical checks within ten minutes reuse the previous result in the running server.

## Discover real flight deals privately

**Describe your trip** fills in search settings, including required destinations. Choose **Apply to search** to review them without spending credits. **Let’s find out** always runs a sample search. In private mode, **Search live deals** is a separate button in the header and requires confirmation. Click a trip summary to expand or collapse the itinerary. **What if…** appears at the bottom right of the map when a sample trip has a useful alternative.

- **Discovery:** Google Flights Deals supplies one-way comparison prices. Worldwide searches begin with Deals, then prioritize continental Deals queries wherever qualifying anchor evidence is missing. Explore is used selectively in areas with promising dated anchors to find complementary destinations. Compatible snapshots from the private persistent index are reused for up to six hours by default. New discovery calls reserve enough of the 16-request budget to verify a minimum-country itinerary.
- **Anchor verification:** the engine checks the exact dated economy flight, rechecks the seller price against the Google comparison, and retains the matching ticket and booking handoff. Recent daily price observations support the evidence when available.
- **Planning:** the dated optimizer locks the verified anchor and searches affordable multi-country loops through its return home. It updates candidate priorities after each observed directional calendar, rejecting unavailable routes and connecting fares that dominate the estimated trip cost. Regional connecting flights must satisfy both the user’s travel-time limit and a geographic journey-time screening bound before further seller checks.
- **Verification:** each remaining ticket has a current eligible seller quote. The anchor is counted once in the complete transportation price. Greater search allowances extend the same investigation and retain verified alternatives. Repeated confirmed live searches can explore further while retaining quotes that remain valid. The interface shows the Google-attributed anchor discount, total transportation, actual geographic coverage and request count.

A private discovery search reserves at most **16** outbound attempts, with a separate allowance of **200** attempts per UTC calendar month. The existing 25-attempt monthly allowance for individual fare verification leaves another 25 of the 250 monthly provider searches outside the app's allowances. Identical discovery requests reuse the result for ten minutes. Reservations persist in the ignored `.fare-usage/discovery/` directory. Actual search coverage depends on the provider and the available request budget. Flight discovery accepts two to five countries and requires flights to be enabled. Cold discovery may lack enough requests for a longer loop. Compatible cached calendars can fund additional legs. Ground transport fares and schedules remain illustrative in sample search. Newly discovered airports use a city label when a bundled illustration is unavailable. [Explore API](https://serpapi.com/google-travel-explore-api) · [Deals API](https://serpapi.com/google-flights-deals-api) · [Calendar API](https://serpapi.com/google-flights-calendar-api)

### Persistent discovery index

The private `.fare-usage/discovery/index/` directory keeps compatible timestamped discovery and calendar observations, regional investigation history, and route hints across restarts. `FARE_DISCOVERY_TTL_MS` and `FARE_CALENDAR_TTL_MS` set the freshness periods (defaults six hours and ten minutes). Seller prices and handoffs require fresh verification on a new itinerary. A private request with `refreshFares: true` or the audit runner's `--refresh` flag explicitly bypasses stored observations. Repeated confirmed live searches can use `exploreMore: true` to investigate additional routes while retaining recent valid results. Account balance reconciliation is stored separately under the ignored private usage directory.

Anywhere searches prioritize regional candidates using affordable total cost, anchor percentage and dollar savings, travel time, and recently explored regions. The toolbar offers Best discoveries, Lowest price, and Biggest discount. See the [persistent-index implementation and offline measurements](docs/persistent-fare-index.md).

### Discovery experiment

On December 19, 2026, three real one-way searches departing Boston in January 2027 returned the following usable international airport coverage. Domestic United States airports were excluded.

| Query | Unique airports | Countries or territories | Additional airports |
| --- | ---: | ---: | ---: |
| Explore, anywhere | 10 | 3 | 10 |
| Explore, Europe | 55 | 23 | 55 |
| Flights Deals, anywhere | 4 | 4 | 3 |
| **Combined** | **68** | | **68** |

The worldwide Explore and Deals searches returned North American and Caribbean destinations. The targeted search provided previously unseen European and Middle Eastern gateways. Worldwide Deals added a $198 one-way lead to Anguilla at a reported 46% discount. These are historical discovery observations, separate from a verified complete-trip price.

Reproduce the comparison explicitly using up to three further requests:

```sh
node --env-file=.env scripts/compare-discovery.mjs --live
```

The comparison saves its report locally under `.fare-usage/discovery/experiments/`. Its gateway fares are dated leads and are subject to change.

### End-to-end validation (December 19, 2026)

A subsequent January search from Boston expanded regional coverage to 275 distinct international airports across 13 supported subregions. It ranked 1,750 loop candidates and investigated two with dated flight calendars. One route had no return fare. Boston → Saint Martin → Santo Domingo → Boston returned a $430 complete transportation price with three individual seller booking handoffs ($98, $173 and $159). The individual prices also appeared in exact-date one-way searches. The three price histories shared 60 daily observations, with a combined mean of $505.13, so the 14.87% discount failed the 35% qualification rule.

The experiment made 20 fare requests, two of which were cached, consuming 18 credits in total. It uncovered a provider response shape that exposes separately bookable tickets as `flight_1`, `flight_2` and subsequent fields. The verifier now handles that shape and can collect the separate-ticket price histories without re-querying seller offers. Checkout availability remains unverified.

An explicit, budgeted repeat of the continental and worldwide audit is available using:

```sh
node --env-file=.env scripts/audit-live-discovery.mjs --live
```

The current script runs a single anchor-first worldwide search with a 16-request ceiling and uses the free [account balance endpoint](https://serpapi.com/account-api). It preserves route rejection reasons, calendars, seller responses and historical price evidence in the ignored experiment directory.


Airport coordinates and time zones are from the MIT-licensed [airportsdata database](https://github.com/mborsetti/airportsdata), with region classification adapted from [UN M49](https://unstats.un.org/unsd/methodology/m49/overview/). The bundled license is in `data/airports.LICENSE`.

## Offline discovery strategy evaluation

The earlier complete-itinerary discovery engine prioritized estimated complete transportation cost, incorporating bounded discount signals and a reserve for complete seller quotation. It checks return feasibility first, re-ranks after calendar observations, and explores additional areas when the available evidence warrants it. Compatible, fresh discovery and covering one-way calendar responses are reused across private searches; exact seller verification stays fresh across searches. Its mandatory 35% complete-trip discount and historical coverage requirements remain the evaluation objective for the historical benchmarks. The current private live engine follows the [provider-attributed anchor qualification plan](docs/anchor-flight-discovery-plan.md).

Run the offline comparison with:

```sh
node benchmarks/run-discovery.mjs
```

The benchmark prohibits network calls, compares both frozen discovery policies with the affordability-first hybrid, and independently enumerates each simulated market to establish the cheapest qualifying itinerary. It exercises seven targeted cases and 120 deterministic markets (40 development, 80 held-out) at 9, 12 and 16 requests, and replays available observations from the saved real-world audit. See [measured results and limitations](benchmarks/RESULTS.md). The prior progressive policy follows fixed 9-, 12- and 16-request checkpoints and retains previously verified qualifying alternatives. Concurrent identical provider calls share one in-flight request, and explicit repeat searches after quote-cache expiry recheck the old itineraries within their new request allowance. The same markets can be used to compare the progressive policy against the frozen hybrid:

```sh
node benchmarks/run-discovery.mjs --progressive
```

See the [progressive benchmark](benchmarks/RESULTS-progressive.md) and [paired results](benchmarks/paired-markets-progressive.csv).

## Repository layout

- `site/` contains the site's HTML, CSS, browser JavaScript, and map assets.
- `server.mjs` runs the local preview. `server-core.mjs` serves sample results and accepts private discovery and fare checks when started in live mode.
- `planner.mjs` handles trip planning. `discovery.mjs` provides route ranking and the prior complete-trip discovery policy, `anchor-discovery.mjs` runs current anchor-first searches, and `live-verify.mjs` budgets provider calls through `serpapi.mjs`.
- `constraint-alternatives.mjs` evaluates changes to search requirements, `alternatives.mjs` handles explicit itinerary questions, and `travel-evidence.mjs` retrieves the bundled operator evidence.
- `scripts/build-pages.mjs` takes an output directory and bundles the planner for GitHub Pages. The public site runs sample searches in the browser with zero provider calls.
- `planner.test.mjs` covers trip planning and fare checks using fixtures. `docs/project-plan.md` records the discovery plan.

## Verify

```sh
npm test
```

The tests run without a key and cover vague requests, country counts, transport filters, seasonal schedules, date constraints, itinerary alternatives, evidence retrieval, fare discovery, coverage gaps, separate-ticket comparisons, and the SerpApi selection and booking flow with fixture responses.
