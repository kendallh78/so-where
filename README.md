# So, Where?

**Away for less.**

A multi-country trip planner that searches for standout transport deals and builds a route back to Boston. It runs on Node 22 with no runtime dependencies. [Project plan](docs/project-plan.md)

[Open the app on GitHub Pages](https://kendallh78.github.io/so-where/)

## Run it

```sh
npm start
```

Open [the planner](http://127.0.0.1:4175). Select one or more broad regions or expand them to choose individual areas. **Anywhere** clears the geographic selection. The selected regions form the preferred area, and a request such as “visit both Europe and North Africa” requires a stop in each.

**Countries** defaults to **2–3**. Choose an inclusive range or an exact count. A trip request can set the same preference with phrases such as “2–4 countries” or “at least three countries.” The planner respects the minimum and limits the upper end to the stops supported by the selected regions and minimum stay.

**Include nearby stops** lets a loop add one destination outside the selected areas when a supported connection fits and most destination nights stay inside the selection. **Stay within selected regions** keeps all stops inside the selected areas. The initial cross-region flight links include Lisbon and Barcelona to Casablanca, Rome to Istanbul, Istanbul to Cairo, Mexico City to Guatemala City, Tokyo and Seoul to Ho Chi Minh City, and Sydney to Phuket. These links seed calendar searches with estimated flight blocks. Exact dates, times, and seller prices still come from live quotes. [Royal Air Maroc](https://www.royalairmaroc.com/en/flights-from-lisbon-to-casablanca) · [Turkish Airlines](https://www.turkishairlines.com/en/flights-from-istanbul-to-cairo) · [Avianca](https://www.avianca.com/mx/es/vuelos-desde-ciudad-de-mexico-a-ciudad-de-guatemala) · [Vietnam Airlines](https://www.vietnamairlines.com/en-kr/flights-from-seoul-to-ho-chi-minh-city) · [Singapore Airlines](https://www.singaporeair.com/en-au/flights-from-sydney-to-phuket)

The dotted world map stays full-width while you choose regions. Lime marks the selection and soft green dots identify nearby candidates with a supported connection. Search frames the supported gateways and opens the split results layout. Regional views use bundled public-domain [Natural Earth 1:110m country boundaries](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/). Routes connect the selected stops schematically.

## Deal rules

- A seller quote must be at least **35% below the recent average** from the provider’s price history for the itinerary. Use at least seven distinct observation dates in the preceding 90 days. When the provider supplies a typical range, the quote also has to be below its lower bound.
- A transport budget is a hard ceiling. A quote with insufficient comparable history, an ordinary price, or a total above the ceiling stays out of results.
- Choose **No bag**, **Carry-on**, or **Checked bag** in the toolbar. For a requested bag, show only a seller quote with an explicit included allowance for the itinerary. Separate-ticket offers and ambiguous or separately priced luggage stay out of bag-filtered results. Carry-on searches also use the flight provider’s bag filter. [Flight search parameters](https://serpapi.com/google-flights-api) · [Booking options](https://serpapi.com/google-flights-booking-options) · [Price history](https://serpapi.com/google-flights-price-insights)

## Check a live flight quote

Put `SERPAPI_API_KEY` in a local `.env` file, then run the server with that file.

```sh
node --env-file=.env server.mjs
```

The live flight search checks fare calendars for up to two shortlisted route orders. When eligible, an itinerary within the selection shares that shortlist with one that crosses a region boundary. A range favors comparing two different country counts when feasible, and the results show which counts were checked. **Next 3 months** and **Next 6 months** request the full rolling departure window. Other departure choices check up to four weeks. Calendar prices rank the candidate dates. A separate exact-date lookup retrieves seller quotes for the finalists. Searches with up to three countries use at most 18 provider calls before any identical-query cache hits. The UI shows the window requested and flags partial provider coverage. Live provider coverage and seller handoff still need testing with credentials. [Calendar API](https://serpapi.com/google-flights-calendar-api) · [Booking options](https://serpapi.com/google-flights-booking-options)

Live ground quotes, broad live date discovery, automated alerts, and indexed timetable retrieval are later parts of the project plan. Without live credentials, the app shows an empty deals list. Sample route and fare data stay in the planner’s working data and tests.

## Repository layout

- `site/` contains the site's HTML, CSS, browser JavaScript, and map assets.
- `server.mjs` runs the local preview. `server-core.mjs` serves the search API in Node and in the hosted app.
- `planner.mjs` handles trip planning, and `serpapi.mjs` checks fares from the server.
- `scripts/build-sites.mjs` bundles the hosted search API. It reads `SERPAPI_API_KEY` from the server environment.
- `scripts/build-pages.mjs` prepares the public interface for GitHub Pages. It takes an output directory and the HTTPS origin of the search API. The Pages build contains no API key.
- `planner.test.mjs` covers trip planning and fare checks using fixtures. `docs/project-plan.md` records the discovery plan.

## Verify

```sh
npm test
```

The tests run without a key and cover vague requests, country counts, transport filters, seasonal schedules, date constraints, and the SerpApi selection and booking flow with fixture responses.
