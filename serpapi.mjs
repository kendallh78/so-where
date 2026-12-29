import { countryLoops, dailyPriceHistory, evaluateDeal, matchesDestinationNights, minimumDealDiscount, places, plan, shift, today, utcTime } from './planner.mjs';
import { fareKey } from './fare-cache.mjs';

const quoteParameters = request => ({
  currency: 'USD', gl: 'us', hl: 'en', no_cache: true,
  ...(request.bag === 'carry-on' ? { bags: 1 } : {}),
});

function selectFlight(data, draft, request, legs, index, tokenName, audit, accepts = () => true) {
  const { from, to, depart } = draft.legs[index];
  const last = index === draft.legs.length - 1;
  const options = [...data.best_flights ?? [], ...data.other_flights ?? []].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  const rejected = {};
  const reject = reason => { rejected[reason] = (rejected[reason] ?? 0) + 1; return false; };
  const step = audit ? { from, to, departureDate: depart.slice(0, 10), options: options.length, rejected } : null;
  if (step) (audit.flightSelections ??= []).push(step);
  const selected = options.find(option => {
    if (!accepts(option)) return reject('fare or connection screening');
    const first = option.flights?.[0]?.departure_airport;
    const end = option.flights?.at(-1)?.arrival_airport;
    if (!first?.time || !end?.time || first.id !== from || end.id !== to ||
      first.time.slice(0, 10) !== depart.slice(0, 10)) return reject('airport or date mismatch');
    if (!Number.isFinite(option.total_duration) || option.total_duration <= 0 || option.total_duration > request.maxHours * 60) return reject('invalid or excessive travel time');
    if (!option[tokenName]) return reject('missing continuation or booking token');
    if (!request.overnight && index > 0 && !last && first.time.slice(0, 10) !== end.time.slice(0, 10)) return reject('overnight travel excluded');
    if (last && request.deadline && end.time.slice(0, 10) > request.deadline) return reject('return deadline');
    const previous = legs.at(-1);
    if (previous && (Date.parse(first.time.slice(0, 10)) - Date.parse(previous.arrive.slice(0, 10))) / 86_400_000 < request.minStay) return reject('minimum stay');
    if (!last || !legs.length) return true;
    const nights = (Date.parse(end.time.slice(0, 10)) - Date.parse(legs[0].depart.slice(0, 10))) / 86_400_000;
    return Math.abs(nights - request.duration) <= request.flex || reject('trip length');
  });
  if (!selected) return null;
  const start = selected.flights[0].departure_airport.time;
  const end = selected.flights.at(-1).arrival_airport.time;
  const hours = (utcTime(end, to, request.catalog?.places) - utcTime(start, from, request.catalog?.places)) / 3_600_000;
  if (!Number.isFinite(hours) || hours <= 0 || hours > request.maxHours) {
    reject('local timestamp duration mismatch');
    return null;
  }
  const numbers = selected.flights.map(flight => flight.flight_number);
  if (step) step.selected = { depart: start, arrive: end, hours, flightNumbers: numbers, listedPrice: selected.price ?? null };
  return {
    leg: { from, to, mode: 'Flight', depart: start, arrive: end, sources: [], hours, flightNumbers: numbers },
    numbers, token: selected[tokenName],
  };
}

function readSeller(seller, request, records, separateTickets = false) {
  const booking = seller.booking_request;
  const record = records ? { seller: seller.book_with ?? 'Unknown', price: seller.price ?? null, bookingUrl: booking?.url ?? null } : null;
  if (record) records.push(record);
  const reject = reason => { if (record) record.reason = reason; return null; };
  if (!Number.isFinite(seller.price) || seller.price <= 0 || !booking?.url) return reject('missing valid price or online booking handoff');
  const baggage = Array.isArray(seller.baggage_prices) ? seller.baggage_prices : [];
  const bag = request.bag ?? 'none';
  if (bag !== 'none') {
    const included = bag === 'carry-on'
      ? /^(?:1 free carry.on(?: bag)?|(?:1 )?carry.on(?: bag)?\s*:?\s*(?:included|free))$/i
      : /^(?:1 free checked bag|(?:1st |first )?checked bag\s*:?\s*(?:included|free))$/i;
    if (separateTickets || !baggage.some(line => typeof line === 'string' && included.test(line.trim()))) return reject('requested baggage inclusion unverified');
  }
  let url;
  try { url = new URL(booking.url); } catch { return reject('invalid booking URL'); }
  if (url.origin !== 'https://www.google.com' || url.pathname !== '/travel/clk/f') return reject('unrecognized booking handoff');
  if (record) record.reason = 'eligible seller';
  return { total: seller.price, seller: seller.book_with ?? 'Google Flights seller',
    booking: { url: url.href, fields: Object.fromEntries(new URLSearchParams(booking.post_data ?? '')) },
    baggage, bag, separateTickets };
}

