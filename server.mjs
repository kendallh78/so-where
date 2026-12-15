import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createTripApi, readTripInput, siteFiles } from './server-core.mjs';

export function app(key = process.env.SERPAPI_API_KEY) {
  const handle = createTripApi();
  return createServer(async (request, response) => {
    const route = (request.url ?? '').split('?')[0];
    const file = request.method === 'GET' && Object.hasOwn(siteFiles, route) ? siteFiles[route] : null;
    if (file) {
      const [name, type] = file;
      const data = await readFile(new URL(`./site/${name}`, import.meta.url));
      response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
      response.end(data);
      return;
    }
    const result = await handle(request.method, route, key,
      () => readTripInput(request.headers['content-type'], request.iterator({ destroyOnReturn: false })));
    response.writeHead(result.status, Object.fromEntries(result.headers));
    response.end(await result.text());
  });
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const port = Number(process.env.PORT ?? 4175);
  app().listen(port, '127.0.0.1', () => console.log(`Trip planner listening on http://127.0.0.1:${port}`));
}
