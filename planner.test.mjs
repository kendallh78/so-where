import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { countryLoops, criteria, evaluateDeal, interpret, matchesDestinationNights, places, plan, qualifyingDeals, regionGroups, regions, shift, utcTime } from './planner.mjs';
import { liveTrips, quoteTrip, serpSearch } from './serpapi.mjs';
import { sampleSearch } from './sample-trips.mjs';
import { siteFiles } from './server-core.mjs';

const now = '2026-12-14';

test('SerpApi empty results are distinct from failed lookups', async (t) => {
  const empty = {
    search_metadata: { status: 'Success' },
    error: "Google Flights hasn't returned any results for this query.",
  };
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(empty));
  assert.deepEqual(await serpSearch('fixture', { booking_token: 'fixture' }), empty);
  fetch.mock.mockImplementation(async () => Response.json({
    search_metadata: { status: 'Error' }, error: 'Provider timeout.',
  }));
  await assert.rejects(serpSearch('fixture', { booking_token: 'fixture' }), /could not return a quote/);
});

test('vague dates and regions become bounded, distinct search settings', () => {
  const request = criteria(interpret('Two weeks in Southwest Asia, sometime in January, back by January 30'), now);
  assert.equal(request.region, 'Middle East');
  assert.equal(request.start, '2027-01-01');
  assert.equal(request.end, '2027-01-31');
  assert.equal(request.duration, 14);
  assert.equal(request.deadline, '2027-01-30');
  assert.equal(interpret('Search Southeast Asia whenever').region, 'Southeast Asia');
  assert.equal(interpret('Search South East Asia whenever').region, 'Southeast Asia');
  assert.throws(() => criteria({ modes: [] }, now), /Select at least one/);
  assert.throws(() => criteria({ returnBy: '2027-02-30' }, now), /valid return date/);
});

test('country count, modes, local arrival and deadlines affect complete loops', () => {
  const request = criteria({ region: 'Europe', month: 1, returnBy: '2027-01-28' }, now);
  const trips = plan(request);
  assert.ok(trips[0].legs.some(({ mode }) => mode !== 'Flight'));
  for (const trip of trips) {
    assert.equal(trip.route[0], 'BOS');
    assert.equal(trip.route.at(-1), 'BOS');
    assert.equal(new Set(trip.route.slice(1, -1)).size, 3);
    assert.equal(trip.total, trip.legs.reduce((sum, leg) => sum + leg.price, 0));
    assert.ok(trip.legs.at(-1).arrive.slice(0, 10) <= request.deadline);
    assert.ok(trip.legs.every((leg) => utcTime(leg.arrive, leg.to) > utcTime(leg.depart, leg.from)));
  }
  const flights = plan({ ...request, modes: ['Flight'] });
  assert.ok(flights.length);
  assert.ok(flights.every((trip) => trip.legs.every((leg) => leg.mode === 'Flight')));
  const longer = plan({ ...request, countries: 5, duration: 19 });
  assert.equal(longer[0].legs.length, 6);
});

test('rolling departure windows reach the fare calendar across year and month boundaries', async () => {
  const reference = '2026-11-30';
  for (const [phrase, monthsAhead, end] of [
    ['next three months', 3, '2027-02-28'],
    ['next 6 months', 6, '2027-05-30'],
  ]) {
    const options = interpret(`Two weeks in Europe in the ${phrase}`);
    assert.equal(options.monthsAhead, monthsAhead);
    const request = criteria(options, reference);
    assert.equal(request.start, reference);
    assert.equal(request.end, end);
    const calls = [];
    const result = await liveTrips(request, (params) => {
      calls.push(params);
      return { prices: [] };
    }, reference);
    assert.deepEqual(result.window, { start: '2026-12-01', end });
    assert.ok(calls.length > 0 && calls.length <= 8);
    assert.ok(calls.every((params) => params.engine === 'google_flights_calendar' && params.date_range_end > end));
  }
  assert.throws(() => criteria({ monthsAhead: 4 }, reference), /departure window/);
});

