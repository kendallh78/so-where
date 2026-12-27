import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { checkLimit, createLiveVerifier, monthLimit, createLiveDiscovery, discoveryLimit, discoveryMonthLimit } from './live-verify.mjs';
import { createTripApi, readTripInput, siteFiles } from './server-core.mjs';

export function app(key = null) {
  const usagePath = fileURLToPath(new URL('./.fare-usage/', import.meta.url));
  const verification = key ? {
    limits: { perCheck: checkLimit, perMonth: monthLimit },
    check: createLiveVerifier(key, usagePath),
  } : undefined;
  const discovery = key ? {
    limits: { perSearch: discoveryLimit, perMonth: discoveryMonthLimit },
    search: createLiveDiscovery(key, usagePath),
  } : undefined;
  const handle = createTripApi({ verification, discovery });
  return createServer(async (request, response) => {
    const route = (request.url ?? '').split('?')[0];
    const host = request.headers.host;
    const origin = request.headers.origin;
    if (['/api/verify', '/api/discover'].includes(route) &&
      (!/^127\.0\.0\.1(?::\d+)?$/.test(host ?? '') || (origin && origin !== `http://${host}`))) {
      response.writeHead(403);
      response.end();
      return;
    }
    const file = request.method === 'GET' && Object.hasOwn(siteFiles, route) ? siteFiles[route] : null;
    if (file) {
      const [name, type] = file;
      const data = await readFile(new URL(`./site/${name}`, import.meta.url));
      const contentType = type === 'image/webp' ? type : `${type}; charset=utf-8`;
      response.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
      response.end(data);
      return;
    }
    const result = await handle(request.method, route,
      () => readTripInput(request.headers['content-type'], request.iterator({ destroyOnReturn: false })));
    response.writeHead(result.status, Object.fromEntries(result.headers));
    response.end(await result.text());
  });
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const port = Number(process.env.PORT ?? 4175);
  const live = process.argv.includes('--live');
  if (live && !process.env.SERPAPI_API_KEY) {
    throw new Error('Set SERPAPI_API_KEY before starting a live fare session.');
  }
  app(live ? process.env.SERPAPI_API_KEY : null).listen(port, '127.0.0.1', () => {
    console.log(`Trip planner at http://127.0.0.1:${port} (${live ? 'sample trips with private fare discovery and verification' : 'sample trips'})`);
  });
}
