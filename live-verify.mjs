import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { quoteTrip, serpSearch } from './serpapi.mjs';
import { discoveryLimit } from './discovery.mjs';
import { liveDiscoveryEngine } from './live-discovery.mjs';
import { criteria, today } from './planner.mjs';
import { createDiscoveryFareCache, fareKey } from './fare-cache.mjs';
import { measureFareCredits, readFareAccount } from './fare-accounting.mjs';
import { rankDiscoveries } from './site/discoveries.js';

export const checkLimit = 5;
export const monthLimit = 25;
export const discoveryMonthLimit = 200;
export { discoveryLimit };
const liveFareBasis = { adults: 1, passengers: 1, children: 0, infants_in_seat: 0,
  infants_on_lap: 0, travel_class: 1, currency: 'USD', type: 2 };

export function createBudgetedSearch(key, usagePath, maximum, search = serpSearch) {
  const inFlight = new Map();
  async function reserveAndSearch(parameters) {
    const month = join(usagePath, new Date().toISOString().slice(0, 7));
    await mkdir(month, { recursive: true, mode: 0o700 });
    for (let slot = 1; slot <= maximum; slot++) {
      try {
        await mkdir(join(month, String(slot)), { mode: 0o700 });
      } catch (error) {
        if (error.code === 'EEXIST') continue;
        throw error;
      }
      return search(key, parameters);
    }
    throw Object.assign(new Error(`The private monthly limit of ${maximum} fare requests has been reached.`), { code: 'FARE_LIMIT' });
  }
  return async parameters => {
    const id = fareKey(parameters);
    if (inFlight.has(id)) return inFlight.get(id);
    const pending = reserveAndSearch(parameters);
    inFlight.set(id, pending);
    try {
      return await pending;
    } finally {
      inFlight.delete(id);
    }
  };
}

export function createLiveVerifier(key, usagePath, search = serpSearch) {
  const recent = new Map();
  const budgeted = createBudgetedSearch(key, usagePath, monthLimit, search);
  return async (draft, options) => {
    const selection = JSON.stringify([draft.legs.map(({ from, to, depart }) => [from, to, depart]), options.bag,
      options.duration, options.flex, options.maxHours, options.minStay, options.deadline, options.overnight, options.selectedAreas]);
    const now = Date.now();
    for (const [id, saved] of recent) {
      if (saved.expires <= now) recent.delete(id);
    }
    if (recent.has(selection)) return recent.get(selection).result;

    let calls = 0;
    const result = quoteTrip(draft, options, async (parameters) => {
      if (calls >= checkLimit) throw Object.assign(new Error('This check reached its five-request limit.'), { code: 'FARE_LIMIT' });
      calls++;
      return budgeted(parameters);
    });

    recent.set(selection, { result, expires: now + 10 * 60_000 });
    try {
      return await result;
    } catch (error) {
      recent.delete(selection);
      throw error;
    }
  };
}

function quoteExpiry(trip) {
  return Math.min(Date.parse(trip.checkedAt), Date.parse(trip.anchorDeal.checkedAt)) + 10 * 60_000;
}

function offerKey(trip) {
  return JSON.stringify([trip.route, trip.total, trip.legs.map(leg => [leg.depart, leg.flightNumbers])]);
}

function retainedOffers(recent, scope, min, max, budget, now) {
  const offers = new Map();
  for (const saved of recent.values()) {
    if (!saved.value || saved.scope !== scope) continue;
    for (const trip of saved.value.trips) {
      const count = trip.route.length - 2;
      if (count < min || count > max || (budget !== null && trip.total > budget) || !(quoteExpiry(trip) > now)) continue;
      const key = offerKey(trip);
      const prior = offers.get(key);
      if (!prior || quoteExpiry(prior) < quoteExpiry(trip)) offers.set(key, trip);
    }
  }
  return offers;
}

