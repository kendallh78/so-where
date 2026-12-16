import { criteria, interpret, minimumDealDiscount, places, qualifyingDeals, regionConnections, regionGroups, regions } from './planner.mjs';
import { liveTrips, serpSearch } from './serpapi.mjs';

export const siteFiles = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/map.js': ['map.js', 'text/javascript'],
  '/launch.js': ['launch.js', 'text/javascript'],
  '/launch-art.js': ['launch-art.js', 'text/javascript'],
  '/world.json': ['world.json', 'application/json'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
};

function json(status, data) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function readTripInput(contentType, stream) {
  if (!contentType?.startsWith('application/json')) throw new Error('Send JSON.');
  let body = '';
  const decoder = new TextDecoder();
  for await (const chunk of stream ?? []) {
    body += decoder.decode(chunk, { stream: true });
    if (body.length > 4096) throw new Error('Trip requests must be under 4 KB.');
  }
  return JSON.parse(body + decoder.decode());
}

export function createTripApi() {
  let pricing = false;
  return async function handle(method, route, key, input) {
    if (method === 'GET' && route === '/api/settings') {
      return json(200, { places, regions, regionGroups, regionConnections, live: Boolean(key), minimumDealDiscount });
    }
    if (method !== 'POST' || !['/api/interpret', '/api/search'].includes(route)) {
      return json(404, { error: 'Page unavailable.' });
    }

    let options;
    try {
      const details = await input();
      if (route === '/api/interpret') {
        if (typeof details?.prompt !== 'string') throw new Error('Enter a trip request.');
        return json(200, interpret(details.prompt));
      }
      options = criteria(details);
    } catch (error) {
      return json(400, { error: error instanceof SyntaxError ? 'Enter valid trip details.' : error.message });
    }
    if (!key) return json(200, { options, trips: [], reason: 'live-unavailable' });
    if (!options.modes.includes('Flight')) return json(400, { error: 'Enable flights to check a live flight price.' });
    if (pricing) return json(429, { error: 'A live price check is already in progress.' });
    pricing = true;
    try {
      const { trips, window, routesChecked, countryCountsChecked, incomplete } = await liveTrips(options, (parameters) => serpSearch(key, parameters));
      const deals = qualifyingDeals(trips, options.budget);
      const aboveBudget = !deals.length && options.budget !== null && qualifyingDeals(trips, null).length > 0;
      return json(200, { options, trips: deals, aboveBudget, window, routesChecked, countryCountsChecked, incomplete });
    } catch {
      return json(502, { error: 'The fare provider could not finish this check. Try again in a moment.' });
    } finally {
      pricing = false;
    }
  };
}
