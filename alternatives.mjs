import { criteria, months, places, sampleRouteOptions, shift, today } from './planner.mjs';
import { connectionEvidence } from './travel-evidence.mjs';
import { constraintAlternatives } from './constraint-alternatives.mjs';

const cities = Object.keys(places).filter(code => code !== 'BOS');
const actions = ['overview', 'month', 'duration', 'region', 'overnight', 'dates', 'reverse', 'replace', 'add', 'faster', 'cost', 'budget', 'connections'];
const digits = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
const minutes = trip => Math.round(trip.legs.reduce((sum, leg) => sum + leg.hours * 60, 0));
const departure = trip => trip.legs[0].depart.slice(0, 10);
const name = code => places[code][0];
const signature = trip => JSON.stringify(trip.legs.map(({ from, to, mode, depart, arrive }) => [from, to, mode, depart, arrive]));
const cheapest = (a, b) => a.trip.total - b.trip.total || minutes(a.trip) - minutes(b.trip);
const number = word => Number(word) || digits[word];
const cityMention = text => cities.filter(code => places[code].slice(0, 2).some(value =>
  new RegExp('\\b' + normalize(value) + '\\b').test(text)));

export function interpretAlternative(question, trip) {
  const text = normalize(question.trim());
  if (!text) return { action: 'overview' };
  const money = [...text.matchAll(/\$([\d,]+)/g)].map(match => Number(match[1].replaceAll(',', '')));
  const hours = text.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s*(?:hours?|hrs?)/);
  const days = text.match(/(\d+|one|two|three|four|five|six|seven)\s*days?/);
  if (/connection|realistic|feasib|schedule|timetable|transfer/.test(text)) return { action: 'connections' };
  if (/\b(?:allow(?:ed|ing)?|include(?:d|s)?|accept(?:ed|ing)?|consider(?:ed|ing)?)\b.*overnight/.test(text)) return { action: 'overnight' };
  if (/\b(?:beyond|outside|nearby|expand)\b/.test(text) && /region|destination|asia|europe|africa|america|oceania/.test(text)) return { action: 'region' };
  const month = months.findIndex(value => new RegExp('\\b' + value.toLowerCase() + '\\b').test(text)) + 1;
  if (month) return { action: 'month', month, ...(text.match(/\b20\d{2}\b/) ? { year: Number(text.match(/\b20\d{2}\b/)[0]) } : {}) };
  const nights = text.match(/(\d+|one|two|three|four|five|six|seven)\s*(?:more |extra |fewer |less )?(?:nights?|days?)/);
  if (nights && /stay|extend|longer|shorten|shorter|more nights|fewer nights/.test(text) && !/leave|depart|earlier/.test(text)) {
    return { action: 'duration', nights: number(nights[1]) * (/shorter|shorten|fewer|less/.test(text) ? -1 : 1) };
  }
  if (/revers(?:e|ing)|opposite order|other way round/.test(text)) return { action: 'reverse' };
  if (/\b(?:replace|swap|reconsider|instead of|skip|already been to)\b/.test(text)) {
    const change = /(?:replace|swap|reconsider|instead of|skip|already been to)\s+([^,.?!]+?)(?=\s+(?:with|for|to)\b|[,.?!]|$)/.exec(text);
    const existing = trip.route.slice(1, -1);
    const from = cityMention(change?.[1] ?? text).filter(code => existing.includes(code));
    const to = cityMention(text).find(code => !existing.includes(code));
    const locks = /\bkeep\b/.test(text) ? cityMention(text).filter(code => existing.includes(code) && code !== from[0]) : [];
    const target = /(?:\breplace\b|\bswap\b).*?\b(?:with|for)\s+([^,.?!]+)/.exec(text)?.[1];
    const unknownTarget = Boolean(target && !to && !/somewhere|anywhere|cheaper|another|different|alternative/.test(target));
    return { action: 'replace', ...(from.length === 1 ? { from: from[0] } : {}), ...(to ? { to } : {}), locks, unknownTarget };
  }
  if (/\b(add|another|extra|fourth|fifth)\b/.test(text) && /countr|destination|stop/.test(text)) return { action: 'add' };
  if (/\b(earlier|later|leave|depart|date)\b/.test(text) && !/\b(compromise|under|budget)\b/.test(text)) {
    return { action: 'dates', days: Math.min(7, days ? number(days[1]) : /week/.test(text) ? 7 : 3),
      direction: /earlier/.test(text) ? 'earlier' : /later/.test(text) ? 'later' : 'both' };
  }
  if (/\b(faster|save|saved|recover|travel time|less time)\b/.test(text) && (hours || /faster|travel time|less time/.test(text))) {
    return { action: 'faster', minHours: hours ? number(hours[1]) : 1, ...(money.length ? { extra: money[0] } : {}) };
  }
  if (/\b(compromise|under|below|budget)\b/.test(text) && money.length) return { action: 'budget', target: money[0] };
  if (/expensive|cost driver|which (city|stop|destination)/.test(text)) return { action: 'cost' };
  if (/cheaper|save money|alternatives|what if/.test(text)) return { action: 'overview' };
  return null;
}

