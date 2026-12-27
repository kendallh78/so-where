import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createBudgetedSearch, createLiveDiscovery, createLiveVerifier } from './live-verify.mjs';
import { createTripApi } from './server-core.mjs';
import { sampleSearch } from './sample-trips.mjs';

const search = { selectedRegions: ['Europe'], countries: 3, modes: ['Flight'], duration: 14 };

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
  assert.ok(total > 0 && total <= 16);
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
