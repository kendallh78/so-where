import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Only discovery estimates can be shared. Selected flights and seller tokens stay in the current search.
export function fareKey(parameters, omitDates = false) {
  return JSON.stringify(Object.entries(parameters).filter(([name, value]) => value !== undefined &&
    (!omitDates || !['date_range_start', 'date_range_end'].includes(name)))
    .sort(([a], [b]) => a.localeCompare(b)));
}

const estimateEngines = new Set(['google_flights_calendar', 'google_flights_deals', 'google_travel_explore']);
const queryFields = new Set(['engine', 'departure_id', 'arrival_id', 'arrival_area_id', 'type', 'currency', 'gl', 'hl',
  'travel_class', 'adults', 'children', 'infants_in_seat', 'infants_on_lap', 'bags', 'stops', 'include_airlines', 'exclude_airlines',
  'max_price', 'max_duration', 'query', 'outbound_date', 'return_date', 'date_range_start', 'date_range_end', 'month',
  'travel_mode', 'travel_duration', 'trip_length', 'no_cache']);
const scalar = value => ['string', 'number', 'boolean'].includes(typeof value) || value === null;
const pick = (object, names) => Object.fromEntries(names.filter(key => scalar(object?.[key])).map(key => [key, object[key]]));
const digest = value => createHash('sha256').update(value).digest('hex');
const dateRange = value => {
  if (typeof value !== 'string') return null;
  const dates = value.split(',');
  if (dates.length > 2 || !dates.every(date => /^\d{4}-\d{2}-\d{2}$/.test(date))) return null;
  return [dates[0], dates.at(-1)];
};
const signature = (parameters, omitted) => fareKey(Object.fromEntries(Object.entries(parameters).filter(([key]) => !omitted.includes(key))));
function covering(source, target, otherOmissions = []) {
  if (source.engine !== target.engine) return false;
  if (source.engine === 'google_flights_calendar') {
    return signature(source, ['date_range_start', 'date_range_end', ...otherOmissions]) === signature(target, ['date_range_start', 'date_range_end', ...otherOmissions]) &&
      source.date_range_start <= target.date_range_start && source.date_range_end >= target.date_range_end;
  }
  if (source.engine === 'google_flights_deals') {
    const a = dateRange(source.outbound_date), b = dateRange(target.outbound_date);
    return Boolean(a && b && signature(source, ['outbound_date', ...otherOmissions]) === signature(target, ['outbound_date', ...otherOmissions]) && a[0] <= b[0] && a[1] >= b[1]);
  }
  return signature(source, otherOmissions) === signature(target, otherOmissions);
}
function narrowed(entry, parameters) {
  if (parameters.engine === 'google_flights_calendar') return { ...entry.response, prices: entry.response.prices.filter(row => row.outbound_date >= parameters.date_range_start && row.outbound_date <= parameters.date_range_end) };
  if (parameters.engine === 'google_flights_deals') {
    const range = dateRange(parameters.outbound_date);
    if (range) return { ...entry.response, deals: entry.response.deals.filter(row => row.outbound_date >= range[0] && row.outbound_date <= range[1]) };
  }
  return entry.response;
}

