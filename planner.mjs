const day = 86_400_000;

export const places = {
  BOS: ['Boston', 'United States', 'America/New_York', [-71.06, 42.36]],
  YYZ: ['Toronto', 'Canada', 'America/Toronto', [-79.38, 43.65], 2],
  MEX: ['Mexico City', 'Mexico', 'America/Mexico_City', [-99.13, 19.43], 6],
  GUA: ['Guatemala City', 'Guatemala', 'America/Guatemala', [-90.51, 14.63], 7],
  SJO: ['San José', 'Costa Rica', 'America/Costa_Rica', [-84.08, 9.93], 7],
  PTY: ['Panama City', 'Panama', 'America/Panama', [-79.52, 8.99], 7],
  NAS: ['Nassau', 'Bahamas', 'America/Nassau', [-77.35, 25.04], 4],
  MBJ: ['Montego Bay', 'Jamaica', 'America/Jamaica', [-77.92, 18.47], 5],
  SDQ: ['Santo Domingo', 'Dominican Republic', 'America/Santo_Domingo', [-69.93, 18.48], 5],
  BOG: ['Bogotá', 'Colombia', 'America/Bogota', [-74.08, 4.71], 8],
  UIO: ['Quito', 'Ecuador', 'America/Guayaquil', [-78.47, -.18], 9],
  LIM: ['Lima', 'Peru', 'America/Lima', [-77.04, -12.04], 11],
  SCL: ['Santiago', 'Chile', 'America/Santiago', [-70.67, -33.45], 13],
  EZE: ['Buenos Aires', 'Argentina', 'America/Argentina/Buenos_Aires', [-58.38, -34.60], 14],
  GRU: ['São Paulo', 'Brazil', 'America/Sao_Paulo', [-46.63, -23.55], 13],
  MVD: ['Montevideo', 'Uruguay', 'America/Montevideo', [-56.16, -34.90], 15],
  LIS: ['Lisbon', 'Portugal', 'Europe/Lisbon', [-9.14, 38.72], 7],
  BCN: ['Barcelona', 'Spain', 'Europe/Madrid', [2.17, 41.39], 8],
  CDG: ['Paris', 'France', 'Europe/Paris', [2.35, 48.86], 8],
  FCO: ['Rome', 'Italy', 'Europe/Rome', [12.50, 41.90], 9],
  AMS: ['Amsterdam', 'Netherlands', 'Europe/Amsterdam', [4.90, 52.37], 8],
  HND: ['Tokyo', 'Japan', 'Asia/Tokyo', [139.69, 35.68], 16],
  ICN: ['Seoul', 'South Korea', 'Asia/Seoul', [126.98, 37.57], 17],
  PEK: ['Beijing', 'China', 'Asia/Shanghai', [116.41, 39.90], 20],
  UBN: ['Ulaanbaatar', 'Mongolia', 'Asia/Ulaanbaatar', [106.91, 47.92], 24],
  HKT: ['Phuket', 'Thailand', 'Asia/Bangkok', [98.39, 7.88], 23],
  LGK: ['Langkawi', 'Malaysia', 'Asia/Kuala_Lumpur', [99.73, 6.35], 24],
  SGN: ['Ho Chi Minh City', 'Vietnam', 'Asia/Ho_Chi_Minh', [106.70, 10.78], 23],
  DEL: ['Delhi', 'India', 'Asia/Kolkata', [77.21, 28.61], 17],
  KTM: ['Kathmandu', 'Nepal', 'Asia/Kathmandu', [85.32, 27.72], 21],
  CMB: ['Colombo', 'Sri Lanka', 'Asia/Colombo', [79.86, 6.93], 21],
  ALA: ['Almaty', 'Kazakhstan', 'Asia/Almaty', [76.89, 43.24], 20],
  TAS: ['Tashkent', 'Uzbekistan', 'Asia/Tashkent', [69.24, 41.31], 19],
  BSZ: ['Bishkek', 'Kyrgyzstan', 'Asia/Bishkek', [74.57, 42.87], 21],
  IST: ['Istanbul', 'Türkiye', 'Europe/Istanbul', [28.97, 41.01], 10],
  AMM: ['Amman', 'Jordan', 'Asia/Amman', [35.93, 31.95], 14],
  MCT: ['Muscat', 'Oman', 'Asia/Muscat', [58.41, 23.59], 17],
  DXB: ['Dubai', 'United Arab Emirates', 'Asia/Dubai', [55.27, 25.20], 14],
  CMN: ['Casablanca', 'Morocco', 'Africa/Casablanca', [-7.59, 33.57], 10],
  TUN: ['Tunis', 'Tunisia', 'Africa/Tunis', [10.17, 36.81], 13],
  CAI: ['Cairo', 'Egypt', 'Africa/Cairo', [31.24, 30.04], 14],
  NBO: ['Nairobi', 'Kenya', 'Africa/Nairobi', [36.82, -1.29], 18],
  DAR: ['Dar es Salaam', 'Tanzania', 'Africa/Dar_es_Salaam', [39.21, -6.79], 20],
  JNB: ['Johannesburg', 'South Africa', 'Africa/Johannesburg', [28.04, -26.20], 19],
  SYD: ['Sydney', 'Australia', 'Australia/Sydney', [151.21, -33.87], 27],
  AKL: ['Auckland', 'New Zealand', 'Pacific/Auckland', [174.76, -36.85], 25],
  NAN: ['Nadi', 'Fiji', 'Pacific/Fiji', [177.42, -17.78], 25],
  APW: ['Apia', 'Samoa', 'Pacific/Apia', [-171.75, -13.83], 31],
  VLI: ['Port Vila', 'Vanuatu', 'Pacific/Efate', [168.32, -17.73], 30],
};

