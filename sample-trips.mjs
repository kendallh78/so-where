import { airportRegion, criteria, interpret, minimumDealDiscount, places, plan, regionConnections, regionGroups, regions } from './planner.mjs';

export { interpret };
export { exploreTrip } from './alternatives.mjs';
export const sampleSettings = { places, regions, regionGroups, regionConnections, minimumDealDiscount, live: false, preview: true };

export function sampleSearch(details, now) {
  const options = criteria(details, now);
  const trips = plan(options, { allCandidates: true });
  for (const trip of trips) trip.discoveryArea = airportRegion[trip.route[1]];
  return { trips, reason: 'preview', options };
}
