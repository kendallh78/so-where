import test from 'node:test';
import assert from 'node:assert/strict';
import { compareDiscovery, discoverTrips } from './discovery.mjs';
import { createTripApi } from './server-core.mjs';
import { createFareCache, fareKey } from './fare-cache.mjs';
import { checkSeparateTicketHistory } from './serpapi.mjs';
import { cases, generatedMarket, fixtureProvider, referenceDate } from './benchmarks/fixtures.mjs';
import { shift } from './planner.mjs';

const now = '2026-12-19';
const search = { region: 'Europe', month: 1, duration: 14, countries: 3, modes: ['Flight'] };
const date = '2027-01-07';
const leads = [
  { arrival_airport_code: 'KEF', outbound_date: date, price: 80, flight_duration: 330, discount_percentage: 50 },
  { arrival_airport_code: 'DUB', outbound_date: date, price: 120, flight_duration: 390 },
  { arrival_airport_code: 'LHR', outbound_date: date, price: 150, flight_duration: 410 },
  { arrival_airport_code: 'STN', outbound_date: date, price: 160, flight_duration: 420 },
  { arrival_airport_code: 'MIA', outbound_date: date, price: 20, flight_duration: 180 },
];
const history = Array.from({ length: 8 }, (_, i) => [Date.parse(shift(now, -i - 1)) / 1000, 1000]);

function fixture(calls, { discount = true, total = 600, noCalendars = false, separateHistory = true } = {}) {
  return async parameters => {
    calls.push(parameters);
    if (parameters.engine === 'google_flights_deals') return { deals: leads };
    if (parameters.engine === 'google_travel_explore') return { destinations: [
      { destination_airport: { code: 'DUB' }, start_date: date, flight_price: 105, flight_duration: 390 },
      { destination_airport: { code: 'OSL' }, start_date: date, flight_price: 110, flight_duration: 420 },
      { destination_airport: { code: 'SFO' }, start_date: date, flight_price: 40, flight_duration: 300 },
    ] };
    if (parameters.engine === 'google_flights_calendar') {
      const prices = [];
      if (!noCalendars) {
        for (let day = parameters.date_range_start; day <= parameters.date_range_end; day = shift(day, 1)) {
          prices.push({ outbound_date: day, price: parameters.departure_id === 'BOS' && day !== date ? 300 : 65 });
        }
      }
      return { prices };
    }
    if (parameters.booking_token) return { booking_options: [{ together: { price: parameters.type === 2 ? 100 : total, booking_request: { url: 'https://www.google.com/travel/clk/f' } } }] };
    const index = Number(parameters.departure_token ?? 0);
    const leg = parameters.type === 2 ? { departure_id: parameters.departure_id, arrival_id: parameters.arrival_id, date: parameters.outbound_date }
      : JSON.parse(parameters.multi_city_json)[index];
    const prices = parameters.type === 2 ? history.map(([time]) => [time, 300]) : history;
    return {
      ...(discount && (parameters.type !== 2 || separateHistory) ? { price_insights: { price_history: prices, typical_price_range: parameters.type === 2 ? [200, 450] : [800, 1300] } } : {}),
      best_flights: [{
        total_duration: 540, departure_token: String(index + 1), booking_token: 'fixture',
        flights: [{ departure_airport: { id: leg.departure_id, time: leg.date + ' 06:00' },
          arrival_airport: { id: leg.arrival_id, time: leg.date + ' 15:00' } }],
      }],
    };
  };
}

test('fare-driven discovery discovers new airports and checks a complete multi-country deal', async () => {
  const calls = [];
  const result = await discoverTrips(search, fixture(calls), now, 11);
  assert.equal(calls.length, 11);
  assert.equal(result.requests, calls.length);
  assert.ok(result.gateways >= 4);
  assert.equal(result.routesChecked, 1);
  assert.equal(result.trips.length, 1);
  const [trip] = result.trips;
  assert.equal(trip.route[0], 'BOS');
  assert.equal(trip.route.at(-1), 'BOS');
  assert.ok(['KEF', 'DUB', 'LHR', 'STN', 'OSL'].includes(trip.route[1]));
  assert.ok(result.places[trip.route[1]]);
  assert.ok(!trip.route.includes('MIA') && !trip.route.includes('SFO'));
  assert.equal(trip.route.length, 5);
  assert.ok(!(trip.route.includes('LHR') && trip.route.includes('STN')));
  assert.equal(trip.deal.discount, 40);
  assert.equal(trip.total, 600);
  assert.ok(result.places[trip.route[1]][1]);
  assert.equal(calls[0].type, 2);
  assert.equal(calls[1].arrival_area_id, '/m/02j9z');
  assert.equal(calls.filter(call => call.engine === 'google_flights_calendar').length, 4);
  assert.equal(calls.filter(call => call.booking_token).length, 1);
  assert.equal(trip.legs[0].depart.slice(0, 10), date);
});

