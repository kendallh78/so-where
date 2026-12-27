// Frozen pre-redesign discovery strategy, retained only for reproducible offline benchmarking.
import { readFileSync } from 'node:fs';
import { criteria, places, regions, regionGroups, plan, qualifyingDeals, shift, today } from '../planner.mjs';
import { quoteTrip, quoteSeparateTrip, checkSeparateTicketHistory } from '../serpapi.mjs';

let data;
const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
const areaIds = {
  Europe: '/m/02j9z', Asia: '/m/0j0k', Africa: '/m/0dg3n1', 'North America': '/m/059g4',
  'South America': '/m/06n3y', 'Central America': '/m/01tzh', Caribbean: '/m/0261m',
  'East Asia': '/m/02qnk', 'Central Asia': '/m/01z5y', 'Southeast Asia': '/m/073q1',
  'South Asia': '/m/06nn1', 'Middle East': '/m/04wsz', 'North Africa': '/m/05g2v',
  'Sub-Saharan Africa': '/m/06qtn', Oceania: '/m/05nrg', 'Pacific Islands': '/m/05nrg', 'Australia & New Zealand': '/m/0chghy', Australia: '/m/0chghy', 'New Zealand': '/m/0ctw_b',
};
const sampleArea = Object.fromEntries(Object.entries(regions).flatMap(([area, codes]) => codes.map(code => [code, area])));
export const discoveryLimit = 16;
const base = { departure_id: 'BOS', type: 2, currency: 'USD', gl: 'us', hl: 'en' };

export function airport(code) {
  if (typeof code !== 'string' || !/^[A-Z]{3}$/.test(code)) return null;
  data ??= JSON.parse(readFileSync(new URL('../data/airports.json', import.meta.url), 'utf8'));
  const entry = data.airports[code];
  if (!entry) return null;
  const [name, country, zone, coordinates] = entry;
  const area = sampleArea[code] ?? data.areas[country];
  return { code, country, area, place: places[code] ?? [name, countryNames.of(country), zone, coordinates] };
}

export function discoveryQueries(request, now = today()) {
  const start = [request.start, shift(now, 1)].sort().at(-1);
  const end = [request.end, request.deadline ?? request.end].sort()[0];
  const deals = { ...base, engine: 'google_flights_deals', outbound_date: start === end ? start : start + ',' + end };
  const explore = { ...base, engine: 'google_travel_explore', travel_mode: 1 };
  const sixMonths = new Date(now + 'T00:00:00Z');
  sixMonths.setUTCMonth(sixMonths.getUTCMonth() + 6);
  if (start.slice(0, 7) === end.slice(0, 7) && start < sixMonths.toISOString().slice(0, 10)) explore.month = Number(start.slice(5, 7));
  const selectedArea = request.selectedRegions.length === 1 ? areaIds[request.selectedRegions[0]] : null;
  return { start, end, deals, explore, targeted: selectedArea ? { ...explore, arrival_area_id: selectedArea } : explore };
}

export function gatewayFares(response, engine, request) {
  const rows = engine === 'google_flights_deals' ? response.deals : response.destinations;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap(row => {
    if (!row || typeof row !== 'object') return [];
    const code = row.arrival_airport_code ?? row.destination_airport?.code;
    const city = airport(code);
    const price = row.price ?? row.flight_price;
    const depart = row.outbound_date ?? row.start_date;
    if (!city || city.country === 'US' || !Number.isFinite(price) || price <= 0 ||
      typeof depart !== 'string' || depart < request.start || depart > request.end) return [];
    return [{ ...city, price, depart, hours: Number.isFinite(row.flight_duration) ? row.flight_duration / 60 : null,
      discount: Number.isFinite(row.discount_percentage) ? row.discount_percentage : null }];
  });
}

function distance(a, b) {
  const rad = Math.PI / 180;
  const [x, y] = a.place[3].map(value => value * rad);
  const [u, v] = b.place[3].map(value => value * rad);
  const arc = Math.sin((y - v) / 2) ** 2 + Math.cos(y) * Math.cos(v) * Math.sin((x - u) / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(arc)));
}

