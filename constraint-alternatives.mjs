import { criteria, countryLoops, matchesDestinationNights, months, plan, places, regionConnections, regions, modes } from './planner.mjs';

const areaOf = Object.fromEntries(Object.entries(regions).flatMap(([area, codes]) => codes.map(code => [code, area])));
const count = trip => trip.route.length - 2;
const travel = trip => Math.round(trip.legs.reduce((sum, leg) => sum + leg.hours, 0) * 60);
const departure = trip => trip.legs[0].depart.slice(0, 10);
const overnightLeg = trip => trip.legs.slice(1, -1).some(leg => leg.depart.slice(0, 10) !== leg.arrive.slice(0, 10));
const codeName = code => places[code][0];
const compare = (a, b) => a.trip.total - b.trip.total || travel(a.trip) - travel(b.trip);

function outsideRegion(trip, request) {
  if (!request.selectedAreas.length) return false;
  const outside = trip.route.slice(1, -1).filter(code => !request.selectedAreas.includes(areaOf[code]));
  if (!outside.length) return false;
  if (!request.nearby || outside.length > 1 || !request.modes.includes('Flight')) return true;
  const connected = regionConnections.some(([a, b, hours]) => hours <= request.maxHours &&
    (outside[0] === a && request.selectedAreas.includes(areaOf[b]) || outside[0] === b && request.selectedAreas.includes(areaOf[a])));
  return !connected || !matchesDestinationNights(trip.legs, request.selectedAreas);
}

