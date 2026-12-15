# So, Where?

**Away for less.**

A multi-country trip planner that searches for standout transport deals and builds a route back to Boston. It runs on Node 22 with no runtime dependencies. [Project plan](docs/project-plan.md)

[Open the app on GitHub Pages](https://kendallh78.github.io/so-where/)

## Run it

```sh
npm start
```

Open [the planner](http://127.0.0.1:4175). The region picker groups destinations under the Americas, Europe, Asia, Africa, and Oceania. Each choice searches a set of supported gateways and centers the map. Australia & New Zealand and North America currently support two destination countries per loop from Boston. Actual fare coverage depends on the provider returning qualifying prices.

The intro's dotted world map stays full-width while you choose a region. A ripple lights the existing dots within that region's illustrated outline. Search zooms to the supported gateways and opens the split results layout. Regional views use bundled public-domain [Natural Earth 1:110m country boundaries](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/). Routes connect the selected stops schematically.

## Deal rules

- A seller quote must be at least **35% below the recent average** from the provider’s price history for the itinerary. Use at least seven distinct observation dates in the preceding 90 days. When the provider supplies a typical range, the quote also has to be below its lower bound.
- A transport budget is a hard ceiling. A quote with insufficient comparable history, an ordinary price, or a total above the ceiling stays out of results.
- Choose **No bag**, **Carry-on**, or **Checked bag** in the toolbar. For a requested bag, show only a seller quote with an explicit included allowance for the itinerary. Separate-ticket offers and ambiguous or separately priced luggage stay out of bag-filtered results. Carry-on searches also use the flight provider’s bag filter. [Flight search parameters](https://serpapi.com/google-flights-api) · [Booking options](https://serpapi.com/google-flights-booking-options) · [Price history](https://serpapi.com/google-flights-price-insights)

## Check a live flight quote

Put `SERPAPI_API_KEY` in a local `.env` file, then run the server with that file.

```sh
node --env-file=.env server.mjs
```

The live flight search checks fare calendars for up to two shortlisted route orders across the first four weeks of the selected departure window. Calendar prices rank the candidate dates. A separate exact-date lookup retrieves seller quotes for the finalists. A three-country search uses at most 18 provider calls before any identical-query cache hits. The UI shows the window requested and flags partial provider coverage. Live provider coverage and seller handoff still need testing with credentials. [Calendar API](https://serpapi.com/google-flights-calendar-api) · [Booking options](https://serpapi.com/google-flights-booking-options)

Live ground quotes, broad live date discovery, automated alerts, and indexed timetable retrieval are later parts of the project plan. Without live credentials, the app shows an empty deals list. Sample route and fare data stay in the planner’s working data and tests.

## Repository layout

- `site/` contains the site's HTML, CSS, browser JavaScript, and map assets.
- `server.mjs` runs the local preview. `server-core.mjs` serves the search API in Node and in the hosted app.
- `planner.mjs` handles trip planning, and `serpapi.mjs` checks fares from the server.
- `scripts/build-sites.mjs` bundles the site and search API for hosting. The deployed app reads `SERPAPI_API_KEY` from its server environment.
- `scripts/build-pages.mjs` prepares the public interface for GitHub Pages. It takes an output directory and the HTTPS origin of the search API. The Pages build contains no API key.
- `planner.test.mjs` covers trip planning and fare checks using fixtures. `docs/project-plan.md` records the discovery plan.

## Verify

```sh
npm test
```

The tests run without a key and cover vague requests, country counts, transport filters, seasonal schedules, date constraints, and the SerpApi selection and booking flow with fixture responses.
