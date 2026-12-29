# So… Where?

**So… Where?** finds affordable multi-country trips from Boston by comparing departure dates, destination orders, stay lengths and transportation modes.

The engineering challenge is to find an outbound flight **at least 35% below its typical fare** and verify every ticket through the return home in **at most 24 fare requests**.

[![Sample itinerary from Boston through Montego Bay and Nassau, with three individual tickets totaling $476](docs/sample-itinerary.png)](https://kendallh78.github.io/so-where/)

[**Try the interactive demo**](https://kendallh78.github.io/so-where/) · [![CI](https://github.com/kendallh78/so-where/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/kendallh78/so-where/actions/workflows/ci.yml)

The demo runs in your browser with sample fares. Choose **Anywhere** to compare five routes, expand a card to see each ticket, or use **What if…** to explore a change to your original constraints.

## Engineering results

| Check | Result |
| --- | ---: |
| Automated tests passed | 82 |
| Final held-out evaluation | 220 fresh synthetic markets · 660 market-budget pairs |
| Request prefixes preserved by both policies | 440 / 440 budget increases per policy |
| Comparisons with prior offers to retain | 9 / 9 anchor-first · 89 / 89 affordability-first |
| Cheapest trip retained in the sample results | 12 / 12 months |
| Fare requests per private discovery search | ≤ 24 |
| Fare requests from the public demo | 0 |

At 24 requests, the **country-based split** found qualifying trips in **159 of 165** eligible synthetic markets and matched the minimum in **106**. It found trips in all 20 five-country markets and all 20 separate four-country markets. [Request-budget analysis](benchmarks/RESULTS-budget.md)

## Architecture

```mermaid
flowchart TD
    UI["Trip search"] --> Sample["Browser · sample fares and schedules"]
    UI --> Private["Private server · confirmed live search"]
    Private --> Policy{"Requested countries"}
    Policy -->|2 or 2–3| Cost["Affordability-first"]
    Policy -->|3 or any range reaching 4 or 5| Anchor["Anchor-first"]
    Cost --> Deals["Deals-first discovery"]
    Anchor --> Deals
    Deals <--> Cache["Persistent fare index"]
    Deals <--> Provider["SerpApi · flights and seller quotes"]
    Deals --> Beam["Shortlist candidate routes"]
    Sample --> Planner["Optimize dates and stays"]
    Beam --> Planner
    Planner -->|Sample trips| Rank["Rank and group eligible trips"]
    Planner -->|Live itineraries| Verify["Verify all tickets and total"]
    Verify <--> Provider
    Verify --> Rank
    Rank --> Results["Trip cards and route map"]
```

## How the optimizer works

**Search the schedule.** The [planner](planner.mjs) uses dynamic programming to keep the cheapest partial itinerary for each arrival day, transport sequence, regional night balance and overnight status. A lower bound on the cost of remaining legs prunes schedules that would exceed the budget.

**Choose which routes to investigate.** The [private search](live-discovery.mjs) uses affordability-first for exactly two countries or a 2–3 range. It prioritizes estimated total cost and checks competing return fares. Exactly three countries and any range reaching four or five use anchor-first, which weighs outbound savings and travel time alongside cost. Both start with Google Flights Deals and can use Explore for onward destinations. [Beam search](discovery.mjs) keeps up to 48 partial routes per depth.

**Verify the price.** The [seller check](serpapi.mjs) compares the matching outbound quote with Google's typical fare for that flight. Each leg needs a seller price and booking handoff. The total includes every ticket, and the discount applies only to the outbound flight.

**Rank before selecting five cards.** [Best discoveries](site/discoveries.js) weighs total cost, outbound savings and travel time. For Anywhere, repeated regions incur a growing penalty. The cheapest eligible trip always stays in the results. Reversed routes share a card.

## Evaluation and trade-offs

- **Synthetic markets.** The [exhaustive reference](benchmarks/exhaustive-reference.mjs) evaluates the full simulated inventory without a request cap. Compared with anchor-first, the split found 11 additional markets and lost none at 16 requests. Of 120 shared successes, 49 were cheaper, 63 tied and eight cost more, by up to $237. [Paired results](benchmarks/paired-markets-holdout.csv)
- **Sample fares.** The January Anywhere search retained the $475 minimum and represented five subregions in five cards. All 12 monthly searches retained the minimum with zero reversed-route duplicates. [Sample tests](discoveries.test.mjs)
- **Historical live searches.** A January 2027 trip via Anguilla and Saint Martin totaled $489. The $196 outbound was 47% below Google's $373 comparison. A March search found no qualifying anchor. Both preceded the current Deals-first allocation. [Experiment records](docs/evaluation.md#historical-live-experiments)

The [earlier benchmark](docs/evaluation.md#historical-synthetic-benchmarks) required a 35% discount across the entire itinerary. Its results use a different qualification rule.

## Request budget and caching

A cold two-country search can spend eight requests on verification alone. The [request ledger](live-verify.mjs) counts failed attempts and shares identical concurrent lookups. Budget changes filter fresh quotes locally. Country changes retain eligible trips, and new schedules can reuse matching verified tickets until their original ten-minute expiry. The [persistent index](docs/persistent-fare-index.md) reuses discovery observations across restarts. Expired quotes require fresh seller evidence.

In a ten-search synthetic session, verified price reuse reduced simulated credits from 194 to 149 at the 24-request ceiling. The session used 152 of the 200 monthly discovery slots. [Session results](benchmarks/RESULTS-cache-session.md)

On every push and pull request, [GitHub Actions](.github/workflows/ci.yml) installs locked dependencies, then runs tests, benchmarks and the sample build in a network-disabled container without fare credentials or private data. Pages deploys the validated artifact from successful pushes to `main`.

## Limits

Boston is the fixed origin. Live discovery covers flights only. The demo also models buses, trains and ferries. Prices cover transportation only. A bounded search can miss a lower fare or run out of requests before verifying a longer trip. Seller prices may change at checkout.

[Evaluation and benchmark commands](docs/evaluation.md) · [Request accounting and cache rules](docs/persistent-fare-index.md) · [Anchor policy history](docs/anchor-flight-discovery-plan.md)
