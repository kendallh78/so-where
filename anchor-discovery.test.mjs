import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverAnchorTrips, providerAnchors } from './anchor-discovery.mjs';
import { airport } from './discovery.mjs';
import { createFareCache, fareKey } from './fare-cache.mjs';
import { localTime, shift, utcTime } from './planner.mjs';

const now = '2026-12-19';
const date = '2027-01-05';
const details = { region: 'Europe', month: 1, duration: 14, countries: 2, modes: ['Flight'], included: ['BCN'], bag: 'none' };
const lead = { departure_airport_code: 'BOS', arrival_airport_code: 'LIS', outbound_date: date,
  price: 198, average_price: 367, discount_percentage: 46, stops: 0, airline_code: 'TP', flight_duration: 420 };
const history = Array.from({ length: 8 }, (_, i) => [Date.parse(shift(now, -i - 1)) / 1000, 201.11]);
const places = Object.fromEntries(['BOS','LIS','BCN','CDG'].map(code => [code, airport(code).place]));

function market(calls, options = {}) {
  const rates = { 'BOS-LIS': { listed: 198, seller: options.anchorPrice ?? 196, hours: 7 },
    'LIS-BCN': { listed: options.connectionPrice ?? 70, seller: options.connectionSellerPrice ?? options.connectionPrice ?? 70, hours: options.connectionHours ?? 2 },
    'BCN-BOS': { listed: 160, seller: 160, hours: 8 },
    'LIS-CDG': { listed: 90, seller: 90, hours: 2.5 }, 'BCN-CDG': { listed: 60, seller: 60, hours: 2 },
    'CDG-BCN': { listed: 60, seller: 60, hours: 2 }, 'CDG-BOS': { listed: 170, seller: 170, hours: 8 } };
  return async parameters => {
    calls.push(parameters);
    if (parameters.engine === 'google_flights_deals') {
      return { search_parameters: { departure_id: 'BOS', type: 2, travel_class: 1, adults: 1, currency: 'USD' },
        deals: parameters.query ? [] : [{ ...lead, ...options.lead }] };
    }
    if (parameters.engine === 'google_travel_explore') {
      return { destinations: parameters.arrival_area_id === '/m/02j9z' ? [
        { destination_airport: { code: 'LIS' }, flight_price: 198, start_date: date },
        { destination_airport: { code: 'BCN' }, flight_price: 220, start_date: date },
        { destination_airport: { code: 'CDG' }, flight_price: 240, start_date: date },
      ] : [] };
    }
    const rate = rates[parameters.departure_id + '-' + parameters.arrival_id];
    if (parameters.engine === 'google_flights_calendar') {
      const prices = [];
      for (let day = parameters.date_range_start; rate && day <= parameters.date_range_end; day = shift(day, 1)) prices.push({ outbound_date: day, price: rate.listed });
      return { prices };
    }
    assert.equal(parameters.type, 2);
    if (!rate) return { best_flights: [] };
    if (parameters.booking_token) return { booking_options: [{ together: { price: rate.seller,
      book_with: 'Fixture airline', baggage_prices: options.baggage ?? [], booking_request: { url: 'https://www.google.com/travel/clk/f', post_data: options.missingHandoff ? '' : 'u=fixture' } } }] };
    const depart = parameters.outbound_date + ' 08:00';
    const arrive = localTime(utcTime(depart, parameters.departure_id, places) + rate.hours * 3600000, parameters.arrival_id, places);
    return { price_insights: { price_history: history, typical_price_range: [180, 250] },
      best_flights: [{ price: options.listedAnchorPrice && parameters.departure_id === 'BOS' ? options.listedAnchorPrice : rate.listed,
        booking_token: 'fixture', total_duration: rate.hours * 60, flights: [{ flight_number: parameters.departure_id === 'BOS' ? (options.flightNumber ?? 'TP 123') : 'XX 123',
          travel_class: 'Economy', departure_airport: { id: parameters.departure_id, time: depart }, arrival_airport: { id: parameters.arrival_id, time: arrive } }] }] };
  };
}