function sellerOffer(data, request, flightNumbers, audit, legs = []) {
  const returned = data.selected_flights?.flatMap(leg => leg.flights ?? []).map(flight => flight.flight_number);
  const step = audit ? { options: data.booking_options?.length ?? 0, sellers: [] } : null;
  if (step) (audit.sellerLookups ??= []).push(step);
  if (returned?.length && flightNumbers.every(Boolean) && returned.every(Boolean) &&
    returned.join('|') !== flightNumbers.join('|')) {
    if (step) step.reason = 'seller returned different flights';
    return null;
  }
  const offers = [];
  for (const option of data.booking_options ?? []) {
    const together = option.together && readSeller(option.together, request, step?.sellers, option.separate_tickets === true);
    if (together) offers.push(together);
    if (!option.separate_tickets || legs.length < 2) continue;
    const tickets = legs.map(({ from, to }, index) => {
      const seller = option[`flight_${index + 1}`];
      const offer = seller && readSeller(seller, request, step?.sellers);
      return offer ? { ...offer, from, to } : null;
    });
    if (tickets.every(Boolean)) offers.push({ total: tickets.reduce((sum, ticket) => sum + ticket.total, 0),
      seller: option.together?.book_with ?? 'Individual flight tickets', bag: request.bag ?? 'none',
      baggage: [], separateTickets: true, legBookings: tickets });
  }
  return offers.sort((a, b) => a.total - b.total)[0] ?? null;
}

function quotedTrip(draft, legs, offer, deal) {
  return { ...offer, route: draft.route, legs: offer.legBookings ? legs.map((leg, i) => ({ ...leg, price: offer.legBookings[i].total })) : legs,
    currency: 'USD', status: 'quoted', extended: draft.extended,
    nights: (Date.parse(legs.at(-1).arrive.slice(0, 10)) - Date.parse(legs[0].depart.slice(0, 10))) / 86_400_000,
    checkedAt: new Date().toISOString(), deal };
}

function preferredInsights(first, second, now) {
  if (!first) return second;
  if (!second) return first;
  return dailyPriceHistory(second, now).size > dailyPriceHistory(first, now).size ? second : first;
}

function auditPrice(audit, total, insights, deal, now) {
  if (!audit) return;
  const history = dailyPriceHistory(insights, now);
  const average = history.size ? [...history.values()].reduce((sum, point) => sum + point.price, 0) / history.size : null;
  audit.history = { observations: history.size, average, typicalRange: insights?.typical_price_range ?? null,
    discount: average ? (average - total) * 100 / average : null, qualifies: Boolean(deal),
    reason: deal ? 'qualified' : history.size < 7 ? 'fewer than seven historical observations' :
      total * 100 > average * (100 - minimumDealDiscount) ? `discount below ${minimumDealDiscount}%` : 'price at or above typical lower bound' };
}

