import test from 'node:test';
import assert from 'node:assert/strict';
import { createFareCache } from './fare-cache.mjs';

const base = { engine: 'google_flights_calendar', departure_id: 'BOS', arrival_id: 'LIS',
  type: 2, currency: 'USD', gl: 'us', hl: 'en', date_range_start: '2027-01-01', date_range_end: '2027-03-01' };

test('reuse requires the same direction, fare parameters, freshness and a covering date range', () => {
  let now = 0;
  const cache = createFareCache({ ttl: 100, clock: () => now });
  cache.remember(base, { prices: [{ outbound_date: '2027-01-10', price: 99 }, { outbound_date: '2027-02-10', price: 125 }] });
  assert.equal(cache.get(base).prices.length, 2);
  const narrow = { ...base, date_range_end: '2027-01-31' };
  assert.deepEqual(cache.get(narrow).prices, [{ outbound_date: '2027-01-10', price: 99 }]);
  for (const incompatible of [{ departure_id: 'LIS', arrival_id: 'BOS' }, { currency: 'EUR' }, { type: 1 },
    { date_range_start: '2026-12-31' }, { date_range_end: '2027-04-01' }, { bags: 1 }, { no_cache: true }]) {
    assert.equal(cache.get({ ...narrow, ...incompatible }), undefined);
  }
  const booking = { engine: 'google_flights', type: 3, booking_token: 'fixture', no_cache: true };
  cache.remember(booking, { booking_options: [] });
  assert.equal(cache.get(booking), undefined);
  now = 100;
  assert.equal(cache.get(narrow), undefined);
});

import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const deals = { engine: 'google_flights_deals', departure_id: 'BOS', type: 2, currency: 'USD', travel_class: 1, adults: 1,
  outbound_date: '2027-01-01,2027-01-31', query: 'One-way flights to Europe' };
const dealData = { search_parameters: { ...deals, api_key: 'PRIVATE-KEY' }, search_metadata: { status: 'Success' }, deals: [
  { departure_airport_code: 'BOS', arrival_airport_code: 'LIS', outbound_date: '2027-01-10', price: 196, average_price: 373,
    discount_percentage: 47, airline_code: 'TP', stops: 0, booking_token: 'SECRET-BOOKING', serpapi_flight_link: 'PRIVATE-LINK' },
  { departure_airport_code: 'BOS', arrival_airport_code: 'CDG', outbound_date: '2027-01-30', price: 220, average_price: 450 },
], booking_options: [{ token: 'SECRET-SELLER' }] };

test('persistent snapshots survive restart, narrow compatible windows and omit credentials and booking payloads', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'so-where-fare-index-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  let time = 1000;
  const options = { directory, clock: () => time, ttl: 100, discoveryTtl: 1000 };
  const first = createFareCache(options);
  first.remember(deals, dealData);
  first.remember(base, { prices: [{ outbound_date: '2027-01-10', price: 99 }] });
  first.remember({ ...base, api_key: 'SECRET-KEY' }, { prices: [] });
  first.remember({ engine: 'google_flights', booking_token: 'SECRET-BOOKING' }, { booking_options: [] });
  first.markRegion({ ...deals, query: undefined }, 'Europe');
  const second = createFareCache(options);
  const narrow = { ...deals, outbound_date: '2027-01-05,2027-01-12' };
  assert.deepEqual(second.get(narrow).deals.map(row => row.arrival_airport_code), ['LIS']);
  assert.equal(second.get(narrow).deals[0].average_price, 373);
  for (const change of [{ departure_id: 'JFK' }, { currency: 'EUR' }, { type: 1 }, { travel_class: 3 }, { bags: 1 }, { adults: 2 },
    { query: 'One-way flights to Asia' }, { outbound_date: '2026-12-31,2027-01-31' }]) assert.equal(second.get({ ...deals, ...change }), undefined);
  const global = { ...narrow, query: undefined };
  assert.equal(second.regionalDeals(global).length, 1);
  assert.equal(second.get(global), undefined);
  assert.ok(second.recentRegions({ ...deals, query: undefined }).has('Europe'));
  const files = await readdir(directory);
  const all = (await Promise.all(files.map(name => readFile(join(directory, name), 'utf8')))).join(' ');
  assert.doesNotMatch(all, /PRIVATE-KEY|PRIVATE-LINK|SECRET-BOOKING|SECRET-SELLER|SECRET-KEY|booking_options|api_key/);
  time += 101;
  assert.equal(createFareCache(options).get(base), undefined);
  assert.ok(createFareCache(options).get(deals));
  time += 900;
  assert.equal(createFareCache(options).get(deals), undefined);
});

test('independent concurrent index writers preserve distinct regional observations and freshness', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'so-where-fare-index-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const options = { directory, clock: () => 1000, discoveryTtl: 1000 };
  const a = createFareCache(options), b = createFareCache(options);
  const other = { ...deals, query: 'One-way flights to East Asia' };
  await Promise.all([Promise.resolve().then(() => a.remember(deals, dealData)), Promise.resolve().then(() => b.remember(other, { deals: [{ ...dealData.deals[0], arrival_airport_code: 'HND' }] }))]);
  a.sync();
  const restarted = createFareCache(options);
  assert.equal(restarted.get(deals).deals[0].arrival_airport_code, 'LIS');
  assert.equal(restarted.get(other).deals[0].arrival_airport_code, 'HND');
  assert.equal(a.regionalDeals({ ...deals, query: undefined }).length, 2);
  assert.equal(restarted.isFresh(deals, { search_metadata: { created_at: '1970-01-01T00:00:00.000Z' } }), false);
});


test('an older writer cannot replace a newer persisted observation for the same query', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'so-where-fare-index-same-key-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const newer = createFareCache({ directory, clock: () => 2000, discoveryTtl: 10000 });
  const older = createFareCache({ directory, clock: () => 1000, discoveryTtl: 10000 });
  newer.remember(deals, { deals: [{ ...dealData.deals[0], price: 180 }] });
  older.remember(deals, { deals: [{ ...dealData.deals[0], price: 220 }] });
  assert.equal(createFareCache({ directory, clock: () => 2500, discoveryTtl: 10000 }).get(deals).deals[0].price, 180);
});
