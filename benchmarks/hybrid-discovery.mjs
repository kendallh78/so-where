// Frozen affordability-first hybrid before progressive budgeting.
import { readFileSync } from 'node:fs';
import { criteria, places, regions, regionGroups, plan, qualifyingDeals, minimumDealDiscount, shift, today } from '../planner.mjs';
import { quoteTrip, quoteSeparateTrip, checkSeparateTicketHistory, oneWayParameters } from '../serpapi.mjs';
import { createFareCache, fareKey } from '../fare-cache.mjs';

let data;
const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
const areaIds = {
  Europe: '/m/02j9z', Asia: '/m/0j0k', Africa: '/m/0dg3n1', 'North America': '/m/059g4',
  'South America': '/m/06n3y', 'Central America': '/m/01tzh', Caribbean: '/m/0261m',
  'East Asia': '/m/02qnk', 'Central Asia': '/m/01z5y', 'Southeast Asia': '/m/073q1',
  'South Asia': '/m/06nn1', 'Middle East': '/m/04wsz', 'North Africa': '/m/05g2v',
  'Sub-Saharan Africa': '/m/06qtn', Oceania: '/m/05nrg', 'Pacific Islands': '/m/05nrg', 'Australia & New Zealand': '/m/0chghy', Australia: '/m/0chghy', 'New Zealand': '/m/0ctw_b',
};
const macroByArea = Object.fromEntries(Object.entries(regionGroups).flatMap(([group, areas]) => areas.map(area => [area, group])));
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
      typeof depart !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(depart) || depart < request.start || depart > request.end) return [];
    const discount = Number.isFinite(row.discount_percentage) && row.discount_percentage >= 0 && row.discount_percentage < 100
      ? row.discount_percentage : null;
    const average = Number.isFinite(row.average_price) && row.average_price > 0 ? row.average_price : null;
    return [{ ...city, price, depart, hours: Number.isFinite(row.flight_duration) ? row.flight_duration / 60 : null, discount, average }];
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
  const uncertain = [a,b].some(city => city.code !== 'BOS' && !Number.isFinite(city.price));
  return (45 + 22 * estimatedHours(a, b)) * (uncertain ? 1.2 : 1);
}

function discountLead(city) {
  const reference = Number.isFinite(city.average) ? city.average
    : Number.isFinite(city.discount) && city.discount > 0 && city.discount < 100 ? city.price / (1 - city.discount / 100) : null;
  return reference > city.price ? { price: city.price, depart: city.depart, reference, hours: city.hours } : null;
}

function mergeGateways(rows) {
  const cheapest = new Map();
  for (const row of rows) {
    const existing = cheapest.get(row.code);
    const lead = discountLead(row);
    const best = !existing || row.price < existing.price ? row : existing;
    const oldLead = existing?.discountLead;
    const fraction = value => value ? (value.reference - value.price) / value.reference : 0;
    cheapest.set(row.code, { ...best, discountLead: fraction(lead) > fraction(oldLead) ? lead : oldLead ?? null });
  }
  return [...cheapest.values()].sort((a, b) => a.price - b.price || (b.discount ?? 0) - (a.discount ?? 0));
}

// The ratio is only a ranking signal: unobserved legs have estimated costs, not
// historical baselines. Unknown discounts receive a small exploration weight.
function opportunity(cost, lead, observedPrice = lead?.price) {
  return lead && Number.isFinite(observedPrice)
    ? Math.max(0, lead.reference - observedPrice) / (cost + Math.max(0, lead.reference - observedPrice)) : null;
}

function priority(cost, signal, budget, exploratory = false) {
  // Compare complete estimated costs in dollars. A discount signal is a bounded
  // tie-breaker, not a reason to pay a large absolute price premium.
  const bonus = Math.min(exploratory ? 55 : 25, cost * (signal ?? 0) * (exploratory ? .45 : .15));
  const overBudget = budget === null ? 0 : Math.max(0, cost - budget) * .5;
  return (bonus - cost - overBudget) / 100;
}

