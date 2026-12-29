import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createBudgetedSearch, createLiveDiscovery, createLiveVerifier, discoveryLimit, discoveryMonthLimit } from './live-verify.mjs';
import { createTripApi } from './server-core.mjs';
import { sampleSearch } from './sample-trips.mjs';
import { anchorMarket, cases, fixtureProvider, referenceDate } from './benchmarks/fixtures.mjs';
import { discoverLiveTrips } from './live-discovery.mjs';

const search = { selectedRegions: ['Europe'], countries: 3, modes: ['Flight'], duration: 14 };

const europe = anchorMarket(cases.find(item => item.name.includes('broadly discounted')));

test('live discovery routes by the requested range, including exact counts and defaults', async () => {
  const ranges = [2, [2, 2], [2, 3], 3, [3, 3], 4, 5, [2, 4], [2, 5], [3, 4], [3, 5], [4, 5], undefined];
  for (const countries of ranges) {
    const calls = [];
    const result = await discoverLiveTrips({ ...europe.details, countries }, fixtureProvider(europe, calls), referenceDate);
    const affordable = ['2', '2,2', '2,3'].includes(String(countries));
    // In this market the cost-first policy checks returns immediately. The
    // anchor-first policy uses Explore and can return the same stop count.
    assert.equal(calls[1]?.engine, affordable ? 'google_flights_calendar' : 'google_travel_explore', String(countries));
    assert.equal(result.qualification, 'anchor');
    assert.ok(calls.length <= discoveryLimit);
    assert.ok(result.trips.every(trip => trip.anchorDeal.discount >= 35 && trip.legBookings.length === trip.legs.length));
  }
});

async function fixtureDiscovery(t, market = europe) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(referenceDate + 'T12:00:00Z') });
  const usage = await mkdtemp(join(tmpdir(), 'so-where-country-range-'));
  t.after(() => rm(usage, { recursive: true, force: true }));
  const calls = [];
  const provider = fixtureProvider(market, calls);
  const start = () => createLiveDiscovery('fixture', usage, (_, parameters) => provider(parameters));
  return { discover: start(), start, calls };
}

test('the 24-request default can verify a five-country loop and respects a smaller account balance', async t => {
  const market = anchorMarket(cases.find(item => item.details.countries === 5));
  const { discover, calls } = await fixtureDiscovery(t, market);
  assert.equal(discoveryLimit, 24);
  assert.equal(discoveryMonthLimit, 200);
  const result = await discover(market.details);
  assert.ok(calls.length > 16 && calls.length <= 24);
  assert.equal(result.requests, calls.length);
  assert.equal(result.trips[0].legBookings.length, 6);
  assert.equal(result.trips[0].total, 700);
  assert.ok(result.trips[0].anchorDeal.discount >= 35);

  const limited = await mkdtemp(join(tmpdir(), 'so-where-remaining-'));
  t.after(() => rm(limited, { recursive: true, force: true }));
  const remaining = [];
  const provider = fixtureProvider(market, remaining);
  const search = createLiveDiscovery('fixture', limited, (_, params) => provider(params), {
    account: async () => ({ total_searches_left: 16 - remaining.length }),
  });
  const partial = await search(market.details);
  assert.equal(remaining.length, 16);
  assert.deepEqual(partial.trips, []);
});

test('widening across the policy boundary retains fresh tickets without extending their expiry', async t => {
  const { discover, calls } = await fixtureDiscovery(t);
  const narrow = await discover({ ...europe.details, countries: [2, 3] });
  assert.ok(narrow.trips.length > 0);
  t.mock.timers.tick(9 * 60_000);
  const wide = { ...europe.details, countries: [2, 4] };
  const start = calls.length;
  const result = await discover(wide);
  assert.ok(calls.slice(start).some(p => p.engine === 'google_travel_explore'));
  assert.ok(result.requests <= discoveryLimit);
  for (const trip of narrow.trips) {
    assert.ok(result.trips.some(offer => offer.total === trip.total && offer.checkedAt === trip.checkedAt &&
      offer.route.join('/') === trip.route.join('/')));
  }
  assert.equal((await discover(wide)).cached, true);
  t.mock.timers.tick(60_000);
  const afterExpiry = await discover(wide);
  assert.ok(!afterExpiry.cached);
  assert.ok(afterExpiry.trips.length);
  assert.ok(afterExpiry.trips.every(trip => trip.checkedAt !== narrow.trips[0].checkedAt));
  assert.ok(afterExpiry.trips.every(trip => trip.anchorDeal.checkedAt !== narrow.trips[0].anchorDeal.checkedAt));
});

