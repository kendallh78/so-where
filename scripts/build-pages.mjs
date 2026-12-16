import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { minimumDealDiscount, places, regionConnections, regionGroups, regions } from '../planner.mjs';

const [, , output, endpoint] = process.argv;
if (!output || !endpoint) throw new Error('Usage: node scripts/build-pages.mjs <destination> <HTTPS API origin>');
const api = new URL(endpoint);
if (api.protocol !== 'https:' || api.username || api.password || api.pathname !== '/' || api.search || api.hash) {
  throw new Error('Supply a plain HTTPS API origin.');
}

const destination = resolve(output);
const source = new URL('../site/', import.meta.url);
await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
const html = await readFile(new URL('index.html', source), 'utf8');
await writeFile(join(destination, 'index.html'),
  html.replace('</head>', `  <meta name="trip-api-origin" content="${api.origin}">\n</head>`));
await writeFile(join(destination, 'settings.json'),
  JSON.stringify({ places, regions, regionGroups, regionConnections, minimumDealDiscount, live: false }));
await writeFile(join(destination, '.nojekyll'), '');