export const regionGroups = {
  Americas: ['North America', 'Central America', 'Caribbean', 'South America'],
  Europe: ['Europe'],
  Asia: ['East Asia', 'Southeast Asia', 'South Asia', 'Central Asia', 'Middle East'],
  Africa: ['North Africa', 'Sub-Saharan Africa'],
  Oceania: ['Australia & New Zealand', 'Pacific Islands'],
};

export const regions = {
  'North America': ['YYZ', 'MEX'],
  'Central America': ['GUA', 'SJO', 'PTY'],
  Caribbean: ['NAS', 'MBJ', 'SDQ'],
  'South America': ['BOG', 'UIO', 'LIM', 'SCL', 'EZE', 'GRU', 'MVD'],
  Europe: ['LIS', 'BCN', 'CDG', 'FCO', 'AMS'],
  'East Asia': ['HND', 'ICN', 'PEK', 'UBN'],
  'Southeast Asia': ['HKT', 'LGK', 'SGN'],
  'South Asia': ['DEL', 'KTM', 'CMB'],
  'Central Asia': ['ALA', 'TAS', 'BSZ'],
  'Middle East': ['IST', 'AMM', 'MCT', 'DXB'],
  'North Africa': ['CMN', 'TUN', 'CAI'],
  'Sub-Saharan Africa': ['NBO', 'DAR', 'JNB'],
  'Australia & New Zealand': ['SYD', 'AKL'],
  'Pacific Islands': ['NAN', 'APW', 'VLI'],
};

// Approximate block hours for published routes. Calendars and booking quotes verify each date.
export const regionConnections = [
  ['LIS', 'CMN', 2], ['BCN', 'CMN', 2.5], ['CDG', 'CMN', 3.5],
  ['FCO', 'IST', 3], ['IST', 'CAI', 2.5],
  ['MEX', 'GUA', 2.5], ['HND', 'SGN', 6.5], ['ICN', 'SGN', 5.5],
  ['SYD', 'HKT', 14],
];
export const airportRegion = Object.fromEntries(Object.entries(regions).flatMap(([name, codes]) => codes.map((code) => [code, name])));
const regionNames = [...new Set([...Object.keys(regions), ...Object.keys(regionGroups)])];
const connectionHours = Object.fromEntries(regionConnections.flatMap(([a, b, hours]) => [[`${a}-${b}`, hours], [`${b}-${a}`, hours]]));

function areasFor(selection) {
  return [...new Set(selection.flatMap((name) => regionGroups[name] ?? [name]))];
}

function nearbyAirports(primary, maxHours) {
  return regionConnections.flatMap(([a, b, hours]) =>
    hours <= maxHours && primary.has(a) !== primary.has(b) ? [primary.has(a) ? b : a] : []);
}

export const modes = ['Flight', 'Bus', 'Train', 'Ferry'];
export const minimumDealDiscount = 35;
export const months = 'January February March April May June July August September October November December'.split(' ');
const clocks = new Map();

export function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: places.BOS[2] }).format(new Date());
}

export function shift(date, days) {
  return new Date(Date.parse(date) + days * day).toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  return (Date.parse(b) - Date.parse(a)) / day;
}

export function localTime(instant, code, destinations = places) {
  const timeZone = destinations[code][2];
  if (!clocks.has(timeZone)) {
    clocks.set(timeZone, new Intl.DateTimeFormat('sv-SE', {
      timeZone, dateStyle: 'short', timeStyle: 'short',
    }));
  }
  return clocks.get(timeZone).format(instant);
}

export function utcTime(local, code, destinations = places) {
  const target = Date.parse(local.replace(' ', 'T') + 'Z');
  let instant = target;
  for (let i = 0; i < 2; i++) {
    instant += target - Date.parse(localTime(instant, code, destinations).replace(' ', 'T') + 'Z');
  }
  return instant;
}