test('retention respects country bounds, other filters, explicit refresh and process boundaries', async t => {
  const { discover, start } = await fixtureDiscovery(t);
  const first = await discover(europe.details);
  assert.ok(first.trips.length);
  t.mock.timers.tick(1000);
  const wide = { ...europe.details, countries: [2, 4] };
  assert.deepEqual((await discover({ ...wide, bag: 'checked' })).trips, []);
  assert.deepEqual((await discover({ ...wide, budget: 100 })).trips, []);
  const required = await discover({ ...wide, included: ['FCO'] });
  assert.ok(required.trips.every(trip => trip.route.includes('FCO')));
  const longer = await discover({ ...wide, countries: [3, 4] });
  assert.ok(longer.trips.every(trip => trip.route.length >= 5));
  const expanded = await discover(wide);
  assert.ok(expanded.trips.some(trip => trip.checkedAt === first.trips[0].checkedAt));
  t.mock.timers.tick(1000);
  const refreshed = await discover({ ...wide, refreshFares: true });
  assert.ok(refreshed.trips.length);
  assert.ok(refreshed.trips.every(trip => trip.checkedAt !== first.trips[0].checkedAt));
  const narrowed = await discover({ ...wide, countries: 3 });
  assert.ok(narrowed.trips.length);
  assert.ok(narrowed.trips.every(trip => trip.route.length === 5));
  t.mock.timers.tick(1000);
  const restarted = await start()(wide);
  assert.ok(restarted.trips.length);
  assert.ok(restarted.trips.every(trip => Date.parse(trip.checkedAt) === Date.now()));
});

test('widening the lower bound retains three-country trips across a switch to affordability-first', async t => {
  const { discover } = await fixtureDiscovery(t);
  const first = await discover({ ...europe.details, countries: 3 });
  assert.ok(first.trips.length);
  t.mock.timers.tick(1000);
  const expanded = await discover({ ...europe.details, countries: [2, 3] });
  assert.ok(expanded.trips.some(trip => trip.route.length === 5 && trip.checkedAt === first.trips[0].checkedAt));
  assert.ok(expanded.trips.some(trip => trip.route.length === 4));
  assert.ok(expanded.requests <= discoveryLimit);
});

test('budget changes and identical searches filter the original quotes without further requests', async t => {
  const { discover, calls } = await fixtureDiscovery(t);
  const first = await discover(europe.details);
  assert.ok(first.trips.length);
  const count = calls.length;
  t.mock.timers.tick(9 * 60_000);
  const limited = await discover({ ...europe.details, budget: first.trips[0].total });
  assert.deepEqual(limited.trips.map(trip => trip.total), first.trips.filter(trip => trip.total <= first.trips[0].total).map(trip => trip.total));
  assert.equal(limited.trips[0].checkedAt, first.trips[0].checkedAt);
  assert.equal(limited.requests, 0);
  const tooLow = await discover({ ...europe.details, budget: 100 });
  assert.equal(tooLow.aboveBudget, true);
  assert.deepEqual(tooLow.trips, []);
  assert.equal((await discover(europe.details)).requests, 0);
  assert.equal(calls.length, count);
  t.mock.timers.tick(60_000);
  const expired = await discover({ ...europe.details, budget: 900 });
  assert.ok(expired.requests > 0);
  assert.ok(expired.trips.length);
  assert.ok(expired.trips.every(trip => Date.parse(trip.checkedAt) === Date.now()));
});

