import test from 'node:test';
import assert from 'node:assert/strict';
import { exploreTrip } from './alternatives.mjs';
import { sampleSearch } from './sample-trips.mjs';
import { countryLoops, criteria, regions, sampleRouteOptions, shift } from './planner.mjs';
import { createTripApi } from './server-core.mjs';
import { connectionEvidence } from './travel-evidence.mjs';

const now = '2026-12-18';
const search = { region: 'Europe', month: 1, duration: 14, countries: 3 };
const trip = sampleSearch(search, now).trips[0];
const investigate = question => exploreTrip({ search, trip, question }, now);

test('date counterfactuals preserve the stops, modes and total duration', () => {
  const result = investigate('How much cheaper would this be if I could leave up to three days earlier?');
  assert.ok(result.proposals.length);
  assert.ok(result.proposals.every(proposal => proposal.priceDelta >= 0));
  for (const { trip: proposed } of result.proposals) {
    assert.deepEqual(proposed.route, trip.route);
    assert.deepEqual(proposed.legs.map(leg => leg.mode), trip.legs.map(leg => leg.mode));
    const stays = itinerary => itinerary.legs.slice(1).map((leg, index) =>
      Date.parse(leg.depart.slice(0, 10)) - Date.parse(itinerary.legs[index].arrive.slice(0, 10)));
    assert.deepEqual(stays(proposed), stays(trip));
    assert.equal(proposed.nights, trip.nights);
    assert.ok(proposed.legs[0].depart < trip.legs[0].depart);
  }
  assert.equal(result.examined, 3);
});

test('trade-offs meet the requested price and time bounds', () => {
  const { proposals } = investigate("I'd pay up to $100 more if it saved me at least 10 hours of travel.");
  assert.ok(proposals.length);
  for (const proposal of proposals) {
    assert.ok(proposal.priceDelta <= 100);
    assert.ok(proposal.minutesDelta <= -600);
    assert.deepEqual(proposal.trip.route, trip.route);
    assert.equal(proposal.trip.nights, trip.nights);
  }
});

test('replacement, route reversal, and added country preserve requested context', () => {
  const replacement = investigate('Keep Lisbon and Paris, but replace Barcelona with somewhere cheaper.');
  assert.ok(replacement.proposals.length);
  for (const proposal of replacement.proposals) {
    assert.ok(proposal.trip.route.includes('LIS') && proposal.trip.route.includes('CDG'));
    assert.ok(!proposal.trip.route.includes('BCN'));
    assert.deepEqual(proposal.search.included, ['LIS', 'CDG']);
  }
  assert.match(replacement.message, /No tested replacement reduced/);
  assert.match(investigate('Replace Barcelona with Madrid').message, /outside the available destination/);
  const reversed = investigate('Would reversing the order of these cities save money?');
  assert.deepEqual(reversed.proposals[0].trip.route, trip.route.slice().reverse());
  const added = investigate('Add another country without extending my trip');
  assert.ok(added.proposals.length);
  for (const proposal of added.proposals) {
    assert.equal(proposal.trip.route.length, trip.route.length + 1);
    assert.equal(proposal.trip.nights, trip.nights);
    assert.equal(proposal.search.countries, 4);
  }
  const followup = exploreTrip({ search: added.proposals[0].search, trip: added.proposals[0].trip, question: 'Can I leave earlier?' }, now);
  assert.ok(followup.proposals.every(proposal => proposal.trip.route.length === trip.route.length + 1));
});

test('initial search includes all dates, orders, and allowed transport modes', () => {
  const request = criteria(search, now);
  let lowest = Infinity;
  for (const { route } of countryLoops(request)) {
    for (let date = request.start; date <= request.end; date = shift(date, 1)) {
      const options = sampleRouteOptions({ ...request, countries: route.length - 2 }, route, date);
      for (const option of options) lowest = Math.min(lowest, option.total);
    }
  }
  assert.equal(trip.total, lowest);
  assert.equal(trip.total, 754);
});