test('ordinary seller fares and quotes without price history stay out of live results', async () => {
  for (const config of [{ discount: false }, { total: 900 }]) {
    const calls = [];
    const result = await discoverTrips(search, fixture(calls, config), now);
    assert.equal(result.trips.length, 0);
    assert.ok(result.verifiedQuotes > 0);
    assert.ok(calls.length <= 16);
  }
  const result = await discoverTrips({ ...search, budget: 500 }, fixture([]), now);
  assert.equal(result.trips.length, 0);
  assert.equal(result.aboveBudget, true);
});

test('empty calendars never trigger unverified booking requests; ground-only input costs zero', async () => {
  const calls = [];
  const result = await discoverTrips(search, fixture(calls, { noCalendars: true }), now, 11);
  assert.equal(result.trips.length, 0);
  assert.ok(calls.length <= 11);
  assert.ok(calls.every(call => call.engine));
  assert.ok(calls.filter(call => call.engine === 'google_flights_calendar').every(call => call.arrival_id === 'BOS'));
  await assert.rejects(discoverTrips({ ...search, modes: ['Train'] }, () => assert.fail('Unexpected provider call'), now), /requires flights/);
});

test('three-request comparison measures additional airports across search engines', async () => {
  const calls = [];
  const result = await compareDiscovery(search, fixture(calls), now);
  assert.equal(calls.length, 3);
  assert.equal(result.length, 3);
  assert.equal(result[0].airports, 2);
  assert.equal(result[1].additional, 0);
  assert.ok(result[2].additional > 0);
  assert.equal(result[2].cheapest[0].code, 'KEF');
});

test('private discovery requires a separate request and is unavailable in free mode', async () => {
  let invocations = 0;
  const discovery = { limits: { perSearch: 16, perMonth: 200 }, search: async () => { invocations++; return { trips: [] }; } };
  const handle = createTripApi({ discovery });
  const sample = await handle('POST', '/api/search', () => search);
  assert.equal(sample.status, 200);
  assert.equal(invocations, 0);
  assert.equal((await createTripApi()('POST', '/api/discover', () => search)).status, 404);
  assert.equal((await handle('POST', '/api/discover', () => search)).status, 200);
  assert.equal(invocations, 1);
});

test('a narrow worldwide response triggers regional discovery within the reserved quote budget', async () => {
  const calls = [];
  const result = await discoverTrips({ ...search, region: 'Anywhere' }, fixture(calls), now, 16);
  const targets = calls.filter(call => call.engine === 'google_travel_explore').map(call => call.arrival_area_id);
  assert.ok(targets.includes('/m/06n3y'));
  assert.ok(targets.includes('/m/0j0k'));
  assert.equal(calls.filter(call => call.engine === 'google_travel_explore' || call.engine === 'google_flights_deals').length, 4);
  assert.ok(result.trips.length);
  assert.ok(calls.length <= 16);
});

test('individual one-way tickets are compared within the request budget and only qualify with shared price history', async () => {
  const calls = [];
  const result = await discoverTrips({ ...search, countries: 2 }, fixture(calls), now);
  assert.ok(calls.length <= 16);
  const cheap = result.trips[0];
  assert.equal(cheap.total, 300);
  assert.ok(cheap.separateTickets);
  assert.equal(cheap.legBookings.length, 3);
  assert.equal(cheap.deal.average, 900);
  assert.equal(cheap.deal.discount, 66);
  assert.ok(result.trips.some(trip => !trip.legBookings && trip.total === 600));
  const ungrounded = await discoverTrips({ ...search, countries: 2 }, fixture([], { separateHistory: false }), now);
  assert.ok(ungrounded.trips.every(trip => !trip.legBookings));
});

test('an exact five-country request reserves enough calls for the complete journey', async () => {
  const calls = [];
  const result = await discoverTrips({ ...search, countries: 5, duration: 20 }, fixture(calls), now);
  assert.ok(calls.length <= 16);
  assert.ok(result.trips.some(trip => trip.route.length === 7 && trip.legs.length === 6));
});