export function interpret(prompt) {
  const normalize = (value) => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[–-]/g, ' ');
  const phrase = normalize(prompt);
  const included = Object.entries(places).filter(([code, [city, country]]) =>
    code !== 'BOS' && [city, country].some((name) => new RegExp(`\\b${normalize(name)}\\b`).test(phrase))).map(([code]) => code);
  let regionText = phrase.replace(/\bsouth\s+east asia\b/g, 'southeast asia').replace(/\bsouth\s?west asia\b/g, 'middle east');
  const named = regionNames.slice().sort((a, b) => b.length - a.length).filter((name) => {
    const pattern = new RegExp(`\\b${normalize(name)}\\b`, 'g');
    const found = pattern.test(regionText);
    if (found) regionText = regionText.replace(pattern, ' ');
    return found;
  });
  const selectedRegions = named.length ? named : [...new Set(included.map((code) => airportRegion[code]))];
  const requiredRegions = named.length > 1 && /\b(?:both|each|all)\b/.test(phrase) ? named : [];
  const month = months.findIndex((name) => new RegExp(`\\b${name.toLowerCase()}\\b`).test(phrase)) + 1;
  const horizon = /\bnext\s+(3|three|6|six)\s+months?\b/.exec(phrase)?.[1];
  const year = /\b20\d{2}\b/.exec(phrase)?.[0];
  const duration = /\b(one|two|three|four|\d+)\s*(weeks?|days?)\b/.exec(phrase);
  const number = duration && (Number(duration[1]) || { one: 1, two: 2, three: 3, four: 4 }[duration[1]]);
  const countryText = phrase.replace(/\b(two|three|four|five)\b/g, (word) => ({ two: 2, three: 3, four: 4, five: 5 })[word]);
  const range = /\b([2-5])\s+(?:(?:to|and|or)\s+)?([2-5])\s+countries\b/.exec(countryText);
  const count = /\b(?:(at least|up to)\s+)?([2-5])(\+)?\s+countr(?:y|ies)\b/.exec(countryText);
  let countries;
  if (range) {
    const [min, max] = range.slice(1).map(Number);
    if (min > max) throw new Error('Enter the country range from lowest to highest.');
    countries = min === max ? min : [min, max];
  } else if (count) {
    const [, limit, amount, plus] = count;
    const n = Number(amount);
    countries = limit === 'up to' && n > 2 ? [2, n] :
      (limit === 'at least' || plus) && n < 5 ? [n, 5] : n;
  }
  const banned = modes.filter((mode) => new RegExp(`\\b(no|skip|without) ${mode.toLowerCase()}(?:es|s)?\\b`).test(phrase));
  const by = /\b(?:back|home|return|returning)(?:\s+[a-z]+){0,3}\s+by\s+([a-z]+)\s+(\d{1,2})\b/.exec(phrase);
  const minStay = /\b(?:at least|min(?:imum)?)\s+(\d+)\s+nights?\b/.exec(phrase)?.[1];
  const budget = /\b(?:under|below|up to|max(?:imum)?|budget(?: of)?)\s+\$([\d,]+)/.exec(phrase)?.[1];
  const bag = /\b(?:no bags?|personal item only)\b/.test(phrase) ? 'none'
    : /\bchecked bag\b/.test(phrase) ? 'checked'
      : /\bcarry on\b/.test(phrase) ? 'carry-on' : null;
  return {
    ...(selectedRegions.length === 1 ? { region: selectedRegions[0] } :
      selectedRegions.length > 1 ? { selectedRegions } : /\banywhere\b/.test(phrase) ? { region: 'Anywhere' } : {}),
    ...(requiredRegions.length ? { requiredRegions } : {}),
    ...(horizon ? { monthsAhead: horizon === '3' || horizon === 'three' ? 3 : 6 } :
      month || /\b(whenever|any month|anytime)\b/.test(phrase) ? { month } : {}),
    ...(!horizon && month && year ? { year: Number(year) } : {}),
    ...(duration ? { duration: number * (duration[2].startsWith('week') ? 7 : 1) } : {}),
    ...(/\bexactly\b/.test(phrase) && duration ? { flex: 0 } : {}),
    ...(countries ? { countries } : {}),
    ...(included.length ? { included } : {}),
    ...(by ? { returnBy: { month: months.findIndex((name) => name.toLowerCase() === by[1]) + 1, day: Number(by[2]) } } : {}),
    ...(minStay ? { minStay: Number(minStay) } : {}),
    ...(budget ? { budget: Number(budget.replaceAll(',', '')) } : {}),
    ...(bag ? { bag } : {}),
    ...(/\b(no|avoid|skip) overnight\b/.test(phrase) ? { overnight: false } : {}),
    ...(/\bflights? only\b|\bno ground transport\b/.test(phrase) ? { modes: ['Flight'] } :
      banned.length ? { modes: modes.filter((mode) => !banned.includes(mode)) } : {}),
  };
}

function integer(value, low, high, label) {
  if (!Number.isInteger(value) || value < low || value > high) {
    throw new Error(`${label} must be between ${low} and ${high}.`);
  }
  return value;
}

function isoDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) || shift(date, 0) !== date) throw new Error('Enter a valid return date.');
  return date;
}