function leadCost(city, home) {
  return city.price ?? estimatedCost(home, city) + 100;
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
    const gatewayPriority = city => {
      const cost = leadCost(city, home) + estimatedCost(city, home);
      return priority(cost, opportunity(cost, city.discountLead), request.budget);
    };
    const core = [...within].sort((a, b) => gatewayPriority(b) - gatewayPriority(a));
    const cheap = [...within].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    const discounted = core.filter(city => city.discountLead).sort((a, b) =>
      opportunity(leadCost(b, home) + estimatedCost(b, home), b.discountLead) -
      opportunity(leadCost(a, home) + estimatedCost(a, home), a.discountLead));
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
    const choices = [...new Map([...required, ...representative, ...distinct.slice(0, 10), ...cheap.slice(0, 3), ...discounted.slice(0, 3), ...nearby].map(city => [city.code, city])).values()];
    const requiredGroups = request.requiredRegions.map(name => regionGroups[name] ?? [name]);
    if (audit) (audit.gatewayShortlists ??= []).push({ areas: group, availableAirports: within.length, selectedAirports: choices.map(city => city.code) });
    // Expand the lowest-cost partial routes, preserving requested countries and region constraints.
    let frontier = [{ stops: [], total: 0, legEstimates: [] }];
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
          const price = partial.stops.length ? estimatedCost(from, city) : leadCost(city, home);
          const total = partial.total + price;
          const returnCost = estimatedCost(city, home);
          const score = total + returnCost;
          const lead = stops[0].discountLead;
          const signal = opportunity(score - leadCost(stops[0], home) + (lead?.price ?? leadCost(stops[0], home)), lead);
          const rank = priority(score, signal, request.budget);
          const candidate = { stops, total, score, rank, legEstimates: [...partial.legEstimates, price] };
          next.push(candidate);
          if (n >= request.countries) {
            if (missing.length || !requiredGroups.every(areas => stops.some(stop => areas.includes(stop.area)))) reject(stops, 'required destination or area missing');
            else if (estimatedHours(city, home) > request.maxHours) reject(stops, 'estimated return exceeds maximum travel time');
            else ranked.push({ route: ['BOS', ...stops.map(stop => stop.code), 'BOS'], score, rank,
              signal, lead, region: macroByArea[stops[0].area], area: stops[0].area,
              legEstimates: [...candidate.legEstimates, returnCost], extended: outside.length > 0 });
          }
        }
      }
      if (audit && n < maxStops) audit.beamPrunedPrefixes = (audit.beamPrunedPrefixes ?? 0) + Math.max(0, next.length - 48);
      const cheapest = next.slice().sort((a, b) => a.score - b.score);
      const promising = next.sort((a, b) => b.rank - a.rank || a.score - b.score);
      frontier = [...new Set([...cheapest.slice(0, 36), ...promising.slice(0, 12)])].slice(0, 48);
    }
  }
  return { pool, home, ranked: ranked.sort((a, b) => b.rank - a.rank || a.score - b.score) };
}

