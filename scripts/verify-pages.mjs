import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

if (!process.argv[2]) throw new Error('Usage: node scripts/verify-pages.mjs <build-directory>');
const directory = resolve(process.argv[2]);
const files = ['.nojekyll', 'app.js', 'discoveries.js', 'icon.svg', 'index.html', 'launch-art.js',
  'launch.js', 'map.js', 'sample-api.js', 'style.css', 'world.json'];
const entries = await readdir(directory, { withFileTypes: true });
for (const entry of entries) {
  if (entry.name === 'destinations') {
    assert.ok(entry.isDirectory());
    const photos = await readdir(join(directory, entry.name), { withFileTypes: true });
    assert.ok(photos.length && photos.every(photo => photo.isFile() && /^[A-Z]{3}\.webp$/.test(photo.name)));
  } else {
    assert.ok(entry.isFile() && files.includes(entry.name), `Unexpected portfolio file: ${entry.name}`);
  }
}
for (const name of files) {
  const content = await readFile(join(directory, name), 'utf8');
  assert.ok(!/SERPAPI_API_KEY|\.fare-usage|booking_token|serpapi\.com\/(?:account|search)\.json/.test(content),
    `Unexpected private provider reference in ${name}`);
  if (name === 'index.html') assert.match(content, /<meta name="trip-data" content="sample">/);
}

// The output directory is outside the repository's ESM package boundary.
async function loadModule(name) {
  const source = await readFile(join(directory, name));
  return import('data:text/javascript;base64,' + source.toString('base64'));
}
const api = await loadModule('sample-api.js');
assert.equal(api.sampleSettings.preview, true);
assert.equal(api.sampleSettings.live, false);
assert.equal(api.sampleSettings.discovery, undefined);
assert.equal(api.sampleSettings.verification, undefined);
const { trips } = api.sampleSearch({ month: 1, countries: [2, 3], nearby: true }, '2026-12-18');
assert.ok(trips.length && trips.every(trip => trip.status === 'sample'));
const { rankDiscoveries } = await loadModule('discoveries.js');
assert.equal(rankDiscoveries(trips)[0][0].total, 475);
console.log('Validated sample-only portfolio and January search.');
