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

The panel appears only when it finds a meaningful opportunity. The sample significance rules include savings of at least $25 and 3% against the comparable constrained optimum, an additional country with a modest transport-price premium, extra nights with at most $25 in additional transport, or at least six hours saved with a modest premium. The modest premium is 10% of the comparable trip price, bounded between $75 and $150. Transport costs exclude accommodation and other travel expenses. When there is no proactive proposal, the traveler can still ask a question about the selected itinerary.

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

## Planned deal rules

- A seller quote must be at least **35% below the recent average** from the provider’s price history for the itinerary. Use at least seven distinct observation dates in the preceding 90 days. When the provider supplies a typical range, the quote also has to be below its lower bound.
- A transport budget is a hard ceiling. A quote with insufficient comparable history, an ordinary price, or a total above the ceiling stays out of results.
- Choose **No bag**, **Carry-on**, or **Checked bag** in the toolbar. For a requested bag, show only a seller quote with an explicit included allowance for the itinerary. Separate-ticket offers and ambiguous or separately priced luggage stay out of bag-filtered results. Carry-on searches also use the flight provider’s bag filter. [Flight search parameters](https://serpapi.com/google-flights-api) · [Booking options](https://serpapi.com/google-flights-booking-options) · [Price history](https://serpapi.com/google-flights-price-insights)

## Check a live flight quote

For a dedicated live test, stop the preview and start the server with `--live` and `SERPAPI_API_KEY` in your local `.env`.

```sh
node --env-file=.env server.mjs --live
```

The portfolio and local preview calculate itineraries from sample fares. In private mode, select an all-flight itinerary with up to three destinations, open **View itinerary**, and confirm **Check current prices**. The verifier checks that itinerary's exact flights and dates and shows a seller quote when available. A quote can differ from the sample price. [Booking options](https://serpapi.com/google-flights-booking-options)

Private mode reserves at most five outbound requests per check and 25 per UTC calendar month for this checkout. Reservations persist under the Git-ignored `.fare-usage/` directory across server restarts. The allowance counts attempted provider requests conservatively, and identical checks within ten minutes reuse the previous result in the running server.

## Repository layout

- `site/` contains the site's HTML, CSS, browser JavaScript, and map assets.
- `server.mjs` runs the local preview. `server-core.mjs` serves sample results and accepts private fare checks when started in live mode.
- `planner.mjs` handles trip planning. `live-verify.mjs` budgets exact-date fare checks through `serpapi.mjs`.
- `constraint-alternatives.mjs` evaluates changes to search requirements, `alternatives.mjs` handles explicit itinerary questions, and `travel-evidence.mjs` retrieves the bundled operator evidence.
- `scripts/build-pages.mjs` takes an output directory and bundles the planner for GitHub Pages. The public site runs sample searches in the browser with zero provider calls.
- `planner.test.mjs` covers trip planning and fare checks using fixtures. `docs/project-plan.md` records the discovery plan.

## Verify

```sh
npm test
```

The tests run without a key and cover vague requests, country counts, transport filters, seasonal schedules, date constraints, itinerary alternatives, evidence retrieval, and the SerpApi selection and booking flow with fixture responses.
