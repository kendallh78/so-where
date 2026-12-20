import { criteria, interpret, minimumDealDiscount, places, plan, regionConnections, regionGroups, regions } from './planner.mjs';

export { interpret };
export { exploreTrip } from './alternatives.mjs';
export const sampleSettings = { places, regions, regionGroups, regionConnections, minimumDealDiscount, live: false, preview: true };

export function sampleSearch(details, now) {
  const options = criteria(details, now);
  return { trips: plan(options), reason: 'preview', options };
}