// Persist only the fields the discovery engine uses. Raw provider payloads can contain booking links and other tokens.
function observation(parameters, response) {
  const fields = parameters.engine === 'google_flights_deals' ? 'deals' : parameters.engine === 'google_travel_explore' ? 'destinations' : 'prices';
  if (!Array.isArray(response?.[fields])) return null;
  const rows = response[fields].filter(row => row && typeof row === 'object').map(row => {
    if (fields === 'deals') return pick(row, [...queryFields, 'departure_airport_code', 'arrival_airport_code', 'price', 'average_price', 'discount_percentage', 'flight_duration', 'airline_code']);
    if (fields === 'destinations') return { ...pick(row, ['flight_price', 'start_date', 'flight_duration']), destination_airport: pick(row.destination_airport, ['code']) };
    return pick(row, ['outbound_date', 'price']);
  });
  return { [fields]: rows, search_parameters: pick(response.search_parameters, [...queryFields]),
    search_metadata: pick(response.search_metadata, ['status', 'created_at']) };
}
function read(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT' || error instanceof SyntaxError) return null; throw error; }
}
function write(directory, name, value) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const temporary = join(directory, `.tmp-${randomUUID()}`);
  try {
    writeFileSync(temporary, JSON.stringify(value), { mode: 0o600, flag: 'wx' });
    renameSync(temporary, join(directory, name));
  } finally { try { unlinkSync(temporary); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
}

// Versioned, atomic observations prevent concurrent writers from replacing newer data with an older response.
function publish(directory, base, entry, timeField) {
  const name = `${base}-${randomUUID()}.json`;
  write(directory, name, entry);
  const versions = readdirSync(directory).filter(file => file === `${base}.json` || file.startsWith(`${base}-`) && file.endsWith('.json'))
    .map(file => ({ file, entry: read(join(directory, file)) })).filter(item => Number.isFinite(item.entry?.[timeField]))
    .sort((a,b) => b.entry[timeField] - a.entry[timeField] || (b.entry.fetchedAt ?? 0) - (a.entry.fetchedAt ?? 0) || b.file.localeCompare(a.file));
  for (const { file } of versions.slice(1)) {
    try { unlinkSync(join(directory, file)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

export function createFareCache({ ttl = 10 * 60_000, discoveryTtl = ttl, clock = Date.now, maxEntries = 256, directory } = {}) {
  const entries = new Map();
  const regionVisits = new Map();
  const tripHints = new Map();
  function reusable(parameters) {
    return estimateEngines.has(parameters.engine) && !parameters.no_cache && Object.entries(parameters).every(([key, value]) => queryFields.has(key) && (value === undefined || scalar(value)));
  }
  const lifetime = parameters => parameters.engine === 'google_flights_calendar' ? ttl : discoveryTtl;
  const fresh = entry => Number.isFinite(entry.observedAt) && entry.observedAt <= clock() && entry.observedAt + lifetime(entry.parameters) > clock();
  function prune() {
    for (const [key, entry] of entries) if (!fresh(entry)) entries.delete(key);
    if (entries.size > maxEntries) {
      const oldest = [...entries].sort((a, b) => a[1].observedAt - b[1].observedAt);
      for (const [key] of oldest.slice(0, entries.size - maxEntries)) entries.delete(key);
    }
  }
  function sync() {
    if (!directory) return;
    let files;
    try { files = readdirSync(directory); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
    for (const name of files.filter(name => /^(fare|region|hint)-[a-f0-9]{64}(?:-[a-f0-9-]{36})?\.json$/.test(name))) {
      const entry = read(join(directory, name));
      if (!entry || entry.version !== 1) continue;
      if (name.startsWith('region-')) {
        if (typeof entry.scope === 'string' && typeof entry.area === 'string' && Number.isFinite(entry.checkedAt)) {
          const key = `${entry.scope}/${entry.area}`;
          if (!regionVisits.has(key) || regionVisits.get(key).checkedAt <= entry.checkedAt) regionVisits.set(key, entry);
        }
      } else if (name.startsWith('hint-')) {
        if (typeof entry.scope === 'string' && Number.isFinite(entry.checkedAt) && entry.trip && Array.isArray(entry.trip.route) && Array.isArray(entry.trip.legs)) {
          const key = name.split('-').slice(0, 2).join('-').replace(/\.json$/, '');
          if (!tripHints.has(key) || tripHints.get(key).checkedAt <= entry.checkedAt) tripHints.set(key, entry);
        }
      } else if (entry.parameters && reusable(entry.parameters) && fresh(entry)) {
        const response = observation(entry.parameters, entry.response);
        if (!response) continue;
        const key = fareKey(entry.parameters);
        if (!entries.has(key) || entries.get(key).observedAt < entry.observedAt || entries.get(key).observedAt === entry.observedAt && entries.get(key).fetchedAt <= entry.fetchedAt) entries.set(key, { ...entry, response });
      }
    }
    prune();
  }
  function get(parameters) {
    if (!reusable(parameters)) return undefined;
    const exact = entries.get(fareKey(parameters));
    if (exact && fresh(exact)) return exact.response;
    let best;
    for (const entry of entries.values()) if (fresh(entry) && covering(entry.parameters, parameters) &&
      (!best || entry.observedAt > best.observedAt)) best = entry;
    return best ? narrowed(best, parameters) : undefined;
  }
  function isFresh(parameters, response) {
    const observed = Date.parse(response?.search_metadata?.created_at);
    return !Number.isFinite(observed) || Math.min(observed, clock()) + lifetime(parameters) > clock();
  }
  function remember(parameters, response) {
    if (!reusable(parameters) || !response || response.error && response.search_metadata?.status !== 'Success') return;
    const safe = observation(parameters, response);
    if (!safe) return;
    const fetchedAt = clock();
    const sourceTime = Date.parse(response.search_metadata?.created_at);
    const observedAt = Number.isFinite(sourceTime) ? Math.min(sourceTime, fetchedAt) : fetchedAt;
    const entry = { version: 1, parameters: { ...parameters }, response: safe, fetchedAt, observedAt };
    const key = fareKey(parameters);
    if (!fresh(entry)) return;
    if (directory) {
      publish(directory, `fare-${digest(key)}`, entry, 'observedAt');
    }
    if (!entries.has(key) || entries.get(key).observedAt <= observedAt) entries.set(key, entry);
    prune();
  }
  // Regional Deals entries are independent leads under the same fare basis. Never use them as evidence that an unqueried region was covered.
  function regionalDeals(parameters) {
    const best = new Map();
    for (const entry of entries.values()) if (entry.parameters.query && fresh(entry) && covering(entry.parameters, parameters, ['query'])) {
      if (!best.has(entry.parameters.query) || best.get(entry.parameters.query).observedAt < entry.observedAt) best.set(entry.parameters.query, entry);
    }
    return [...best.values()].map(entry => ({ parameters: { ...parameters, query: entry.parameters.query }, response: narrowed(entry, parameters) }));
  }
  function recentRegions(parameters) {
    const scope = fareKey(parameters);
    return new Set([...regionVisits.values()].filter(entry => entry.scope === scope && entry.checkedAt <= clock() && entry.checkedAt + discoveryTtl > clock()).map(entry => entry.area));
  }
  function markRegion(parameters, area) {
    if (!area) return;
    const scope = fareKey(parameters), checkedAt = clock(), key = `${scope}/${area}`;
    const entry = { version: 1, scope, area, checkedAt };
    regionVisits.set(key, entry);
    if (directory) publish(directory, `region-${digest(key)}`, entry, 'checkedAt');
  }
  function rememberTrip(request, trip) {
    if (!directory) return;
    const scope = digest(fareKey(request));
    const hint = { route: [...trip.route], total: trip.total, nights: trip.nights, extended: Boolean(trip.extended),
      legs: trip.legs.map(leg => pick(leg, ['from', 'to', 'depart', 'arrive', 'price', 'hours', 'mode'])) };
    const entry = { version: 1, scope, checkedAt: clock(), trip: hint };
    const name = `hint-${digest(scope + '/' + trip.route.join('-') + '/' + trip.legs[0].depart)}`;
    publish(directory, name, entry, 'checkedAt');
    tripHints.set(name, entry);
  }
  function priorTrips(request) {
    const scope = digest(fareKey(request));
    return [...tripHints.values()].filter(item => item.scope === scope && item.checkedAt <= clock() && item.checkedAt + discoveryTtl > clock())
      .map(item => item.trip).filter(trip => trip.route[0] === 'BOS' && trip.route.at(-1) === 'BOS' &&
        trip.legs.length === trip.route.length - 1 && Number.isFinite(trip.total) && trip.total > 0 &&
        trip.legs.every((leg, i) => leg.from === trip.route[i] && leg.to === trip.route[i + 1] && typeof leg.depart === 'string' && /^\d{4}-\d{2}-\d{2} /.test(leg.depart) && Number.isFinite(leg.price) && leg.price > 0))
      .sort((a,b) => a.total - b.total);
  }
  sync();
  const hasCalendars = () => [...entries.values()].some(entry => entry.parameters.engine === 'google_flights_calendar' && fresh(entry));
  return { get, remember, sync, isFresh, regionalDeals, recentRegions, markRegion, rememberTrip, priorTrips, hasCalendars };
}

export function createDiscoveryFareCache(directory) {
  const expiry = (name, fallback) => {
    const value = Number(process.env[name]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };
  return createFareCache({ directory, discoveryTtl: expiry('FARE_DISCOVERY_TTL_MS', 6 * 60 * 60_000),
    ttl: expiry('FARE_CALENDAR_TTL_MS', 10 * 60_000) });
}
