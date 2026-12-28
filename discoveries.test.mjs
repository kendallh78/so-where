import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleSearch } from './sample-trips.mjs';
import { rankDiscoveries, travelMinutes } from './site/discoveries.js';

const now = '2026-12-18';
const search = { month: 1, countries: [2, 3], duration: 14, flex: 2, nearby: true };

test('Anywhere selects distinct regions before truncation and retains real reverse options', () => {
  const { trips } = sampleSearch(search, now);
  const groups = rankDiscoveries(trips).slice(0, 5);
  const initial = groups.map(([trip]) => trip);
  assert.equal(initial.length, 5);
  assert.equal(initial[0].total, 475);
  assert.equal(initial[0].total, Math.min(...trips.map(t => t.total)));
  assert.ok(new Set(initial.map(t => t.discoveryArea)).size >= 3);
  const stops = initial.flatMap(t => t.route.slice(1, -1));
  assert.equal(new Set(stops).size, stops.length);
  assert.deepEqual(groups[0].map(t => [t.route.join('/'), t.total]), [
    ['BOS/NAS/MBJ/BOS', 475], ['BOS/MBJ/NAS/BOS', 476],
  ]);
  for (const sort of ['best', 'price', 'time']) {
    const ranked = rankDiscoveries(trips, sort);
    assert.equal(ranked.flat().length, trips.length);
    const routes = ranked.map(([t]) => t.route.join('/'));
    for (const [t] of ranked) assert.equal(routes.filter(r => r === t.route.slice().reverse().join('/')).length, 0);
  }
  const prices = rankDiscoveries(trips, 'price').map(([t]) => t.total);
  assert.deepEqual(prices, prices.slice().sort((a,b) => a - b));
  const durations = rankDiscoveries(trips, 'time').map(([t]) => travelMinutes(t));
  assert.deepEqual(durations, durations.slice().sort((a,b) => a - b));
});

test('diversity respects budget and allows repeats when the only alternatives are expensive', () => {
  const { trips } = sampleSearch({ ...search, budget: 500 }, now);
  assert.ok(trips.every(t => t.total <= 500));
  const distant = sampleSearch({ ...search, region: 'Australia & New Zealand' }, now).trips[0];
  const groups = rankDiscoveries([...trips, distant]);
  assert.equal(groups[0][0].total, 475);
  assert.equal(groups[2][0].discoveryArea, 'Caribbean');
  assert.equal(groups[3][0], distant);
});

test('verified savings can outrank cheap flights without displacing the cheapest discovery', () => {
  const { trips } = sampleSearch({ ...search, modes: ['Flight'] }, now);
  const options = ['Caribbean', 'North America', 'Central America', 'Europe', 'South America', 'East Asia']
    .map((area, index) => {
      const trip = trips.find(t => t.discoveryArea === area);
      const price = trip.legs[0].price;
      const comparisonPrice = price * (index === 0 ? 2 : 5);
      return { ...trip, status: 'quoted', anchorDeal: { price, comparisonPrice, discount: index === 0 ? 50 : 80 } };
    });
  const ranked = rankDiscoveries(options).slice(0, 5).map(([trip]) => trip);
  assert.ok(ranked.includes(options[0]));
  assert.notEqual(ranked[0], options[0]);
  assert.equal(rankDiscoveries(options, 'price')[0][0], options[0]);
  assert.equal(rankDiscoveries(options, 'discount')[0][0].anchorDeal.discount, 80);
});
