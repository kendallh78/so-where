import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock } from 'node:test';
import { loadEngine } from './offline-engine.mjs';
import { anchorMarket, fixtureProvider, referenceDate } from './fixtures.mjs';
import { validateResult } from './exhaustive-reference.mjs';
import { fareKey } from '../fare-cache.mjs';

globalThis.fetch = () => { throw new Error('Network disabled in offline benchmark'); };
delete process.env.SERPAPI_API_KEY;
const start = Date.parse(referenceDate + 'T12:00:00Z');
const initial = { region: 'Anywhere', month: 1, duration: 14, countries: [2, 3], modes: ['Flight'], bag: 'none' };
const shorter = { ...initial, duration: 12 };
const three = { ...shorter, countries: 3 };
const south = { ...three, region: 'South America' };
const bounded = { ...south, budget: 900 };
const march = { ...bounded, month: 3 };
const flexible = { ...march, countries: [2, 3] };
const session = [
  [0, 'Jan, Anywhere, 14 nights, 2–3 countries', initial],
  [1, '12 nights', shorter],
  [2, 'Exactly 3 countries', three],
  [3, 'South America', south],
  [4, '$900 budget', bounded],
  [5, 'March', march],
  [6, '2–3 countries', flexible],
  [7, '14 nights', { ...flexible, duration: 14 }],
  [8, 'Back to the original search', initial],
  [12, 'Repeat after quote expiry', initial],
];

// Constant directional fares, four distinct countries per region, and a
// different set of dated outbound prices in March. No external inventory.
function market(month) {
  const leads = [
    ['NAS', 110], ['MBJ', 143], ['SDQ', 156], ['GUA', 189],
    ['BOG', 220], ['LIM', 280], ['UIO', 245], ['SCL', 335],
    ['LIS', 198], ['BCN', 229], ['CDG', 260], ['DUB', 215],
  ].map(([code, price], index) => ({
    code, price: price + (month === 3 ? 30 : 0), discount: 40 + index % 5,
    date: '2027-0' + month + '-08',
  }));
  return anchorMarket({ leads, universe: ['BOS', ...leads.map(lead => lead.code)],
    regionRates: { Americas: { price: 125, typical: 205 }, Europe: { price: 155, typical: 240 } } });
}

async function replay(engine, dir, cold) {
  const estimates = new Map();
  const previousTickets = new Set();
  const results = [];
  let charged = 0;
  let elapsed = 0;
  let calls, detail, counts;
  const allowance = engine.discoveryMonthLimit === 200 ? 250 : 1000;
  const account = async () => ({ total_searches_left: allowance - charged, plan_renewal_date: 'fixture' });
  const provider = async (_, params) => {
    const key = fareKey(params);
    const saved = estimates.get(key);
    const kind = params.engine === 'google_flights_calendar' ? 'calendar' :
      params.engine ? 'discovery' : params.booking_token ? 'seller' : 'flight';
    counts[kind]++;
    if (params.no_cache) {
      assert.ok(kind === 'seller' || kind === 'flight');
      if (previousTickets.has(key)) counts.repeated++;
    } else {
      assert.ok(kind === 'discovery' || kind === 'calendar');
      if (saved && Date.now() - Date.parse(saved.search_metadata.created_at) < 3_600_000) {
        counts.hits++;
        return saved;
      }
    }
    charged++;
    const response = await fixtureProvider(market(detail.month), [])(params);
    response.search_metadata = { status: 'Success', created_at: new Date().toISOString() };
    if (!params.no_cache) estimates.set(key, response);
    return response;
  };
  const search = path => engine.createLiveDiscovery('fixture', path, async (key, params) => {
    calls.push(params);
    return provider(key, params);
  }, { account });
  const shared = search(dir);
  for (const [minute, change, request] of session) {
    mock.timers.tick((minute - elapsed) * 60_000);
    elapsed = minute;
    detail = request;
    calls = [];
    counts = { discovery: 0, calendar: 0, flight: 0, seller: 0, hits: 0, repeated: 0 };
    if (cold) { estimates.clear(); previousTickets.clear(); charged = 0; }
    const result = await (cold ? search(join(dir, String(minute))) : shared)(request);
    const { localAttempts = 0, providerCredits = 0 } = result.creditAccounting ?? {};
    assert.equal(localAttempts, calls.length);
    assert.equal(providerCredits, calls.length - counts.hits);
    // A reservation rejected at the monthly ceiling counts in the search
    // counter, but never reaches the provider.
    const blocked = result.requests - calls.length;
    assert.ok(result.requests + result.reusedTicketRequests <= engine.discoveryLimit);
    if (blocked) assert.equal(cold ? calls.length : results.reduce((sum, row) => sum + row.localAttempts, calls.length), engine.discoveryMonthLimit);
    assert.ok(calls.length <= engine.discoveryLimit);
    assert.equal(new Set(calls.map(fareKey)).size, calls.length);
    for (const trip of result.trips) {
      assert.equal(validateResult(trip, { ...market(request.month), details: request }), null);
      assert.ok(Date.now() - Date.parse(trip.anchorDeal.checkedAt) < 600_000);
      assert.ok(Date.now() - Date.parse(trip.checkedAt) < 600_000);
    }
    for (const params of calls) if (params.no_cache) previousTickets.add(fareKey(params));
    results.push({ minute, change, ...counts, blocked, localAttempts, providerCredits, cached: !!result.cached, reusedTickets: result.reusedTicketRequests,
      reused: result.reusedRequests, trips: result.trips.length, best: result.trips[0]?.total ?? null });
  }
  return results;
}

const dir = await mkdtemp(join(tmpdir(), 'so-where-session-'));
try {
  for (const [limit, monthly] of [[16, 200], [24, 200], [32, 200], [32, 1000]]) {
    const engine = await loadEngine(join(dir, 'engine-' + monthly), limit, monthly);
    for (const cold of monthly === 200 ? [false, true] : [false]) {
      mock.timers.enable({ apis: ['Date'], now: start });
      const rows = await replay(engine, join(dir, limit + '-' + monthly + '-' + cold), cold);
      mock.timers.reset();
      console.log(limit, monthly, cold ? 'isolated' : 'session');
      console.log(Object.keys(rows[0]).join(' | '));
      for (const row of rows) console.log(Object.values(row).join(' | '));
      console.log(Object.fromEntries(['discovery', 'calendar', 'flight', 'seller', 'hits', 'repeated', 'reusedTickets', 'localAttempts', 'providerCredits']
        .map(key => [key, rows.reduce((sum, row) => sum + row[key], 0)])));
    }
  }
} finally {
  mock.timers.reset();
  await rm(dir, { recursive: true, force: true });
}