test('reuse is limited to verified dated flights with compatible baggage and fare conditions', async t => {
  const { discover, calls } = await fixtureDiscovery(t);
  const first = await discover(europe.details);
  assert.ok(first.trips.length);
  const count = calls.length;
  t.mock.timers.tick(60_000);
  const shorter = await discover({ ...europe.details, duration: 12 });
  assert.ok(shorter.reusedTicketRequests > 0);
  assert.equal(shorter.requests, calls.length - count);
  assert.ok(shorter.requests + shorter.reusedTicketRequests <= discoveryLimit);
  assert.ok(shorter.trips.some(trip => trip.checkedAt === first.trips[0].checkedAt));
  assert.ok(shorter.trips.every(trip => Math.abs(trip.nights - 12) <= 2));
  const differentBag = await discover({ ...europe.details, bag: 'carry-on' });
  assert.equal(differentBag.reusedTicketRequests, 0);
  assert.equal(differentBag.trips.length, 0);
  assert.equal((await discover({ ...europe.details, month: 3 })).reusedTicketRequests, 0);
  await assert.rejects(discover({ ...europe.details, adults: 2 }), /one adult/);
  await assert.rejects(discover({ ...europe.details, travel_class: 3 }), /economy/);
  const refreshed = await discover({ ...europe.details, refreshFares: true });
  assert.equal(refreshed.reusedTicketRequests, 0);
  assert.ok(refreshed.trips.every(trip => Date.parse(trip.checkedAt) === Date.now()));
});

test('sample searches stay free and verification requires its own eligible itinerary request', async () => {
  let verified = 0;
  const handle = createTripApi({ verification: {
    limits: { perCheck: 5, perMonth: 25 },
    check: async () => { verified++; return null; },
  } });
  const sample = await handle('POST', '/api/search', () => search);
  const { trips } = await sample.json();
  const trip = trips[0];
  assert.equal(trip.status, 'sample');
  assert.equal(verified, 0);

  const input = { search, route: trip.route, departures: trip.legs.map(({ depart }) => depart) };
  assert.equal((await createTripApi()('POST', '/api/verify', () => input)).status, 404);
  assert.equal((await handle('POST', '/api/verify', () => ({ ...input, departures: [] }))).status, 400);
  assert.equal(verified, 0);
  assert.equal((await handle('POST', '/api/verify', () => input)).status, 200);
  assert.equal(verified, 1);
});

test('private fare checks reuse a recent quote and enforce the monthly limit across restarts', async (t) => {
  const usage = await mkdtemp(join(tmpdir(), 'so-where-fare-usage-'));
  t.after(() => rm(usage, { recursive: true, force: true }));
  const { trips: [draft], options } = sampleSearch(search);
  let calls = 0;
  const provider = async (_, parameters) => {
    calls++;
    if (parameters.booking_token) {
      return { booking_options: [{ together: {
        price: 711, booking_request: { url: 'https://www.google.com/travel/clk/f' },
      } }] };
    }
    const index = Number(parameters.departure_token ?? 0);
    const leg = draft.legs[index];
    return { best_flights: [{
      flights: [{
        departure_airport: { id: leg.from, time: leg.depart },
        arrival_airport: { id: leg.to, time: leg.arrive },
      }],
      total_duration: leg.hours * 60, departure_token: String(index + 1), booking_token: 'fixture',
    }] };
  };
  const verify = createLiveVerifier('fixture', usage, provider);
  for (let i = 0; i < 5; i++) {
    const inputs = { ...options, maxHours: options.maxHours + i };
    assert.equal((await verify(draft, inputs)).total, 711);
    assert.equal((await verify(draft, inputs)).total, 711);
    assert.equal(calls, (i + 1) * 5);
  }
  await assert.rejects(createLiveVerifier('fixture', usage, provider)(draft, options), { code: 'FARE_LIMIT' });
  assert.equal(calls, 25);
});