test('provider comparisons require exact one-way origin, date, currency and a stated comparison price', () => {
  const window = { start: '2027-01-01', end: '2027-01-31' };
  const result = providerAnchors({ deals: [lead, { ...lead, return_date: '2027-01-18' }, { ...lead, departure_airport_code: 'JFK' },
    { ...lead, average_price: undefined }, { ...lead, average_price: 205 }, { ...lead, outbound_date: '2027-02-01' },
    { ...lead, currency: 'EUR' }] }, window);
  assert.equal(result.length, 1);
  assert.equal(result[0].average, 367);
  assert.equal(providerAnchors({ search_parameters: { type: 1 }, deals: [lead] }, window).length, 0);
  assert.equal(providerAnchors({ search_parameters: { travel_class: 3 }, deals: [lead] }, window).length, 0);
});

test('provider-priced anchor survives ordinary short-term history and is priced once in the complete itinerary', async () => {
  const calls = [], audit = {};
  const result = await discoverAnchorTrips(details, market(calls), now, 16, { audit });
  assert.ok(result.trips.length);
  const trip = result.trips[0];
  assert.deepEqual(trip.route, ['BOS','LIS','BCN','BOS']);
  assert.equal(trip.total, 426);
  assert.equal(trip.anchorDeal.discount, 46);
  assert.equal(trip.anchorDeal.comparisonPrice, 367);
  assert.equal(trip.anchorDeal.price, 196);
  assert.equal(trip.anchorDeal.savings, 171);
  assert.ok(trip.anchorDeal.recentHistory.discount < 3);
  assert.equal(trip.legs[0].depart, date + ' 08:00');
  assert.equal(trip.legBookings.reduce((sum, ticket) => sum + ticket.total, 0), 426);
  assert.equal(calls.filter(p => p.departure_id === 'BOS' && p.arrival_id === 'LIS' && !p.engine).length, 2);
  assert.equal(calls.some(p => p.type === 3), false);
  assert.ok(result.requests <= 16);
  assert.equal(audit.anchorChecks[0].anchorDeal.source, 'Google Flights Deals');
});

test('a mismatching flight, missing comparison or repriced seller cannot qualify', async () => {
  for (const options of [{ anchorPrice: 250 }, { listedAnchorPrice: 250 }, { flightNumber: 'AA 42' }, { missingHandoff: true }, { lead: { average_price: undefined } }]) {
    const calls = [];
    const result = await discoverAnchorTrips(details, market(calls, options), now, 16);
    assert.equal(result.trips.length, 0);
    assert.equal(calls.some(p => p.engine === 'google_flights_calendar'), false);
    assert.ok(calls.length <= 16);
  }
});

test('disproportionately expensive internal calendars are rejected before seller quotation', async () => {
  const calls = [], audit = {};
  const result = await discoverAnchorTrips(details, market(calls, { connectionPrice: 710 }), now, 16, { audit });
  assert.equal(result.trips.length, 0);
  assert.ok(audit.rankedRoutes.some(route => route.reason === 'disproportionately expensive connecting fare'));
  assert.equal(calls.some(p => !p.engine && p.departure_id === 'LIS' && p.arrival_id === 'BCN'), false);
});

