import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareDiscovery } from '../discovery.mjs';
import { createBudgetedSearch, discoveryMonthLimit } from '../live-verify.mjs';
import { today } from '../planner.mjs';

if (!process.argv.includes('--live') || !process.env.SERPAPI_API_KEY) {
  console.error('For an explicit three-request live experiment, run node --env-file=.env scripts/compare-discovery.mjs --live');
  process.exitCode = 1;
} else {
  const now = today();
  const month = Number(now.slice(5, 7)) % 12 + 1;
  const usage = fileURLToPath(new URL('../.fare-usage/discovery/', import.meta.url));
  const search = createBudgetedSearch(process.env.SERPAPI_API_KEY, usage, discoveryMonthLimit);
  let requests = 0;
  const report = await compareDiscovery({ region: 'Europe', month, duration: 14 }, async parameters => {
    if (requests >= 3) throw new Error('Experiment reached its three-request limit.');
    requests++;
    return search(parameters);
  }, now);
  const result = { date: now, month, requests, report };
  const directory = join(usage, 'experiments');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await writeFile(join(directory, new Date().toISOString().replaceAll(':', '-') + '.json'), JSON.stringify(result, null, 2), { mode: 0o600 });
  console.log(JSON.stringify(result, null, 2));
}