test('the audit records complete candidate decisions, price history and booking handoffs', async () => {
  const calls = [];
  const audit = {};
  const result = await discoverTrips(search, fixture(calls), now, 11, { audit });
  assert.equal(result.requests, 11);
  assert.ok(audit.rejectedCandidates.length);
  assert.ok(audit.rankedRoutes.every(route => route.reason));
  assert.ok(audit.rankedRoutes.some(route => route.reason.includes('remaining request budget')));
  const checked = audit.rankedRoutes.find(route => route.investigated);
  assert.equal(checked.quotes[0].history.observations, 8);
  assert.equal(checked.quotes[0].history.discount, 40);
  assert.equal(checked.quotes[0].quote.booking.url, 'https://www.google.com/travel/clk/f');
  assert.equal(checked.quotes[0].reason, 'qualified deal');
});

test('multi-city seller results can contain individually bookable flight_N tickets', async () => {
  const calls = [];
  const provider = fixture(calls, { discount: false });
  const audit = {};
  const result = await discoverTrips(search, async parameters => {
    if (parameters.type === 2 && !parameters.engine && !parameters.booking_token) {
      calls.push(parameters);
      return { price_insights: { price_history: history.map(([time]) => [time, 300]), typical_price_range: [200, 450] } };
    }
    if (parameters.booking_token && parameters.type === 3) {
      calls.push(parameters);
      const offer = price => ({ price, book_with: 'Fixture airline', booking_request: { url: 'https://www.google.com/travel/clk/f', post_data: 'u=example' } });
      return { booking_options: [{ separate_tickets: true, together: { price: 300 },
        flight_1: offer(100), flight_2: offer(100), flight_3: offer(100), flight_4: offer(100) }] };
    }
    return provider(parameters);
  }, now, 16, { audit });
  assert.ok(result.requests <= 16);
  const trip = result.trips[0];
  assert.equal(trip.total, 400);
  assert.equal(trip.legBookings.length, 4);
  assert.equal(trip.deal.average, 1200);
  assert.equal(trip.legs.reduce((sum, leg) => sum + leg.price, 0), trip.total);
  assert.ok(audit.rankedRoutes.find(route => route.investigated).quotes[0].legHistories.length === 4);
});

test('an overlapping search reuses compatible calendars and discovery responses while refreshing seller quotes', async () => {
  const cache = createFareCache({ clock: () => 0 });
  const first = [];
  const second = [];
  const wider = { ...search, duration: 16 };
  await discoverTrips(wider, fixture(first), now, 16, { fareCache: cache });
  const result = await discoverTrips(search, fixture(second), now, 16, { fareCache: cache });
  assert.ok(result.trips.length);
  assert.ok(result.reusedRequests > 0);
  assert.ok(second.filter(call => call.engine === 'google_flights_calendar').length < first.filter(call => call.engine === 'google_flights_calendar').length);
  assert.ok(second.every(call => call.engine !== 'google_flights_deals' && call.engine !== 'google_travel_explore'));
  assert.ok(second.some(call => call.booking_token && call.no_cache));
});

test('missing shared price history cannot qualify and stops unnecessary history lookups', async () => {
  const quote = { total: 300, legs: [
    { from: 'BOS', to: 'SXM', depart: '2027-01-01 18:00' },
    { from: 'SXM', to: 'SDQ', depart: '2027-01-07 10:00' },
    { from: 'SDQ', to: 'BOS', depart: '2027-01-14 10:00' },
  ] };
  const calls = [];
  const audit = {};
  const checked = await checkSeparateTicketHistory(quote, {}, parameters => { calls.push(parameters); return {}; }, now, audit, { stopWhenInsufficient: true });
  assert.equal(calls.length, 1);
  assert.equal(checked.deal, null);
  assert.equal(audit.history.observations, 0);
});

test('discount signals and regional diversification find qualifying alternatives under a tight ceiling', async () => {
  for (const name of ['discount signal versus cheapest gateway', 'regional diversification after a weak first lead']) {
    const scenario = cases.find(value => value.name === name);
    const audit = {};
    const calls = [];
    const result = await discoverTrips(scenario.details, fixtureProvider(scenario, calls), referenceDate, scenario.budget, { audit });
    assert.ok(calls.length <= scenario.budget);
    assert.ok(result.trips.length);
    assert.ok(result.trips.every(trip => trip.deal.discount >= 35));
    if (name.includes('diversification')) {
      assert.equal(new Set(audit.rankedRoutes.filter(route => route.investigated).map(route => route.region)).size, 2);
    }
  }
});