export function criteria(input, now = today(), { live = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Enter your trip details.');
  const {
    region = 'Anywhere', month = 0, monthsAhead = 0, duration = 14, flex = 2, minStay = 2,
    modes: allowed = modes, overnight = true, maxHours = 32, included = [], returnBy, budget = null, bag = 'none',
    selectedRegions = region === 'Anywhere' ? [] : [region], requiredRegions = [],
    nearby = Array.isArray(input.selectedRegions),
  } = input;
  if (![selectedRegions, requiredRegions].every((names) => Array.isArray(names) && names.length <= regionNames.length &&
    names.every((name) => regionNames.includes(name)))) throw new Error('Select supported regions.');
  if (typeof nearby !== 'boolean') throw new Error('Choose a destination flexibility option.');
  const selectedAreas = areasFor(selectedRegions);
  if (requiredRegions.some((name) => !areasFor([name]).some((area) => selectedAreas.includes(area)))) {
    throw new Error('Select the regions you want to visit.');
  }
  const primary = new Set(selectedAreas.flatMap((name) => regions[name]));
  const canExtend = nearby && Array.isArray(allowed) && allowed.includes('Flight') && nearbyAirports(primary, maxHours).length > 0;
  const maxCountries = live || !primary.size ? 5 : Math.min(5, primary.size + Number(canExtend));
  const requestedCountries = input.countries ?? Math.min(3, maxCountries);
  let countries = requestedCountries;
  let countryMax;
  if (Array.isArray(requestedCountries)) {
    if (requestedCountries.length !== 2) throw new Error('Choose a minimum and maximum country count.');
    const [min, max] = requestedCountries;
    countries = integer(min, 2, 5, 'Minimum countries');
    countryMax = Math.min(integer(max, countries, 5, 'Maximum countries'), maxCountries);
  }
  integer(month, 0, 12, 'Month');
  if (![0, 3, 6].includes(monthsAhead) || (month && monthsAhead)) throw new Error('Choose one departure window.');
  integer(duration, 3, 45, 'Trip length');
  integer(flex, 0, 7, 'Date flexibility');
  if (maxCountries === 2 && countries !== 2) throw new Error(`${selectedRegions[0]} supports two countries in this preview.`);
  integer(countries, 2, maxCountries, 'Number of countries');
  integer(minStay, 1, 14, 'Minimum nights');
  integer(maxHours, 2, 72, 'Maximum leg hours');
  if (budget !== null) integer(budget, 1, 100_000, 'Transport budget');
  if (!['none', 'carry-on', 'checked'].includes(bag)) throw new Error('Choose a baggage option.');
  if (!Array.isArray(allowed) || !allowed.length || allowed.some((mode) => !modes.includes(mode))) {
    throw new Error('Select at least one transport mode.');
  }
  if (!Array.isArray(included) || included.some((code) => code === 'BOS' || !Object.hasOwn(places, code))) {
    throw new Error('Choose supported destinations.');
  }
  if (typeof overnight !== 'boolean') throw new Error('Choose whether overnight travel is allowed.');
  const year = Number(now.slice(0, 4));
  const currentMonth = Number(now.slice(5, 7));
  const monthYear = input.year ?? year + Number(month < currentMonth);
  if (input.year !== undefined) integer(input.year, year, year + 1, 'Travel year');
  const monthStart = `${monthYear}-${String(month).padStart(2, '0')}-01`;
  const start = month ? [now, monthStart].sort().at(-1) : now;
  let end = month ? new Date(Date.UTC(monthYear, month, 0)).toISOString().slice(0, 10) : shift(now, 181);
  if (monthsAhead) {
    const targetMonth = currentMonth + monthsAhead;
    const lastDay = new Date(Date.UTC(year, targetMonth, 0)).getUTCDate();
    const targetDay = Math.min(Number(now.slice(8, 10)), lastDay);
    end = new Date(Date.UTC(year, targetMonth - 1, targetDay)).toISOString().slice(0, 10);
  }
  if (start > end) throw new Error('Choose a travel month in the future.');
  let deadline = null;
  if (typeof returnBy === 'string' && returnBy) deadline = isoDate(returnBy);
  if (returnBy && typeof returnBy === 'object') {
    const returnMonth = integer(returnBy.month, 1, 12, 'Return month');
    const returnDay = integer(returnBy.day, 1, 31, 'Return day');
    const returnYear = Number(start.slice(0, 4)) + Number(returnMonth < Number(start.slice(5, 7)));
    deadline = isoDate(`${returnYear}-${String(returnMonth).padStart(2, '0')}-${String(returnDay).padStart(2, '0')}`);
  }
  if (deadline && deadline < start) throw new Error('The return deadline is before your departure window.');
  return {
    region: selectedRegions.length === 1 ? selectedRegions[0] : 'Anywhere',
    selectedRegions: [...new Set(selectedRegions)], selectedAreas, requiredRegions: [...new Set(requiredRegions)], nearby,
    start, end, ...(monthsAhead ? { monthsAhead } : {}), duration, flex, countries,
    ...(countryMax > countries ? { countryMax } : {}), minStay,
    modes: allowed, overnight, maxHours, included, deadline, budget, bag,
  };
}

const flight = (price, hours, time = '13:00') => ({ mode: 'Flight', price, hours, time, sources: [] });
const sampleFlightPriceFactors = [1, .96, .98, 1.02, 1.05, 1.09, 1.12, 1.10, .97, .94, .95, 1.08];
const sampleWeekdayFactors = [1.06, 1.01, .97, .95, .99, 1.07, 1.04];
const sampleBagFees = { none: 0, 'carry-on': 25, checked: 45 };
const rail = 'https://www.sncf-connect.com/en-en/train/route/barcelona/paris';
const coach = 'https://global.flixbus.com/bus-routes/bus-lisbon-barcelona';
const ferrySchedule = 'https://telagaterminal.com/ferry-trips.html';
const ferryConnection = 'https://www.smartenplus.co.th/trips/phuket/koh-lipe';
const fares = {
  'BOS-LIS': [flight(310, 6.5, '20:00')], 'BOS-BCN': [flight(465, 7.25, '19:00')],
  'BOS-CDG': [flight(363, 7, '18:30')], 'LIS-BOS': [flight(368, 7.5, '10:00')],
  'BCN-BOS': [flight(430, 8, '11:00')], 'CDG-BOS': [flight(325, 8, '11:00')],
  'LIS-BCN': [flight(123, 1.8), { mode: 'Bus', price: 78, hours: 16, time: '07:00', sources: [{ name: 'FlixBus route', url: coach }] }],
  'BCN-LIS': [flight(100, 1.9)], 'LIS-CDG': [flight(106, 2.6)], 'CDG-LIS': [flight(110, 2.6)],
  'BCN-CDG': [flight(142, 2), { mode: 'Train', price: 91, hours: 7, time: '09:20', sources: [{ name: 'SNCF route', url: rail }] }],
  'CDG-BCN': [flight(127, 2)],
  'BOS-FCO': [flight(485, 8.3, '19:00')], 'FCO-BOS': [flight(498, 9.2, '10:00')],
  'BOS-AMS': [flight(454, 7.1, '19:00')], 'AMS-BOS': [flight(457, 8.2, '11:00')],
  'CDG-FCO': [flight(110, 2.1)], 'FCO-CDG': [flight(100, 2.2)],
  'FCO-AMS': [flight(115, 2.7)], 'AMS-FCO': [flight(117, 2.3)],
  'CDG-AMS': [flight(113, 1.4)], 'AMS-CDG': [flight(110, 1.4)],
  'FCO-LIS': [flight(142, 3)], 'LIS-FCO': [flight(138, 3)],
  'BOS-HKT': [flight(538, 23, '21:00')], 'BOS-LGK': [flight(588, 24, '21:00')],
  'BOS-SGN': [flight(520, 23, '21:00')], 'HKT-BOS': [flight(605, 23, '10:00')],
  'LGK-BOS': [flight(615, 25, '10:00')], 'SGN-BOS': [flight(552, 23, '09:00')],
  'HKT-LGK': [flight(168, 5), {
    mode: 'Ferry', price: 129, hours: 9, time: '08:30', via: 'Koh Lipe',
    sources: [{ name: 'SmartEnPlus first sailing', url: ferryConnection }, { name: 'Telaga timetable', url: ferrySchedule }],
  }],
  'LGK-HKT': [flight(150, 5)], 'HKT-SGN': [flight(139, 4.5)], 'SGN-HKT': [flight(134, 4.5)],
  'LGK-SGN': [flight(132, 4.5)], 'SGN-LGK': [flight(129, 4.5)],
  'BOS-IST': [flight(449, 9.5, '21:00')], 'BOS-AMM': [flight(520, 14, '19:00')],
  'BOS-MCT': [flight(590, 16, '19:00')], 'IST-BOS': [flight(465, 11, '09:00')],
  'AMM-BOS': [flight(566, 15, '10:00')], 'MCT-BOS': [flight(590, 17, '09:00')],
  'IST-AMM': [flight(148, 2.3)], 'AMM-IST': [flight(142, 2.4)], 'IST-MCT': [flight(192, 4.7)],
  'MCT-IST': [flight(185, 5.1)], 'AMM-MCT': [flight(163, 3)], 'MCT-AMM': [flight(159, 3.3)],
};

const regionalHours = {
  'North America': 6, 'Central America': 3.5, Caribbean: 4, 'South America': 5,
  Europe: 3, 'East Asia': 4, 'Southeast Asia': 4.5, 'South Asia': 4, 'Central Asia': 3,
  'Middle East': 4, 'North Africa': 5, 'Sub-Saharan Africa': 5.5,
  'Australia & New Zealand': 4, 'Pacific Islands': 5,
};

function legOptions(from, to, useCalendar) {
  const known = fares[`${from}-${to}`];
  if (known) return known;
  const sameRegion = airportRegion[from] === airportRegion[to] ? airportRegion[from] : null;
  const hours = from === 'BOS' ? places[to][4] : to === 'BOS' ? places[from][4] :
    regionalHours[sameRegion] ?? connectionHours[`${from}-${to}`];
  if (!hours) return [];
  if (!useCalendar) {
    const homeLeg = from === 'BOS' || to === 'BOS';
    const radians = Math.PI / 180;
    const [lon1, lat1] = places[from][3].map((value) => value * radians);
    const [lon2, lat2] = places[to][3].map((value) => value * radians);
    const arc = Math.sin((lat2 - lat1) / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2;
    const distance = 12_742 * Math.asin(Math.min(1, Math.sqrt(arc)));
    const estimate = homeLeg ? hours : Math.max(1.5, Math.round((1.5 + distance / 750) * 2) / 2);
    const price = Math.round((homeLeg ? 110 + 23 * estimate : 45 + 20 * estimate) / 5) * 5;
    // The bundled fare model provides synthetic connection estimates across the whole catalog.
    return [flight(price, estimate, from === 'BOS' ? '18:00' : '10:00')];
  }
  // shortcut: approximate flight blocks seed calendar dates; exact seller results validate the schedule.
  return [{ mode: 'Flight', hours, time: from === 'BOS' ? '18:00' : '10:00', sources: [] }];
}

export function matchesDestinationNights(legs, selectedAreas, areas = airportRegion) {
  if (!selectedAreas.length) return true;
  let inside = 0;
  let outside = 0;
  for (let i = 1; i < legs.length; i++) {
    const nights = daysBetween(legs[i - 1].arrive.slice(0, 10), legs[i].depart.slice(0, 10));
    if (selectedAreas.includes(areas[legs[i].from])) inside += nights;
    else outside += nights;
  }
  return outside === 0 || inside > outside;
}

function* schedules(route, request, date, calendars, index = 0, legs = []) {
  if (index === route.length - 1) {
    const nights = daysBetween(legs[0].depart.slice(0, 10), legs.at(-1).arrive.slice(0, 10));
    if (Math.abs(nights - request.duration) <= request.flex && matchesDestinationNights(legs, request.selectedAreas)) yield { legs, nights };
    return;
  }
  const from = route[index];
  const to = route[index + 1];
  const pair = `${from}-${to}`;
  const options = legOptions(from, to, true);
  if (!options.length) return;

  // shortcut: try a small set of stay lengths until calendar coverage supports a wider search.
  const stay = Math.max(request.minStay, Math.floor((request.duration - 2) / (route.length - 2)));
  const stays = index ? [...new Set([request.minStay, stay, stay + 1, stay + 2])] : [0];
  for (const nights of stays) {
    if (index && nights < request.minStay) continue;
    const departure = shift(date, nights);
    for (const option of options) {
      if (!request.modes.includes(option.mode) || option.hours > request.maxHours) continue;
      if (option.mode === 'Ferry' && (departure < '2026-11-01' || departure > '2027-04-15')) continue;
      const price = calendars.get(pair)?.get(departure);
      if (price === undefined) continue;
      const depart = `${departure} ${option.time}`;
      const arrive = localTime(utcTime(depart, from) + option.hours * 3_600_000, to);
      const arrival = arrive.slice(0, 10);
      if (request.deadline && arrival > request.deadline) continue;
      const first = legs[0]?.depart.slice(0, 10) ?? departure;
      const remainingStays = route.length - index - 2;
      if (daysBetween(first, arrival) + remainingStays * request.minStay > request.duration + request.flex) continue;
      if (!request.overnight && index > 0 && index < route.length - 2 && departure !== arrival) continue;
      yield* schedules(route, request, arrival, calendars, index + 1, [...legs, {
        from, to, mode: option.mode, depart, arrive, hours: option.hours, via: option.via,
        price, sources: option.sources,
      }]);
    }
  }
}

export function* countryLoops(request, useCalendar = false) {
  const maxStops = Math.min(request.countryMax ?? request.countries, Math.floor((request.duration + request.flex) / request.minStay));
  if (maxStops < request.countries) return;
  const groups = request.selectedAreas.length ? [request.selectedAreas] : Object.keys(regions).map((name) => [name]);
  const routesSeen = new Set();
  const hoursByLeg = new Map();
  const requiredAreas = request.requiredRegions.map((name) => areasFor([name]));
  function hoursFor(from, to) {
    const key = `${from}-${to}`;
    if (!hoursByLeg.has(key)) {
      const options = legOptions(from, to, useCalendar).filter(({ mode }) => request.modes.includes(mode));
      hoursByLeg.set(key, Math.min(...options.map(({ hours }) => hours)));
    }
    return hoursByLeg.get(key);
  }
  for (const areas of groups) {
    const primary = new Set(areas.flatMap((name) => regions[name]));
    const nearby = request.nearby && request.modes.includes('Flight') ? nearbyAirports(primary, request.maxHours) : [];
    const choices = [...new Set([...primary, ...nearby])];
    if (choices.length < request.countries || request.included.some((code) => !choices.includes(code))) continue;
    function* visit(route, hours, extended) {
      const from = route.at(-1);
      const stops = route.length - 1;
      if (stops >= request.countries) {
        const homeHours = hoursFor(from, 'BOS');
        const key = route.join('-');
        if (homeHours <= request.maxHours && !routesSeen.has(key) && request.included.every((code) => route.includes(code)) &&
          requiredAreas.every((area) => route.some((code) => area.includes(airportRegion[code])))) {
          routesSeen.add(key);
          yield { route: [...route, 'BOS'], hours: hours + homeHours, extended,
            crossRegion: new Set(route.slice(1).map((code) => airportRegion[code])).size > 1 };
        }
      }
      if (stops >= maxStops) return;
      for (const to of choices) {
        if (route.includes(to) || (extended && !primary.has(to))) continue;
        const legHours = hoursFor(from, to);
        if (legHours <= request.maxHours) yield* visit([...route, to], hours + legHours, extended || !primary.has(to));
      }
    }
    yield* visit(['BOS'], 0, false);
  }
}

// The sample fares are completely local. Evaluate every departure and feasible
// stay length, keeping the cheapest partial schedule for equivalent future states.
function planSample(request, routes, acceptTrip = () => true, calendars, catalog, allCandidates) {
  const destinations = catalog?.places ?? places;
  const areas = catalog?.areaByAirport ?? airportRegion;
  const firstDay = Date.parse(request.start) / day;
  const lastDay = Date.parse(request.end) / day;
  const maxNights = request.duration + request.flex;
  const minNights = request.duration - request.flex;
  const deadline = request.deadline ? Date.parse(request.deadline) / day : Infinity;
  const dateStrings = new Map();
  const pairs = new Map();
  const results = [];
  const iso = value => {
    if (!dateStrings.has(value)) dateStrings.set(value, new Date(value * day).toISOString().slice(0, 10));
    return dateStrings.get(value);
  };
  function priceFor(option, date) {
    if (calendars) return { price: calendars.get(option.pair)?.get(iso(date)) ?? Infinity, baggageFee: 0 };
    if (option.mode !== 'Flight') return { price: option.price, baggageFee: 0 };
    const instant = new Date(date * day);
    const bag = sampleBagFees[request.bag];
    const baggageFee = bag ? bag + (option.hours >= 6 ? 15 : 0) : 0;
    const factor = sampleFlightPriceFactors[instant.getUTCMonth()] * sampleWeekdayFactors[instant.getUTCDay()] *
      (1 + ((date + option.price) % 13 - 6) / 100);
    return { price: Math.round(option.price * factor) + baggageFee, baggageFee };
  }
  function pair(from, to) {
    const key = from + '-' + to;
    if (!pairs.has(key)) {
      const candidates = catalog ? [{ mode: 'Flight', hours: catalog.hours(from, to), time: from === 'BOS' ? '18:00' : '10:00', sources: [] }]
        : legOptions(from, to, Boolean(calendars));
      const options = candidates.filter(option => request.modes.includes(option.mode) && option.hours <= request.maxHours &&
        (!calendars || option.mode === 'Flight')).map(option => ({ ...option, pair: key }));
      const lower = Math.min(...options.map(option => {
        if (calendars) return Math.min(Infinity, ...(calendars.get(key)?.values() ?? []));
        if (option.mode !== 'Flight') return option.price;
        let best = Infinity;
        for (let date = firstDay; date <= Math.min(lastDay + maxNights, deadline); date++) best = Math.min(best, priceFor(option, date).price);
        return best;
      }));
      pairs.set(key, { from, to, options, lower, dates: new Map() });
    }
    return pairs.get(key);
  }
  function legsOn(connection, date) {
    if (!connection.dates.has(date)) {
      const departure = iso(date);
      const fixed = catalog?.fixedLegs?.get(connection.from + '-' + connection.to);
      if (fixed) {
        const legs = fixed.depart.slice(0, 10) === departure ? [{ leg: fixed, arrivalDay: Date.parse(fixed.arrive.slice(0, 10)) / day }] : [];
        connection.dates.set(date, legs);
        return legs;
      }
      const legs = connection.options.flatMap(option => {
        if (option.mode === 'Ferry' && (departure < '2026-11-01' || departure > '2027-04-15')) return [];
        const depart = departure + ' ' + option.time;
        const { price, baggageFee } = priceFor(option, date);
        if (!Number.isFinite(price)) return [];
        const arrive = localTime(utcTime(depart, connection.from, destinations) + option.hours * 3_600_000, connection.to, destinations);
        const arrivalDay = Date.parse(arrive.slice(0, 10)) / day;
        return [{ arrivalDay, leg: { from: connection.from, to: connection.to, mode: option.mode, depart, arrive,
          hours: option.hours, via: option.via, price, sources: option.sources, ...(baggageFee ? { baggageFee } : {}) } }];
      });
      connection.dates.set(date, legs);
    }
    return connection.dates.get(date);
  }
  const ranked = Array.from(routes ?? countryLoops(request), entry => ({
    ...entry, pairs: entry.route.slice(1).map((to, i) => pair(entry.route[i], to)),
  })).map(entry => ({ ...entry, lower: entry.pairs.reduce((sum, connection) => sum + connection.lower, 0) }))
    .filter(entry => Number.isFinite(entry.lower)).sort((a, b) => a.lower - b.lower);
  const compare = (a, b) => a.total - b.total || Math.abs(a.nights - request.duration) - Math.abs(b.nights - request.duration);
  for (const { route, extended, pairs: connections, lower } of ranked) {
    const ceiling = Math.min(request.budget ?? Infinity, !allCandidates && results.length === 5 ? results.at(-1).total : Infinity);
    if (lower > ceiling) break;
    const byMode = new Map();
    const suffix = [0];
    for (let i = connections.length - 1; i >= 0; i--) suffix.unshift(suffix[0] + connections[i].lower);
    const mixed = request.selectedAreas.length && route.slice(1, -1).some(code => !request.selectedAreas.includes(areas[code]));
    for (let origin = firstDay; origin <= lastDay; origin++) {
      const end = Math.min(origin + maxNights, deadline);
      if (end < origin + minNights) continue;
      let states = [{ arrival: origin, total: 0, modes: '', balance: 0, overnight: false, legs: [] }];
      for (const [index, connection] of connections.entries()) {
        const next = new Map();
        const final = index === connections.length - 1;
        for (const state of states) {
          const start = index ? state.arrival + (request.stayNights?.[index - 1] ?? request.minStay) : origin;
          const latest = index && !request.stayNights ? end - (connections.length - index - 1) * request.minStay : start;
          for (let date = start; date <= latest; date++) {
            const nights = date - state.arrival;
            if (index && nights < request.minStay) continue;
            for (const { leg, arrivalDay } of legsOn(connection, date)) {
              if (request.legModes && leg.mode !== request.legModes[index]) continue;
              const overnight = index > 0 && !final && date !== arrivalDay;
              if (!request.overnight && overnight) continue;
              if (arrivalDay + (connections.length - index - 1) * request.minStay > end) continue;
              const total = state.total + leg.price;
              if (total + suffix[index + 1] > ceiling) continue;
              const balance = mixed ? state.balance + (request.selectedAreas.includes(areas[leg.from]) ? nights : -nights) : 0;
              const modeKey = state.modes + '/' + leg.mode;
              const legs = [...state.legs, leg];
              if (final) {
                const length = arrivalDay - origin;
                if (length < minNights || length > maxNights || (mixed && balance <= 0)) continue;
                const candidate = { legs, nights: length, route, extended, total, currency: 'USD', status: calendars ? 'estimate' : 'sample' };
                if (!acceptTrip(candidate)) continue;
                const previous = byMode.get(modeKey);
                if (!previous || compare(candidate, previous) < 0) byMode.set(modeKey, candidate);
              } else {
                const hasOvernight = state.overnight || overnight;
                const key = [arrivalDay, modeKey, balance, hasOvernight].join('|');
                const previous = next.get(key);
                if (!previous || total < previous.total) next.set(key, { arrival: arrivalDay, total, modes: modeKey, balance, overnight: hasOvernight, legs });
              }
            }
          }
        }
        states = [...next.values()];
      }
    }
    results.push(...byMode.values());
    if (!allCandidates) {
      results.sort(compare);
      results.splice(5);
    }
  }
  return allCandidates ? results.sort(compare) : results;
}

export function plan(request, { routes, calendars, acceptTrip, catalog, allCandidates = false } = {}) {
  if (!calendars || catalog) return planSample(request, routes, acceptTrip, calendars, catalog, allCandidates);
  const candidates = new Map();
  const step = 1;
  const dates = [...new Set([request.start, request.end, ...Array.from({
    length: Math.floor(daysBetween(request.start, request.end) / step),
  }, (_, i) => shift(request.start, (i + 1) * step))])];
  for (const { route, extended } of routes ?? countryLoops(request, true)) {
    for (const date of dates) {
      for (const trip of schedules(route, request, date, calendars)) {
        const key = route.join('-') + ' ' + trip.legs.map((leg) => leg.mode).join('-');
        const total = trip.legs.reduce((sum, leg) => sum + leg.price, 0);
        const previous = candidates.get(key);
        const priceDifference = previous ? total - previous.total : 0;
        const nightsDifference = previous
          ? Math.abs(trip.nights - request.duration) - Math.abs(previous.nights - request.duration) : 0;
        const rank = priceDifference || nightsDifference;
        if (!previous || rank < 0) {
          candidates.set(key, { ...trip, route, extended, total, currency: 'USD', status: 'estimate' });
        }
      }
    }
  }
  return [...candidates.values()].sort((a, b) => a.total - b.total || a.nights - b.nights).slice(0, 5);
}

// Price a particular route on a particular day using the same constraints and
// schedule search as the main planner. A counterfactual can change the count,
// but must still satisfy geographic preferences and any required destinations.
export function sampleRouteOptions(request, route, departure) {
  const stops = route.slice(1, -1);
  if (route[0] !== 'BOS' || route.at(-1) !== 'BOS' || stops.length !== request.countries ||
    new Set(stops).size !== stops.length || stops.some(code => !airportRegion[code]) ||
    request.included.some(code => !stops.includes(code)) ||
    request.requiredRegions.some(name => !stops.some(code => areasFor([name]).includes(airportRegion[code]))) ||
    departure < request.start || departure > request.end) return [];
  const areas = request.selectedAreas.length ? [request.selectedAreas] : Object.keys(regions).map(name => [name]);
  for (const group of areas) {
    const primary = new Set(group.flatMap(name => regions[name]));
    const outside = stops.filter(code => !primary.has(code));
    if (outside.length && (!request.nearby || outside.length > 1 || !request.modes.includes('Flight') ||
      !nearbyAirports(primary, request.maxHours).includes(outside[0]))) continue;
    return plan({ ...request, start: departure, end: departure }, { routes: [{ route, extended: Boolean(outside.length) }] });
  }
  return [];
}

export function dailyPriceHistory(insights, now = today()) {
  const prices = new Map();
  if (!Array.isArray(insights?.price_history)) return prices;
  const end = Date.parse(now) / 1000;
  const start = end - 90 * 86_400;
  for (const entry of insights.price_history) {
    if (!Array.isArray(entry)) continue;
    const [time, price] = entry;
    if (!Number.isFinite(time) || time < start || time >= end || !Number.isFinite(price) || price <= 0) continue;
    const date = Math.floor(time / 86_400);
    if (!prices.has(date) || prices.get(date).time < time) prices.set(date, { time, price });
  }
  return prices;
}

export function evaluateDeal(total, insights, now = today()) {
  if (!Number.isFinite(total) || total <= 0) return null;
  const prices = dailyPriceHistory(insights, now);
  if (prices.size < 7) return null;
  const average = [...prices.values()].reduce((sum, point) => sum + point.price, 0) / prices.size;
  const typicalLow = insights?.typical_price_range?.[0];
  if (total * 100 > average * (100 - minimumDealDiscount) ||
    (Number.isFinite(typicalLow) && typicalLow > 0 && total >= typicalLow)) return null;
  return { average, observations: prices.size, discount: Math.floor((average - total) * 100 / average) };
}

export function qualifyingDeals(trips, budget) {
  return trips.filter((trip) =>
    trip.status === 'quoted' && trip.deal && trip.deal.discount >= minimumDealDiscount &&
    (budget === null || trip.total <= budget));
}
