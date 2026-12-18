import { countryLoops, criteria, interpret, minimumDealDiscount, places, plan, regionConnections, regionGroups, regions } from './planner.mjs';

export { interpret };
export const sampleSettings = { places, regions, regionGroups, regionConnections, minimumDealDiscount, live: false, preview: true };

export function sampleSearch(details, now) {
  const options = criteria(details, now);
  const routes = new Map();
  const areas = options.selectedAreas.length ? options.selectedAreas : Object.keys(regions);
  const selectedCodes = new Set(areas.flatMap(area => regions[area]));
  function shortlist(request, limit) {
    let checked = 0;
    for (const route of countryLoops(request)) {
      const extended = route.route.slice(1, -1).some(code => !selectedCodes.has(code));
      routes.set(route.route.join('/'), { ...route, extended });
      if (++checked === limit) break;
    }
  }
  // Check individual areas as well as the selected combination so a broad search
  // can see candidates throughout the destination catalog.
  if (areas.length > 1) {
    for (const area of areas) shortlist({ ...options, selectedAreas: [area] }, 3);
  }
  shortlist(options, 8);
  return { trips: plan(options, { routes: routes.values() }), reason: 'preview', options };
}