export async function discoverTrips(details, provider, now = today(), limit = discoveryLimit, { seed = [], seedAreas = [], audit, fareCache = createFareCache() } = {}) {
  const request = criteria(details, now, { live: true });
  if (!request.modes.includes('Flight')) throw new Error('Live discovery requires flights. Sample search supports ground-only trips.');
  const { start, end, deals, explore, targeted } = discoveryQueries(request, now);
  if (start > end || shift(start, request.duration - request.flex) > (request.deadline ?? '9999-12-31')) {
    return { trips: [], reason: 'live', window: { start, end }, requests: 0, routesChecked: 0, gateways: 0, incomplete: false };
  }
  let calls = 0;
  let reused = 0;
  let incomplete = false;
  let providerLimit = false;
  let completed = 0;
  const checked = [];
  const sessionResponses = new Map();
  const cached = parameters => sessionResponses.get(fareKey(parameters)) ?? fareCache.get(parameters);
  const search = async parameters => {
    const previous = cached(parameters);
    if (previous !== undefined) { reused++; completed++; return previous; }
    if (calls >= limit) throw new Error('Discovery request limit reached.');
    calls++;
    try {
      const result = await provider(parameters);
      completed++;
      sessionResponses.set(fareKey(parameters), result);
      fareCache.remember(parameters, result);
      return result;
    } catch (error) {
      if (error.code === 'FARE_LIMIT') providerLimit = true;
      throw error;
    }
  };
  const observations = seed.filter(city => city && Number.isFinite(city.price) && city.price > 0 &&
    typeof city.depart === 'string' && city.depart >= start && city.depart <= end);
  const eligible = () => observations.filter(city => !request.selectedAreas.length || request.selectedAreas.includes(city.area));
  async function scan(parameters) {
    try {
      const rows = gatewayFares(await search(parameters), parameters.engine, { start, end });
      observations.push(...rows);
      if (audit) (audit.discovery ??= []).push({ engine: parameters.engine, area: parameters.arrival_area_id ?? 'Anywhere', gateways: rows.length, requests: calls });
    } catch (error) {
      incomplete = true;
      if (providerLimit) throw error;
    }
  }
  await scan(deals);
  await scan(targeted);
  const minimumLegs = request.countries + 1;
  const discoveryCeiling = Math.min(7, limit - (minimumLegs * 2 + 1));
  const attempted = new Set([targeted.arrival_area_id ?? 'Anywhere', ...seedAreas]);
  const targets = request.selectedRegions.length
    ? [...new Set([...request.requiredRegions, ...request.selectedRegions.flatMap(name => [name, ...(regionGroups[name] ?? []),
      ...(['Oceania', 'Australia & New Zealand'].includes(name) ? ['New Zealand'] : [])])])]
    : ['Europe', 'South America', 'Asia', 'Africa', 'Oceania', 'Australia & New Zealand', 'Central America', 'Caribbean', 'North America'];
  function viableRegions() {
    const coverage = new Map();
    for (const city of eligible()) {
      const region = macroByArea[city.area];
      if (!coverage.has(region)) coverage.set(region, new Set());
      coverage.get(region).add(city.country);
    }
    return [...coverage.values()].filter(countries => countries.size >= request.countries).length;
  }
  // When there are enough potential routes, retain credits for pricing them.
  // Scan additional geographically distinct regions only while coverage is narrow.
  for (const target of targets) {
    const area = areaIds[target];
    if (!area || attempted.has(area)) continue;
    const extra = { ...explore, arrival_area_id: area };
    const ready = viableRegions();
    const selectedCoverage = new Set(eligible().map(city => city.country)).size >= request.countries;
    const missingRequired = request.requiredRegions.some(name => !eligible().some(city => (regionGroups[name] ?? [name]).includes(city.area)));
    const selectedMacros = new Set(request.selectedAreas.map(area => macroByArea[area])).size;
    const enough = request.selectedAreas.length
      ? selectedCoverage && !missingRequired && (selectedMacros <= 1 || ready >= 2 || calls >= 4)
      : ready >= 2 || (ready && calls >= 4);
    if (enough) break;
    if (calls >= discoveryCeiling && !cached(extra)) continue;
    const group = regionGroups[target] ?? [target];
    const country = target === 'New Zealand' ? 'NZ' : target === 'Australia & New Zealand' ? 'AU' : null;
    const coverage = new Set(observations.filter(city => country ? city.country === country : group.includes(city.area)).map(city => city.country));
    if (coverage.size >= (country ? 1 : request.countries)) continue;
    attempted.add(area);
    await scan(extra);
  }
  if (!completed && !observations.length) throw new Error('The fare provider could not discover destinations.');
  const { pool, home, ranked } = rankRoutes(request, observations, audit);
  if (audit) {
    audit.gatewayCount = mergeGateways(observations).length;
    audit.coveredAreas = [...new Set(observations.map(city => city.area))].sort();
    audit.rankedRoutes = ranked.map(candidate => ({ route: candidate.route, rankingEstimate: candidate.score,
      discountSignal: candidate.signal, region: candidate.region, quotes: [] }));
    audit.calendars = [];
  }
  const routeAudits = audit ? new Map(ranked.map((candidate, index) => [candidate, audit.rankedRoutes[index]])) : new Map();
  pool.set('BOS', home);
  const catalog = {
    places: Object.fromEntries([...pool].map(([code, city]) => [code, city.place])),
    areaByAirport: Object.fromEntries([...pool].map(([code, city]) => [code, city.area])),
    hours: (from, to) => estimatedHours(pool.get(from), pool.get(to)),
  };
  const calendars = new Map();
  // A dated one-way gateway fare can seed a restricted schedule when there is
  // no remaining budget for its full calendar. A seller quote is still mandatory.
  const gatewayDates = new Map();
  for (const row of observations) {
    const pair = 'BOS-' + row.code;
    if (!gatewayDates.has(pair)) gatewayDates.set(pair, new Map());
    const dates = gatewayDates.get(pair);
    dates.set(row.depart, Math.min(dates.get(row.depart) ?? Infinity, row.price));
  }
  const exhausted = new Set();
  const quotes = [];
  const scoped = { ...request, start, end, modes: ['Flight'], budget: null, catalog };
  const lastDay = [shift(end, request.duration + request.flex + 2), request.deadline ?? '9999-12-31'].sort()[0];
  const calendarRequest = pair => {
    const [from, to] = pair.split('-');
    return { ...base, engine: 'google_flights_calendar', departure_id: from, arrival_id: to, date_range_start: start, date_range_end: lastDay };
  };
  const candidates = ranked.map(candidate => ({ ...candidate, original: candidate,
    pairs: candidate.route.slice(1).map((to, i) => candidate.route[i] + '-' + to) }));
  const triedRegions = new Set();
  const triedAreas = new Set();
  const tried = new Set();
  const regionEvidence = new Map();
  function costOf(parameters) { return cached(parameters) === undefined ? 1 : 0; }
  function fullCost(candidate) {
    return candidate.pairs.reduce((sum, pair) => sum + (calendars.has(pair) ? 0 : costOf(calendarRequest(pair))), 0) + candidate.pairs.length + 1;
  }
  function gatewayFallback(candidate) {
    const pair = candidate.pairs[0];
    return !calendars.has(pair) && costOf(calendarRequest(pair)) > 0 && gatewayDates.has(pair) &&
      calls + fullCost(candidate) > limit;
  }
  function remainingCost(candidate) {
    return fullCost(candidate) - Number(gatewayFallback(candidate));
  }
  function candidateUtility(candidate) {
    const estimates = candidate.pairs.map((pair, i) => {
      const dates = calendars.get(pair);
      if (!dates) return candidate.legEstimates[i] * (i ? (regionEvidence.get(candidate.region)?.scale ?? 1) : 1);
      return Math.min(...dates.values());
    });
    const cost = estimates.reduce((sum, price) => sum + price, 0);
    const observed = calendars.get(candidate.pairs[0]);
    const leadPrice = candidate.lead ? (observed ? observed.get(candidate.lead.depart) ?? null : candidate.lead.price) : null;
    const signal = opportunity(cost - estimates[0] + (leadPrice ?? estimates[0]), candidate.lead, leadPrice);
    const incumbent = Math.min(Infinity, ...qualifyingDeals(quotes, request.budget).map(quote => quote.total));
    const exploratory = !Number.isFinite(incumbent) && quotes.length > 0;
    const diversity = exploratory && !triedRegions.has(candidate.region) ? .18 :
      exploratory && !triedAreas.has(candidate.area) ? .05 : 0;
    const reuse = candidate.pairs.filter(pair => calendars.has(pair) || cached(calendarRequest(pair)) !== undefined).length;
    return { cost, signal, utility: priority(cost, signal, request.budget, exploratory) + diversity + Math.min(.12, reuse * .04) -
      (Number.isFinite(incumbent) ? Math.max(0, cost - incumbent) / 200 : 0) };
  }
  while (!providerLimit) {
    const feasible = candidates.filter(candidate => !tried.has(candidate) && !candidate.pairs.some(pair => exhausted.has(pair)) &&
      calls + remainingCost(candidate) <= limit);
    if (!feasible.length) break;
    const scored = feasible.map(value => ({ value, ...candidateUtility(value) }))
      .sort((a, b) => b.utility - a.utility || a.value.score - b.value.score);
    const best = scored[0];
    const hasDeal = qualifyingDeals(quotes, request.budget).length > 0;
    let selected = best;
    if (!hasDeal && !quotes.length && limit - calls < (request.countries * 2 + 3) * 2 && (best.signal ?? 0) < .12) {
      const affordableSignal = scored.find(row => row.signal >= .10 && row.cost <= best.cost * 1.20 &&
        (request.budget === null || row.cost <= request.budget));
      const strong = scored.find(row => row.signal >= .25 && (request.budget === null || row.cost <= request.budget));
      selected = affordableSignal ?? strong ?? best;
    } else if (!hasDeal && quotes.length && regionEvidence.has(best.value.region)) {
      const evidence = regionEvidence.get(best.value.region);
      const credibleCheaper = evidence.threshold !== null && best.cost <= evidence.threshold * .90;
      if (!credibleCheaper) {
        const alternative = scored.find(row => !triedRegions.has(row.value.region) && (row.signal ?? .12) >= .12 &&
          (request.budget === null || row.cost <= request.budget));
        if (alternative) selected = alternative;
      }
    }
    const candidate = selected.value;
    tried.add(candidate);
    checked.push(candidate);
    triedRegions.add(candidate.region);
    triedAreas.add(candidate.area);
    const routeAudit = routeAudits.get(candidate.original);
    if (routeAudit) {
      routeAudit.investigated = true;
      routeAudit.calendarPairs = candidate.pairs;
      routeAudit.selectionPriority = selected.utility;
      routeAudit.selectionOrder = checked.length;
    }
    // A missing return invalidates the whole loop. Test it before unobserved internal legs.
    const provisionalOutbound = gatewayFallback(candidate);
    if (routeAudit && provisionalOutbound) routeAudit.provisionalOutbound = true;
    const missingPairs = [candidate.pairs.at(-1), ...candidate.pairs.slice(0, -1)].filter(pair =>
      !calendars.has(pair) && !(provisionalOutbound && pair === candidate.pairs[0]))
      .sort((a, b) => costOf(calendarRequest(a)) - costOf(calendarRequest(b)));
    for (const pair of missingPairs) {
      try {
        const response = await search(calendarRequest(pair));
        const dates = new Map();
        for (const { outbound_date: date, price } of response.prices ?? []) {
          if (typeof date === 'string' && Number.isFinite(price) && price > 0) dates.set(date, Math.min(price, dates.get(date) ?? Infinity));
        }
        if (audit) audit.calendars.push({ pair, observations: dates.size, minimum: dates.size ? Math.min(...dates.values()) : null,
          maximum: dates.size ? Math.max(...dates.values()) : null });
        if (!dates.size) { exhausted.add(pair); break; }
        calendars.set(pair, dates);
      } catch (error) {
        incomplete = true;
        exhausted.add(pair);
        if (audit) audit.calendars.push({ pair, error: error.message });
        break;
      }
    }
    const workingCalendars = provisionalOutbound ? new Map([...calendars, [candidate.pairs[0], gatewayDates.get(candidate.pairs[0])]]) : calendars;
    if (providerLimit || candidate.pairs.some(pair => !workingCalendars.has(pair))) {
      if (routeAudit) routeAudit.reason = providerLimit ? 'provider allowance reached' :
        'calendar missing for ' + candidate.pairs.filter(pair => !workingCalendars.has(pair)).join(', ');
      continue;
    }
    let draft = plan(scoped, { routes: [candidate], calendars: workingCalendars, catalog })[0];
    if (!draft) {
      if (routeAudit) routeAudit.reason = 'no feasible dated schedule from the returned calendars';
      continue;
    }
    if (candidate.lead?.depart >= start && candidate.lead.depart <= end) {
      const lead = plan({ ...scoped, start: candidate.lead.depart, end: candidate.lead.depart }, { routes: [candidate], calendars: workingCalendars, catalog })[0];
      const savings = lead ? candidate.lead.reference - lead.legs[0].price : 0;
      if (lead && savings > 0 && lead.total === draft.total) draft = lead;
    }
    const draftSignal = draft.legs[0].depart.slice(0, 10) === candidate.lead?.depart
      ? opportunity(draft.total, candidate.lead, draft.legs[0].price) : null;
    if (routeAudit) {
      routeAudit.calendarEstimate = { total: draft.total, nights: draft.nights, legs: draft.legs };
      routeAudit.datedDiscountSignal = draftSignal;
    }
    let quote;
    const multiAudit = { type: 'multi-city' };
    if (routeAudit) routeAudit.quotes.push(multiAudit);
    try {
      quote = await quoteTrip(draft, scoped, search, now, multiAudit);
      if (quote?.legBookings && !quote.deal && calls + quote.legs.reduce((sum, leg) => sum + costOf(oneWayParameters(scoped, leg)), 0) <= limit) {
        try { quote = await checkSeparateTicketHistory(quote, scoped, search, now, multiAudit, { stopWhenInsufficient: true }); }
        catch (error) { incomplete = true; multiAudit.historyError = error.message; }
      }
      if (quote) {
        quotes.push(quote); multiAudit.quote = quote;
        const estimatedOther = candidate.legEstimates.slice(1).reduce((sum, value) => sum + value, 0);
        const actualOther = draft.legs.slice(1).reduce((sum, leg) => sum + leg.price, 0);
        regionEvidence.set(candidate.region, { scale: Math.min(2.5, Math.max(.5, actualOther / estimatedOther)),
          threshold: multiAudit.history?.average ? multiAudit.history.average * (100 - minimumDealDiscount) / 100 : null });
      }
    } catch (error) {
      incomplete = true;
      multiAudit.reason = error.message;
    }
    const evidence = multiAudit.history;
    const separateCost = draft.legs.reduce((sum, leg) => sum + costOf(oneWayParameters(scoped, leg)) + 1, 0);
    const worthwhile = !quote ? draftSignal !== null || draft.total < candidate.score * .8 :
      (quote.total - draft.total >= Math.max(25, quote.total * .1) &&
        (!evidence?.average || draft.total * 100 <= evidence.average * (100 - minimumDealDiscount) || draftSignal >= .20)) ||
      (!quote.deal && !quote.legBookings && !evidence?.average && draftSignal >= .10);
    if (!providerLimit && calls + separateCost <= limit && worthwhile) {
      const separateAudit = { type: 'individual tickets' };
      if (routeAudit) routeAudit.quotes.push(separateAudit);
      try {
        const separate = await quoteSeparateTrip(draft, scoped, search, now, separateAudit, { stopWhenInsufficient: true });
        if (separate) { quotes.push(separate); separateAudit.quote = separate; }
      } catch (error) {
        incomplete = true;
        separateAudit.reason = error.message;
      }
    } else if (routeAudit) {
      routeAudit.separateTicketsReason = providerLimit || calls + separateCost > limit
        ? 'remaining request budget insufficient' : 'observed price difference did not justify checking individual tickets';
    }
    if (routeAudit) {
      for (const attempt of routeAudit.quotes) if (attempt.quote) {
        attempt.reason = attempt.quote.deal ? (request.budget !== null && attempt.quote.total > request.budget ? 'above transport budget' : 'qualified deal') :
          attempt.history?.reason ?? 'insufficient historical evidence';
      }
      routeAudit.reason = routeAudit.quotes.some(attempt => attempt.reason === 'qualified deal') ? 'qualified deal' :
        routeAudit.quotes.map(attempt => attempt.type + ': ' + (attempt.reason ?? 'no complete quote')).join('; ');
    }
  }
  if (audit) {
    for (const candidate of candidates) {
      const record = routeAudits.get(candidate.original);
      if (!record.investigated) record.reason = providerLimit ? 'provider allowance reached' :
        candidate.pairs.some(pair => exhausted.has(pair)) ? 'calendar unavailable for ' + candidate.pairs.filter(pair => exhausted.has(pair)).join(', ') :
          'remaining request budget cannot cover calendars and quote';
    }
    audit.reusedRequests = reused;
  }
  const trips = qualifyingDeals(quotes, request.budget).sort((a, b) => a.total - b.total);
  const destinations = Object.fromEntries(trips.flatMap(trip => trip.route).filter(code => !places[code]).map(code => [code, catalog.places[code]]));
  return {
    trips, places: destinations, reason: 'live', window: { start, end }, requests: calls, reusedRequests: reused,
    gateways: mergeGateways(eligible()).length, coveredAreas: [...new Set(eligible().map(city => city.area))].sort(), routesChecked: checked.length,
    countryCountsChecked: [...new Set(checked.map(({ route }) => route.length - 2))].sort(),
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