export async function quoteTrip(draft, request, search, now = today(), audit) {
  const parameters = {
    ...quoteParameters(request), type: 3,
    multi_city_json: JSON.stringify(draft.legs.map(({ from, to, depart }) => ({
      departure_id: from, arrival_id: to, date: depart.slice(0, 10),
    }))),
  };
  const legs = [];
  const flightNumbers = [];
  let token;
  let insights;
  for (let index = 0; index < draft.legs.length; index++) {
    const data = await search({ ...parameters, ...(token ? { departure_token: token } : {}) });
    if (index === 0) insights = data.price_insights;
    if (audit) (audit.flightHistory ??= []).push({ leg: index + 1, observations: dailyPriceHistory(data.price_insights, now).size,
      typicalRange: data.price_insights?.typical_price_range ?? null, lowestPrice: data.price_insights?.lowest_price ?? null });
    const last = index === draft.legs.length - 1;
    const selected = selectFlight(data, draft, request, legs, index, last ? 'booking_token' : 'departure_token', audit);
    if (!selected) { if (audit) audit.reason = 'no eligible flight on leg ' + (index + 1); return null; }
    legs.push(selected.leg);
    flightNumbers.push(...selected.numbers);
    token = selected.token;
  }
  if (!matchesDestinationNights(legs, request.selectedAreas, request.catalog?.areaByAirport)) {
    if (audit) audit.reason = 'destination-night constraint failed';
    return null;
  }
  const data = await search({ ...parameters, booking_token: token });
  const offer = sellerOffer(data, request, flightNumbers, audit, legs);
  if (!offer) { if (audit) audit.reason = 'no eligible complete seller handoff'; return null; }
  const history = preferredInsights(insights, data.price_insights, now);
  const deal = evaluateDeal(offer.total, history, now);
  auditPrice(audit, offer.total, history, deal, now);
  return quotedTrip(draft, legs, offer, deal);
}

// A ticket is reusable only as a verified flight/seller pair. The unfiltered
// outbound query omits luggage, so the passenger's bag choice is a separate key.
function ticketKey(parameters, request, lead) {
  return JSON.stringify([fareKey(parameters), request.bag, request.maxHours, request.overnight, lead && [
    lead.price, lead.average, lead.airlineCode, lead.stops, lead.observedAt,
  ]]);
}

function freshTicket(cache, key) {
  const ticket = cache?.get(key);
  return ticket && Date.parse(ticket.checkedAt) + 600_000 > Date.now() ? ticket : undefined;
}

function rememberTicket(cache, key, ticket, data, booking, selected) {
  if (!cache || ticket) return;
  // Keep only the verified flight option, never a different combination from
  // the original search. The same booking token must pass seller checks again.
  const flights = [...data.best_flights ?? [], ...data.other_flights ?? []];
  const matches = flights.filter(option => option.booking_token === selected.token);
  if (matches.length !== 1 || !selected.numbers.length || !selected.numbers.every(Boolean)) return;
  cache.set(key, { data: { best_flights: matches, price_insights: data.price_insights, search_parameters: data.search_parameters },
    booking, checkedAt: new Date().toISOString() });
}

