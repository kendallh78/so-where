import { airport, areaIds, discoveryLimit, discoveryQueries, estimatedHours, gatewayFares, rankRoutes } from './discovery.mjs';
import { criteria, minimumDealDiscount, places, plan, regionGroups, shift, today } from './planner.mjs';
import { quoteDiscountAnchor, quoteSeparateTrip } from './serpapi.mjs';
import { createFareCache, fareKey } from './fare-cache.mjs';
import { rankDiscoveries, valueScore } from './site/discoveries.js';

const continents = ['North America', 'South America', 'Europe', 'Asia', 'Africa', 'Oceania'];
const fareBasis = { type: 2, travel_class: 1, adults: 1, currency: 'USD' };
const anchorKey = lead => [lead.code, lead.depart, lead.average, lead.airlineCode, lead.stops].join('/');
const tripKey = quote => JSON.stringify([quote.route, quote.total, quote.legs.map(leg => [leg.depart, leg.flightNumbers])]);
const routeKey = trip => `${trip.route.join('-')}/${trip.legs[0].depart.slice(0, 10)}`;
const qualifies = (price, comparison) => Number.isFinite(comparison) && comparison > 0 && price > 0 &&
  price * 100 <= comparison * (100 - minimumDealDiscount);

function matchingBasis(parameters = {}) {
  return Object.entries({ ...fareBasis, departure_id: 'BOS' }).every(([name, value]) =>
    parameters[name] === undefined || String(parameters[name]) === String(value)) && !parameters.return_date && ['bags', 'children', 'infants_in_seat', 'infants_on_lap'].every(name =>
      parameters[name] === undefined || Number(parameters[name]) === 0);
}

export function providerAnchors(response, window) {
  if (!matchingBasis(response.search_parameters)) return [];
  const rows = Array.isArray(response.deals) ? response.deals : [];
  return rows.flatMap(row => {
    if (!row || row.return_date || row.departure_airport_code !== 'BOS' || !matchingBasis(row)) return [];
    const [lead] = gatewayFares({ deals: [row] }, 'google_flights_deals', window);
    if (!lead || !qualifies(lead.price, lead.average)) return [];
    return [{ ...lead, stops: row.stops != null && Number.isInteger(Number(row.stops)) ? Number(row.stops) : null,
      airlineCode: typeof row.airline_code === 'string' ? row.airline_code : null,
      observedAt: response.search_metadata?.created_at ?? null }];
  });
}

