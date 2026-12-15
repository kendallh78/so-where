import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { criteria, interpret, minimumDealDiscount, places, qualifyingDeals, regionGroups, regions } from './planner.mjs';
import { liveTrips, serpSearch } from './serpapi.mjs';

const pages = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/map.js': ['map.js', 'text/javascript'],
  '/launch.js': ['launch.js', 'text/javascript'],
  '/launch-art.js': ['launch-art.js', 'text/javascript'],
  '/world.json': ['world.json', 'application/json'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
};

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

async function input(request) {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new Error('Send JSON.');
  let body = '';
  for await (const chunk of request.setEncoding('utf8')) {
    body += chunk;
    if (body.length > 4096) throw new Error('Trip requests must be under 4 KB.');
  }
  return JSON.parse(body);
}

export function app(key = process.env.SERPAPI_API_KEY) {
  let pricing = false;
  return createServer(async (request, response) => {
    const route = (request.url ?? '').split('?')[0];
    const file = request.method === 'GET' && Object.hasOwn(pages, route) ? pages[route] : null;
    if (file) {
      const [name, type] = file;
      const data = await readFile(new URL(`./site/${name}`, import.meta.url));
      response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
      response.end(data);
      return;
    }
    if (request.method === 'GET' && route === '/api/settings') {
      json(response, 200, { places, regions, regionGroups, live: Boolean(key), minimumDealDiscount });
      return;
    }
    if (request.method !== 'POST' || !['/api/interpret', '/api/search'].includes(route)) {
      json(response, 404, { error: 'Page unavailable.' });
      return;
    }

    let details;
    let options;
    try {
      details = await input(request);
      if (route === '/api/interpret') {
        if (typeof details?.prompt !== 'string') throw new Error('Enter a trip request.');
        json(response, 200, interpret(details.prompt));
        return;
      }
      options = criteria(details);
    } catch (error) {
      json(response, 400, { error: error instanceof SyntaxError ? 'Enter valid trip details.' : error.message });
      return;
    }
    if (!key) return json(response, 200, { options, trips: [], reason: 'live-unavailable' });
    if (!options.modes.includes('Flight')) return json(response, 400, { error: 'Enable flights to check a live flight price.' });
    if (pricing) return json(response, 429, { error: 'A live price check is already in progress.' });
    pricing = true;
    try {
      const { trips, window, routesChecked, incomplete } = await liveTrips(options, (parameters) => serpSearch(key, parameters));
      const deals = qualifyingDeals(trips, options.budget);
      const aboveBudget = !deals.length && options.budget !== null && qualifyingDeals(trips, null).length > 0;
      json(response, 200, { options, trips: deals, aboveBudget, window, routesChecked, incomplete });
    } catch {
      json(response, 502, { error: 'The fare provider could not finish this check. Try again in a moment.' });
    } finally {
      pricing = false;
    }
  });
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const port = Number(process.env.PORT ?? 4175);
  app().listen(port, '127.0.0.1', () => console.log(`Trip planner listening on http://127.0.0.1:${port}`));
}