test('worldwide search prioritizes uncovered continental Deals, targets Explore and preserves its request prefix', async () => {
  let previous = [], deals = [];
  for (const cap of [9, 12, 16]) {
    const calls = [], audit = {};
    const result = await discoverAnchorTrips({ ...details, region: 'Anywhere' }, market(calls), now, cap, { audit, planningLimit: 16 });
    const requests = calls.map(value => fareKey(value));
    assert.deepEqual(requests.slice(0, previous.length), previous);
    assert.ok(deals.every(price => result.trips.some(trip => trip.total === price)));
    const dealsQueries = calls.filter(p => p.engine === 'google_flights_deals');
    assert.equal(dealsQueries.length, 6);
    assert.deepEqual(new Set(dealsQueries.slice(1).map(p => p.query)), new Set([
      'One-way flights to North America', 'One-way flights to South America', 'One-way flights to Asia',
      'One-way flights to Africa', 'One-way flights to Oceania',
    ]));
    assert.ok(calls.slice(0, 6).every(p => p.engine === 'google_flights_deals'));
    assert.deepEqual(calls.filter(p => p.engine === 'google_travel_explore').map(p => p.arrival_area_id), ['/m/02j9z']);
    assert.ok(calls.length <= cap);
    previous = requests;
    deals = result.trips.map(trip => trip.total);
  }
  assert.deepEqual(deals, [426]);
});

test('with no qualifying anchors, continental Deals consumes discovery capacity without Explore or seller requests', async () => {
  const calls = [], audit = {};
  const result = await discoverAnchorTrips({ ...details, region: 'Anywhere', month: 3, included: [] }, async parameters => {
    calls.push(parameters);
    assert.equal(parameters.engine, 'google_flights_deals');
    assert.equal(parameters.outbound_date, '2027-03-01,2027-03-31');
    assert.equal(parameters.departure_id, 'BOS');
    assert.equal(parameters.type, 2);
    assert.equal(parameters.travel_class, 1);
    assert.equal(parameters.adults, 1);
    return { search_parameters: { ...parameters, type: '2' }, deals: parameters.query === 'One-way flights to North America'
      ? [{ ...lead, arrival_airport_code: 'GUA', outbound_date: '2027-01-23' }]
      : [{ ...lead, outbound_date: '2027-03-10', average_price: 250 }] };
  }, now, 16, { audit });
  assert.equal(calls[0].query, undefined);
  assert.deepEqual(new Set(calls.slice(1).map(p => p.query)), new Set(['One-way flights to North America',
    'One-way flights to South America', 'One-way flights to Asia', 'One-way flights to Africa', 'One-way flights to Oceania', 'One-way flights to Europe']));
  assert.equal(result.requests, 7);
  assert.equal(result.anchorLeads, 0);
  assert.equal(result.trips.length, 0);
  const regional = audit.leadEvidence.find(row => row.query === 'One-way flights to North America');
  assert.equal(regional.requestedWindow, '2027-03-01,2027-03-31');
  assert.equal(regional.returnedWindow, regional.requestedWindow);
  assert.equal(regional.returnedQuery, regional.query);
  assert.equal(regional.matchingFareBasis, true);
  assert.equal(regional.outsideWindow, 1);
});

test('a regional Deals lead can complete a trip when the global Deals response has no anchor', async () => {
  const calls = [];
  const fixture = market(calls);
  const provider = async parameters => {
    if (parameters.engine !== 'google_flights_deals') return fixture(parameters);
    calls.push(parameters);
    return { deals: parameters.query === 'One-way flights to Europe' ? [lead] : [] };
  };
  const result = await discoverAnchorTrips({ ...details, region: 'Anywhere' }, provider, now, 16);
  assert.deepEqual(result.trips.map(trip => trip.total), [426]);
  assert.ok(calls.length <= 16);
  assert.equal(calls.filter(p => p.engine === 'google_flights_deals').length, 7);
  assert.deepEqual(calls.filter(p => p.engine === 'google_travel_explore').map(p => p.arrival_area_id), ['/m/02j9z']);
  const exploreIndex = calls.findIndex(p => p.engine === 'google_travel_explore');
  assert.ok(calls.slice(0, exploreIndex).every(p => p.engine === 'google_flights_deals'));
  assert.equal(result.trips[0].legBookings.length, 3);
});