function estimatedHours(a, b) {
  if (a.code === 'BOS' && b.hours && b.hours > 0) return b.hours;
  return Math.max(1.5, 1.5 + distance(a, b) / 700);
}

function estimatedCost(a, b) {
  return 45 + 22 * estimatedHours(a, b);
}

function mergeGateways(rows) {
  const cheapest = new Map();
  for (const row of rows) {
    const existing = cheapest.get(row.code);
    if (!existing || row.price < existing.price) cheapest.set(row.code, row);
  }
  return [...cheapest.values()].sort((a, b) => a.price - b.price || (b.discount ?? 0) - (a.discount ?? 0));
}

function rankRoutes(request, observations, audit) {
  const home = airport('BOS');
  const observed = mergeGateways(observations);
  const pool = new Map([...observed, ...Object.keys(places).filter(code => code !== 'BOS').map(airport)]
    .filter(Boolean).reverse().map(city => [city.code, city]));
  const groups = request.selectedAreas.length ? [request.selectedAreas] : Object.values(regionGroups);
  const ranked = [];
  const reject = (stops, reason) => {
    if (!audit) return;
    if (stops.length >= request.countries) (audit.rejectedCandidates ??= []).push({ route: ['BOS', ...stops.map(city => city.code), 'BOS'], reason });
    else {
      audit.partialRejections ??= {};
      audit.partialRejections[reason] = (audit.partialRejections[reason] ?? 0) + 1;
    }
  };
  const maxStops = Math.min(request.countryMax ?? request.countries, Math.floor((request.duration + request.flex) / request.minStay));
  for (const group of groups) {
    const within = [...pool.values()].filter(city => group.includes(city.area));
    const core = [...within].sort((a, b) =>
      (a.price ?? estimatedCost(home, a) + 100) - (b.price ?? estimatedCost(home, b) + 100));
    // Retain one inexpensive gateway per country first, then alternate airports.
    const countries = new Set();
    const distinct = core.filter(city => {
      if (countries.has(city.country)) return false;
      countries.add(city.country);
      return true;
    });
    const required = within.filter(city => request.included.includes(city.code));
    const requiredAreas = request.requiredRegions.flatMap(name => regionGroups[name] ?? [name]);
    const representative = requiredAreas.flatMap(area => core.filter(city => city.area === area).slice(0, 2));
    const nearby = request.nearby && request.selectedAreas.length ? observed.filter(city =>
      !group.includes(city.area) && distinct.some(other => estimatedHours(city, other) <= Math.min(request.maxHours, 7))).slice(0, 3) : [];
    const choices = [...new Map([...required, ...representative, ...distinct.slice(0, 10), ...core.slice(0, 3), ...nearby].map(city => [city.code, city])).values()];
    const requiredGroups = request.requiredRegions.map(name => regionGroups[name] ?? [name]);
    if (audit) (audit.gatewayShortlists ??= []).push({ areas: group, availableAirports: within.length, selectedAirports: choices.map(city => city.code) });
    // Expand the lowest-cost partial routes, preserving requested countries and region constraints.
    let frontier = [{ stops: [], total: 0 }];
    for (let n = 1; n <= maxStops; n++) {
      const next = [];
      for (const partial of frontier) {
        const from = partial.stops.at(-1) ?? home;
        for (const city of choices) {
          const stops = [...partial.stops, city];
          if (partial.stops.some(stop => stop.country === city.country)) { reject(stops, 'duplicate country'); continue; }
          if (!partial.stops.length && (!Number.isFinite(city.price) || !group.includes(city.area))) { reject(stops, 'no observed eligible outbound gateway'); continue; }
          if (estimatedHours(from, city) > request.maxHours) { reject(stops, 'estimated leg exceeds maximum travel time'); continue; }
          const outside = stops.filter(stop => !group.includes(stop.area));
          if (outside.length > 1 || (partial.stops.length && group.includes(from.area) !== group.includes(city.area) && estimatedHours(from, city) > Math.min(request.maxHours, 7))) { reject(stops, 'nearby-region constraint'); continue; }
          const missing = request.included.filter(code => !stops.some(stop => stop.code === code));
          if (missing.length > maxStops - n) { reject(stops, 'required destination cannot fit'); continue; }
          const total = partial.total + (partial.stops.length ? estimatedCost(from, city) : city.price);
          const score = total + estimatedCost(city, home);
          const candidate = { stops, total, score };
          next.push(candidate);
          if (n >= request.countries) {
            if (missing.length || !requiredGroups.every(areas => stops.some(stop => areas.includes(stop.area)))) reject(stops, 'required destination or area missing');
            else if (estimatedHours(city, home) > request.maxHours) reject(stops, 'estimated return exceeds maximum travel time');
            else ranked.push({ route: ['BOS', ...stops.map(stop => stop.code), 'BOS'], score, extended: outside.length > 0 });
          }
        }
      }
      if (audit && n < maxStops) audit.beamPrunedPrefixes = (audit.beamPrunedPrefixes ?? 0) + Math.max(0, next.length - 48);
      frontier = next.sort((a, b) => a.score - b.score).slice(0, 48);
    }
  }
  return { pool, home, ranked: ranked.sort((a, b) => a.score - b.score) };
}

