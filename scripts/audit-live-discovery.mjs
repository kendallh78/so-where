import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoveryQueries, gatewayFares } from '../discovery.mjs';
import { discoverLiveTrips } from '../live-discovery.mjs';
import { createBudgetedSearch, discoveryLimit, discoveryMonthLimit } from '../live-verify.mjs';
import { createDiscoveryFareCache } from '../fare-cache.mjs';
import { readFareAccount, creditReconciliation, fareReservations } from '../fare-accounting.mjs';
import { criteria, today } from '../planner.mjs';

const key = process.env.SERPAPI_API_KEY;
const worldwideOnly = !process.argv.includes('--continental-seed');
const continentalLimit = worldwideOnly ? 0 : 5;
const totalLimit = discoveryLimit;
if (!process.argv.includes('--live') || !key) {
  console.error(`This experiment requires --live and SERPAPI_API_KEY. It can use at most ${totalLimit} fare requests.`);
  process.exit(1);
}
const now = today();
const departure = process.argv.find(arg => arg.startsWith('--departure='))?.split('=')[1];
if (departure && !/^\d{4}-(0[1-9]|1[0-2])$/.test(departure)) throw new Error('Use --departure=YYYY-MM.');
const month = departure ? Number(departure.slice(5, 7)) : Number(now.slice(5, 7)) % 12 + 1;
const details = { region: 'Anywhere', month, ...(departure ? { year: Number(departure.slice(0, 4)) } : {}), duration: 14, flex: 2, countries: [2, 3], modes: ['Flight'], bag: 'none', nearby: true };
const usage = fileURLToPath(new URL('../.fare-usage/discovery/', import.meta.url));
const acceptance = process.argv.includes('--acceptance');
const acceptanceRoot = join(usage, '../release-acceptance');
if (acceptance) await mkdir(acceptanceRoot, { recursive: true, mode: 0o700 });
const directory = acceptance ? await mkdtemp(join(acceptanceRoot, 'run-')) : join(usage, 'experiments');
await mkdir(directory, { recursive: true, mode: 0o700 });
const output = join(directory, 'worldwide-audit-' + new Date().toISOString().replaceAll(':', '-') + '.json');
const budgeted = createBudgetedSearch(key, usage, discoveryMonthLimit);

const account = () => readFareAccount(key);
const indexDirectory = acceptance ? join(directory, 'cold-index') : join(usage, 'index');
const fareCache = createDiscoveryFareCache(indexDirectory);
const replay = [];
const accountingMonth = new Date().toISOString().slice(0, 7);
const startReservations = await fareReservations(usage, accountingMonth);

const report = { date: now, details, coldIndex: acceptance ? indexDirectory : undefined, limits: { continental: continentalLimit, worldwide: totalLimit - continentalLimit, total: totalLimit }, accountBefore: await account(), requests: [], continental: [], audit: {} };
let continentalCalls = 0;
let worldwideCalls = 0;
let totalCalls = 0;
const available = Math.min(totalLimit, report.accountBefore?.total_searches_left ?? totalLimit);
async function save() { await writeFile(output, JSON.stringify(report, null, 2), { mode: 0o600 }); }
await save();
console.log('Audit output:', output);
console.log('Account before:', JSON.stringify(report.accountBefore));