export async function quoteSeparateTrip(draft, request, search, now = today(), audit, { stopWhenInsufficient = false, anchor = null, ticketCache } = {}) {
  const legs = anchor ? [anchor.leg] : [];
  const legBookings = anchor ? [anchor.booking] : [];
  const histories = anchor ? [dailyPriceHistory(anchor.insights, now)] : [];
  const typical = anchor ? [anchor.insights?.typical_price_range?.[0]] : [];
  let oldest = anchor?.anchorDeal?.checkedAt;
  if (anchor && (draft.legs[0].from !== anchor.leg.from || draft.legs[0].to !== anchor.leg.to ||
    draft.legs[0].depart.slice(0, 10) !== anchor.leg.depart.slice(0, 10))) return null;
  for (const [index, { from, to, depart }] of draft.legs.entries()) {
    if (anchor && index === 0) continue;
    const parameters = oneWayParameters(request, { from, to, depart });
    const key = ticketCache && ticketKey(parameters, request);
    const ticket = freshTicket(ticketCache, key);
    const data = await search(parameters, ticket?.data);
    if (audit) (audit.flightHistory ??= []).push({ leg: index + 1, observations: dailyPriceHistory(data.price_insights, now).size,
      typicalRange: data.price_insights?.typical_price_range ?? null, lowestPrice: data.price_insights?.lowest_price ?? null });
    const internal = anchor && index < draft.legs.length - 1;
    const connectionHours = internal ? Math.min(request.maxHours, Math.max(12, request.catalog.hours(from, to) * 3)) : request.maxHours;
    const selected = selectFlight(data, draft, request, legs, index, 'booking_token', audit,
      option => !internal || option.total_duration <= connectionHours * 60);
    if (!selected || internal && selected.leg.hours > connectionHours) { if (audit) audit.reason = 'no eligible flight on leg ' + (index + 1); return null; }
    const booking = await search({ ...parameters, booking_token: selected.token }, ticket?.booking);
    const offer = sellerOffer(booking, request, selected.numbers, audit);
    if (!offer || anchor && !hasHandoff(offer)) { if (audit) audit.reason = 'no eligible seller handoff on leg ' + (index + 1); return null; }
    rememberTicket(ticketCache, key, ticket, data, booking, selected);
    if (ticket && (!oldest || ticket.checkedAt < oldest)) oldest = ticket.checkedAt;
    if (internal) {
      const projected = legBookings.reduce((sum, ticket) => sum + ticket.total, offer.total) +
        draft.legs.slice(index + 1).reduce((sum, leg) => sum + leg.price, 0);
      if (offer.total > projected / 2 && offer.total > draft.legs[index].price * 2) {
        if (audit) audit.reason = 'disproportionately expensive connecting seller fare';
        return null;
      }
    }
    legs.push({ ...selected.leg, price: offer.total });
    legBookings.push({ ...offer, from, to });
    if (anchor && request.budget !== null && legBookings.reduce((sum, ticket) => sum + ticket.total, 0) > request.budget) {
      if (audit) audit.reason = 'verified ticket subtotal exceeds transport budget';
      return null;
    }
    const insights = preferredInsights(data.price_insights, booking.price_insights, now);
    histories.push(dailyPriceHistory(insights, now));
    if (audit) (audit.legHistories ??= []).push({ from, to, observations: histories.at(-1).size, price: offer.total, seller: offer.seller });
    typical.push(insights?.typical_price_range?.[0]);
    if (stopWhenInsufficient) {
      const shared = [...histories[0].keys()].filter(date => histories.every(history => history.has(date))).length;
      if (shared < 7) {
        if (audit) audit.reason = 'fewer than seven shared historical observations; further tickets cannot qualify this bundle';
        return null;
      }
    }
  }
  if (!matchesDestinationNights(legs, request.selectedAreas, request.catalog?.areaByAirport)) {
    if (audit) audit.reason = 'destination-night constraint failed';
    return null;
  }
  const total = legs.reduce((sum, leg) => sum + leg.price, 0);
  const insights = combinedHistory(histories, typical);
  const deal = evaluateDeal(total, insights, now);
  auditPrice(audit, total, insights, deal, now);
  const quote = quotedTrip(draft, legs, { total, legBookings, seller: 'Individual flight tickets', bag: request.bag ?? 'none',
    baggage: [], separateTickets: true }, deal);
  if (ticketCache && oldest) quote.checkedAt = oldest;
  return quote;
}

function combinedHistory(histories, typical) {
  // Only comparable observation dates shared by every ticket can establish a complete-trip discount.
  const price_history = [...histories[0].keys()].filter(date => histories.every(history => history.has(date)))
    .map(date => [date * 86_400, histories.reduce((sum, history) => sum + history.get(date).price, 0)]);
  return { price_history, ...(typical.every(value => Number.isFinite(value) && value > 0)
    ? { typical_price_range: [typical.reduce((sum, value) => sum + value, 0)] } : {}) };
}

export function oneWayParameters(request, leg) {
  return { ...quoteParameters(request), type: 2, departure_id: leg.from, arrival_id: leg.to, outbound_date: leg.depart.slice(0, 10) };
}

function hasHandoff(offer) {
  return Object.keys(offer.booking.fields).length > 0 || new URL(offer.booking.url).searchParams.size > 0;
}

