import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Vary the shared ceiling in isolated copies. The same constant governs the
// hard stop, discovery allocation and feasibility checks in both policies.
export async function loadEngine(dir, cap, monthlyLimit = 200) {
  const root = new URL('../', import.meta.url);
  const target = join(dir, String(cap));
  for (const folder of ['site', 'benchmarks', 'data']) await mkdir(join(target, folder), { recursive: true });
  for (const file of ['package.json', 'live-verify.mjs', 'fare-accounting.mjs', 'anchor-discovery.mjs', 'live-discovery.mjs', 'planner.mjs', 'serpapi.mjs',
    'fare-cache.mjs', 'site/discoveries.js', 'benchmarks/affordability.mjs', 'data/airports.json']) {
    await copyFile(new URL(file, root), join(target, file));
  }
  const source = await readFile(new URL('discovery.mjs', root), 'utf8');
  const constant = /export const discoveryLimit = \d+;/;
  assert.match(source, constant);
  await writeFile(join(target, 'discovery.mjs'), source.replace(constant, 'export const discoveryLimit = ' + cap + ';'));
  if (monthlyLimit !== 200) {
    const file = join(target, 'live-verify.mjs');
    const settings = await readFile(file, 'utf8');
    const monthly = 'export const discoveryMonthLimit = 200;';
    assert.equal(settings.split(monthly).length, 2);
    await writeFile(file, settings.replace(monthly, 'export const discoveryMonthLimit = ' + monthlyLimit + ';'));
  }
  return {
    ...await import(pathToFileURL(join(target, 'live-discovery.mjs'))),
    ...await import(pathToFileURL(join(target, 'live-verify.mjs'))),
  };
}