test('the season and overnight control remove unsuitable crossings', () => {
  const asia = { region: 'Southeast Asia', modes: ['Flight', 'Ferry'] };
  const january = plan(criteria({ ...asia, month: 1 }, now));
  const july = plan(criteria({ ...asia, month: 7 }, now));
  assert.ok(january.some((trip) => trip.legs.some((leg) => leg.mode === 'Ferry')));
  assert.ok(july.every((trip) => trip.legs.every((leg) => leg.mode !== 'Ferry')));
  const dayTrips = plan(criteria({ region: 'Europe', month: 1, overnight: false }, now));
  assert.ok(dayTrips.every((trip) => trip.legs.slice(1, -1).every((leg) =>
    leg.depart.slice(0, 10) === leg.arrive.slice(0, 10))));
});

test('live quote walks each leg and shows the booking offer price', async () => {
  const request = criteria({ region: 'Europe', month: 1, modes: ['Flight'] }, now);
  const draft = plan(request)[0];
  const calls = [];
  const quote = await quoteTrip(draft, request, (parameters) => {
    const index = calls.push(parameters) - 1;
    if (index === draft.legs.length) {
      return { booking_options: [{ together: {
        book_with: 'Fixture seller', price: 711,
        booking_request: { url: 'https://www.google.com/travel/clk/f', post_data: 'u=fixture%2Btoken' },
      } }] };
    }
    const leg = draft.legs[index];
    return { best_flights: [{
      flights: [{
        departure_airport: { id: leg.from, time: leg.depart },
        arrival_airport: { id: leg.to, time: leg.arrive },
      }],
      total_duration: leg.hours * 60,
      departure_token: `departure-${index}`,
      booking_token: 'booking-fixture',
    }] };
  });
  assert.equal(calls.length, 5);
  assert.equal(calls[1].departure_token, 'departure-0');
  assert.equal(calls.at(-1).booking_token, 'booking-fixture');
  assert.equal(quote.status, 'quoted');
  assert.equal(quote.booking.fields.u, 'fixture+token');
  assert.equal(quote.total, 711);
  assert.equal(await quoteTrip(draft, request, () => ({})), null);
});

test('deal results enforce the budget and 35% discount with at least seven recent observations', () => {
  const request = criteria(interpret('Two weeks in Europe in January under $850 with a checked bag'), now);
  assert.equal(request.budget, 850);
  assert.equal(request.bag, 'checked');
  const history = Array.from({ length: 7 }, (_, i) => [Date.parse(shift(now, -i - 1)) / 1000, 1000]);
  const insights = { price_history: history, typical_price_range: [800, 1300] };
  const deal = evaluateDeal(650, insights, now);
  assert.deepEqual(deal, { average: 1000, observations: 7, discount: 35 });
  assert.equal(evaluateDeal(651, insights, now), null);
  assert.equal(evaluateDeal(650, { ...insights, price_history: history.slice(1) }, now), null);
  assert.equal(evaluateDeal(650, { ...insights, typical_price_range: [650, 1300] }, now), null);
  assert.equal(evaluateDeal(650, { price_history: Array(7).fill(history[0]) }, now), null);
  const quote = { status: 'quoted', total: 650, deal };
  assert.deepEqual(qualifyingDeals([quote, { ...quote, status: 'sample' }, { ...quote, deal: null }], 650), [quote]);
  assert.deepEqual(qualifyingDeals([quote], 649), []);
});

test('bag selection filters unverified seller allowances and includes the carry-on parameter', async () => {
  const request = criteria({ region: 'Europe', month: 1, modes: ['Flight'], bag: 'carry-on' }, now);
  const draft = plan(request)[0];
  const calls = [];
  const provider = (parameters) => {
    const index = calls.push(parameters) - 1;
    if (index === draft.legs.length) {
      const handoff = { url: 'https://www.google.com/travel/clk/f' };
      return { booking_options: [
        { together: { price: 500, booking_request: handoff, baggage_prices: ['1st checked bag: 90'] } },
        { separate_tickets: true, together: { price: 550, booking_request: handoff, baggage_prices: ['1 free carry-on'] } },
        { together: { price: 600, booking_request: handoff, baggage_prices: ['1 free carry-on'] } },
      ] };
    }
    const leg = draft.legs[index];
    return { best_flights: [{
      flights: [{
        departure_airport: { id: leg.from, time: leg.depart },
        arrival_airport: { id: leg.to, time: leg.arrive },
      }],
      total_duration: leg.hours * 60, departure_token: 'departure', booking_token: 'booking',
    }] };
  };
  const carryOn = await quoteTrip(draft, request, provider, now);
  assert.equal(carryOn.total, 600);
  assert.equal(calls[0].bags, 1);
  calls.length = 0;
  assert.equal(await quoteTrip(draft, { ...request, bag: 'checked' }, provider, now), null);
});

