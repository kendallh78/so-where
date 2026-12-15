import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { siteFiles } from '../server-core.mjs';

const root = new URL('../', import.meta.url);
const manifest = new URL('.openai/hosting.json', root);
const assets = await Promise.all(Object.entries(siteFiles).map(async ([route, [name, type]]) => [
  route, [type, await readFile(new URL(`site/${name}`, root), 'utf8')],
]));

await mkdir(new URL('dist/.openai/', root), { recursive: true });
await copyFile(manifest, new URL('dist/.openai/hosting.json', root));
await build({
  stdin: {
    resolveDir: fileURLToPath(root),
    sourcefile: 'site-worker.mjs',
    contents: `
      import { createTripApi, readTripInput } from './server-core.mjs';
      const handle = createTripApi();
      const assets = new Map(${JSON.stringify(assets)});

      export default {
        async fetch(request, env) {
          const route = new URL(request.url).pathname;
          const asset = assets.get(route);
          if (request.method === 'GET' && asset) {
            const [type, body] = asset;
            return new Response(body, { headers: { 'Content-Type': type + '; charset=utf-8' } });
          }
          return handle(request.method, route, env.SERPAPI_API_KEY,
            () => readTripInput(request.headers.get('content-type'), request.body));
        },
      };
    `,
  },
  bundle: true,
  format: 'esm',
  outfile: fileURLToPath(new URL('dist/server/index.js', root)),
});
