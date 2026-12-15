import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const manifest = new URL('.openai/hosting.json', root);

await mkdir(new URL('dist/.openai/', root), { recursive: true });
await copyFile(manifest, new URL('dist/.openai/hosting.json', root));
await build({
  stdin: {
    resolveDir: fileURLToPath(root),
    sourcefile: 'site-worker.mjs',
    contents: `
      import { createTripApi, readTripInput } from './server-core.mjs';
      const handle = createTripApi();
      const portfolioOrigin = 'https://kendallh78.github.io';
      const cors = {
        'Access-Control-Allow-Origin': portfolioOrigin,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Vary': 'Origin',
      };

      export default {
        async fetch(request, env) {
          const url = new URL(request.url);
          const route = url.pathname;
          if (request.method === 'GET' && route === '/') {
            return Response.redirect(portfolioOrigin + '/so-where/', 302);
          }
          const origin = request.headers.get('Origin');
          const portfolioRequest = origin === portfolioOrigin;
          if (route.startsWith('/api/') && origin && !portfolioRequest && origin !== url.origin) {
            return Response.json({ error: 'Page unavailable.' }, { status: 403 });
          }
          if (request.method === 'OPTIONS' && portfolioRequest) {
            return new Response(null, { status: 204, headers: cors });
          }
          const response = await handle(request.method, route, env.SERPAPI_API_KEY,
            () => readTripInput(request.headers.get('content-type'), request.body));
          if (portfolioRequest) {
            for (const [header, value] of Object.entries(cors)) response.headers.set(header, value);
          }
          return response;
        },
      };
    `,
  },
  bundle: true,
  format: 'esm',
  outfile: fileURLToPath(new URL('dist/server/index.js', root)),
});