export function createLiveDiscovery(key, usagePath, search = serpSearch, { account = search === serpSearch ? () => readFareAccount(key) : null } = {}) {
  const path = join(usagePath, 'discovery');
  const fareCache = createDiscoveryFareCache(join(path, 'index'));
  const budgeted = createBudgetedSearch(key, path, discoveryMonthLimit, search);
  const recent = new Map();
  const ticketCache = new Map();
  return async details => {
    const { refreshFares = false, exploreMore = false, ...request } = details;
    if (Object.entries(liveFareBasis).some(([name, value]) => request[name] !== undefined && String(request[name]) !== String(value))) {
      throw new Error('Live discovery supports one adult, one-way economy flights in USD.');
    }
    const now = Date.now();
    const date = today();
    const normalized = criteria(request, date, { live: true });
    if (!normalized.modes.includes('Flight')) throw new Error('Live discovery requires flights. Sample search supports ground-only trips.');
    const { countries: min, countryMax: max = min, budget, ...filters } = normalized;
    const scope = fareKey(filters);
    const id = fareKey(normalized);
    const previous = recent.get(id);
    for (const [entry, saved] of recent) {
      if (entry !== id && saved.expires <= now && !saved.value?.trips.some(trip => quoteExpiry(trip) > now)) recent.delete(entry);
    }
    if (previous && (previous.expires === Infinity || previous.expires > now && !refreshFares && !exploreMore)) {
      return { ...await previous.result, requests: 0, reusedTicketRequests: 0, cached: true, creditAccounting: undefined };
    }
    for (const [key, ticket] of ticketCache) {
      if (refreshFares || Date.parse(ticket.checkedAt) + 600_000 <= now) ticketCache.delete(key);
    }
    const offers = refreshFares ? new Map() : retainedOffers(recent, scope, min, max, budget, now);
    const prior = previous?.value?.trips ?? [];
    const budgetSource = !refreshFares && !exploreMore && [...recent.values()].find(saved =>
      saved.scope === scope && saved.min === min && saved.max === max && saved.budget !== budget &&
      saved.value?.trips.some(trip => quoteExpiry(trip) > now));
    if (budgetSource) {
      const trips = [...offers.values()].map(trip => ({ ...trip })).sort((a, b) => a.total - b.total);
      for (const [rank, group] of rankDiscoveries(trips, 'best', !normalized.selectedAreas.length).entries()) {
        for (const trip of group) trip.discoveryRank = rank;
      }
      return { ...budgetSource.value, trips, requests: 0, cached: true, creditAccounting: undefined,
        aboveBudget: !trips.length, reusedRequests: 0, reusedTicketRequests: 0 };
    }
    const retained = [...offers.values()];
    const refresh = prior.filter(trip => !offers.has(offerKey(trip)));
    const engine = liveDiscoveryEngine(normalized);
    // Only completed searches can supply tickets. Keep new tickets separate
    // so they cannot displace the engine's own within-search deduplication.
    const pendingTickets = new Map();
    const tickets = {
      get: key => ticketCache.get(key),
      set: (key, ticket) => {
        if (!pendingTickets.has(key)) pendingTickets.set(key, ticket);
      },
    };
    const searchTrip = before => {
      const limit = Number.isFinite(before?.total_searches_left) ? Math.min(discoveryLimit, before.total_searches_left) : discoveryLimit;
      return engine(request, budgeted, date, limit, { fareCache, refresh, retained, ticketCache: tickets, refreshDiscovery: refreshFares === true });
    };
    const result = account ? measureFareCredits(path, account, searchTrip) : searchTrip();
    const saved = { result, expires: Infinity, scope, min, max, budget };
    recent.set(id, saved);
    try {
      saved.value = await result;
      for (const [key, ticket] of pendingTickets) {
        if (!ticketCache.has(key) || ticketCache.get(key).checkedAt < ticket.checkedAt) ticketCache.set(key, ticket);
      }
      saved.value.trips = saved.value.trips.filter(trip => quoteExpiry(trip) > Date.now());
      saved.expires = Math.min(now + 10 * 60_000, ...saved.value.trips.map(quoteExpiry));
      return saved.value;
    } catch (error) {
      if (previous) recent.set(id, previous);
      else recent.delete(id);
      throw error;
    }
  };
}