export async function quoteDiscountAnchor(lead, request, search, now = today(), audit = {}, ticketCache) {
  const threshold = lead.average * (100 - minimumDealDiscount) / 100;
  if (!Number.isFinite(threshold) || threshold <= 0 || lead.price > threshold) return null;
  const draft = { legs: [{ from: 'BOS', to: lead.code, depart: lead.depart + ' 00:00' }] };
  // Match the unfiltered Deals fare basis. The seller must separately confirm any requested bag is included.
  const parameters = { ...oneWayParameters({ ...request, bag: 'none' }, draft.legs[0]), travel_class: 1, adults: 1 };
  const key = ticketCache && ticketKey(parameters, request, lead);
  const ticket = freshTicket(ticketCache, key);
  const data = await search(parameters, ticket?.data);
  const matches = response => {
    const returned = response.search_parameters ?? {};
    return ['departure_id', 'arrival_id', 'outbound_date', 'type', 'travel_class', 'adults', 'currency'].every(name =>
      returned[name] === undefined || String(returned[name]) === String(parameters[name])) &&
      !returned.return_date && ['bags', 'children', 'infants_in_seat', 'infants_on_lap'].every(name =>
        returned[name] === undefined || Number(returned[name]) === 0);
  };
  if (!matches(data)) { audit.reason = 'exact flight response did not match the comparison query'; return null; }
  const selected = selectFlight(data, draft, request, [], 0, 'booking_token', audit, option => {
    if (!Number.isFinite(option.price) || option.price <= 0 || option.price > threshold) return false;
    if (Number.isInteger(lead.stops) && option.flights?.length !== lead.stops + 1) return false;
    if (lead.airlineCode && !option.flights?.some(flight => flight.flight_number?.replace(/\s/g, '').startsWith(lead.airlineCode))) return false;
    return option.flights?.every(flight => !flight.travel_class || ['economy', '1'].includes(String(flight.travel_class).toLowerCase()));
  });
  if (!selected) { audit.reason = 'no matching listed flight at the qualifying price'; return null; }
  const booking = await search({ ...parameters, booking_token: selected.token }, ticket?.booking);
  if (!matches(booking)) { audit.reason = 'seller response did not match the comparison query'; return null; }
  const offer = sellerOffer(booking, request, selected.numbers, audit);
  if (!offer || !hasHandoff(offer) || offer.total > threshold) { audit.reason = 'seller handoff unavailable or price no longer qualifies'; return null; }
  rememberTicket(ticketCache, key, ticket, data, booking, selected);
  const insights = preferredInsights(data.price_insights, booking.price_insights, now);
  const history = dailyPriceHistory(insights, now);
  const recentAverage = history.size ? [...history.values()].reduce((sum, point) => sum + point.price, 0) / history.size : null;
  const anchorDeal = { from: 'BOS', to: lead.code, depart: lead.depart, price: offer.total, comparisonPrice: lead.average,
    discount: Math.floor((lead.average - offer.total) * 100 / lead.average + 1e-9), savings: lead.average - offer.total,
    advertisedPrice: lead.price, advertisedDiscount: lead.discount, source: 'Google Flights Deals',
    comparisonObservedAt: lead.observedAt ?? null, checkedAt: ticket?.checkedAt ?? new Date().toISOString(),
    recentHistory: recentAverage === null ? null : { average: recentAverage, observations: history.size,
      discount: Math.round((recentAverage - offer.total) * 10000 / recentAverage) / 100 } };
  audit.anchorDeal = anchorDeal;
  return { leg: { ...selected.leg, price: offer.total }, booking: { ...offer, from: 'BOS', to: lead.code }, insights, anchorDeal };
}

export async function checkSeparateTicketHistory(quote, request, search, now = today(), audit, { stopWhenInsufficient = false } = {}) {
  const histories = [];
  const typical = [];
  for (const leg of quote.legs) {
    const data = await search(oneWayParameters(request, leg));
    const insights = data.price_insights;
    const history = dailyPriceHistory(insights, now);
    histories.push(history);
    typical.push(insights?.typical_price_range?.[0]);
    const options = [...data.best_flights ?? [], ...data.other_flights ?? []];
    const same = options.find(option => option.flights?.map(flight => flight.flight_number).join('|') === leg.flightNumbers?.join('|'));
    if (audit) (audit.legHistories ??= []).push({ from: leg.from, to: leg.to, observations: history.size,
      average: history.size ? [...history.values()].reduce((sum, point) => sum + point.price, 0) / history.size : null,
      typicalRange: insights?.typical_price_range ?? null, matchingFlightPrice: same?.price ?? null,
      sellerPrice: leg.price ?? null });
    if (stopWhenInsufficient) {
      const shared = [...histories[0].keys()].filter(date => histories.every(series => series.has(date))).length;
      if (shared < 7) {
        if (audit) audit.history = { observations: shared, average: null, discount: null, qualifies: false,
          reason: 'fewer than seven shared historical observations; further lookups cannot qualify this ticket bundle' };
        return { ...quote, deal: null };
      }
    }
  }
  const insights = combinedHistory(histories, typical);
  const deal = evaluateDeal(quote.total, insights, now);
  auditPrice(audit, quote.total, insights, deal, now);
  return { ...quote, deal };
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