test('initial sample optimization includes every allowed stay allocation', () => {
  const input = { region: 'Caribbean', month: 1, countries: 2, duration: 8, flex: 2 };
  const request = criteria(input, now);
  const route = ['BOS', 'NAS', 'MBJ', 'BOS'];
  const date = request.start;
  const options = sampleRouteOptions(request, route, date);
  let lowest = Infinity;
  for (let first = request.minStay; first <= 8; first++) for (let second = request.minStay; second <= 8; second++) {
    const fixed = sampleRouteOptions({ ...request, stayNights: [first, second] }, route, date);
    for (const option of fixed) lowest = Math.min(lowest, option.total);
  }
  assert.equal(options[0].total, lowest);
});

test('proactive what-if suggestions actually relax an original constraint', () => {
  const result = investigate('');
  assert.ok(result.proposals.length);
  const request = criteria(search, now);
  for (const item of result.proposals) {
    const candidate = item.trip;
    const revised = criteria(item.search, now);
    const date = candidate.legs[0].depart.slice(0, 10);
    const nights = candidate.nights;
    const count = candidate.route.length - 2;
    assert.ok(item.constraint && item.meaningful);
    assert.ok(date < request.start || date > request.end ||
      Math.abs(nights - request.duration) > request.flex ||
      count < request.countries || count > (request.countryMax ?? request.countries) ||
      candidate.route.slice(1, -1).some(code => !regions.Europe.includes(code)));
    assert.ok(date >= revised.start && date <= revised.end);
    assert.ok(Math.abs(nights - revised.duration) <= revised.flex);
    assert.ok(count >= revised.countries && count <= (revised.countryMax ?? revised.countries));
    assert.ok(candidate.legs.every(leg => revised.modes.includes(leg.mode) && leg.hours <= revised.maxHours));
  }
  assert.ok(result.proposals.every(item => !['dates', 'reverse', 'faster', 'replace'].includes(item.kind)));
  const month = investigate('What if I left in February?');
  assert.ok(month.proposals.length && month.proposals.every(item => item.trip.legs[0].depart.startsWith('2027-02')));
  const longer = investigate('Stay three more nights');
  assert.ok(longer.proposals.length && longer.proposals.every(item => item.trip.nights === trip.nights + 3));
});

test('budget analysis only relaxes constraints when the original search cannot meet its target', () => {
  const easy = investigate('What would I have to compromise on to get this under $800?');
  const hard = investigate('What would I have to compromise on to get this under $700?');
  const combined = investigate('What would I have to compromise on to get this under $670?');
  assert.equal(easy.examined, 0);
  assert.equal(easy.proposals.length, 0);
  assert.ok(hard.proposals.length);
  assert.ok(hard.proposals.every(proposal => proposal.trip.total <= 700 && proposal.search.budget === 700));
  assert.ok(combined.examined > hard.examined);
  assert.ok(combined.proposals.some(proposal => proposal.kind === 'combined' && proposal.trip.total <= 670));
});

test('retrieval returns only direction-specific evidence and reports unknown or seasonal connections', () => {
  const { evidence } = investigate('Can I realistically make all these connections?');
  assert.equal(evidence.length, trip.legs.length);
  assert.ok(evidence.filter(leg => leg.mode === 'Flight').every(leg => leg.status === 'Unknown' && !leg.sources.length));
  assert.ok(evidence.some(leg => leg.mode === 'Train' && leg.sources[0].id === 'bcn-cdg-train'));
  const ferry = { legs: [{ from: 'HKT', to: 'LGK', mode: 'Ferry', depart: '2027-01-08 08:30' }] };
  assert.equal(connectionEvidence(ferry)[0].status, 'Published connection');
  assert.equal(connectionEvidence(ferry)[0].sources.length, 2);
  ferry.legs[0].depart = '2027-07-08 08:30';
  assert.equal(connectionEvidence(ferry)[0].status, 'Needs verification');
  ferry.legs[0].from = 'LGK';
  ferry.legs[0].to = 'HKT';
  assert.equal(connectionEvidence(ferry)[0].status, 'Unknown');
});

test('sample alternatives never invoke paid fare verification', async () => {
  const currentTrip = sampleSearch(search).trips[0];
  const api = createTripApi({ verification: { limits: {}, check: () => assert.fail('Unexpected paid fare check') } });
  const response = await api('POST', '/api/alternatives', () => ({ search, trip: currentTrip, question: 'Reverse the route' }));
  assert.equal(response.status, 200);
  assert.ok((await response.json()).examined > 0);
});