test('live search spends bounded calls and uses the cheaper observed departure date', async () => {
  const request = criteria({ region: 'Europe', month: 1 }, now);
  const calls = [];
  const result = await liveTrips(request, (parameters) => {
    calls.push(parameters);
    if (parameters.engine === 'google_flights_calendar') {
      const prices = [];
      for (let date = parameters.date_range_start; date <= parameters.date_range_end; date = shift(date, 1)) {
        prices.push({ outbound_date: date, price: parameters.departure_id === 'BOS' && date !== '2027-01-07' ? 500 : 80 });
      }
      return { prices };
    }
    if (parameters.booking_token) return { booking_options: [{ together: {
      price: 941, booking_request: { url: 'https://www.google.com/travel/clk/f', post_data: 'u=booking-fixture' },
    } }] };
    const index = Number(parameters.departure_token ?? 0);
    const leg = JSON.parse(parameters.multi_city_json)[index];
    return { best_flights: [{
      total_duration: 540, departure_token: String(index + 1), booking_token: 'booking-fixture',
      flights: [{
        departure_airport: { id: leg.departure_id, time: `${leg.date} 06:00` },
        arrival_airport: { id: leg.arrival_id, time: `${leg.date} 15:00` },
      }],
    }] };
  }, now);
  assert.equal(result.routesChecked, 2);
  assert.equal(result.trips.length, 2);
  assert.equal(result.trips[0].legs[0].depart.slice(0, 10), '2027-01-07');
  assert.equal(result.trips[0].total, 941);
  assert.ok(calls.length <= 18);
  assert.deepEqual(result.window, { start: '2027-01-01', end: '2027-01-28' });
});

test('every region has eligible routes and map coordinates', () => {
  assert.deepEqual(Object.values(regionGroups).flat(), Object.keys(regions));
  for (const [region, codes] of Object.entries(regions)) {
    for (const code of codes) assert.ok(places[code]?.[3].every(Number.isFinite));
    const options = criteria({ region }, now);
    assert.equal(options.countries, Math.min(3, codes.length));
    assert.ok([...countryLoops(options, true)].length, region);
  }
  assert.equal(criteria({ region: 'North America' }, now).countries, 2);
  assert.equal(criteria({ region: 'Australia & New Zealand' }, now).countries, 2);
  assert.throws(() => criteria({ region: 'Australia & New Zealand', countries: 3 }, now), /supports two countries/);
});

test('regional prompts produce labeled sample fares and still require actual live quotes', async () => {
  for (const [phrase, region] of [
    ['Central America', 'Central America'],
    ['Top of South America', 'South America'],
    ['Australia and New Zealand', 'Australia & New Zealand'],
    ['Oceania', 'Oceania'],
    ['Japan and South Korea', 'East Asia'],
    ['Sub-Saharan Africa', 'Sub-Saharan Africa'],
  ]) {
    const request = criteria(interpret(`Two weeks in ${phrase}`), now);
    assert.equal(request.region, region);
    assert.ok([...countryLoops(request, true)].length);
    const examples = plan(request);
    assert.ok(examples.length && examples.every(trip => trip.status === 'sample'));
    const calls = [];
    const result = await liveTrips(request, (parameters) => {
      calls.push(parameters);
      return { prices: [] };
    }, now);
    assert.equal(result.routesChecked, 2);
    assert.deepEqual(result.trips, []);
    const airfields = ['BOS', ...request.selectedAreas.flatMap((area) => regions[area])];
    assert.ok(calls.length && calls.every((call) => call.engine === 'google_flights_calendar' &&
      airfields.includes(call.departure_id) && airfields.includes(call.arrival_id)));
  }
});