export async function discoverAnchorTrips(details, provider, now = today(), limit = discoveryLimit,
  { seed = [], seedAreas = [], audit, fareCache = createFareCache(), refresh = [], retained = [], refreshDiscovery = false,
    benchmarkPolicy, ticketCache, planningLimit = discoveryLimit } = {}) {
  const request = criteria(details, now, { live: true });
  if (!request.modes.includes('Flight')) throw new Error('Live discovery requires flights. Sample search supports ground-only trips.');
  const { start, end, deals, explore } = discoveryQueries(request, now);
  const window = { start, end };
  fareCache.sync?.();
  const globalDeals = { ...deals, ...fareBasis };
  const worldwide = !request.selectedAreas.length;
  const previousRegions = fareCache.recentRegions?.(globalDeals) ?? new Set();
  // A checkpoint may stop a search early without changing its allocation plan.
  const ceiling = Math.min(discoveryLimit, planningLimit);
  const cap = Math.min(ceiling, Math.max(0, limit));
  // Two anchor lookups, then one calendar, one flight and one seller lookup per remaining leg.
  const minimumVerificationRequests = 2 + request.countries * 3;
  const observations = seed.filter(lead => lead.depart >= start && lead.depart <= end);
  const leads = new Map();
  const anchors = new Map();
  const calendars = new Map();
  const responses = new Map();
  const reusedResponses = new Set();
  const rejected = new Set();
  const quotes = retained.map(trip => ({ ...trip }));
  const returnedKeys = new Set(quotes.map(tripKey));
  const retainedRoutes = new Set(quotes.map(routeKey));
  const completedAreas = new Set(quotes.map(trip => trip.discoveryArea ?? airport(trip.route[1])?.area));
  let activeArea;
  const unsuccessfulAreas = new Set();
  const attemptedAreas = new Set(seedAreas);
  const regionalDeals = new Set();
  const coveredAreas = () => [...new Set(observations.filter(eligible).map(city => city.area))].sort();
  const regions = request.selectedRegions.length
    ? [...new Set(request.selectedRegions.flatMap(name => name === 'Americas' ? continents.slice(0, 2) : [name]))]
    : continents;
  let calls = 0, reused = 0, reusedTickets = 0, checked = 0, verifiedQuotes = 0, completed = 0;
  let incomplete = false, stopped = false, aboveBudget = false, providerError;
  const checkpoints = [9, 12, 16, 24].filter(value => value <= cap);
  function recordCheckpoints(final = false) {
    if (!audit) return;
    audit.checkpoints ??= [];
    for (const checkpoint of checkpoints) if ((final || calls >= checkpoint) && !audit.checkpoints.some(row => row.limit === checkpoint)) {
      audit.checkpoints.push({ limit: checkpoint, requests: calls, routesChecked: checked, verifiedQuotes,
        anchorLeads: leads.size, verifiedAnchors: [...anchors.values()].filter(Boolean).length,
        bestPrice: quotes.length ? Math.min(...quotes.map(trip => trip.total)) : null, deals: quotes.length,
        quotes: quotes.map(trip => ({ route: trip.route, total: trip.total, anchorDeal: trip.anchorDeal })) });
    }
  }
  const cached = parameters => responses.get(fareKey(parameters)) ?? (refreshDiscovery ? undefined : fareCache.get(parameters));
  const cost = parameters => cached(parameters) === undefined ? 1 : 0;
  async function search(parameters, verifiedResponse) {
    if (verifiedResponse && reusedResponses.has(verifiedResponse)) {
      reused++;
      return verifiedResponse;
    }
    const previous = verifiedResponse ? undefined : cached(parameters);
    if (previous !== undefined) { reused++; completed++; return previous; }
    recordCheckpoints();
    if (calls >= cap) throw Object.assign(new Error('Discovery request limit reached.'), { code: 'DISCOVERY_LIMIT' });
    calls++;
    const refreshable = ['google_flights_deals', 'google_travel_explore', 'google_flights_calendar'].includes(parameters.engine);
    // A reused flight or seller response occupies its original planning slot.
    // Only actual provider calls consume a monthly reservation.
    if (verifiedResponse) {
      reusedTickets++;
      reusedResponses.add(verifiedResponse);
    }
    const response = verifiedResponse ?? await provider(refreshDiscovery && refreshable ? { ...parameters, no_cache: true } : parameters);
    completed++;
    if (!verifiedResponse) responses.set(fareKey(parameters), response);
    fareCache.remember(parameters, response);
    return response;
  }
  function handleError(error) {
    incomplete = true;
    if (['FARE_LIMIT', 'DISCOVERY_LIMIT'].includes(error.code)) stopped = true;
    if (error.code !== 'DISCOVERY_LIMIT') providerError = error;
  }
  function eligible(city) { return !request.selectedAreas.length || request.selectedAreas.includes(city.area); }
  async function scan(parameters, supplied) {
    if (stopped) return;
    try {
      const response = supplied ?? await search(parameters);
      if (supplied) reused++;
      if (fareCache.isFresh && !fareCache.isFresh(parameters, response)) { incomplete = true; return; }
      const rows = gatewayFares(response, parameters.engine, window);
      observations.push(...rows);
      if (parameters.engine === 'google_flights_deals') {
        const dealRows = Array.isArray(response.deals) ? response.deals.filter(Boolean) : [];
        if (audit) (audit.leadEvidence ??= []).push({ query: parameters.query ?? 'Anywhere',
          requestedWindow: parameters.outbound_date, returnedWindow: response.search_parameters?.outbound_date,
          returnedQuery: response.search_parameters?.query, matchingFareBasis: matchingBasis(response.search_parameters),
          outsideWindow: dealRows.filter(row => typeof row.outbound_date === 'string' &&
            (row.outbound_date < start || row.outbound_date > end)).length,
          comparisons: dealRows.map(row => ({ from: row.departure_airport_code, to: row.arrival_airport_code,
            depart: row.outbound_date, returnDate: row.return_date ?? null, price: row.price,
            comparisonPrice: row.average_price ?? null, advertisedDiscount: row.discount_percentage ?? null })) });
        for (const lead of providerAnchors(response, window).filter(eligible)) {
          const key = anchorKey(lead);
          // Keep one consistent provider comparison for the exact dated gateway.
          if (!leads.has(key) || lead.price < leads.get(key).price) leads.set(key, lead);
        }
      }
      if (audit) (audit.discovery ??= []).push({ engine: parameters.engine, area: parameters.arrival_area_id ?? parameters.query ?? 'Anywhere',
        gateways: rows.length, requests: calls });
    } catch (error) { handleError(error); }
  }
  const areasFor = name => name === 'North America' ? ['North America', 'Central America', 'Caribbean'] : regionGroups[name] ?? [name];
  const regionHasAnchor = name => [...leads.values()].some(lead => areasFor(name).includes(lead.area));
  const regionPrice = name => Math.min(Infinity, ...observations.filter(city => areasFor(name).includes(city.area)).map(city => city.price));
  function nextRegionalDeal(uncoveredOnly = false) {
    return regions.filter(name => !regionalDeals.has(name) && areaIds[name] && (!uncoveredOnly || !regionHasAnchor(name))).sort((a, b) =>
      Number(regionHasAnchor(a)) - Number(regionHasAnchor(b)) || regionPrice(a) - regionPrice(b))[0];
  }
  function fitsDiscovery(parameters) {
    // Keep a common request order at progressive checkpoints while allowing free cache reads.
    const required = cost(parameters);
    if (required && benchmarkPolicy && !benchmarkPolicy.scan({ calls, leads, worldwide, minimumVerificationRequests, ceiling })) return false;
    return required === 0 || calls + required + minimumVerificationRequests <= ceiling;
  }
  async function scanRegionalDeals(region) {
    if (!region) return false;
    const parameters = { ...deals, ...fareBasis, query: `One-way flights to ${region}` };
    if (!fitsDiscovery(parameters)) return false;
    regionalDeals.add(region);
    await scan(parameters);
    return true;
  }
  async function scanComplementaryDestinations() {
    // Deals establish the anchor. Explore is useful only in regions with a qualifying lead.
    const promising = regions.filter(regionHasAnchor).sort((a, b) => regionPrice(a) - regionPrice(b));
    for (const region of promising) {
      if (stopped) break;
      const area = areaIds[region];
      if (!area || attemptedAreas.has(area)) continue;
      const parameters = { ...explore, ...fareBasis, arrival_area_id: area };
      if (!fitsDiscovery(parameters)) continue;
      attemptedAreas.add(area);
      await scan(parameters);
    }
  }
  const routes = new Map();
  let pool = new Map();
  function rank() {
    for (const lead of leads.values()) {
      const ranking = rankRoutes(request, [...observations.filter(city => city.code !== lead.code), lead], undefined, new Set([lead.code]));
      pool = ranking.pool;
      pool.set('BOS', ranking.home);
      for (const candidate of ranking.ranked) {
        const key = anchorKey(lead) + '/' + candidate.route.join('-');
        if (!routes.has(key) && !retainedRoutes.has(`${candidate.route.join('-')}/${lead.depart}`)) {
          const record = { route: candidate.route, anchorDate: lead.depart, rankingEstimate: candidate.score, region: candidate.region, quotes: [] };
          routes.set(key, { ...candidate, key, lead, record, pairs: candidate.route.slice(2).map((to, i) => candidate.route[i + 1] + '-' + to) });
        }
      }
    }
  }
  function catalogFor(anchor, route) {
    const cities = route.map(code => pool.get(code) ?? airport(code));
    const catalog = { places: Object.fromEntries(cities.map(city => [city.code, city.place])),
      areaByAirport: Object.fromEntries(cities.map(city => [city.code, city.area])),
      hours: (from, to) => from === anchor?.leg.from && to === anchor.leg.to ? anchor.leg.hours : estimatedHours(pool.get(from) ?? airport(from), pool.get(to) ?? airport(to)) };
    if (anchor) catalog.fixedLegs = new Map([[anchor.leg.from + '-' + anchor.leg.to, anchor.leg]]);
    return catalog;
  }
  const endCalendar = [shift(end, request.duration + request.flex + 2), request.deadline ?? '9999-12-31'].sort()[0];
  function calendarParameters(pair) {
    const [from, to] = pair.split('-');
    return { engine: 'google_flights_calendar', type: 2, departure_id: from, arrival_id: to, currency: 'USD', gl: 'us', hl: 'en',
      date_range_start: start, date_range_end: endCalendar };
  }
  function remaining(candidate) {
    const anchor = anchors.get(anchorKey(candidate.lead));
    return (anchor ? 0 : 2) + candidate.pairs.reduce((sum, pair) => sum + (calendars.has(pair) ? 0 : cost(calendarParameters(pair))), 0) + candidate.pairs.length * 2;
  }
  function estimate(candidate) {
    const anchor = anchors.get(anchorKey(candidate.lead));
    const first = anchor?.leg.price ?? candidate.lead.price;
    const prices = candidate.pairs.map((pair, i) => calendars.has(pair) ? Math.min(Infinity, ...calendars.get(pair).values()) : candidate.legEstimates[i + 1]);
    const total = prices.reduce((sum, price) => sum + price, first);
    // An expensive internal flight must not consume most of a supposed budget trip.
    const disproportionate = prices.slice(0, -1).some((price, i) => calendars.has(candidate.pairs[i]) &&
      price > total / 2 && price > candidate.legEstimates[i + 1] * 2);
    return { total, disproportionate };
  }
  async function verifyAnchor(lead) {
    const key = anchorKey(lead);
    if (anchors.has(key)) return anchors.get(key);
    if (worldwide) fareCache.markRegion?.(globalDeals, lead.area);
    const evidence = { from: 'BOS', to: lead.code, date: lead.depart, advertisedPrice: lead.price, comparisonPrice: lead.average, requestsBefore: calls };
    let anchor = null;
    try {
      anchor = await quoteDiscountAnchor(lead, { ...request, catalog: catalogFor(null, ['BOS', lead.code]) }, search, now, evidence, ticketCache);
    } catch (error) { handleError(error); evidence.reason = error.message; }
    anchors.set(key, anchor);
    if (!anchor) { unsuccessfulAreas.add(lead.area); activeArea = undefined; }
    evidence.requestsAfter = calls;
    if (audit) (audit.anchorChecks ??= []).push(evidence);
    return anchor;
  }
  function investigate(record) {
    if (!record.investigated) {
      checked++;
      record.investigated = true;
      record.selectionOrder = checked;
    }
  }
  async function complete(candidate, draft, anchor, record) {
    investigate(record);
    const verification = { type: 'individual tickets', requestsBefore: calls };
    record.quotes.push(verification);
    const scoped = { ...request, start: anchor.leg.depart.slice(0, 10), end: anchor.leg.depart.slice(0, 10),
      modes: ['Flight'], catalog: catalogFor(anchor, candidate.route) };
    try {
      const quote = await quoteSeparateTrip(draft, scoped, search, now, verification, { anchor, ticketCache });
      if (!quote) { record.reason = verification.reason ?? 'no complete seller quote'; aboveBudget ||= record.reason.includes('exceeds transport budget'); return; }
      verifiedQuotes++;
      quote.anchorDeal = anchor.anchorDeal;
      verification.quote = quote;
      if (request.budget !== null && quote.total > request.budget) { aboveBudget = true; record.reason = 'above transport budget'; return; }
      if (quote.legs.slice(1, -1).some((leg, i) => leg.price > quote.total / 2 &&
        leg.price > (candidate.legEstimates?.[i + 1] ?? draft.legs[i + 1].price) * 2)) {
        record.reason = 'disproportionately expensive connecting seller fare';
        return;
      }
      if (!qualifies(quote.legs[0].price, quote.anchorDeal.comparisonPrice)) { record.reason = 'anchor quote no longer qualifies'; return; }
      quote.discoveryArea = candidate.lead.area;
      const key = tripKey(quote);
      if (!returnedKeys.has(key)) { returnedKeys.add(key); quotes.push(quote); }
      fareCache.rememberTrip?.(request, quote);
      completedAreas.add(candidate.lead.area);
      retainedRoutes.add(routeKey(quote));
      record.reason = 'qualified anchor and complete seller quotes';
      return true;
    } catch (error) { handleError(error); record.reason = error.message; }
    finally { verification.requestsAfter = calls; }
  }
  async function fetchCalendar(pair) {
    try {
      const response = await search(calendarParameters(pair));
      const dates = new Map();
      for (const { outbound_date: date, price } of response.prices ?? []) if (typeof date === 'string' && Number.isFinite(price) && price > 0) dates.set(date, Math.min(dates.get(date) ?? Infinity, price));
      calendars.set(pair, dates);
      if (audit) (audit.calendars ??= []).push({ pair, observations: dates.size, minimum: dates.size ? Math.min(...dates.values()) : null });
    } catch (error) { handleError(error); calendars.set(pair, new Map()); }
  }
  const canStart = !benchmarkPolicy || benchmarkPolicy.canStart({ minimumVerificationRequests, fareCache, refreshDiscovery, refresh, ceiling });
  if (canStart && start <= end && shift(start, request.duration - request.flex) <= (request.deadline ?? '9999-12-31')) {
    await scan(globalDeals);
    // Reuse independently indexed regional anchors without pretending they cover other provider queries.
    if (!stopped && !refreshDiscovery) for (const entry of fareCache.regionalDeals?.(globalDeals) ?? []) {
      const region = regions.find(name => entry.parameters.query === `One-way flights to ${name}`);
      if (region) regionalDeals.add(region);
      await scan(entry.parameters, entry.response);
    }
    // Look for comparison-bearing anchors in unexplored regions before expanding destinations.
    while (!stopped) {
      if (!await scanRegionalDeals(nextRegionalDeal(true))) break;
    }
    await scanComplementaryDestinations();
    rank();
    // Reprice previously shown trips and durable route hints; no cached seller handoffs are loaded after restart.
    const hints = refresh.length || retained.length || refreshDiscovery ? [] : fareCache.priorTrips?.(request) ?? [];
    for (const prior of [...refresh, ...hints]) {
      if (stopped) break;
      const lead = [...leads.values()].find(value => value.code === prior.route[1] && value.depart === prior.legs[0].depart.slice(0, 10));
      if (!lead || prior.route.some(code => !airport(code))) continue;
      const key = anchorKey(lead) + '/' + prior.route.join('-');
      const pairs = prior.route.slice(2).map((to, i) => prior.route[i + 1] + '-' + to);
      if (calls + 2 + pairs.length * 2 > ceiling) continue;
      if (hints.includes(prior) && !routes.has(key)) continue;
      const candidate = routes.get(key) ?? { route: prior.route, lead, pairs, record: { route: prior.route, anchorDate: lead.depart, quotes: [] } };
      if (audit) (audit.revalidations ??= []).push(candidate.record);
      const anchor = await verifyAnchor(candidate.lead);
      if (anchor && await complete(candidate, prior, anchor, candidate.record)) rejected.add(key);
    }
    while (!stopped) {
      const available = [];
      for (const candidate of routes.values()) {
        if (rejected.has(candidate.key) || retainedRoutes.has(`${candidate.route.join('-')}/${candidate.lead.depart}`) || anchors.has(anchorKey(candidate.lead)) && !anchors.get(anchorKey(candidate.lead))) continue;
        const { total, disproportionate } = estimate(candidate);
        const anchorPrice = anchors.get(anchorKey(candidate.lead))?.leg.price ?? candidate.lead.price;
        if (request.budget !== null && anchorPrice > request.budget) { aboveBudget = true; rejected.add(candidate.key); candidate.record.reason = 'anchor exceeds transport budget'; continue; }
        if (!Number.isFinite(total) || disproportionate) {
          candidate.record.reason = disproportionate ? 'disproportionately expensive connecting fare' : 'unavailable directional calendar';
          rejected.add(candidate.key);
          continue;
        }
        if (calls + remaining(candidate) <= ceiling) {
          const hours = candidate.route.slice(1).reduce((sum, code, index) => sum + estimatedHours(pool.get(candidate.route[index]) ?? airport(candidate.route[index]), pool.get(code) ?? airport(code)), 0);
          const score = worldwide && !benchmarkPolicy ? valueScore(total, anchorPrice, candidate.lead.average, hours) : total;
          available.push({ candidate, total, score });
        }
      }
      available.sort((a, b) => a.score - b.score || a.total - b.total);
      if (benchmarkPolicy && available.length) {
        const pair = benchmarkPolicy.probe(available, calendars, ceiling - calls - remaining(available[0].candidate));
        if (pair) { await fetchCalendar(pair); continue; }
      }
      if (worldwide && benchmarkPolicy?.diversify !== false) {
        const bestByArea = new Map();
        for (const option of available) if (!bestByArea.has(option.candidate.lead.area)) bestByArea.set(option.candidate.lead.area, option);
        const priority = ({ candidate, score, total }) => score +
          (completedAreas.has(candidate.lead.area) ? Math.min(320, 100 + total * .5) : 0) +
          (previousRegions.has(candidate.lead.area) || unsuccessfulAreas.has(candidate.lead.area) ? Math.min(120, total * .25) : 0) -
          (activeArea === candidate.lead.area && !completedAreas.has(activeArea) ? 55 : 0);
        available.splice(0, available.length, ...[...bestByArea.values()].sort((a,b) => priority(a) - priority(b) || a.total - b.total));
      }
      if (!available.length) {
        // Explore supplies geography, but only Deals can supply its provider comparison price.
        if (!await scanRegionalDeals(nextRegionalDeal())) break;
        await scanComplementaryDestinations();
        if (!stopped) rank();
        continue;
      }
      const { candidate } = available[0];
      activeArea = candidate.lead.area;
      const key = anchorKey(candidate.lead);
      if (!anchors.has(key)) { await verifyAnchor(candidate.lead); continue; }
      const anchor = anchors.get(key);
      if (!anchor) continue;
      investigate(candidate.record);
      const missing = [candidate.pairs.at(-1), ...candidate.pairs.slice(0, -1)].find(pair => !calendars.has(pair));
      if (missing) { await fetchCalendar(missing); continue; }
      rejected.add(candidate.key);
      const scoped = { ...request, start: candidate.lead.depart, end: candidate.lead.depart, modes: ['Flight'], budget: null };
      const routeCalendars = new Map([...calendars, ['BOS-' + candidate.lead.code, new Map([[candidate.lead.depart, anchor.leg.price]])]]);
      const draft = plan(scoped, { routes: [candidate], calendars: routeCalendars, catalog: catalogFor(anchor, candidate.route) })[0];
      if (!draft) { candidate.record.reason = 'no feasible dated schedule'; continue; }
      candidate.record.calendarEstimate = { total: draft.total, legs: draft.legs };
      if (request.budget !== null && draft.total > request.budget) { aboveBudget = true; candidate.record.reason = 'calendar estimate above budget'; continue; }
      if (!await complete(candidate, draft, anchor, candidate.record)) { unsuccessfulAreas.add(candidate.lead.area); activeArea = undefined; }
    }
  }
  if (!completed && !observations.length && providerError) throw providerError;
  recordCheckpoints(true);
  if (audit) {
    audit.gatewayCount = new Set(observations.filter(eligible).map(city => city.code)).size;
    audit.coveredAreas = coveredAreas();
    audit.rankedRoutes = [...routes.values()].map(({ record }) => ({ ...record, reason: record.reason ?? 'remaining request budget or anchor evidence' }));
    audit.reusedRequests = reused;
  }
  for (const [rank, options] of rankDiscoveries(quotes, 'best', worldwide).entries()) {
    for (const trip of options) trip.discoveryRank = rank;
  }
  const trips = quotes.sort((a, b) => a.total - b.total);
  return { trips, places: Object.fromEntries(trips.flatMap(trip => trip.route).filter(code => !places[code]).map(code => [code, airport(code).place])),
    reason: 'live', qualification: 'anchor', window, requests: calls - reusedTickets, reusedRequests: reused + reusedTickets, verifiedQuotes,
    ...(ticketCache ? { reusedTicketRequests: reusedTickets } : {}),
    gateways: new Set(observations.filter(eligible).map(city => city.code)).size, coveredAreas: coveredAreas(), routesChecked: checked,
    countryCountsChecked: [...new Set([...routes.values()].filter(candidate => candidate.record.investigated).map(candidate => candidate.route.length - 2))].sort(),
    anchorLeads: leads.size, verifiedAnchors: [...anchors.values()].filter(Boolean).length, aboveBudget,
    incomplete: !canStart || incomplete || stopped || [...routes.values()].some(candidate => !candidate.record.reason) };
}