test('affordability-first discovery restores both controlled price regressions', async () => {
  const { discoverTrips: original } = await import('./benchmarks/baseline-discovery.mjs');
  const { discoverTrips: adaptive } = await import('./benchmarks/adaptive-discovery.mjs');
  const { exhaustiveReference, validateResult } = await import('./benchmarks/exhaustive-reference.mjs');
  for (const [name, expected, previous, optimum] of [
    ['missing return calendar', 330, 555, 325],
    ['control — exact five countries', 700, 740, 700],
  ]) {
    const scenario = cases.find(value => value.name === name);
    const run = async engine => {
      const calls = [];
      const result = await engine(scenario.details, fixtureProvider(scenario, calls), referenceDate, scenario.budget);
      assert.ok(calls.length <= scenario.budget);
      assert.ok(result.trips.length);
      assert.ok(result.trips.every(trip => validateResult(trip, scenario) === null));
      return Math.min(...result.trips.map(trip => trip.total));
    };
    assert.equal(exhaustiveReference(scenario).best.total, optimum);
    assert.equal(await run(original), expected);
    assert.equal(await run(adaptive), previous);
    assert.equal(await run(discoverTrips), expected);
  }
});

test('independent reference enumerates date combinations and excludes unbookable cheaper routes', async () => {
  const { exhaustiveReference } = await import('./benchmarks/exhaustive-reference.mjs');
  const edge = (price, overrides = {}) => ({ price, typical: 100, offset: 0,
    factors: [1, 1, 1, 1, 1, 1, 1], duration: 2, time: '10:00', ...overrides });
  const scenario = { variable: true, universe: ['BOS', 'SXM', 'NAS'], leads: [],
    details: { region: 'Caribbean', month: 1, countries: 2, duration: 6, flex: 0,
      minStay: 2, modes: ['Flight'], returnBy: '2027-01-10' },
    edges: {
      'BOS-SXM': edge(80, { factors: [.625, 1, 1, 1, 1, 1, 1] }),
      'SXM-NAS': edge(65), 'NAS-BOS': edge(65),
      'BOS-NAS': edge(40, { seller: false }), 'NAS-SXM': edge(40), 'SXM-BOS': edge(40),
    } };
  const result = exhaustiveReference(scenario);
  assert.equal(result.best.total, 180);
  assert.equal(result.best.discount, 40);
  assert.deepEqual(result.best.route, ['BOS', 'SXM', 'NAS', 'BOS']);
  assert.equal(result.best.dates[0], '2027-01-01');
  assert.equal(result.qualifying.size, 1);
  assert.ok(result.schedulesChecked > 2);
});


test('larger request allowances preserve the exact search prefix and every verified deal', async () => {
  for (const seed of [7001, 7025, 7026, 7063]) {
    const scenario = generatedMarket(seed);
    let previousRequests = [];
    let previousOffers = [];
    for (let cap = 1; cap <= 16; cap++) {
      const calls = [];
      const result = await discoverTrips(scenario.details, fixtureProvider(scenario, calls), referenceDate, cap);
      const requests = calls.map(parameters => fareKey(parameters));
      const offers = result.trips.map(trip => JSON.stringify([trip.route, trip.total, trip.seller,
        trip.legs.map(leg => [leg.depart, leg.arrive, leg.flightNumbers]), Boolean(trip.legBookings)]));
      assert.ok(calls.length <= cap);
      assert.deepEqual(requests.slice(0, previousRequests.length), previousRequests, `${seed}, ${cap} requests`);
      assert.ok(previousOffers.every(offer => offers.includes(offer)), `${seed}, ${cap} requests`);
      previousRequests = requests;
      previousOffers = offers;
    }
    assert.ok(previousOffers.length);
  }
});

test('expired quotes are repriced against fresh seller evidence within the same cap', async () => {
  const first = await discoverTrips(search, fixture([]), now, 11);
  const prior = first.trips[0];
  assert.equal(prior.total, 600);
  const audit = {};
  const calls = [];
  const refreshed = await discoverTrips(search, fixture(calls, { total: 630 }), now, 11, { refresh: [prior], audit });
  assert.ok(calls.length <= 11);
  assert.equal(audit.revalidations[0].previousPrice, 600);
  assert.equal(audit.revalidations[0].quote.total, 630);
  assert.ok(refreshed.trips.some(trip => trip.total === 630));
  assert.ok(refreshed.trips.every(trip => trip.total !== 600));
  const invalid = await discoverTrips(search, fixture([], { total: 700 }), now, 11, { refresh: [prior] });
  assert.ok(invalid.trips.every(trip => trip.total !== 600 && trip.total !== 700));
});