test('the public sample planner covers every catalog city and departure option across all regions', () => {
  const dates = [...Array.from({ length: 13 }, (_, month) => ({ month })),
    { monthsAhead: 3 }, { monthsAhead: 6 }];
  for (const [region, codes] of Object.entries(regions)) {
    const base = { selectedRegions: [region], countries: [2, 3], duration: 14 };
    for (const window of dates) {
      const { trips, options } = sampleSearch({ ...base, ...window }, now);
      assert.ok(trips.length, `${region} ${JSON.stringify(window)}`);
      for (const trip of trips) {
        assert.equal(trip.status, 'sample');
        assert.equal(trip.route[0], 'BOS');
        assert.equal(trip.route.at(-1), 'BOS');
        const departure = trip.legs[0].depart.slice(0, 10);
        assert.ok(departure >= options.start && departure <= options.end);
      }
    }
    for (const code of codes) {
      const { trips } = sampleSearch({ ...base, included: [code], month: 1 }, now);
      assert.ok(trips.some(trip => trip.route.includes(code)), code);
    }
  }
});

test('sample flight prices vary by month and every catalog city has a bundled thumbnail', async () => {
  const base = { selectedRegions: ['North America'], nearby: false, countries: 2, duration: 14, modes: ['Flight'] };
  const january = sampleSearch({ ...base, month: 1 }, now).trips[0];
  const july = sampleSearch({ ...base, month: 7 }, now).trips[0];
  assert.ok(july.total > january.total);
  for (const code of Object.keys(places).filter(code => code !== 'BOS')) {
    const [path, type] = siteFiles[`/destinations/${code}.webp`];
    assert.equal(type, 'image/webp');
    const file = await readFile(new URL(`./site/${path}`, import.meta.url));
    assert.equal(file.toString('ascii', 8, 12), 'WEBP', code);
  }
});

test('sample baggage selections and requested nights affect the quoted trip total', () => {
  const base = { region: 'Caribbean', countries: 2, month: 1, duration: 14, flex: 0, modes: ['Flight'] };
  const unpacked = sampleSearch(base, now).trips[0];
  const carryOn = sampleSearch({ ...base, bag: 'carry-on' }, now).trips[0];
  const checked = sampleSearch({ ...base, bag: 'checked' }, now).trips[0];
  assert.ok(unpacked.total < carryOn.total && carryOn.total < checked.total);
  assert.equal(carryOn.total - unpacked.total, carryOn.legs.reduce((sum, leg) => sum + leg.baggageFee, 0));
  assert.equal(checked.total - unpacked.total, checked.legs.reduce((sum, leg) => sum + leg.baggageFee, 0));
  const longer = sampleSearch({ ...base, duration: 15 }, now).trips[0];
  assert.equal(unpacked.nights, 14);
  assert.equal(longer.nights, 15);
  assert.notEqual(longer.total, unpacked.total);
  const pacific = sampleSearch({ ...base, region: 'Pacific Islands' }, now).trips[0];
  assert.equal(pacific.nights, 14);
});

test('flexible regional loops use supported links and explicit selections use their union', () => {
  const corridor = (options) => [...countryLoops(criteria(options, now), true)]
    .find(({ route }) => ['LIS', 'BCN', 'CMN'].every((code) => route.includes(code)));
  const europe = { selectedRegions: ['Europe'], countries: 3 };
  assert.equal(corridor({ ...europe, nearby: false }), undefined);
  assert.equal(corridor(europe)?.extended, true);
  assert.equal(corridor({ ...europe, selectedRegions: [] })?.extended, true);
  assert.equal(corridor({ ...europe, selectedRegions: ['Europe', 'North Africa'], nearby: false })?.extended, false);
  assert.equal(corridor({ ...europe, modes: ['Train', 'Bus'] }), undefined);
  const request = criteria(interpret('Visit both Europe and North Africa in January'), now);
  assert.deepEqual(new Set(request.requiredRegions), new Set(['Europe', 'North Africa']));
  const routes = [...countryLoops(request, true)];
  assert.ok(routes.length && routes.every(({ route }) =>
    route.some((code) => regions.Europe.includes(code)) && route.some((code) => regions['North Africa'].includes(code))));
  const asia = interpret('East Asia or Southeast Asia');
  assert.deepEqual(new Set(asia.selectedRegions), new Set(['East Asia', 'Southeast Asia']));
  assert.equal(interpret('Asia').region, 'Asia');
  assert.throws(() => criteria({ selectedRegions: ['Unknown'] }, now), /supported regions/);
});

