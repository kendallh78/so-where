import assert from 'node:assert/strict';
import test from 'node:test';
import { countryLoops, criteria, evaluateDeal, interpret, places, plan, qualifyingDeals, regionGroups, regions, shift, utcTime } from './planner.mjs';
import { liveTrips, quoteTrip } from './serpapi.mjs';

const now = '2026-12-14';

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

test('regional prompts seed live searches without creating sample fares', async () => {
  for (const [phrase, region] of [
    ['Central America', 'Central America'],
    ['Top of South America', 'South America'],
    ['Australia and New Zealand', 'Australia & New Zealand'],
    ['Oceania', 'Pacific Islands'],
    ['Japan and South Korea', 'East Asia'],
    ['Sub-Saharan Africa', 'Sub-Saharan Africa'],
  ]) {
    const request = criteria(interpret(`Two weeks in ${phrase}`), now);
    assert.equal(request.region, region);
    assert.ok([...countryLoops(request, true)].length);
    assert.deepEqual(plan(request), []);
    const calls = [];
    const result = await liveTrips(request, (parameters) => {
      calls.push(parameters);
      return { prices: [] };
    }, now);
    assert.equal(result.routesChecked, 2);
    assert.deepEqual(result.trips, []);
    const airfields = ['BOS', ...regions[region]];
    assert.ok(calls.length && calls.every((call) => call.engine === 'google_flights_calendar' &&
      airfields.includes(call.departure_id) && airfields.includes(call.arrival_id)));
  }
});