test('a cold three-country search reserves capacity for a complete verified circuit', async () => {
  const calls = [];
  const result = await discoverAnchorTrips({ ...details, region: 'Anywhere', countries: 3, included: ['BCN', 'CDG'] }, market(calls), now, 16, { planningLimit: 16 });
  assert.ok(result.trips.length);
  assert.ok(result.trips.every(trip => trip.legBookings.length === 4 && trip.anchorDeal.discount >= 35));
  assert.ok(calls.length <= 16);
  assert.ok(calls.filter(p => ['google_flights_deals', 'google_travel_explore'].includes(p.engine)).length <= 5);
});

test('compatible discovery observations are reused after the calendar cache expires and anchors still reprice', async () => {
  let clock = 0;
  const fareCache = createFareCache({ ttl: 100, discoveryTtl: 1000, clock: () => clock });
  const first = await discoverAnchorTrips(details, market([]), now, 16, { fareCache });
  assert.equal(first.trips[0].total, 426);
  clock = 101;
  const calls = [];
  const second = await discoverAnchorTrips(details, market(calls, { anchorPrice: 202 }), now, 16, { fareCache, refresh: first.trips });
  assert.equal(second.trips[0].total, 432);
  assert.equal(second.trips[0].anchorDeal.price, 202);
  assert.equal(calls.some(p => p.engine === 'google_flights_deals' && !p.query || p.engine === 'google_travel_explore'), false);
  assert.ok(calls.some(p => p.booking_token && p.departure_id === 'BOS'));
  assert.ok(second.trips.every(trip => trip.total !== 426));
});

test('anchor and remaining seller fares include requested baggage while preserving the reference fare basis', async () => {
  const noBag = await discoverAnchorTrips({ ...details, bag: 'carry-on' }, market([]), now, 16);
  assert.equal(noBag.trips.length, 0);
  const calls = [];
  const result = await discoverAnchorTrips({ ...details, bag: 'carry-on' }, market(calls, { baggage: ['1 free carry-on'] }), now, 16);
  assert.ok(result.trips.length);
  assert.ok(result.trips[0].legBookings.every(booking => booking.baggage.includes('1 free carry-on')));
  assert.ok(calls.filter(p => !p.engine && p.departure_id === 'BOS').every(p => p.bags === undefined));
});


test('late seller price jumps and excessive regional journey time stop further ticket checks', async () => {
  for (const options of [{ connectionSellerPrice: 710 }, { connectionHours: 30 }]) {
    const calls = [];
    const result = await discoverAnchorTrips(details, market(calls, options), now, 16);
    assert.equal(result.trips.length, 0);
    assert.equal(calls.some(p => !p.engine && p.departure_id === 'BCN' && p.arrival_id === 'BOS'), false);
    if (options.connectionHours) assert.equal(calls.some(p => p.booking_token && p.departure_id === 'LIS'), false);
  }
});

test('a completed targeted itinerary survives a higher search allowance', async () => {
  const firstCalls = [], nextCalls = [];
  const first = await discoverAnchorTrips(details, market(firstCalls), now, 12);
  const next = await discoverAnchorTrips(details, market(nextCalls), now, 16);
  assert.ok(first.trips.length);
  assert.deepEqual(nextCalls.slice(0, firstCalls.length).map(p => fareKey(p)), firstCalls.map(p => fareKey(p)));
  assert.ok(first.trips.every(old => next.trips.some(trip => trip.total === old.total && trip.route.join('/') === old.route.join('/'))));
});


test('the new search preserves the provider allowance error when no discovery was completed', async () => {
  let calls = 0;
  await assert.rejects(discoverAnchorTrips(details, () => {
    calls++;
    throw Object.assign(new Error('Monthly allowance reached'), { code: 'FARE_LIMIT' });
  }, now, 16), { code: 'FARE_LIMIT' });
  assert.equal(calls, 1);
});