export async function discoverTrips(details, provider, now = today(), limit = discoveryLimit, { seed = [], seedAreas = [], audit } = {}) {
  const request = criteria(details, now, { live: true });
  if (!request.modes.includes('Flight')) throw new Error('Live discovery requires flights. Sample search supports ground-only trips.');
  const { start, end, deals, explore, targeted } = discoveryQueries(request, now);
  if (start > end || shift(start, request.duration - request.flex) > (request.deadline ?? '9999-12-31')) {
    return { trips: [], reason: 'live', window: { start, end }, requests: 0, routesChecked: 0, gateways: 0, incomplete: false };
  }
  let calls = 0;
  let incomplete = false;
  let providerLimit = false;
  let completed = 0;
  const checked = [];
  const search = async parameters => {
    if (calls >= limit) throw new Error('Discovery request limit reached.');
    calls++;
    try {
      const result = await provider(parameters);
      completed++;
      return result;
    } catch (error) {
      if (error.code === 'FARE_LIMIT') providerLimit = true;
      throw error;
    }
  };
  const observations = [...seed];
  for (const parameters of [deals, targeted]) {
    try {
      const response = await search(parameters);
      const rows = gatewayFares(response, parameters.engine, { start, end });
      observations.push(...rows);
    } catch (error) {
      incomplete = true;
      if (providerLimit) throw error;
    }
  }
  const maximum = Math.min(7, limit - (2 * ((request.countryMax ?? request.countries) + 1) + 1));
  const attempted = new Set([targeted.arrival_area_id ?? 'Anywhere', ...seedAreas]);
  const eligible = () => observations.filter(city => !request.selectedAreas.length || request.selectedAreas.includes(city.area));
  const targets = request.selectedRegions.length
    ? [...new Set(request.selectedRegions.flatMap(name => [name, ...(regionGroups[name] ?? []),
      ...(['Oceania', 'Australia & New Zealand'].includes(name) ? ['New Zealand'] : [])]))]
    : ['Europe', 'South America', 'Asia', 'Africa', 'Oceania', 'Australia & New Zealand', 'Central America', 'Caribbean', 'North America'];
  // Reserve the entire calendar and seller-quote budget before researching gaps in geographic coverage.
  for (const target of targets) {
    if (calls >= maximum) break;
    const area = areaIds[target];
    if (!area || attempted.has(area)) continue;
    const group = regionGroups[target] ?? [target];
    const country = target === 'New Zealand' ? 'NZ' : target === 'Australia & New Zealand' ? 'AU' : null;
    const coverage = new Set(observations.filter(city => country ? city.country === country : group.includes(city.area)).map(city => city.country));
    if (coverage.size >= (country ? 1 : request.countries)) continue;
    attempted.add(area);
    const extra = { ...explore, arrival_area_id: area };
    try { observations.push(...gatewayFares(await search(extra), extra.engine, { start, end })); }
    catch (error) { incomplete = true; if (providerLimit) throw error; }
  }
  if (!completed) throw new Error('The fare provider could not discover destinations.');
  const { pool, home, ranked } = rankRoutes(request, observations, audit);
  if (audit) {
    audit.gatewayCount = mergeGateways(observations).length;
    audit.coveredAreas = [...new Set(observations.map(city => city.area))].sort();
    audit.rankedRoutes = [];
    audit.calendars = [];
  }
  pool.set('BOS', home);
  const catalog = {
    places: Object.fromEntries([...pool].map(([code, city]) => [code, city.place])),
    areaByAirport: Object.fromEntries([...pool].map(([code, city]) => [code, city.area])),
    hours: (from, to) => estimatedHours(pool.get(from), pool.get(to)),
  };
  const calendars = new Map();
  const exhausted = new Set();
  const quotes = [];
  const scoped = { ...request, start, end, modes: ['Flight'], budget: null, catalog };
  const lastDay = [shift(end, request.duration + request.flex + 2), request.deadline ?? '9999-12-31'].sort()[0];
  // Compare additional route orders only when the remaining request budget covers every missing calendar and the full quote.
  for (const candidate of ranked) {
    const routeAudit = audit ? { route: candidate.route, rankingEstimate: candidate.score, quotes: [] } : null;
    if (routeAudit) audit.rankedRoutes.push(routeAudit);
    if (checked.length >= 3 || providerLimit) {
      if (!routeAudit) break;
      routeAudit.reason = providerLimit ? 'provider allowance reached' : 'three-route investigation limit';
      continue;
    }
    const pairs = candidate.route.slice(1).map((to, i) => candidate.route[i] + '-' + to);
    if (pairs.some(pair => exhausted.has(pair))) {
      if (routeAudit) routeAudit.reason = 'calendar unavailable for ' + pairs.filter(pair => exhausted.has(pair)).join(', ');
      continue;
    }
    const missingPairs = pairs.filter(pair => !calendars.has(pair));
    if (calls + missingPairs.length + pairs.length + 1 > limit) {
      if (routeAudit) routeAudit.reason = 'remaining request budget cannot cover calendars and quote';
      continue;
    }
    checked.push(candidate);
    if (routeAudit) { routeAudit.investigated = true; routeAudit.calendarPairs = pairs; }
    for (const pair of missingPairs) {
      const [from, to] = pair.split('-');
      try {
        const response = await search({ ...base, engine: 'google_flights_calendar', departure_id: from, arrival_id: to,
          date_range_start: start, date_range_end: lastDay });
        const dates = new Map();
        for (const value of response.prices ?? []) {
          const { outbound_date: date, price } = value;
          if (typeof date === 'string' && Number.isFinite(price) && price > 0) dates.set(date, Math.min(price, dates.get(date) ?? Infinity));
        }
        if (audit) audit.calendars.push({ pair, observations: dates.size,
          minimum: dates.size ? Math.min(...dates.values()) : null, maximum: dates.size ? Math.max(...dates.values()) : null });
        if (!dates.size) { exhausted.add(pair); break; }
        calendars.set(pair, dates);
      } catch (error) {
        incomplete = true;
        exhausted.add(pair);
        if (audit) audit.calendars.push({ pair, error: error.message });
        break;
      }
    }
    if (providerLimit || pairs.some(pair => !calendars.has(pair))) {
      if (routeAudit) routeAudit.reason = providerLimit ? 'provider allowance reached' : 'calendar missing for ' + pairs.filter(pair => !calendars.has(pair)).join(', ');
      continue;
    }
    const draft = plan(scoped, { routes: [candidate], calendars, catalog })[0];
    if (!draft) {
      if (routeAudit) routeAudit.reason = 'no feasible dated schedule from the returned calendars';
      continue;
    }
    if (routeAudit) routeAudit.calendarEstimate = { total: draft.total, nights: draft.nights, legs: draft.legs };
    let quote;
    const multiAudit = routeAudit ? { type: 'multi-city' } : undefined;
    if (multiAudit) routeAudit.quotes.push(multiAudit);
    try {
      quote = await quoteTrip(draft, scoped, search, now, multiAudit);
      if (quote?.legBookings && !quote.deal && calls + pairs.length <= limit) {
        try { quote = await checkSeparateTicketHistory(quote, scoped, search, now, multiAudit); }
        catch (error) { incomplete = true; if (multiAudit) multiAudit.historyError = error.message; }
      }
      if (quote) { quotes.push(quote); if (multiAudit) multiAudit.quote = quote; }
    } catch (error) {
      incomplete = true;
      if (multiAudit) multiAudit.reason = error.message;
    }
    if (!providerLimit && calls + pairs.length * 2 <= limit &&
      ((!quote?.deal && !quote?.legBookings) || (quote && quote.total - draft.total >= Math.max(25, quote.total * .1)))) {
      const separateAudit = routeAudit ? { type: 'individual tickets' } : undefined;
      if (separateAudit) routeAudit.quotes.push(separateAudit);
      try {
        const separate = await quoteSeparateTrip(draft, scoped, search, now, separateAudit);
        if (separate) { quotes.push(separate); if (separateAudit) separateAudit.quote = separate; }
      } catch (error) {
        incomplete = true;
        if (separateAudit) separateAudit.reason = error.message;
      }
    } else if (routeAudit) {
      routeAudit.separateTicketsReason = providerLimit || calls + pairs.length * 2 > limit
        ? 'remaining request budget insufficient' : 'calendar estimate did not justify checking individual tickets';
    }
    if (routeAudit) {
      for (const attempt of routeAudit.quotes) if (attempt.quote) {
        attempt.reason = attempt.quote.deal ? (request.budget !== null && attempt.quote.total > request.budget ? 'above transport budget' : 'qualified deal') : attempt.history?.reason ?? 'insufficient historical evidence';
      }
      routeAudit.reason = routeAudit.quotes.some(attempt => attempt.reason === 'qualified deal') ? 'qualified deal' :
        routeAudit.quotes.map(attempt => attempt.type + ': ' + (attempt.reason ?? 'no complete quote')).join('; ');
    }
  }
  const trips = qualifyingDeals(quotes, request.budget).sort((a, b) => a.total - b.total);
  const destinations = Object.fromEntries(trips.flatMap(trip => trip.route).filter(code => !places[code]).map(code => [code, catalog.places[code]]));
  return {
    trips, places: destinations, reason: 'live', window: { start, end }, requests: calls,
    gateways: mergeGateways(eligible()).length, coveredAreas: [...new Set(eligible().map(city => city.area))].sort(), routesChecked: checked.length, countryCountsChecked: [...new Set(checked.map(({ route }) => route.length - 2))].sort(),
    verifiedQuotes: quotes.length, aboveBudget: quotes.some(quote => quote.deal && request.budget !== null && quote.total > request.budget),
    incomplete: incomplete || providerLimit || checked.length < ranked.length,
  };
}

export async function compareDiscovery(details, search, now = today()) {
  const request = criteria(details, now, { live: true });
  const { start, end, deals, explore } = discoveryQueries(request, now);
  const area = areaIds[request.selectedRegions[0]] ?? areaIds.Europe;
  const parameters = [explore, { ...explore, arrival_area_id: area }, deals];
  const reports = [];
  const seen = new Set();
  for (const query of parameters) {
    const started = Date.now();
    const fares = mergeGateways(gatewayFares(await search(query), query.engine, { start, end }));
    const additional = fares.filter(fare => !seen.has(fare.code)).length;
    fares.forEach(fare => seen.add(fare.code));
    reports.push({ engine: query.engine, region: query.arrival_area_id ?? 'Anywhere',
      airports: fares.length, additional, countries: new Set(fares.map(fare => fare.country)).size,
      coveredAreas: [...new Set(fares.map(fare => fare.area))].sort(), ms: Date.now() - started,
      cheapest: fares.slice(0, 10).map(({ code, price, depart, discount }) => ({ code, price, depart, discount })) });
  }
  return reports;
}
