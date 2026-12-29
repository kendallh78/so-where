import { discoverAnchorTrips } from './anchor-discovery.mjs';
import { affordable } from './benchmarks/affordability.mjs';
import { criteria, today } from './planner.mjs';

// Both engines use the same anchor and seller checks. Select once per request,
// before discovery starts, using the validated bounds rather than a route length.
export function liveDiscoveryEngine({ countries, countryMax = countries }) {
  return countries === 2 && countryMax <= 3 ? affordable : discoverAnchorTrips;
}

export function discoverLiveTrips(details, provider, now = today(), limit, options) {
  const engine = liveDiscoveryEngine(criteria(details, now, { live: true }));
  return engine(details, provider, now, limit, options);
}
