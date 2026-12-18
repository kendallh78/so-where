import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const [, , output] = process.argv;
if (!output) throw new Error('Usage: node scripts/build-pages.mjs <destination>');

const destination = resolve(output);
const source = new URL('../site/', import.meta.url);
await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
const html = await readFile(new URL('index.html', source), 'utf8');
await writeFile(join(destination, 'index.html'),
  html.replace('</head>', '  <meta name="trip-data" content="sample">\n</head>'));
await build({
  entryPoints: [fileURLToPath(new URL('../sample-trips.mjs', import.meta.url))],
  bundle: true,
  format: 'esm',
  outfile: join(destination, 'sample-api.js'),
});
await rm(join(destination, 'settings.json'), { force: true });
await rm(join(destination, 'destination-thumbnails.webp'), { force: true });
await writeFile(join(destination, '.nojekyll'), '');
