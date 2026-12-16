import { countryLoops, criteria, interpret, minimumDealDiscount, places, plan, regionConnections, regionGroups, regions } from './planner.mjs';

export { interpret };
export const sampleSettings = { places, regions, regionGroups, regionConnections, minimumDealDiscount, live: false, preview: true };

export function sampleSearch(details) {
  const options = criteria(details);
  const routes = [];
  for (const route of countryLoops(options)) {
    routes.push(route);
    if (routes.length === 8) break;
  }
  return { trips: plan(options, { routes }), reason: 'preview', options };
}
