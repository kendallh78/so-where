import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { quoteTrip, serpSearch } from './serpapi.mjs';
import { discoveryLimit } from './discovery.mjs';
import { discoverAnchorTrips } from './anchor-discovery.mjs';
import { createDiscoveryFareCache, fareKey } from './fare-cache.mjs';
import { measureFareCredits, readFareAccount } from './fare-accounting.mjs';

export const checkLimit = 5;
export const monthLimit = 25;
export const discoveryMonthLimit = 200;
export { discoveryLimit };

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

export function createLiveDiscovery(key, usagePath, search = serpSearch, { account = search === serpSearch ? () => readFareAccount(key) : null } = {}) {
  const path = join(usagePath, 'discovery');
  const fareCache = createDiscoveryFareCache(join(path, 'index'));
  const budgeted = createBudgetedSearch(key, path, discoveryMonthLimit, search);
  const recent = new Map();
  return async details => {
    const { refreshFares = false, exploreMore = false, ...request } = details;
    const now = Date.now();
    const id = fareKey(request);
    const previous = recent.get(id);
    for (const [entry, saved] of recent) {
      if (entry !== id && saved.expires <= now) recent.delete(entry);
    }
    if (previous && (previous.expires === Infinity || previous.expires > now && !refreshFares && !exploreMore)) {
      return { ...await previous.result, requests: 0, cached: true, creditAccounting: undefined };
    }
    const retained = previous?.expires > now && !refreshFares ? previous.value?.trips ?? [] : [];
    const refresh = retained.length ? [] : previous?.value?.trips ?? [];
    const searchTrip = before => discoverAnchorTrips(request, budgeted, undefined, Number.isFinite(before?.total_searches_left) ? Math.min(discoveryLimit, before.total_searches_left) : discoveryLimit, { fareCache, refresh, retained, refreshDiscovery: refreshFares === true });
    const result = account ? measureFareCredits(path, account, searchTrip) : searchTrip();
    const saved = { result, expires: Infinity };
    recent.set(id, saved);
    try {
      saved.value = await result;
      saved.expires = retained.length ? Math.min(previous.expires, now + 10 * 60_000) : now + 10 * 60_000;
      return saved.value;
    } catch (error) {
      recent.delete(id);
      throw error;
    }
  };
}