// Each variant changes one user constraint. Its predicate ensures that a
// returned itinerary actually falls outside that original requirement.
export function constraintAlternatives(search, trip, request, action, now) {
  const stops = trip.route.slice(1, -1);
  const maxCountries = request.countryMax ?? request.countries;
  const minNights = request.duration - request.flex;
  const maxNights = request.duration + request.flex;
  const variants = [];
  function add(kind, title, patch, qualifies, keepStops = false) {
    variants.push({ kind, title, patch, qualifies, keepStops });
  }
  function monthVariant(month, year) {
    add('month', `Leave in ${months[month - 1]}`, { month, year, monthsAhead: 0 },
      candidate => departure(candidate) < request.start || departure(candidate) > request.end, true);
  }
  if (action.action === 'month') {
    const year = action.year ?? Number(now.slice(0, 4)) + Number(action.month < Number(now.slice(5, 7)));
    const monthStart = new Date(Date.UTC(year, action.month - 1, 1)).toISOString().slice(0, 10);
    const monthEnd = new Date(Date.UTC(year, action.month, 0)).toISOString().slice(0, 10);
    if ([monthStart, now].sort().at(-1) >= request.start && monthEnd <= request.end) {
      return { message: 'That month is already included in your original search.', proposals: [], examined: 0, constraintAnalysis: true };
    }
    monthVariant(action.month, year);
  } else {
    const before = new Date(request.start + 'T00:00:00Z');
    before.setUTCDate(1);
    before.setUTCMonth(before.getUTCMonth() - 1);
    if (new Date(Date.UTC(before.getUTCFullYear(), before.getUTCMonth() + 1, 0)).toISOString().slice(0, 10) >= now) monthVariant(before.getUTCMonth() + 1, before.getUTCFullYear());
    const after = new Date(request.end + 'T00:00:00Z');
    after.setUTCDate(1);
    after.setUTCMonth(after.getUTCMonth() + 1);
    monthVariant(after.getUTCMonth() + 1, after.getUTCFullYear());
  }
  function durationVariant(nights) {
    if (nights < 3 || nights > 45 || nights >= minNights && nights <= maxNights) return;
    add('duration', nights > maxNights ? `Stay ${nights} nights` : `Shorten to ${nights} nights`, { duration: nights, flex: 0 },
      candidate => candidate.nights < minNights || candidate.nights > maxNights, nights > maxNights);
  }
  if (action.action === 'duration') durationVariant(trip.nights + action.nights);
  else { durationVariant(maxNights + 2); durationVariant(minNights - 2); }
  if (maxCountries < 5) add('add', `Visit ${maxCountries + 1} countries`, { countries: maxCountries + 1 },
    candidate => count(candidate) > maxCountries, true);
  if (request.countries > 2) add('remove', `Visit ${request.countries - 1} countries`, { countries: request.countries - 1 },
    candidate => count(candidate) < request.countries);
  if (!request.overnight) add('overnight', 'Allow overnight travel', { overnight: true }, overnightLeg, true);
  for (const mode of modes.filter(mode => !request.modes.includes(mode))) {
    add('mode', `Allow ${mode.toLowerCase()} travel`, { modes: [...request.modes, mode] },
      candidate => candidate.legs.some(leg => leg.mode === mode), true);
  }
  for (const code of request.included) {
    add('required', `Reconsider ${codeName(code)}`, { included: request.included.filter(item => item !== code) },
      candidate => !candidate.route.includes(code));
  }
  if (request.selectedAreas.length) {
    if (!request.nearby) {
      add('region', 'Include nearby destinations', { nearby: true }, candidate => outsideRegion(candidate, request));
    } else {
      const adjacent = new Set(regionConnections.flatMap(([a, b]) => {
        const from = areaOf[a], to = areaOf[b];
        if (request.selectedAreas.includes(from) === request.selectedAreas.includes(to)) return [];
        return [request.selectedAreas.includes(from) ? to : from];
      }));
      for (const area of adjacent) {
        add('region', `Explore ${area} too`, { selectedRegions: [...request.selectedRegions, area] },
          candidate => outsideRegion(candidate, request) && candidate.route.some(code => request.selectedAreas.includes(areaOf[code])));
      }
    }
  }

  const relevant = ['overview', 'budget'].includes(action.action) ? variants : variants.filter(variant =>
    variant.kind === action.action || action.action === 'region' && variant.kind === 'region');
  if (!relevant.length) return { message: 'That option is already allowed by your filters, or is outside the supported sample catalog.', proposals: [], examined: 0, constraintAnalysis: true };
  const baseline = plan(request)[0] ?? trip;
  const sameRequest = { ...request, countries: count(trip), countryMax: undefined, included: [...new Set([...request.included, ...stops])] };
  const sameStopsBaseline = plan(sameRequest)[0] ?? trip;
  let examined = 0;
  const candidates = [];
  function evaluate(variant) {
    const context = { ...search, countries: search.countries ?? request.countries, ...(request.deadline ? { returnBy: request.deadline } : {}), ...variant.patch };
    let revised;
    try { revised = criteria(context, now); } catch { return; }
    if (action.action === 'add') { revised.duration = trip.nights; revised.flex = 0; }
    if (variant.keepStops) {
      revised.included = [...new Set([...revised.included, ...stops])];
      if (!Object.hasOwn(variant.patch, 'countries')) {
        revised.countries = count(trip);
        revised.countryMax = variant.kind === 'duration' ? request.countryMax : undefined;
      }
    }
    const routes = countryLoops(revised);
    examined++;
    const options = plan(revised, { routes, acceptTrip: variant.qualifies });
    const reference = variant.keepStops ? sameStopsBaseline : baseline;
    for (const proposed of options) {
      const priceDelta = proposed.total - trip.total;
      const minutesDelta = travel(proposed) - travel(trip);
      const saving = reference.total - proposed.total;
      const affordable = proposed.total - reference.total <= Math.min(150, Math.max(75, Math.round(reference.total * .1)));
      const extraCountry = count(proposed) > count(trip);
      const extraNights = proposed.nights > maxNights && proposed.total <= reference.total + 25;
      const meaningful = saving >= Math.max(25, Math.round(reference.total * .03)) ||
        extraCountry && affordable || extraNights || travel(reference) - travel(proposed) >= 360 && affordable;
      const added = proposed.route.slice(1, -1).filter(code => !stops.includes(code)).map(codeName);
      const title = extraCountry && added.length ? variant.title + ' · ' + added.join(', ') : variant.title;
      candidates.push({ title, constraint: variant.title, kind: variant.kind, trip: proposed, search: context, priceDelta, minutesDelta, meaningful });
    }
  }
  // A stricter budget may already be achievable in the original search.
  if (action.action === 'budget' && baseline.total <= action.target) {
    return { message: 'The original search already includes an itinerary within that budget.', proposals: baseline.total < trip.total ? [{
      title: 'Use a cheaper trip within your filters', kind: 'existing', trip: baseline, search,
      priceDelta: baseline.total - trip.total, minutesDelta: travel(baseline) - travel(trip),
    }] : [], examined: 0, constraintAnalysis: true };
  }
  for (const variant of relevant) evaluate(variant);
  if (action.action === 'budget' && !candidates.some(item => item.trip.total <= action.target)) {
    // If individual relaxations fall short, combine an adjacent month with
    // other compatible changes while preserving the untouched requirements.
    const dates = relevant.filter(variant => variant.kind === 'month');
    const others = relevant.filter(variant => ['remove', 'duration', 'region', 'required', 'overnight'].includes(variant.kind));
    for (const date of dates) for (const other of others) {
      evaluate({ kind: 'combined', title: date.title + ' + ' + other.title,
        patch: { ...date.patch, ...other.patch }, qualifies: candidate => date.qualifies(candidate) && other.qualifies(candidate),
        keepStops: other.keepStops });
    }
  }
  let proposals;
  let message;
  if (action.action === 'overview') {
    const byConstraint = new Map();
    for (const item of candidates.filter(item => item.meaningful).sort(compare)) {
      if (!byConstraint.has(item.constraint)) byConstraint.set(item.constraint, item);
    }
    proposals = [...byConstraint.values()].sort(compare).slice(0, 4);
    message = proposals.length ? 'These opportunities change one of your original search requirements.' : 'No meaningful opportunities beyond your current filters.';
  } else if (action.action === 'budget') {
    const qualifying = candidates.filter(item => item.trip.total <= action.target).sort(compare);
    proposals = (qualifying.length ? qualifying : candidates.filter(item => item.trip.total < baseline.total).sort(compare)).slice(0, 3);
    for (const item of proposals) if (item.trip.total <= action.target) item.search = { ...item.search, budget: Math.min(request.budget ?? Infinity, action.target) };
    message = qualifying.length ? 'These constraint changes meet your target budget.' : 'No tested relaxation reached that budget.';
  } else {
    proposals = candidates.sort(compare).slice(0, 3);
    message = proposals.length ? 'These options require the indicated change to your search.' : 'No feasible sample trip matches that change.';
  }
  return { message, proposals, examined, constraintAnalysis: true };
}
