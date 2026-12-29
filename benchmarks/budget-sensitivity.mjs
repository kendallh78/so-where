import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadEngine } from './offline-engine.mjs';
import { holdoutMarkets } from './holdout.mjs';
import { fixtureProvider, referenceDate } from './fixtures.mjs';
import { exhaustiveReference, validateResult } from './exhaustive-reference.mjs';

globalThis.fetch = () => { throw new Error('Network disabled in offline benchmark'); };
delete process.env.SERPAPI_API_KEY;
const caps = [16, 20, 24, 32, 48];
const saved = JSON.parse(await readFile(new URL('results-holdout.json', import.meta.url), 'utf8'));
const markets = holdoutMarkets();

const rows = [];
const dir = await mkdtemp(join(tmpdir(), 'so-where-budget-'));
try {
  const engines = new Map();
  for (const cap of caps) engines.set(cap, (await loadEngine(dir, cap)).discoverLiveTrips);
  for (const [cohort, scenarios] of Object.entries(markets)) {
    const baseline = new Map(saved[cohort === 'primary' ? 'heldOut' : cohort]
      .filter(row => row.cap === 16).map(row => [row.seed, row]));
    assert.equal(scenarios.length, baseline.size);
    for (const scenario of scenarios) {
      const prior = baseline.get(scenario.seed);
      const oracle = exhaustiveReference(scenario);
      const minimum = oracle.best?.total ?? null;
      assert.equal(minimum, prior.reference.bestPrice);
      assert.equal(oracle.qualifying.size, prior.reference.qualifyingRoutes);
      const countries = String(scenario.details.countries);
      const expected = ['2', '2,3'].includes(countries) ? prior.affordable : prior.anchor;
      for (const [cap, discover] of engines) {
        const calls = [];
        const result = await discover(scenario.details, fixtureProvider(scenario, calls), referenceDate, cap);
        assert.ok(calls.length <= cap);
        assert.equal(result.requests, calls.length);
        for (const trip of result.trips) {
          assert.equal(validateResult(trip, scenario), null);
          assert.ok(oracle.qualifying.has(trip.route.join('/')) && trip.total >= minimum);
        }
        const best = result.trips[0]?.total ?? null;
        const areas = result.coveredAreas.length;
        const verified = new Set(result.trips.map(trip => trip.discoveryArea)).size;
        if (cap === 16) {
          assert.equal(best, expected.bestPrice);
          assert.equal(calls.length, expected.requests);
          assert.equal(areas, expected.discoveredAreas);
          assert.equal(verified, expected.qualifiedAreas);
          assert.deepEqual(result.trips.map(trip => JSON.stringify([trip.route, trip.total, trip.seller,
            trip.legs.map(leg => [leg.depart, leg.arrive, leg.flightNumbers]), Boolean(trip.legBookings)])), expected.offerKeys);
        }
        rows.push({ cohort, seed: scenario.seed, countries: countries.replace(',', '-'), cap, minimum, best,
          gap: best === null ? null : best - minimum, requests: calls.length, areas, verified });
      }
    }
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
const csv = [Object.keys(rows[0]), ...rows.map(row => Object.values(row))].map(row => row.join(',')).join('\n');
await writeFile(new URL('paired-markets-budget.csv', import.meta.url), csv + '\n');
console.log('Verified 220 saved baselines and all ' + rows.length + ' market-budget pairs.');
