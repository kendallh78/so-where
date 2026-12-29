import { discoverAnchorTrips } from '../anchor-discovery.mjs';

// Offline comparison only. Both arms use the same discovery queries and price probes.
function policy(diversify) {
  return {
    diversify,
    canStart({ minimumVerificationRequests, fareCache, refreshDiscovery, refresh, ceiling }) {
      // A cold search needs a discovery response in addition to the verification calls.
      // Warm observations and revalidation can change the cost of a complete circuit.
      return minimumVerificationRequests + 1 <= ceiling || refresh.length > 0 ||
        (!refreshDiscovery && fareCache.hasCalendars?.());
    },
    scan({ calls, leads, worldwide, minimumVerificationRequests, ceiling }) {
      if (!leads.size) return true;
      // Keep enough spare requests to check alternative returns before choosing a route.
      const regions = new Set([...leads.values()].map(lead => lead.area));
      if (!worldwide || regions.size > 1) return false;
      return calls + 1 + minimumVerificationRequests + 3 <= ceiling;
    },
    probe(available, calendars, spare) {
      // Leave room to recover from an unavailable seller or a missing connection.
      if (spare <= 0 || calendars.size >= 3) return null;
      const best = available[0];
      for (const { candidate, total } of available) {
        const pair = candidate.pairs.at(-1);
        if (calendars.has(pair)) continue;
        // A cheaper return could overturn the current ordering. The estimate is a
        // heuristic, so use it only to decide whether a probe is worth a request.
        if (total - candidate.legEstimates.at(-1) < best.total) return pair;
      }
      return null;
    },
  };
}

function compareWith(diversify) {
  const benchmarkPolicy = policy(diversify);
  return (details, provider, now, limit, options) =>
    discoverAnchorTrips(details, provider, now, limit, { ...options, benchmarkPolicy });
}

export const affordable = compareWith(true);
export const priceOnly = compareWith(false);