test('concurrent identical fare requests reserve a single credit and failures can be retried', async (t) => {
  const usage = await mkdtemp(join(tmpdir(), 'so-where-concurrent-fares-'));
  t.after(() => rm(usage, { recursive: true, force: true }));
  let calls = 0;
  let rejectNext = false;
  const provider = async (_, parameters) => {
    calls++;
    if (rejectNext) throw new Error('fixture failure');
    return { price: parameters.price };
  };
  const budgeted = createBudgetedSearch('fixture', usage, 4, provider);
  const parameters = { type: 3, booking_token: 'fixture', price: 400, no_cache: true };
  const results = await Promise.all([budgeted(parameters), budgeted({ ...parameters }), budgeted({ price: 400, ...parameters })]);
  assert.deepEqual(results, [{ price: 400 }, { price: 400 }, { price: 400 }]);
  assert.equal(calls, 1);
  assert.equal((await readdir(join(usage, new Date().toISOString().slice(0, 7)))).length, 1);
  assert.deepEqual(await budgeted(parameters), { price: 400 });
  assert.equal(calls, 2);
  rejectNext = true;
  const failures = await Promise.allSettled([budgeted(parameters), budgeted(parameters)]);
  assert.ok(failures.every(result => result.status === 'rejected'));
  assert.equal(calls, 3);
  rejectNext = false;
  assert.deepEqual(await budgeted(parameters), { price: 400 });
  assert.equal(calls, 4);
  await assert.rejects(budgeted(parameters), { code: 'FARE_LIMIT' });
});


test('private live discovery uses anchor qualification and caches an identical search', async (t) => {
  const usage = await mkdtemp(join(tmpdir(), 'so-where-anchor-live-'));
  t.after(() => rm(usage, { recursive: true, force: true }));
  const calls = [];
  const discover = createLiveDiscovery('fixture', usage, async (_, parameters) => {
    calls.push(parameters);
    return parameters.engine === 'google_flights_deals' ? { deals: [] } : { destinations: [] };
  });
  const details = { region: 'Europe', duration: 14, countries: 2, modes: ['Flight'] };
  const first = await discover(details);
  assert.equal(first.qualification, 'anchor');
  assert.equal(first.trips.length, 0);
  const total = calls.length;
  assert.ok(total > 0 && total <= discoveryLimit);
  const second = await discover(details);
  assert.equal(second.cached, true);
  assert.equal(second.requests, 0);
  assert.equal(calls.length, total);
});

test('private live discovery restores a persisted index after creating a new server search instance and records credits separately', async t => {
  const usage = await mkdtemp(join(tmpdir(), 'so-where-persistent-live-'));
  t.after(() => rm(usage, { recursive: true, force: true }));
  const calls = [];
  const provider = async (_, parameters) => {
    calls.push(parameters);
    return parameters.engine === 'google_flights_deals' ? { deals: [] } : { destinations: [] };
  };
  const account = async () => ({ total_searches_left: 100 - Math.max(0, calls.length - 1), plan_renewal_date: 'fixture', api_key: 'NOT-PERSISTED' });
  const details = { region: 'Europe', duration: 14, countries: 2, modes: ['Flight'] };
  const first = await createLiveDiscovery('fixture', usage, provider, { account })(details);
  const initial = calls.length;
  assert.ok(initial > 0);
  assert.equal(first.creditAccounting.localAttempts, initial);
  assert.equal(first.creditAccounting.providerCredits, initial - 1);
  assert.equal(first.creditAccounting.difference, 1);
  assert.equal(first.creditAccounting.before.api_key, undefined);
  const second = await createLiveDiscovery('fixture', usage, provider, { account })(details);
  assert.equal(calls.length, initial);
  assert.equal(second.requests, 0);
  assert.equal(second.creditAccounting.localAttempts, 0);
  assert.equal(second.creditAccounting.providerCredits, 0);
  assert.equal((await readdir(join(usage, 'discovery', 'accounting'))).length, 2);
});
