import { countryLoops, evaluateDeal, matchesDestinationNights, places, plan, shift, today, utcTime } from './planner.mjs';

export async function quoteTrip(draft, request, search, now = today()) {
  const parameters = {
    type: 3,
    multi_city_json: JSON.stringify(draft.legs.map(({ from, to, depart }) => ({
      departure_id: from, arrival_id: to, date: depart.slice(0, 10),
    }))),
    currency: 'USD', gl: 'us', hl: 'en', no_cache: true,
    ...(request.bag === 'carry-on' ? { bags: 1 } : {}),
  };
  const legs = [];
  const flightNumbers = [];
  let token;
  let insights;
  for (let index = 0; index < draft.legs.length; index++) {
    const { from, to, depart } = draft.legs[index];
    const data = await search({ ...parameters, ...(token ? { departure_token: token } : {}) });
    if (index === 0) insights = data.price_insights;
    const last = index === draft.legs.length - 1;
    const options = [...data.best_flights ?? [], ...data.other_flights ?? []].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    const selected = options.find((option) => {
      const first = option.flights?.[0]?.departure_airport;
      const end = option.flights?.at(-1)?.arrival_airport;
      if (!first?.time || !end?.time || first.id !== from || end.id !== to ||
        first.time.slice(0, 10) !== depart.slice(0, 10) ||
        !Number.isFinite(option.total_duration) || option.total_duration > request.maxHours * 60 ||
        !(last ? option.booking_token : option.departure_token)) return false;
      if (!request.overnight && index > 0 && !last && first.time.slice(0, 10) !== end.time.slice(0, 10)) return false;
      if (last && request.deadline && end.time.slice(0, 10) > request.deadline) return false;
      const previous = legs.at(-1);
      if (previous && (Date.parse(first.time.slice(0, 10)) - Date.parse(previous.arrive.slice(0, 10))) / 86_400_000 < request.minStay) return false;
      if (!last || !legs.length) return true;
      const nights = (Date.parse(end.time.slice(0, 10)) - Date.parse(legs[0].depart.slice(0, 10))) / 86_400_000;
      return Math.abs(nights - request.duration) <= request.flex;
    });
    if (!selected) return null;
    const start = selected.flights[0].departure_airport.time;
    const end = selected.flights.at(-1).arrival_airport.time;
    flightNumbers.push(...selected.flights.map((flight) => flight.flight_number));
    legs.push({
      from, to, mode: 'Flight', depart: start, arrive: end, sources: [],
      hours: (utcTime(end, to) - utcTime(start, from)) / 3_600_000,
    });
    token = last ? selected.booking_token : selected.departure_token;
  }

  if (!matchesDestinationNights(legs, request.selectedAreas)) return null;
  const data = await search({ ...parameters, booking_token: token });
  const returned = data.selected_flights?.flatMap((leg) => leg.flights ?? []).map((flight) => flight.flight_number);
  if (returned?.length && flightNumbers.every(Boolean) && returned.every(Boolean) &&
    returned.join('|') !== flightNumbers.join('|')) return null;
  const sellers = (data.booking_options ?? []).flatMap(({ together, separate_tickets }) =>
    together ? [{ ...together, separateTickets: separate_tickets === true }] : []);
  for (const seller of sellers.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))) {
    const booking = seller.booking_request;
    if (!Number.isFinite(seller.price) || !booking?.url) continue;
    const baggage = Array.isArray(seller.baggage_prices) ? seller.baggage_prices : [];
    const bag = request.bag ?? 'none';
    if (bag !== 'none') {
      const included = bag === 'carry-on'
        ? /^(?:1 free carry.on(?: bag)?|(?:1 )?carry.on(?: bag)?\s*:?\s*(?:included|free))$/i
        : /^(?:1 free checked bag|(?:1st |first )?checked bag\s*:?\s*(?:included|free))$/i;
      if (seller.separateTickets || !baggage.some((line) => typeof line === 'string' && included.test(line.trim()))) continue;
    }
    const url = new URL(booking.url);
    if (url.origin !== 'https://www.google.com' || url.pathname !== '/travel/clk/f') continue;
    const fields = Object.fromEntries(new URLSearchParams(booking.post_data ?? ''));
    return {
      route: draft.route, legs, currency: 'USD', status: 'quoted', total: seller.price, extended: draft.extended,
      nights: (Date.parse(legs.at(-1).arrive.slice(0, 10)) - Date.parse(legs[0].depart.slice(0, 10))) / 86_400_000,
      seller: seller.book_with ?? 'Google Flights seller', booking: { url: url.href, fields },
      baggage, bag, separateTickets: seller.separateTickets, checkedAt: new Date().toISOString(),
      deal: evaluateDeal(seller.price, insights ?? data.price_insights, now),
    };
  }
  return null;
}