export function validateAction(action, trip) {
  if (!action || !actions.includes(action.action)) return null;
  const stops = trip.route.slice(1, -1);
  const clean = { action: action.action };
  if (action.action === 'replace') {
    if (!stops.includes(action.from)) return { ...clean, needsCity: true };
    if (action.unknownTarget) return { ...clean, unknownTarget: true, from: action.from };
    if (action.to && (!cities.includes(action.to) || stops.includes(action.to))) return null;
    return { ...clean, from: action.from, ...(action.to ? { to: action.to } : {}),
      locks: Array.isArray(action.locks) ? action.locks.filter(code => stops.includes(code) && code !== action.from) : [] };
  }
  if (action.action === 'month') return Number.isInteger(action.month) && action.month >= 1 && action.month <= 12 &&
    (action.year == null || Number.isInteger(action.year)) ? { ...clean, month: action.month, ...(action.year ? { year: action.year } : {}) } : null;
  if (action.action === 'duration') return Number.isInteger(action.nights) && action.nights !== 0 && Math.abs(action.nights) <= 14
    ? { ...clean, nights: action.nights } : null;
  if (action.action === 'dates') return { ...clean, days: Number.isInteger(action.days) && action.days >= 1 && action.days <= 7 ? action.days : 3,
    direction: ['earlier', 'later', 'both'].includes(action.direction) ? action.direction : 'both' };
  if (action.action === 'faster') {
    if (action.extra != null && (!Number.isInteger(action.extra) || action.extra < 0 || action.extra > 100_000)) return null;
    if (action.minHours != null && (!Number.isFinite(action.minHours) || action.minHours < 0 || action.minHours > 200)) return null;
    return { ...clean, minHours: action.minHours ?? 1, ...(action.extra != null ? { extra: action.extra } : {}) };
  }
  if (action.action === 'budget') return Number.isInteger(action.target) && action.target > 0 && action.target <= 100_000
    ? { ...clean, target: action.target } : null;
  return clean;
}

