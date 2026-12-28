# So… Where? · Original project plan

This document records the initial product goals, provider research and proposed trial. See the [README](../README.md) for the implemented architecture, current limits and evaluation results.

**Project 4 · Public travel app in discovery since December 14, 2026**

The local build includes flexible sample trip search, baggage and transport-budget filters, and private fare-driven discovery with SerpApi Explore, Deals, calendar, history, and seller checks. Private live discovery now requires a verified outbound anchor at least 35% below Google’s reported typical one-way fare, plus a complete seller-priced circuit within the selected budget. See the [anchor-first implementation plan](anchor-flight-discovery-plan.md). The first three-request international discovery comparison identified 68 unique airports, with 55 found through the regional query. [Run the app](../README.md)

Build a budget-friendly trip across multiple countries and get home on time. Start with a cheap flight from home or search from scratch. The planner can combine flights, buses, trains, ferries, and other supported services. It compares stop orders and flexible dates, then ranks feasible trips by the lowest observed cost across the full journey.

The starting idea is the flexible-dates, cheap-gateway strategy shared by Brooke Volpe. AirClub is a reference for spotting deals from a home airport and handing travelers off to book. This project adds the rest of the trip, including the return home, before ranking a deal. [Brooke Volpe’s travel clip](https://www.tiktok.com/@brooke_volpe/video/7580562703702297911) · [Written recap of the strategy](https://travel.yahoo.com/advice/travel-tips/articles/adventures-around-corner-google-personally-181043195.html) · [AirClub](https://airclub.co/)

## What travelers can do at launch

> I’m leaving from Boston and have 16–21 nights in January. I’d like to visit Thailand, Malaysia, and Vietnam, spend at least three nights in each country, and be back by January 31. Buses, trains, and ferries are fine if they save money. Avoid overnight journeys between stops.

1. **Search with as much detail as you have.** Type a request or use filters. Start from a saved or selected home airport. Dates, destination, duration, country count, minimum stay, and return deadline can be left open. Show the interpreted search settings and let the traveler adjust them or lock a destination, date, or stop order.
2. **Choose how to travel between countries.** Budget search includes supported flights, buses, trains, and ferries by default. Travelers can toggle individual modes, switch to flights only, set a maximum journey time between stops, or exclude overnight travel. Additional modes can enter the same search when a provider offers a usable route, schedule, and booking or boarding instructions.
3. **Build a multi-country loop around a deal.** Compare stop orders and transport options from departure through the return home. Validate local arrival times, minimum stays, terminal changes, and enough time for boarding and border formalities where applicable. For air legs, compare multi-city fares with separate tickets when both can be priced. Count stays in destination countries toward the requested country count.
4. **Compare prices and hand off to book.** Show door-to-door time and total transport cost in one currency, including known mandatory fees, requested luggage, and required transfers. Let travelers set a transport budget and show the gap when every priced option is above it. Compare a lower-cost mixed itinerary with the flight-only baseline under matching trip constraints and show the travel time trade-off. Identify any overnight stay a connection adds and include its cost when available. Clearly mark estimates and unpriced items, and keep incomplete totals out of the confirmed-price ranking. Show who sells each ticket and when the price was checked. If a fare changes, recheck and rerank while preserving locked stops or dates.
5. **Get alerts from a home airport.** Subscribe for a supported airport and travel window, open an alert to build a trip around the fare, and manage or cancel the subscription. Repeated scans power the feed and alerts. Recheck each deal before alerting and suppress duplicate alerts.
6. **Check routes with published schedules.** Use operator schedules to confirm a service is planned for that route and date, and to catch missed or seasonal connections. Cite the schedule when it changes the trip. Track schedules, fare quotes, and availability as separate pieces of evidence.

Initial searches cover one adult, with economy fares for flights. The planner takes a variable number of stops. Discovery will validate three-country trips first and test four- and five-country trips to establish reliable launch coverage. Publish the supported route lengths, airports, regions, and transport corridors based on those results. Boston is a trial origin. The app sends travelers to the seller to complete each purchase. Broader destination advice, such as finding warm beaches in January, can follow once there are reliable sources for those recommendations.

### Flexible search inputs

| What a traveler can say or select | How the app searches |
| --- | --- |
| “Two-week trip” | Target 14 days from leaving home to getting back. Use an editable 12–16 day range for a flexible request. Honor an exact duration if specified. |
| “Southwest Asia” | Search supported countries and gateways within Southwest Asia. Show the countries included so the traveler can edit the selection. Ask a focused question when a place name has multiple plausible interpretations that would produce different trips. |
| “Sometime in January” | Use the next January for departures unless the traveler supplies a year. The return can fall later unless the traveler says the entire trip must fit in January or gives a return deadline. |
| “Whenever” | Search for departures within the next six months by default. Show the editable window and the dates actually checked. Shortlist lower-cost options before spending live checks. |
| “Anywhere” | Compare supported regions from the traveler's home airport and choose country combinations that fit the rest of the request. Show the regions covered. |

The planner uses the same validated inputs whether a traveler types a request or selects filters. Fixed dates, excluded modes, and explicit deadlines are constraints. Flexible dates, regions, and trip length help generate candidates. When only a home airport is known, use supported regions and date windows to offer multi-country trip ideas with visible defaults. SerpApi Explore can supply destination leads by month over the next six months. The trip planner selects countries and prices the complete loop. [Explore API](https://serpapi.com/google-travel-explore-api)

## Discovery period

Use five working days from the first authenticated test to compare coverage, booking handoffs, and the cost of repeat searches. Keep the Boston loop through Phuket, Penang, and Ho Chi Minh City as a flight comparison. For the European mixed-mode case, test Boston → Lisbon → Madrid → Barcelona → Paris → Boston with three destination countries and multiple eligible land legs. Add a fourth and fifth country to trial loops to see how coverage and request cost change. These routes and the trial length are provisional.

### Target a $0 recurring fare-data budget

Use Aviasales cached fare calendars to find cheap flight gateways and dates. Add supported bus, rail, and ferry legs from their own sources, build candidate loops locally, and recheck the flight portions with SerpApi or a capped Apify run. Check other modes with the relevant operators or fare sources. Share scheduled scans across travelers looking at the same origin and date window, and spend fresh checks only on promising alerts. Show the age and verification status of observations by leg. Check the access terms and recurring cost of each transport source separately.

The budget applies to fare data. Measure hosting and alert delivery separately. At the live-check limit, keep saved trips and observed-price results accessible, show that fresh prices are temporarily unavailable, and hold alerts that still need a fresh check.

### What we know today

| Candidate | What the public docs support | What discovery needs to measure |
| --- | --- | --- |
| Aviasales Data API | Cached fares and price calendars. Travelpayouts documents price history and alerts under the Data API’s terms. An empty response can reflect missing cached observations. [Data API](https://support.travelpayouts.com/hc/en-us/articles/203956163-Aviasales-Data-API) · [Permitted uses](https://support.travelpayouts.com/hc/en-us/articles/41495884574866-Can-I-build-price-alerts-store-price-history-and-charge-for-a-service-based-on-the-Aviasales-Data-API) · [Coverage](https://support.travelpayouts.com/hc/en-us/articles/41495582315538-Why-does-the-Aviasales-Data-API-return-empty-data-or-a-price-different-from-search) | Feed for recurring deal scans and flexible-date candidate generation. Measure how often every leg of a potential loop has a usable observation and how often the leads survive a fresh check. |
| SerpApi | 250 searches per month on the free plan. Deals and Explore find gateway fares. Calendar prices date ranges for one-way and round-trip routes. Exact-date Flights and Booking Options price selected multi-city itineraries and return seller handoffs where available. Identical queries served from its one-hour cache are free. [Pricing](https://serpapi.com/pricing) · [Deals](https://serpapi.com/google-flights-deals-api) · [Explore](https://serpapi.com/google-travel-explore-api) · [Calendar](https://serpapi.com/google-flights-calendar-api) · [Flights](https://serpapi.com/google-flights-api) · [Booking options](https://serpapi.com/google-flights-booking-options) | First live check candidate and a way to fill individual calendar gaps. Measure the longest reliable trip, calls per checked loop, seller handoffs, and price freshness. |
| Apify | The free plan includes $5 in platform usage every month. The `kaix/google-flights-scraper` community Actor documents complete multi-city routes, result limits, and seller booking forms. [Free plan](https://apify.com/pricing) · [Actor](https://apify.com/kaix/google-flights-scraper) · [Run cost controls](https://docs.apify.com/integrations/integrate) | Second recurring option. Check the same loops, set per-run spending and result limits, and record actual charges, latency, and booking-link success. |
| Ignav and SearchApi.io | Ignav offers 1,000 one-time requests and supports up to four legs with a separate booking lookup. SearchApi.io offers 100 one-time searches and documents up to six legs through its Skyscanner engine. [Ignav FAQs](https://ignav.com/docs/faq) · [SearchApi.io pricing](https://www.searchapi.io/pricing) · [Skyscanner via SearchApi.io](https://www.searchapi.io/docs/skyscanner-flights-api) | Optional comparison data during discovery. Use recurring sources for the monthly capacity estimate. |
| `fli` | Useful for a prototype. Its v0.11.1 README lists native multi-city and booking options as unsupported by its search transport. [Transport support](https://github.com/punitarani/fli/blob/v0.11.1/README.md#search-transport) | Leave it out of the first provider comparison unless there is a specific gap it can answer. |

SerpApi can supply fare inputs and price selected itineraries. The planner still chooses countries, dates, and stop order, enforces minimum stays and the return deadline, and compares single and separate tickets. The app owns alert scheduling and delivery. Use the Google Flights Deals results as leads, and record whether the booking options provide a usable online handoff for the exact itinerary.

### Ground and ferry discovery

Use these operator and seller pages as reference cases. For each corridor, verify date-specific departures, the exact terminals, comparable fare totals, availability, and a usable booking handoff. Measure what we can query through permitted integrations and what can only be verified in the seller’s booking flow. Public schedules and route pages establish candidate coverage. They leave live inventory and repeatable quote access to be tested.

| Mode | Reference route | What to verify |
| --- | --- | --- |
| Bus | Lisbon → Madrid. [FlixBus](https://global.flixbus.com/bus-routes/bus-lisbon-madrid) | Compare the coach with the flight on the same dates, including terminal transfers and overnight arrivals. |
| Train | Barcelona → Paris. [SNCF Connect](https://www.sncf-connect.com/en-en/train/route/barcelona/paris) | Compare the train and flight by total cost and door-to-door time. Confirm which station and service the seller prices. |
| Ferry | Langkawi, Malaysia ↔ Koh Lipe, Thailand. [Telaga Terminal timetable](https://telagaterminal.com/ferry-trips.html) | Test sailing direction, season, local time zones, and a connection that misses the last scheduled boat. Include the transport needed to reach and leave each terminal. |

### Get API credentials

1. **Start with the SerpApi free plan.** Create an account and copy the key from **Your API Key**. Set it as `SERPAPI_API_KEY`. [Sign up](https://serpapi.com/users/sign_up) · [API key page](https://serpapi.com/manage-api-key)
2. **Get a Travelpayouts token.** Create an account, join the **Aviasales** partner program, then open **Profile → API token**. Set the token as `AVIASALES_API_TOKEN`. [Travelpayouts signup](https://www.travelpayouts.com/) · [Access for projects in development](https://support.travelpayouts.com/hc/en-us/articles/41495418175890-How-to-start-working-with-APIs-if-your-project-is-still-in-development) · [API token page](https://app.travelpayouts.com/profile/api-token)
3. **Add Apify for the comparison.** Create a free account. In Apify Console, go to **Settings → API & Integrations → Create a new token**. Set it as `APIFY_TOKEN`. [Apify signup](https://console.apify.com/sign-up) · [Token instructions](https://docs.apify.com/account/api-tokens)

Keep the credentials in a password manager and load them through the backend’s local or deployment secret settings. Use the setting names when discussing configuration in chat or documenting it in the repository.

### Five-day trial

| Day | Work | Evidence to keep |
| --- | --- | --- |
| 1 | Authenticate and run a cached fare calendar and a live four-leg itinerary through to a seller. Review provider terms for display, retention, and repeated scans before relying on those uses. | Working requests, displayed terms, actual quota usage, and the first seller check. |
| 2 | Run the Southeast Asia and Europe cases. Try both fixed dates and flexible requests such as a month, a two-week duration, or an open departure window. Compare mixed-mode search with flights only, and test longer loops with SerpApi and Apify. | Valid loops, dates and regions covered, fare and time differences by mode, and requests per checked loop. |
| 3 | Repeat a small set of searches. Check bus and rail fares and open seller handoffs, comparing the same services, currency, and luggage assumptions. | Price changes, broken or generic handoffs, estimated price age where available, and reasons for discrepancies. |
| 4 | Use the ferry timetable to label valid, missed, out-of-season, and ambiguous connections. Check that mode and overnight toggles filter each leg. Exercise an empty result, a timeout, and a vanished fare. | Expected outcomes for retrieval, schedule checks, and travel preferences, plus cases for retries, replanning, and recovery. |
| 5 | Resample a few high-value leads and review coverage and spend. Estimate monthly requests for on-demand search, scheduled scans, and fare rechecks. | Provider choice, supported launch routes, budget per search, projected monthly cost, and a scan cadence to test with pilot users. |

Record route, market, currency, date window, passenger and baggage assumptions, search time, legs returned, status, seller price at click-through, latency, and request count. Record a cached-lead miss, a provider failure, and a sold-out quote as distinct outcomes where the evidence supports that distinction.

An illustrative SerpApi budget is five searches to verify an exact-date flight-only loop through three countries. Budget one initial search, three selections to reach the final leg, and one booking lookup. Reserving 50 of 250 monthly credits for retries and alert checks leaves enough for about 40 such checks, or about 20 flight-only trip searches if each checks two finalists. This excludes additional separate-ticket checks and assumes cached fares cover the preliminary search. Mixed-mode quotes use separate sources with their own constraints. [SerpApi pricing](https://serpapi.com/pricing) · [Multi-city search flow](https://serpapi.com/google-flights-api)

**Discovery exit.** Choose a recurring setup once it repeatedly returns complete loops within the date and mode constraints, hands off to matching seller itineraries, and fits the $0 fare-data target at measured pilot volume. Verify which mixed-mode corridors can be priced and booked repeatedly, and publish that coverage. Price an equivalent flight-only trip manually in Google Flights for each pilot comparison, using the same origin, acceptable destinations, date window, stay requirements, and luggage. Compare both totals at the time of the check and record extra travel time and cases where flying is cheaper. Establish that permitted scans can surface leads for the feed and alerts and that a separate check catches stale fares.

**At the planning stage**, the provider comparison relied on public documentation. Later [live experiments](../README.md#historical-live-experiments) measured coverage and request costs. Checkout price agreement remains unverified.

## How it meets the original project goals

| Skill | What the project will demonstrate |
| --- | --- |
| Retrieval and context engineering | Ingest and version dated operator pages with source, route, direction, effective dates, and local time zone. Compare keyword, vector, and hybrid retrieval on labeled cases. Pass the most relevant evidence to the planner with citations and measure supported answers, missing evidence, and context cost. |
| Grounded RAG | Retrieve the timetable passage for a proposed ferry connection. Extract the schedule into typed fields, then let the planner validate the connection. Show a cited route change, an overnight stop, or an explicit unknown. Compare the same planner with and without retrieved evidence on valid, missed, and out-of-season cases. |
| Deterministic analytics | Model legs with a transport mode, terminals, local and absolute times, fare status, and transfers. Search a bounded set of routes, dates, and permitted modes, enforcing stays, transfer feasibility, and the return deadline. Compare the best observed mixed-mode total with a flight-only search and a cheapest-outbound-first baseline. |
| Agent orchestration and tool use | Parse trip requests into editable, typed preferences and constraints. Expose fare discovery, quote checks, and schedule retrieval as typed, read-only tools. Bound calls, retries, and elapsed time. Checkpoint candidates and evidence so a run can resume after a provider failure without losing completed work. Consider MCP if a tool needs to serve another client. |
| Reliability and evaluation | Replay fixture cases with expired fares, provider gaps, invalid routes, conflicting sources, and interrupted runs. Treat source text as untrusted data. Score price agreement, constraint satisfaction, citation support, appropriate unknowns, recovery, request count, and latency. |
| Full-stack delivery and operations | Ship a trip search UI and API with progress, quote timestamps, citations, and run traces. Deploy through CI, monitor failures and API spend, and use a small traveler pilot to turn one observed failure into a regression case. |

## Public launch criteria

- A traveler can open the deployed app, type a vague trip request or pick filters, review editable assumptions, and compare complete loops that return to a supported home airport. Validate region, month, duration, and open-date searches as well as exact selections. Test three-country trips and every longer trip length advertised at launch on multiple dates and routes with live fares, with a seller handoff for each required ticket.
- The live feed refreshes on a measured cadence. A pilot traveler can subscribe, receive an alert for a rechecked fare, build a complete trip from it, and unsubscribe. Expired deals and duplicate alerts are handled.
- A traveler can price a mixed-mode loop in supported coverage, reach the seller for each ticket, compare total cost and duration against a flight-only trip, and verify that disabling a mode removes it from new results. When a timetable changes the proposed route, the app cites the source and shows uncertainty for missing or expired evidence.
- A fare change, provider timeout, or interrupted search gives the traveler a useful status and a way to recover. Monitor availability, errors, search latency, and spending during the pilot.
- Publish evaluation results for full-loop pricing versus flight-only and cheapest-outbound baselines, seller price agreement, retrieval accuracy, recovery, latency, and request cost. Use pilot feedback to fix at least one observed issue before public release.