test('cached continental discovery supports an exact three-country circuit within sixteen requests', async () => {
  const fareCache = createFareCache();
  const initial = await discoverAnchorTrips({ ...details, region: 'Anywhere' }, market([]), now, 16, { fareCache });
  assert.ok(initial.trips.length);
  const calls = [];
  const result = await discoverAnchorTrips({ ...details, region: 'Anywhere', countries: 3, included: ['BCN','CDG'] }, market(calls), now, 16, { fareCache });
  assert.ok(result.trips.length);
  assert.ok(result.trips.every(trip => trip.route.length === 5 && trip.legBookings.length === 4));
  assert.ok(result.trips[0].total <= 506);
  assert.ok(calls.length <= 16);
  assert.ok(result.reusedRequests > 0);
});

import { mkdtemp, rm, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { estimatedHours } from './discovery.mjs';

// A finite two-region fixture supplies real-looking directional prices and seller handoffs.
function diverseMarket(calls, { anchorPrice = 90 } = {}) {
  const europe = market(calls);
  const caribbean = { departure_airport_code: 'BOS', arrival_airport_code: 'NAS', outbound_date: date, price: 90,
    average_price: 210, discount_percentage: 57, stops: 0, airline_code: 'AA', flight_duration: 180 };
  return async p => {
    if (p.engine === 'google_flights_deals') {
      calls.push(p);
      return { deals: p.query ? [] : [caribbean, lead] };
    }
    if (p.engine === 'google_travel_explore' && p.arrival_area_id === '/m/059g4') {
      calls.push(p);
      return { destinations: ['NAS','MBJ','SDQ','YYZ'].map(code => ({ destination_airport: { code }, flight_price: 100, start_date: date })) };
    }
    const from = airport(p.departure_id), to = airport(p.arrival_id);
    const american = city => ['Caribbean','North America','Central America','South America'].includes(city?.area);
    if (from && to && (american(from) || american(to)) && (from.code === 'BOS' || american(from)) && (to.code === 'BOS' || american(to))) {
      calls.push(p);
      const hours = from.code === 'BOS' && to.code === 'NAS' ? 3 : Math.min(10, estimatedHours(from, to));
      const price = from.code === 'BOS' && to.code === 'NAS' ? 90 : to.code === 'BOS' ? 130 : 65 + Math.round(hours * 5);
      if (p.engine === 'google_flights_calendar') {
        const prices = [];
        for (let day = p.date_range_start; day <= p.date_range_end; day = shift(day, 1)) prices.push({ outbound_date: day, price });
        return { prices };
      }
      if (p.booking_token) return { booking_options: [{ together: { price: from.code === 'BOS' && to.code === 'NAS' ? anchorPrice : price, book_with: 'Fixture airline', booking_request: { url: 'https://www.google.com/travel/clk/f', post_data: 'u=fixture' } } }] };
      const depart = p.outbound_date + ' 08:00';
      const catalog = { [from.code]: from.place, [to.code]: to.place };
      const arrive = localTime(utcTime(depart, from.code, catalog) + hours * 3600000, to.code, catalog);
      return { best_flights: [{ price, booking_token: 'fixture', total_duration: Math.round(hours*60), flights: [{ flight_number: 'AA 123', travel_class: 'Economy', departure_airport: { id: from.code, time: depart }, arrival_airport: { id: to.code, time: arrive } }] }] };
    }
    return europe(p);
  };
}

test('warm persistent discovery reallocates saved requests toward distinct regions and retains verified deals', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'so-where-diverse-index-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const worldwide = { ...details, region: 'Anywhere', included: [] };
  const coldCalls = [], firstAudit = {};
  const cold = await discoverAnchorTrips(worldwide, diverseMarket(coldCalls), now, 16, { fareCache: createFareCache({ directory }), audit: firstAudit });
  assert.ok(cold.trips.length);
  const warmCalls = [], secondAudit = {};
  const warm = await discoverAnchorTrips(worldwide, diverseMarket(warmCalls), now, 16, { fareCache: createFareCache({ directory }), retained: cold.trips, audit: secondAudit });
  const discovery = calls => calls.filter(p => ['google_flights_deals','google_travel_explore'].includes(p.engine)).length;
  assert.ok(discovery(warmCalls) < discovery(coldCalls));
  assert.ok(warm.trips.length > cold.trips.length);
  assert.ok(cold.trips.every(old => warm.trips.some(trip => trip.total === old.total && trip.route.join('/') === old.route.join('/'))));
  assert.ok(new Set(warm.trips.map(trip => trip.discoveryArea)).size >= 2);
  const best = [...warm.trips].sort((a,b) => a.discoveryRank - b.discoveryRank);
  assert.notEqual(best[0].discoveryArea, best[1].discoveryArea);
  assert.ok(warm.trips.every(trip => trip.anchorDeal.discount >= 35 && trip.legBookings.length === trip.legs.length));
  assert.ok(warmCalls.length <= 16 && coldCalls.length <= 16);
  console.log('INDEX_MEASUREMENT', JSON.stringify({ cold: { requests: coldCalls.length, discovery: discovery(coldCalls), results: cold.trips.map(t => [t.total,t.discoveryArea]) }, warm: { requests: warmCalls.length, discovery: discovery(warmCalls), results: warm.trips.map(t => [t.total,t.discoveryArea]), reused: warm.reusedRequests } }));
});

