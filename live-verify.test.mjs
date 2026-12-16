import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createLiveVerifier } from './live-verify.mjs';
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