async function request(parameters, phase) {
  if (totalCalls >= available || (phase === 'continental' ? continentalCalls >= continentalLimit : worldwideCalls >= totalLimit)) {
    throw Object.assign(new Error('Experiment request ceiling reached'), { code: 'FARE_LIMIT' });
  }
  totalCalls++;
  if (phase === 'continental') continentalCalls++;
  else worldwideCalls++;
  const stage = parameters.engine === 'google_travel_explore' || parameters.engine === 'google_flights_deals'
    ? 'discovery' : parameters.engine === 'google_flights_calendar' ? 'calendar' : parameters.booking_token ? 'seller' : 'flight';
  const started = Date.now();
  const entry = { number: totalCalls, phase, stage, engine: parameters.engine ?? 'google_flights',
    from: parameters.departure_id, to: parameters.arrival_id, area: parameters.arrival_area_id,
    date: parameters.outbound_date, multiCity: parameters.multi_city_json ? JSON.parse(parameters.multi_city_json) : undefined };
  try {
    const data = await budgeted(parameters);
    if (acceptance) {
      const { api_key: omitted, ...query } = parameters;
      const fields = ['search_metadata', 'search_parameters', 'deals', 'destinations', 'prices', 'best_flights', 'other_flights', 'booking_options', 'selected_flights', 'price_insights'];
      const response = Object.fromEntries(fields.filter(field => data[field] !== undefined).map(field => [field, data[field]]));
      if (response.search_parameters) delete response.search_parameters.api_key;
      if (response.search_metadata) response.search_metadata = { id: data.search_metadata.id, status: data.search_metadata.status, created_at: data.search_metadata.created_at };
      replay.push({ number: entry.number, query, response });
      await writeFile(join(directory, 'private-response-replay.json'), JSON.stringify(replay), { mode: 0o600 });
    }
    entry.status = data.search_metadata?.status ?? 'Success';
    entry.providerSearchId = data.search_metadata?.id;
    if (stage === 'calendar') entry.observations = data.prices?.length ?? 0;
    if (stage === 'flight') entry.options = (data.best_flights?.length ?? 0) + (data.other_flights?.length ?? 0);
    if (stage === 'seller') entry.sellers = data.booking_options?.length ?? 0;
    return data;
  } catch (error) {
    entry.status = 'Error';
    entry.error = error.message;
    if (acceptance) {
      const { api_key: omitted, ...query } = parameters;
      replay.push({ number: entry.number, query, error: error.message });
      await writeFile(join(directory, 'private-response-replay.json'), JSON.stringify(replay), { mode: 0o600 });
    }
    throw error;
  } finally {
    entry.elapsedMs = Date.now() - started;
    report.requests.push(entry);
    await save();
    console.log(JSON.stringify({ number: entry.number, phase, stage, status: entry.status, from: entry.from, to: entry.to, area: entry.area, observations: entry.observations, options: entry.options, sellers: entry.sellers }));
  }
}

const seed = [];
const seedAreas = [];
for (const region of worldwideOnly ? [] : ['North America', 'South America', 'Asia', 'Africa', 'Oceania']) {
  const query = discoveryQueries(criteria({ ...details, region }, now, { live: true }), now);
  const parameters = query.targeted;
  seedAreas.push(parameters.arrival_area_id);
  try {
    const result = await request(parameters, 'continental');
    const fares = gatewayFares(result, parameters.engine, { start: query.start, end: query.end });
    seed.push(...fares);
    const continental = { region, area: parameters.arrival_area_id, airports: new Set(fares.map(fare => fare.code)).size,
      countries: new Set(fares.map(fare => fare.country)).size, coveredAreas: [...new Set(fares.map(fare => fare.area))].sort(),
      cheapest: fares.sort((a,b) => a.price - b.price).slice(0, 10).map(({ code, price, depart }) => ({ code, price, depart })),
      fares: fares.map(({ code, area, country, price, depart }) => ({ code, area, country, price, depart })) };
    report.continental.push(continental);
    console.log(region + ': ' + continental.airports + ' international airports, ' + continental.countries + ' countries/territories');
  } catch (error) {
    report.continental.push({ region, area: parameters.arrival_area_id, error: error.message });
    if (error.code === 'FARE_LIMIT') break;
  }
  await save();
}
try {
  const remaining = available - totalCalls;
  if (remaining >= 2) report.worldwide = await discoverLiveTrips(details, params => request(params, 'worldwide'), now, remaining,
    { seed, seedAreas, audit: report.audit, fareCache, refreshDiscovery: process.argv.includes('--refresh') });
  else report.worldwideError = 'Insufficient account allowance to complete a worldwide search';
} catch (error) {
  report.worldwideError = error.message;
}
report.accountAfter = await account();
report.creditAccounting = creditReconciliation(report.accountBefore, report.accountAfter, startReservations, await fareReservations(usage, accountingMonth));
report.totals = { continentalAttempts: continentalCalls, worldwideAttempts: worldwideCalls, totalAttempts: totalCalls,
  charged: report.creditAccounting.providerCredits };
await save();
console.log('Audit complete:', JSON.stringify({ totals: report.totals, accountAfter: report.accountAfter, worldwide: report.worldwide && {
  gateways: report.worldwide.gateways, verifiedAnchors: report.worldwide.verifiedAnchors, routesChecked: report.worldwide.routesChecked, verifiedQuotes: report.worldwide.verifiedQuotes, deals: report.worldwide.trips.length },
  worldwideError: report.worldwideError, report: output }));
