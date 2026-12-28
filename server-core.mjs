import { exploreTrip, interpret, sampleSearch, sampleSettings } from './sample-trips.mjs';

export const siteFiles = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/discoveries.js': ['discoveries.js', 'text/javascript'],
  '/map.js': ['map.js', 'text/javascript'],
  '/launch.js': ['launch.js', 'text/javascript'],
  '/launch-art.js': ['launch-art.js', 'text/javascript'],
  '/world.json': ['world.json', 'application/json'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
  '/destinations/AXA.webp': ['destinations/AXA.webp', 'image/webp'],
  ...Object.fromEntries(Object.keys(sampleSettings.places).filter(code => code !== 'BOS').map(code =>
    [`/destinations/${code}.webp`, [`destinations/${code}.webp`, 'image/webp']])),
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

export function createTripApi({ verification, discovery } = {}) {
  return async function handle(method, route, input) {
    if (method === 'GET' && route === '/api/settings') {
      return json(200, { ...sampleSettings, verification: verification?.limits, discovery: discovery?.limits });
    }
    if (method !== 'POST' || !['/api/interpret', '/api/search', '/api/alternatives', '/api/verify', '/api/discover'].includes(route) ||
      (route === '/api/verify' && !verification) || (route === '/api/discover' && !discovery)) {
      return json(404, { error: 'Page unavailable.' });
    }

    if (route === '/api/discover') {
      try {
        return json(200, await discovery.search(await input()));
      } catch (error) {
        return json(error.code === 'FARE_LIMIT' ? 429 : 400, { error: error.message });
      }
    }

    let draft;
    let criteria;
    try {
      const details = await input();
      if (route === '/api/interpret') {
        if (typeof details?.prompt !== 'string') throw new Error('Enter a trip request.');
        return json(200, interpret(details.prompt));
      }
      if (route === '/api/search') return json(200, sampleSearch(details));
      if (route === '/api/alternatives') return json(200, exploreTrip(details));
      const { trips, options } = sampleSearch(details.search);
      draft = trips.find((trip) => trip.legs.length + 1 <= verification.limits.perCheck &&
        trip.legs.every(({ mode }) => mode === 'Flight') &&
        JSON.stringify(trip.route) === JSON.stringify(details.route) &&
        JSON.stringify(trip.legs.map(({ depart }) => depart)) === JSON.stringify(details.departures));
      if (!draft) return json(400, { error: 'Select an eligible flight-only sample itinerary and search again if your dates changed.' });
      criteria = options;
    } catch (error) {
      return json(400, { error: error instanceof SyntaxError ? 'Enter valid trip details.' : error.message });
    }
    try {
      return json(200, { quote: await verification.check(draft, criteria) });
    } catch (error) {
      if (error.code === 'FARE_LIMIT') return json(429, { error: error.message });
      return json(502, { error: 'The fare provider could not finish this check. Try again in a moment.' });
    }
  };
}
