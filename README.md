# So… Where?

**So… Where?** is a multi-country travel discovery engine that combines dynamic programming, beam search and constraint-based optimization to find affordable trips from Boston.

The challenge is to find an outbound flight **at least 35% below its typical fare**, optimize the itinerary and verify every ticket through the return home within **24 external API requests**.

[![Sample itinerary from Boston through Montego Bay and Nassau, with three individual tickets totaling $476](docs/sample-itinerary.png)](https://kendallh78.github.io/so-where/)

[**Try the interactive demo**](https://kendallh78.github.io/so-where/) · [![CI](https://github.com/kendallh78/so-where/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/kendallh78/so-where/actions/workflows/ci.yml)

The demo runs in your browser with sample fares. Choose **Anywhere** to compare five routes, expand a card to see each ticket, or use **What if…** to explore a change to your original constraints.

## Engineering results

| Metric | Result |
| --- | ---: |
| Automated tests passing | 82 |
| Synthetic benchmark runs across five request budgets | 1,100 |
| Qualifying itinerary discovery rate | **96.4% (159/165)** |
| Exact cheapest itinerary discovery rate | **64.2% (106/165)** |
| Simulated API credit reduction through caching | **23.2%** |
| Maximum external requests per live search | 24 |
| Public demo API requests | 0 |

*At 24 requests, we measured both discovery rates across the 165 primary synthetic markets where the exhaustive reference found a qualifying trip. The credit reduction comes from a ten-search simulation.* [Request-budget analysis](benchmarks/RESULTS-budget.md) · [Caching results](benchmarks/RESULTS-cache-session.md)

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

We chose 24 requests after comparing 1,100 synthetic searches across five budgets. At 24, the engine found qualifying trips in all 20 five-country markets. With 32 requests, it found qualifying trips in two more markets overall, matched the cheapest fare in 12 more and verified trips in 1.23 geographic areas per market on average, up from 1.10. [Request-budget analysis](benchmarks/RESULTS-budget.md)

A cold two-country search can spend eight requests on verification alone. The [request ledger](live-verify.mjs) counts failed attempts and shares identical concurrent lookups. Budget changes filter fresh quotes locally. Country changes retain eligible trips, and new schedules can reuse matching verified tickets until their original ten-minute expiry. The [persistent index](docs/persistent-fare-index.md) reuses discovery observations across restarts. Expired quotes require fresh seller evidence.

In a ten-search synthetic session, reusing verified prices reduced simulated credits from 194 to 149 at the 24-request ceiling. That left 48 of 200 monthly request slots available, compared with 22 at the 32-request ceiling. [Session results](benchmarks/RESULTS-cache-session.md)

## Continuous integration and deployment

Every push and pull request triggers [GitHub Actions](.github/workflows/ci.yml). After installing locked dependencies, the pipeline runs validation in a network-isolated container without live API credentials or private fare data.

- Run all 82 automated tests.
- Compare search performance against recorded offline benchmarks.
- Check itinerary validity, price accuracy and request limits.
- Build and validate the sample-only portfolio.

After a successful push to `main`, GitHub Pages deploys the same artifact that passed validation.

## Limits

Boston is the fixed origin. Live discovery covers flights only. The demo also models buses, trains and ferries. Prices cover transportation only. A bounded search can miss a lower fare or run out of requests before verifying a longer trip. Seller prices may change at checkout.

[Evaluation and benchmark commands](docs/evaluation.md) · [Request accounting and cache rules](docs/persistent-fare-index.md) · [Anchor policy history](docs/anchor-flight-discovery-plan.md)