test('a nearby stop must leave a majority of destination nights in the selection', () => {
  const legs = [
    { from: 'BOS', arrive: '2027-01-02 09:00' },
    { from: 'LIS', depart: '2027-01-09 09:00', arrive: '2027-01-09 12:00' },
    { from: 'CMN', depart: '2027-01-15 10:00' },
  ];
  assert.equal(matchesDestinationNights(legs, ['Europe']), true);
  legs[2].depart = '2027-01-16 10:00';
  assert.equal(matchesDestinationNights(legs, ['Europe']), false);
  assert.equal(matchesDestinationNights(legs, ['Europe', 'North Africa']), true);
});

test('country ranges compare different counts without expanding the route shortlist', async () => {
  assert.deepEqual(interpret('Two weeks in Europe, 2–4 countries').countries, [2, 4]);
  assert.deepEqual(interpret('At least three countries').countries, [3, 5]);
  assert.deepEqual(interpret('Up to four countries').countries, [2, 4]);
  assert.equal(interpret('Exactly three countries').countries, 3);
  assert.throws(() => criteria({ countries: [4, 2] }, now), /Maximum countries/);
  const twoOnly = criteria({ region: 'North America', countries: [2, 5] }, now);
  assert.equal(twoOnly.countries, 2);
  assert.equal(twoOnly.countryMax, undefined);
  const request = criteria({ region: 'Europe', month: 1, countries: [2, 4] }, now);
  const loops = [...countryLoops(request, true)];
  assert.deepEqual([...new Set(loops.map(({ route }) => route.length - 2))].sort(), [2, 3, 4]);
  assert.deepEqual([...new Set([...countryLoops({ ...request, duration: 4, flex: 0 }, true)]
    .map(({ route }) => route.length - 2))], [2]);
  const calls = [];
  const result = await liveTrips(request, (parameters) => {
    calls.push(parameters);
    return { prices: [] };
  }, now);
  assert.equal(result.routesChecked, 2);
  assert.equal(result.countryCountsChecked.length, 2);
  assert.ok(result.countryCountsChecked.every((count) => count >= 2 && count <= 4));
  assert.ok(calls.length > 0 && calls.length <= 8);
});

test('flexible search can find a qualifying fare missed by strict search within the same call cap', async () => {
  const history = Array.from({ length: 7 }, (_, i) => [Date.parse(shift(now, -i - 1)) / 1000, 1000]);
  const request = { selectedRegions: ['Europe'], month: 1, countries: 3 };
  for (const nearby of [false, true]) {
    const calls = [];
    const result = await liveTrips(criteria({ ...request, nearby }, now), (parameters) => {
      calls.push(parameters);
      if (parameters.engine === 'google_flights_calendar') {
        const prices = [];
        for (let date = parameters.date_range_start; date <= parameters.date_range_end; date = shift(date, 1)) {
          prices.push({ outbound_date: date, price: 100 });
        }
        return { prices };
      }
      const legs = JSON.parse(parameters.multi_city_json);
      const crosses = legs.some(({ arrival_id }) => ['CMN', 'IST'].includes(arrival_id));
      if (parameters.booking_token) return { booking_options: [{ together: {
        price: crosses ? 590 : 980, booking_request: { url: 'https://www.google.com/travel/clk/f' },
      } }] };
      const index = Number(parameters.departure_token ?? 0);
      const { departure_id, arrival_id, date } = legs[index];
      return {
        price_insights: { price_history: history },
        best_flights: [{
          total_duration: 540, departure_token: String(index + 1), booking_token: 'booking',
          flights: [{
            departure_airport: { id: departure_id, time: `${date} 06:00` },
            arrival_airport: { id: arrival_id, time: `${date} 15:00` },
          }],
        }],
      };
    }, now);
    assert.equal(result.routesChecked, 2);
    assert.ok(calls.length <= 18);
    const deals = qualifyingDeals(result.trips, null);
    assert.equal(deals.length, Number(nearby));
    if (nearby) assert.equal(deals[0].extended, true);
  }
});