export function exploreTrip({ search, trip, question = '' }, now = today()) {
  if (!trip || !Array.isArray(trip.route) || trip.route.length < 4 || trip.route.length > 7 ||
    trip.route[0] !== 'BOS' || trip.route.at(-1) !== 'BOS' ||
    trip.route.slice(1, -1).some(code => !cities.includes(code)) ||
    new Set(trip.route.slice(1, -1)).size !== trip.route.length - 2 ||
    !Array.isArray(trip.legs) || trip.legs.length !== trip.route.length - 1 ||
    !trip.legs.every((leg, i) => leg.from === trip.route[i] && leg.to === trip.route[i + 1] &&
      Number.isFinite(leg.price) && leg.price >= 0 && Number.isFinite(leg.hours) && leg.hours > 0 &&
      typeof leg.depart === 'string' && typeof leg.arrive === 'string') ||
    trip.total !== trip.legs.reduce((sum, leg) => sum + leg.price, 0) ||
    !Number.isInteger(trip.nights) || trip.nights < 3 || trip.nights > 52 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(departure(trip)) ||
    typeof question !== 'string' || question.length > 300) throw new Error('Select a valid sample itinerary.');
  const request = criteria(search, now);
  const action = validateAction(interpretAlternative(question, trip), trip);
  if (!action) return { message: 'Ask about another month, trip length, countries, nearby regions, overnight travel, your budget or connection feasibility.', proposals: [], examined: 0 };
  if (action.needsCity) return { message: 'Which destination would you like to replace?', proposals: [], examined: 0 };
  if (action.unknownTarget) return { message: 'That replacement is outside the available destination catalog. Try another city or ask for a cheaper supported destination.', proposals: [], examined: 0 };
  if (action.action === 'connections') return { message: 'Here is the schedule evidence available for this itinerary.', evidence: connectionEvidence(trip), proposals: [], examined: 0 };
  if (['overview', 'budget', 'month', 'duration', 'region', 'overnight'].includes(action.action) ||
    action.action === 'add' && trip.route.length - 2 >= (request.countryMax ?? request.countries)) {
    return constraintAlternatives(search, trip, request, action, now);
  }

  const stops = trip.route.slice(1, -1);
  const day = departure(trip);
  const baseline = signature(trip);
  const candidates = new Map();
  let examined = 0;
  function price(route, date, title, kind, locks = [], replaced) {
    const count = route.length - 2;
    const included = [...new Set([...request.included.filter(code => code !== replaced), ...locks])];
    const revised = { ...request, countries: count, countryMax: undefined, included, duration: trip.nights, flex: 0 };
    if (kind === 'dates') {
      revised.legModes = trip.legs.map(leg => leg.mode);
      revised.stayNights = trip.legs.slice(1).map((leg, i) =>
        (Date.parse(leg.depart.slice(0, 10)) - Date.parse(trip.legs[i].arrive.slice(0, 10))) / 86_400_000);
    }
    const context = { ...search, included, ...(count !== stops.length ? { countries: count } : {}) };
    if (kind === 'faster' && action.extra != null && request.budget != null) {
      revised.budget = Math.max(request.budget, trip.total + action.extra);
      context.budget = revised.budget;
    }
    examined++;
    for (const option of sampleRouteOptions(revised, route, date)) {
      const key = signature(option);
      if (key === baseline) continue;
      const proposal = { title, kind, trip: option, search: context,
        ...(replaced && request.included.includes(replaced) ? { constraint: 'Reconsider ' + name(replaced) } : {}),
        priceDelta: option.total - trip.total, minutesDelta: minutes(option) - minutes(trip) };
      // Keep each tactic's result so the comparison can attribute its impact.
      candidates.set(kind + ':' + title + ':' + key, proposal);
    }
  }
  function dates(days = 3, direction = 'both') {
    for (let offset = -days; offset <= days; offset++) {
      if (direction === 'earlier' && offset >= 0 || direction === 'later' && offset <= 0 || offset === 0) continue;
      const date = shift(day, offset);
      if (date < request.start || date > request.end) continue;
      price(trip.route, date, `Leave ${Math.abs(offset)} day${Math.abs(offset) === 1 ? '' : 's'} ${offset < 0 ? 'earlier' : 'later'}`, 'dates');
    }
  }
  function reverse() {
    price(['BOS', ...stops.slice().reverse(), 'BOS'], day, 'Reverse your route', 'reverse');
  }
  function replace(from, to, locks = [], explicit = false) {
    for (const city of from ? [from] : stops) {
      if (!explicit && request.included.includes(city)) continue;
      for (const replacement of to ? [to] : cities) {
        if (stops.includes(replacement)) continue;
        const route = trip.route.map(code => code === city ? replacement : code);
        price(route, day, `Swap ${name(city)} for ${name(replacement)}`, 'replace', to ? [...locks, to] : locks, explicit ? city : undefined);
      }
    }
  }
  function add() {
    if (stops.length >= 5) return;
    for (const city of cities) {
      if (stops.includes(city)) continue;
      for (let i = 1; i < trip.route.length; i++) {
        const route = trip.route.slice();
        route.splice(i, 0, city);
        price(route, day, `Add ${name(city)}`, 'add');
      }
    }
  }
  const transport = () => price(trip.route, day, 'Change transport or stay allocation', 'faster');
  const selected = action.action;
  if (selected === 'dates') dates(action.days, action.direction);
  else if (selected === 'reverse') reverse();
  else if (selected === 'replace') replace(action.from, action.to, action.locks, true);
  else if (selected === 'add') add();
  else if (selected === 'cost') replace();
  else if (selected === 'faster') transport();
  const all = [...candidates.values()];
  let proposals = [];
  let message = '';
  function distinct(options) {
    const seen = new Set();
    return options.filter(item => {
      const key = signature(item.trip);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  if (selected === 'faster') {
    proposals = all.filter(item => item.minutesDelta <= -60 * action.minHours &&
      (action.extra === undefined || item.priceDelta <= action.extra)).sort(cheapest).slice(0, 3);
    message = proposals.length ? 'These options meet your requested time savings.' : 'No same-route option meets that time and price trade-off.';
  } else if (selected === 'cost') {
    proposals = [...new Map(all.sort(cheapest).reverse().map(item => [item.title.split(' for ')[0], item])).values()].sort(cheapest);
    message = proposals[0]?.priceDelta < 0 ? `${name(stops.find(code => !proposals[0].trip.route.includes(code)))} has the largest observed substitution saving.`
      : 'None of the tested single-city substitutions reduced the sample cost.';
  } else {
    proposals = distinct(all.sort(cheapest)).slice(0, 3);
    message = proposals.length ? 'Here are the lowest-cost feasible options for that change.' : 'No feasible option for that change within your trip constraints.';
    if (['dates', 'reverse'].includes(selected) && proposals.length && proposals[0].priceDelta >= 0) {
      message = 'The initial search already evaluates this type of change within your filters. These tested options do not reduce the selected trip’s cost.';
    }
    if (selected === 'replace' && /cheaper|save|less expensive/i.test(question) && proposals.length && proposals[0].priceDelta >= 0) {
      message = 'No tested replacement reduced the sample cost. Here are the closest options.';
    }
  }
  return { message, proposals, examined };
}