test('restart reloads route hints, requires fresh seller prices, and explicit refresh bypasses persistent discovery', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'so-where-reprice-index-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const firstCalls = [];
  const first = await discoverAnchorTrips(details, market(firstCalls), now, 16, { fareCache: createFareCache({ directory }) });
  assert.equal(first.trips[0].total, 426);
  const warmCalls = [];
  const warm = await discoverAnchorTrips(details, market(warmCalls, { anchorPrice: 202 }), now, 16, { fareCache: createFareCache({ directory }) });
  assert.equal(warm.trips[0].total, 432);
  assert.ok(warmCalls.some(p => p.booking_token && p.departure_id === 'BOS'));
  assert.ok(!warmCalls.some(p => p.engine === 'google_travel_explore'));
  assert.ok(warmCalls.length < firstCalls.length);
  console.log('INDEX_RESTART_MEASUREMENT', JSON.stringify({ cold: firstCalls.length, warm: warmCalls.length, reused: warm.reusedRequests }));
  const failed = await discoverAnchorTrips(details, market([], { anchorPrice: 250 }), now, 16, { fareCache: createFareCache({ directory }) });
  assert.equal(failed.trips.length, 0);
  const refreshedCalls = [];
  await discoverAnchorTrips(details, market(refreshedCalls), now, 16, { fareCache: createFareCache({ directory }), refreshDiscovery: true });
  assert.ok(refreshedCalls.some(p => p.engine === 'google_flights_deals' && p.no_cache === true));
  assert.ok(refreshedCalls.some(p => p.engine === 'google_travel_explore' && p.no_cache === true));
  const all = (await Promise.all((await readdir(directory)).map(name => readFile(join(directory, name), 'utf8')))).join(' ');
  assert.doesNotMatch(all, /booking_token|booking_request|u=fixture|legBookings/);
});


test('expired provider comparison observations do not trigger anchor seller verification', async () => {
  const calls = [];
  const clock = () => Date.parse('2026-12-19T12:00:00Z');
  const cachedProvider = market(calls);
  const provider = async params => {
    const response = await cachedProvider(params);
    if (params.engine === 'google_flights_deals') response.search_metadata = { created_at: '2026-12-18T12:00:00Z' };
    return response;
  };
  const result = await discoverAnchorTrips(details, provider, now, 16, { fareCache: createFareCache({ clock, discoveryTtl: 3600000 }) });
  assert.equal(result.trips.length, 0);
  assert.equal(result.verifiedAnchors, 0);
  assert.equal(calls.some(p => p.booking_token), false);
});