function routeDistance(route) {
  const radians = Math.PI / 180;
  return route.slice(1).reduce((total, to, index) => {
    const [lon1, lat1] = places[route[index]][3];
    const [lon2, lat2] = places[to][3];
    const arc = Math.sin((lat2 - lat1) * radians / 2) ** 2 +
      Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin((lon2 - lon1) * radians / 2) ** 2;
    return total + 2 * Math.asin(Math.min(1, Math.sqrt(arc)));
  }, 0);
}

export async function liveTrips(request, search, now = today()) {
  const start = [request.start, shift(now, 1)].sort().at(-1);
  const end = [request.end, request.deadline ?? request.end,
    request.monthsAhead ? request.end : shift(start, 27)].sort()[0];
  const scoped = { ...request, start, end, modes: ['Flight'] };
  const options = [...countryLoops(scoped, true)].map((route) => ({ ...route, distance: routeDistance(route.route) }))
    .sort((a, b) => a.hours - b.hours || a.distance - b.distance);
  const first = options.find(({ extended, crossRegion }) => !extended && !crossRegion)
    ?? options.find(({ extended }) => !extended) ?? options[0];
  if (!first || start > end) return { trips: [], window: null, routesChecked: 0, countryCountsChecked: [], incomplete: false };
  const differentCounts = options.filter(({ route }) => route.length !== first.route.length);
  const alternatives = differentCounts.length ? differentCounts : options;
  const second = alternatives.find((route) => route !== first && !route.extended && route.crossRegion && !first.crossRegion)
    ?? alternatives.find(({ extended }) => extended && !first.extended)
    ?? alternatives.find(({ route }) => route[1] !== first.route[1] && route.some((stop) => !first.route.includes(stop)))
    ?? alternatives.find(({ route }) => route[1] !== first.route[1]) ?? alternatives.find((route) => route !== first);
  const routes = second ? [first, second] : [first];
  const pairs = new Set(routes.flatMap(({ route }) => route.slice(1).map((to, i) => `${route[i]}-${to}`)));
  const calendars = new Map();
  const lastLeg = [shift(end, request.duration + request.flex + 2), request.deadline ?? '9999-12-31'].sort()[0];

  // shortcut: two route orders limit provider calls even when their calendars span several months.
  const calendarResults = await Promise.allSettled([...pairs].map(async (pair) => {
    const [from, to] = pair.split('-');
    const data = await search({
      engine: 'google_flights_calendar', type: 2, departure_id: from, arrival_id: to,
      date_range_start: start, date_range_end: lastLeg, currency: 'USD', gl: 'us', hl: 'en',
    });
    const dates = new Map();
    for (const { outbound_date: date, price } of data.prices ?? []) {
      if (typeof date !== 'string' || !Number.isFinite(price) || price <= 0) continue;
      dates.set(date, Math.min(price, dates.get(date) ?? Infinity));
    }
    calendars.set(pair, dates);
  }));
  if (calendarResults.every(({ status }) => status === 'rejected')) throw new Error('Fare calendars unavailable.');
  const shortlist = plan(scoped, { routes, calendars });
  const quotes = await Promise.allSettled(shortlist.map((draft) => quoteTrip(draft, scoped, search, now)));
  if (quotes.length && quotes.every(({ status }) => status === 'rejected')) throw new Error('Booking quotes unavailable.');
  return {
    trips: quotes.flatMap((result) => result.status === 'fulfilled' && result.value ? [result.value] : [])
      .sort((a, b) => a.total - b.total),
    window: { start, end }, routesChecked: routes.length,
    countryCountsChecked: [...new Set(routes.map(({ route }) => route.length - 2))].sort((a, b) => a - b),
    incomplete: [...calendarResults, ...quotes].some(({ status }) => status === 'rejected'),
  };
}

export async function serpSearch(key, parameters) {
  const query = new URLSearchParams({ engine: 'google_flights', api_key: key, ...parameters });
  const response = await fetch(`https://serpapi.com/search.json?${query}`, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error('SerpApi could not return a quote.');
  const data = await response.json();
  if (data.error && data.search_metadata?.status !== 'Success') {
    throw new Error('SerpApi could not return a quote.');
  }
  return data;
}
