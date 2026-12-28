// planner.mjs
var day = 864e5;
var places = {
  BOS: ["Boston", "United States", "America/New_York", [-71.06, 42.36]],
  YYZ: ["Toronto", "Canada", "America/Toronto", [-79.38, 43.65], 2],
  MEX: ["Mexico City", "Mexico", "America/Mexico_City", [-99.13, 19.43], 6],
  GUA: ["Guatemala City", "Guatemala", "America/Guatemala", [-90.51, 14.63], 7],
  SJO: ["San Jos\xE9", "Costa Rica", "America/Costa_Rica", [-84.08, 9.93], 7],
  PTY: ["Panama City", "Panama", "America/Panama", [-79.52, 8.99], 7],
  NAS: ["Nassau", "Bahamas", "America/Nassau", [-77.35, 25.04], 4],
  MBJ: ["Montego Bay", "Jamaica", "America/Jamaica", [-77.92, 18.47], 5],
  SDQ: ["Santo Domingo", "Dominican Republic", "America/Santo_Domingo", [-69.93, 18.48], 5],
  BOG: ["Bogot\xE1", "Colombia", "America/Bogota", [-74.08, 4.71], 8],
  UIO: ["Quito", "Ecuador", "America/Guayaquil", [-78.47, -0.18], 9],
  LIM: ["Lima", "Peru", "America/Lima", [-77.04, -12.04], 11],
  SCL: ["Santiago", "Chile", "America/Santiago", [-70.67, -33.45], 13],
  EZE: ["Buenos Aires", "Argentina", "America/Argentina/Buenos_Aires", [-58.38, -34.6], 14],
  GRU: ["S\xE3o Paulo", "Brazil", "America/Sao_Paulo", [-46.63, -23.55], 13],
  MVD: ["Montevideo", "Uruguay", "America/Montevideo", [-56.16, -34.9], 15],
  LIS: ["Lisbon", "Portugal", "Europe/Lisbon", [-9.14, 38.72], 7],
  BCN: ["Barcelona", "Spain", "Europe/Madrid", [2.17, 41.39], 8],
  CDG: ["Paris", "France", "Europe/Paris", [2.35, 48.86], 8],
  FCO: ["Rome", "Italy", "Europe/Rome", [12.5, 41.9], 9],
  AMS: ["Amsterdam", "Netherlands", "Europe/Amsterdam", [4.9, 52.37], 8],
  HND: ["Tokyo", "Japan", "Asia/Tokyo", [139.69, 35.68], 16],
  ICN: ["Seoul", "South Korea", "Asia/Seoul", [126.98, 37.57], 17],
  PEK: ["Beijing", "China", "Asia/Shanghai", [116.41, 39.9], 20],
  UBN: ["Ulaanbaatar", "Mongolia", "Asia/Ulaanbaatar", [106.91, 47.92], 24],
  HKT: ["Phuket", "Thailand", "Asia/Bangkok", [98.39, 7.88], 23],
  LGK: ["Langkawi", "Malaysia", "Asia/Kuala_Lumpur", [99.73, 6.35], 24],
  SGN: ["Ho Chi Minh City", "Vietnam", "Asia/Ho_Chi_Minh", [106.7, 10.78], 23],
  DEL: ["Delhi", "India", "Asia/Kolkata", [77.21, 28.61], 17],
  KTM: ["Kathmandu", "Nepal", "Asia/Kathmandu", [85.32, 27.72], 21],
  CMB: ["Colombo", "Sri Lanka", "Asia/Colombo", [79.86, 6.93], 21],
  ALA: ["Almaty", "Kazakhstan", "Asia/Almaty", [76.89, 43.24], 20],
  TAS: ["Tashkent", "Uzbekistan", "Asia/Tashkent", [69.24, 41.31], 19],
  BSZ: ["Bishkek", "Kyrgyzstan", "Asia/Bishkek", [74.57, 42.87], 21],
  IST: ["Istanbul", "T\xFCrkiye", "Europe/Istanbul", [28.97, 41.01], 10],
  AMM: ["Amman", "Jordan", "Asia/Amman", [35.93, 31.95], 14],
  MCT: ["Muscat", "Oman", "Asia/Muscat", [58.41, 23.59], 17],
  DXB: ["Dubai", "United Arab Emirates", "Asia/Dubai", [55.27, 25.2], 14],
  CMN: ["Casablanca", "Morocco", "Africa/Casablanca", [-7.59, 33.57], 10],
  TUN: ["Tunis", "Tunisia", "Africa/Tunis", [10.17, 36.81], 13],
  CAI: ["Cairo", "Egypt", "Africa/Cairo", [31.24, 30.04], 14],
  NBO: ["Nairobi", "Kenya", "Africa/Nairobi", [36.82, -1.29], 18],
  DAR: ["Dar es Salaam", "Tanzania", "Africa/Dar_es_Salaam", [39.21, -6.79], 20],
  JNB: ["Johannesburg", "South Africa", "Africa/Johannesburg", [28.04, -26.2], 19],
  SYD: ["Sydney", "Australia", "Australia/Sydney", [151.21, -33.87], 27],
  AKL: ["Auckland", "New Zealand", "Pacific/Auckland", [174.76, -36.85], 25],
  NAN: ["Nadi", "Fiji", "Pacific/Fiji", [177.42, -17.78], 25],
  APW: ["Apia", "Samoa", "Pacific/Apia", [-171.75, -13.83], 31],
  VLI: ["Port Vila", "Vanuatu", "Pacific/Efate", [168.32, -17.73], 30]
};
var regionGroups = {
  Americas: ["North America", "Central America", "Caribbean", "South America"],
  Europe: ["Europe"],
  Asia: ["East Asia", "Southeast Asia", "South Asia", "Central Asia", "Middle East"],
  Africa: ["North Africa", "Sub-Saharan Africa"],
  Oceania: ["Australia & New Zealand", "Pacific Islands"]
};
var regions = {
  "North America": ["YYZ", "MEX"],
  "Central America": ["GUA", "SJO", "PTY"],
  Caribbean: ["NAS", "MBJ", "SDQ"],
  "South America": ["BOG", "UIO", "LIM", "SCL", "EZE", "GRU", "MVD"],
  Europe: ["LIS", "BCN", "CDG", "FCO", "AMS"],
  "East Asia": ["HND", "ICN", "PEK", "UBN"],
  "Southeast Asia": ["HKT", "LGK", "SGN"],
  "South Asia": ["DEL", "KTM", "CMB"],
  "Central Asia": ["ALA", "TAS", "BSZ"],
  "Middle East": ["IST", "AMM", "MCT", "DXB"],
  "North Africa": ["CMN", "TUN", "CAI"],
  "Sub-Saharan Africa": ["NBO", "DAR", "JNB"],
  "Australia & New Zealand": ["SYD", "AKL"],
  "Pacific Islands": ["NAN", "APW", "VLI"]
};
var regionConnections = [
  ["LIS", "CMN", 2],
  ["BCN", "CMN", 2.5],
  ["CDG", "CMN", 3.5],
  ["FCO", "IST", 3],
  ["IST", "CAI", 2.5],
  ["MEX", "GUA", 2.5],
  ["HND", "SGN", 6.5],
  ["ICN", "SGN", 5.5],
  ["SYD", "HKT", 14]
];
var airportRegion = Object.fromEntries(Object.entries(regions).flatMap(([name2, codes]) => codes.map((code) => [code, name2])));
var regionNames = [.../* @__PURE__ */ new Set([...Object.keys(regions), ...Object.keys(regionGroups)])];
var connectionHours = Object.fromEntries(regionConnections.flatMap(([a, b, hours]) => [[`${a}-${b}`, hours], [`${b}-${a}`, hours]]));
function areasFor(selection) {
  return [...new Set(selection.flatMap((name2) => regionGroups[name2] ?? [name2]))];
}
function nearbyAirports(primary, maxHours) {
  return regionConnections.flatMap(([a, b, hours]) => hours <= maxHours && primary.has(a) !== primary.has(b) ? [primary.has(a) ? b : a] : []);
}
var modes = ["Flight", "Bus", "Train", "Ferry"];
var minimumDealDiscount = 35;
var months = "January February March April May June July August September October November December".split(" ");
var clocks = /* @__PURE__ */ new Map();
function today() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: places.BOS[2] }).format(/* @__PURE__ */ new Date());
}
function shift(date, days) {
  return new Date(Date.parse(date) + days * day).toISOString().slice(0, 10);
}
function daysBetween(a, b) {
  return (Date.parse(b) - Date.parse(a)) / day;
}
function localTime(instant, code, destinations = places) {
  const timeZone = destinations[code][2];
  if (!clocks.has(timeZone)) {
    clocks.set(timeZone, new Intl.DateTimeFormat("sv-SE", {
      timeZone,
      dateStyle: "short",
      timeStyle: "short"
    }));
  }
  return clocks.get(timeZone).format(instant);
}
function utcTime(local, code, destinations = places) {
  const target = Date.parse(local.replace(" ", "T") + "Z");
  let instant = target;
  for (let i = 0; i < 2; i++) {
    instant += target - Date.parse(localTime(instant, code, destinations).replace(" ", "T") + "Z");
  }
  return instant;
}
function interpret(prompt) {
  const normalize2 = (value) => value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[–-]/g, " ");
  const phrase = normalize2(prompt);
  const included = Object.entries(places).filter(([code, [city, country]]) => code !== "BOS" && [city, country].some((name2) => new RegExp(`\\b${normalize2(name2)}\\b`).test(phrase))).map(([code]) => code);
  let regionText = phrase.replace(/\bsouth\s+east asia\b/g, "southeast asia").replace(/\bsouth\s?west asia\b/g, "middle east");
  const named = regionNames.slice().sort((a, b) => b.length - a.length).filter((name2) => {
    const pattern = new RegExp(`\\b${normalize2(name2)}\\b`, "g");
    const found = pattern.test(regionText);
    if (found) regionText = regionText.replace(pattern, " ");
    return found;
  });
  const selectedRegions = named.length ? named : [...new Set(included.map((code) => airportRegion[code]))];
  const requiredRegions = named.length > 1 && /\b(?:both|each|all)\b/.test(phrase) ? named : [];
  const month = months.findIndex((name2) => new RegExp(`\\b${name2.toLowerCase()}\\b`).test(phrase)) + 1;
  const horizon = /\bnext\s+(3|three|6|six)\s+months?\b/.exec(phrase)?.[1];
  const year = /\b20\d{2}\b/.exec(phrase)?.[0];
  const duration = /\b(one|two|three|four|\d+)\s*(weeks?|days?)\b/.exec(phrase);
  const number2 = duration && (Number(duration[1]) || { one: 1, two: 2, three: 3, four: 4 }[duration[1]]);
  const countryText = phrase.replace(/\b(two|three|four|five)\b/g, (word) => ({ two: 2, three: 3, four: 4, five: 5 })[word]);
  const range = /\b([2-5])\s+(?:(?:to|and|or)\s+)?([2-5])\s+countries\b/.exec(countryText);
  const count2 = /\b(?:(at least|up to)\s+)?([2-5])(\+)?\s+countr(?:y|ies)\b/.exec(countryText);
  let countries;
  if (range) {
    const [min, max] = range.slice(1).map(Number);
    if (min > max) throw new Error("Enter the country range from lowest to highest.");
    countries = min === max ? min : [min, max];
  } else if (count2) {
    const [, limit, amount, plus] = count2;
    const n = Number(amount);
    countries = limit === "up to" && n > 2 ? [2, n] : (limit === "at least" || plus) && n < 5 ? [n, 5] : n;
  }
  const banned = modes.filter((mode) => new RegExp(`\\b(no|skip|without) ${mode.toLowerCase()}(?:es|s)?\\b`).test(phrase));
  const by = /\b(?:back|home|return|returning)(?:\s+[a-z]+){0,3}\s+by\s+([a-z]+)\s+(\d{1,2})\b/.exec(phrase);
  const minStay = /\b(?:at least|min(?:imum)?)\s+(\d+)\s+nights?\b/.exec(phrase)?.[1];
  const budget = /\b(?:under|below|up to|max(?:imum)?|budget(?: of)?)\s+\$([\d,]+)/.exec(phrase)?.[1];
  const bag = /\b(?:no bags?|personal item only)\b/.test(phrase) ? "none" : /\bchecked bag\b/.test(phrase) ? "checked" : /\bcarry on\b/.test(phrase) ? "carry-on" : null;
  return {
    ...selectedRegions.length === 1 ? { region: selectedRegions[0] } : selectedRegions.length > 1 ? { selectedRegions } : /\banywhere\b/.test(phrase) ? { region: "Anywhere" } : {},
    ...requiredRegions.length ? { requiredRegions } : {},
    ...horizon ? { monthsAhead: horizon === "3" || horizon === "three" ? 3 : 6 } : month || /\b(whenever|any month|anytime)\b/.test(phrase) ? { month } : {},
    ...!horizon && month && year ? { year: Number(year) } : {},
    ...duration ? { duration: number2 * (duration[2].startsWith("week") ? 7 : 1) } : {},
    .../\bexactly\b/.test(phrase) && duration ? { flex: 0 } : {},
    ...countries ? { countries } : {},
    ...included.length ? { included } : {},
    ...by ? { returnBy: { month: months.findIndex((name2) => name2.toLowerCase() === by[1]) + 1, day: Number(by[2]) } } : {},
    ...minStay ? { minStay: Number(minStay) } : {},
    ...budget ? { budget: Number(budget.replaceAll(",", "")) } : {},
    ...bag ? { bag } : {},
    .../\b(no|avoid|skip) overnight\b/.test(phrase) ? { overnight: false } : {},
    .../\bflights? only\b|\bno ground transport\b/.test(phrase) ? { modes: ["Flight"] } : banned.length ? { modes: modes.filter((mode) => !banned.includes(mode)) } : {}
  };
}
function integer(value, low, high, label) {
  if (!Number.isInteger(value) || value < low || value > high) {
    throw new Error(`${label} must be between ${low} and ${high}.`);
  }
  return value;
}
function isoDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || shift(date, 0) !== date) throw new Error("Enter a valid return date.");
  return date;
}
function criteria(input, now = today(), { live = false } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Enter your trip details.");
  const {
    region = "Anywhere",
    month = 0,
    monthsAhead = 0,
    duration = 14,
    flex = 2,
    minStay = 2,
    modes: allowed = modes,
    overnight = true,
    maxHours = 32,
    included = [],
    returnBy,
    budget = null,
    bag = "none",
    selectedRegions = region === "Anywhere" ? [] : [region],
    requiredRegions = [],
    nearby = Array.isArray(input.selectedRegions)
  } = input;
  if (![selectedRegions, requiredRegions].every((names) => Array.isArray(names) && names.length <= regionNames.length && names.every((name2) => regionNames.includes(name2)))) throw new Error("Select supported regions.");
  if (typeof nearby !== "boolean") throw new Error("Choose a destination flexibility option.");
  const selectedAreas = areasFor(selectedRegions);
  if (requiredRegions.some((name2) => !areasFor([name2]).some((area) => selectedAreas.includes(area)))) {
    throw new Error("Select the regions you want to visit.");
  }
  const primary = new Set(selectedAreas.flatMap((name2) => regions[name2]));
  const canExtend = nearby && Array.isArray(allowed) && allowed.includes("Flight") && nearbyAirports(primary, maxHours).length > 0;
  const maxCountries = live || !primary.size ? 5 : Math.min(5, primary.size + Number(canExtend));
  const requestedCountries = input.countries ?? Math.min(3, maxCountries);
  let countries = requestedCountries;
  let countryMax;
  if (Array.isArray(requestedCountries)) {
    if (requestedCountries.length !== 2) throw new Error("Choose a minimum and maximum country count.");
    const [min, max] = requestedCountries;
    countries = integer(min, 2, 5, "Minimum countries");
    countryMax = Math.min(integer(max, countries, 5, "Maximum countries"), maxCountries);
  }
  integer(month, 0, 12, "Month");
  if (![0, 3, 6].includes(monthsAhead) || month && monthsAhead) throw new Error("Choose one departure window.");
  integer(duration, 3, 45, "Trip length");
  integer(flex, 0, 7, "Date flexibility");
  if (maxCountries === 2 && countries !== 2) throw new Error(`${selectedRegions[0]} supports two countries in this preview.`);
  integer(countries, 2, maxCountries, "Number of countries");
  integer(minStay, 1, 14, "Minimum nights");
  integer(maxHours, 2, 72, "Maximum leg hours");
  if (budget !== null) integer(budget, 1, 1e5, "Transport budget");
  if (!["none", "carry-on", "checked"].includes(bag)) throw new Error("Choose a baggage option.");
  if (!Array.isArray(allowed) || !allowed.length || allowed.some((mode) => !modes.includes(mode))) {
    throw new Error("Select at least one transport mode.");
  }
  if (!Array.isArray(included) || included.some((code) => code === "BOS" || !Object.hasOwn(places, code))) {
    throw new Error("Choose supported destinations.");
  }
  if (typeof overnight !== "boolean") throw new Error("Choose whether overnight travel is allowed.");
  const year = Number(now.slice(0, 4));
  const currentMonth = Number(now.slice(5, 7));
  const monthYear = input.year ?? year + Number(month < currentMonth);
  if (input.year !== void 0) integer(input.year, year, year + 1, "Travel year");
  const monthStart = `${monthYear}-${String(month).padStart(2, "0")}-01`;
  const start = month ? [now, monthStart].sort().at(-1) : now;
  let end = month ? new Date(Date.UTC(monthYear, month, 0)).toISOString().slice(0, 10) : shift(now, 181);
  if (monthsAhead) {
    const targetMonth = currentMonth + monthsAhead;
    const lastDay = new Date(Date.UTC(year, targetMonth, 0)).getUTCDate();
    const targetDay = Math.min(Number(now.slice(8, 10)), lastDay);
    end = new Date(Date.UTC(year, targetMonth - 1, targetDay)).toISOString().slice(0, 10);
  }
  if (start > end) throw new Error("Choose a travel month in the future.");
  let deadline = null;
  if (typeof returnBy === "string" && returnBy) deadline = isoDate(returnBy);
  if (returnBy && typeof returnBy === "object") {
    const returnMonth = integer(returnBy.month, 1, 12, "Return month");
    const returnDay = integer(returnBy.day, 1, 31, "Return day");
    const returnYear = Number(start.slice(0, 4)) + Number(returnMonth < Number(start.slice(5, 7)));
    deadline = isoDate(`${returnYear}-${String(returnMonth).padStart(2, "0")}-${String(returnDay).padStart(2, "0")}`);
  }
  if (deadline && deadline < start) throw new Error("The return deadline is before your departure window.");
  return {
    region: selectedRegions.length === 1 ? selectedRegions[0] : "Anywhere",
    selectedRegions: [...new Set(selectedRegions)],
    selectedAreas,
    requiredRegions: [...new Set(requiredRegions)],
    nearby,
    start,
    end,
    ...monthsAhead ? { monthsAhead } : {},
    duration,
    flex,
    countries,
    ...countryMax > countries ? { countryMax } : {},
    minStay,
    modes: allowed,
    overnight,
    maxHours,
    included,
    deadline,
    budget,
    bag
  };
}
var flight = (price, hours, time = "13:00") => ({ mode: "Flight", price, hours, time, sources: [] });
var sampleFlightPriceFactors = [1, 0.96, 0.98, 1.02, 1.05, 1.09, 1.12, 1.1, 0.97, 0.94, 0.95, 1.08];
var sampleWeekdayFactors = [1.06, 1.01, 0.97, 0.95, 0.99, 1.07, 1.04];
var sampleBagFees = { none: 0, "carry-on": 25, checked: 45 };
var rail = "https://www.sncf-connect.com/en-en/train/route/barcelona/paris";
var coach = "https://global.flixbus.com/bus-routes/bus-lisbon-barcelona";
var ferrySchedule = "https://telagaterminal.com/ferry-trips.html";
var ferryConnection = "https://www.smartenplus.co.th/trips/phuket/koh-lipe";
var fares = {
  "BOS-LIS": [flight(310, 6.5, "20:00")],
  "BOS-BCN": [flight(465, 7.25, "19:00")],
  "BOS-CDG": [flight(363, 7, "18:30")],
  "LIS-BOS": [flight(368, 7.5, "10:00")],
  "BCN-BOS": [flight(430, 8, "11:00")],
  "CDG-BOS": [flight(325, 8, "11:00")],
  "LIS-BCN": [flight(123, 1.8), { mode: "Bus", price: 78, hours: 16, time: "07:00", sources: [{ name: "FlixBus route", url: coach }] }],
  "BCN-LIS": [flight(100, 1.9)],
  "LIS-CDG": [flight(106, 2.6)],
  "CDG-LIS": [flight(110, 2.6)],
  "BCN-CDG": [flight(142, 2), { mode: "Train", price: 91, hours: 7, time: "09:20", sources: [{ name: "SNCF route", url: rail }] }],
  "CDG-BCN": [flight(127, 2)],
  "BOS-FCO": [flight(485, 8.3, "19:00")],
  "FCO-BOS": [flight(498, 9.2, "10:00")],
  "BOS-AMS": [flight(454, 7.1, "19:00")],
  "AMS-BOS": [flight(457, 8.2, "11:00")],
  "CDG-FCO": [flight(110, 2.1)],
  "FCO-CDG": [flight(100, 2.2)],
  "FCO-AMS": [flight(115, 2.7)],
  "AMS-FCO": [flight(117, 2.3)],
  "CDG-AMS": [flight(113, 1.4)],
  "AMS-CDG": [flight(110, 1.4)],
  "FCO-LIS": [flight(142, 3)],
  "LIS-FCO": [flight(138, 3)],
  "BOS-HKT": [flight(538, 23, "21:00")],
  "BOS-LGK": [flight(588, 24, "21:00")],
  "BOS-SGN": [flight(520, 23, "21:00")],
  "HKT-BOS": [flight(605, 23, "10:00")],
  "LGK-BOS": [flight(615, 25, "10:00")],
  "SGN-BOS": [flight(552, 23, "09:00")],
  "HKT-LGK": [flight(168, 5), {
    mode: "Ferry",
    price: 129,
    hours: 9,
    time: "08:30",
    via: "Koh Lipe",
    sources: [{ name: "SmartEnPlus first sailing", url: ferryConnection }, { name: "Telaga timetable", url: ferrySchedule }]
  }],
  "LGK-HKT": [flight(150, 5)],
  "HKT-SGN": [flight(139, 4.5)],
  "SGN-HKT": [flight(134, 4.5)],
  "LGK-SGN": [flight(132, 4.5)],
  "SGN-LGK": [flight(129, 4.5)],
  "BOS-IST": [flight(449, 9.5, "21:00")],
  "BOS-AMM": [flight(520, 14, "19:00")],
  "BOS-MCT": [flight(590, 16, "19:00")],
  "IST-BOS": [flight(465, 11, "09:00")],
  "AMM-BOS": [flight(566, 15, "10:00")],
  "MCT-BOS": [flight(590, 17, "09:00")],
  "IST-AMM": [flight(148, 2.3)],
  "AMM-IST": [flight(142, 2.4)],
  "IST-MCT": [flight(192, 4.7)],
  "MCT-IST": [flight(185, 5.1)],
  "AMM-MCT": [flight(163, 3)],
  "MCT-AMM": [flight(159, 3.3)]
};
var regionalHours = {
  "North America": 6,
  "Central America": 3.5,
  Caribbean: 4,
  "South America": 5,
  Europe: 3,
  "East Asia": 4,
  "Southeast Asia": 4.5,
  "South Asia": 4,
  "Central Asia": 3,
  "Middle East": 4,
  "North Africa": 5,
  "Sub-Saharan Africa": 5.5,
  "Australia & New Zealand": 4,
  "Pacific Islands": 5
};
function legOptions(from, to, useCalendar) {
  const known = fares[`${from}-${to}`];
  if (known) return known;
  const sameRegion = airportRegion[from] === airportRegion[to] ? airportRegion[from] : null;
  const hours = from === "BOS" ? places[to][4] : to === "BOS" ? places[from][4] : regionalHours[sameRegion] ?? connectionHours[`${from}-${to}`];
  if (!hours) return [];
  if (!useCalendar) {
    const homeLeg = from === "BOS" || to === "BOS";
    const radians = Math.PI / 180;
    const [lon1, lat1] = places[from][3].map((value) => value * radians);
    const [lon2, lat2] = places[to][3].map((value) => value * radians);
    const arc = Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2;
    const distance = 12742 * Math.asin(Math.min(1, Math.sqrt(arc)));
    const estimate = homeLeg ? hours : Math.max(1.5, Math.round((1.5 + distance / 750) * 2) / 2);
    const price = Math.round((homeLeg ? 110 + 23 * estimate : 45 + 20 * estimate) / 5) * 5;
    return [flight(price, estimate, from === "BOS" ? "18:00" : "10:00")];
  }
  return [{ mode: "Flight", hours, time: from === "BOS" ? "18:00" : "10:00", sources: [] }];
}
function matchesDestinationNights(legs, selectedAreas, areas = airportRegion) {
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
  const stay = Math.max(request.minStay, Math.floor((request.duration - 2) / (route.length - 2)));
  const stays = index ? [.../* @__PURE__ */ new Set([request.minStay, stay, stay + 1, stay + 2])] : [0];
  for (const nights of stays) {
    if (index && nights < request.minStay) continue;
    const departure3 = shift(date, nights);
    for (const option of options) {
      if (!request.modes.includes(option.mode) || option.hours > request.maxHours) continue;
      if (option.mode === "Ferry" && (departure3 < "2026-11-01" || departure3 > "2027-04-15")) continue;
      const price = calendars.get(pair)?.get(departure3);
      if (price === void 0) continue;
      const depart = `${departure3} ${option.time}`;
      const arrive = localTime(utcTime(depart, from) + option.hours * 36e5, to);
      const arrival = arrive.slice(0, 10);
      if (request.deadline && arrival > request.deadline) continue;
      const first = legs[0]?.depart.slice(0, 10) ?? departure3;
      const remainingStays = route.length - index - 2;
      if (daysBetween(first, arrival) + remainingStays * request.minStay > request.duration + request.flex) continue;
      if (!request.overnight && index > 0 && index < route.length - 2 && departure3 !== arrival) continue;
      yield* schedules(route, request, arrival, calendars, index + 1, [...legs, {
        from,
        to,
        mode: option.mode,
        depart,
        arrive,
        hours: option.hours,
        via: option.via,
        price,
        sources: option.sources
      }]);
    }
  }
}
function* countryLoops(request, useCalendar = false) {
  const maxStops = Math.min(request.countryMax ?? request.countries, Math.floor((request.duration + request.flex) / request.minStay));
  if (maxStops < request.countries) return;
  const groups = request.selectedAreas.length ? [request.selectedAreas] : Object.keys(regions).map((name2) => [name2]);
  const routesSeen = /* @__PURE__ */ new Set();
  const hoursByLeg = /* @__PURE__ */ new Map();
  const requiredAreas = request.requiredRegions.map((name2) => areasFor([name2]));
  function hoursFor(from, to) {
    const key = `${from}-${to}`;
    if (!hoursByLeg.has(key)) {
      const options = legOptions(from, to, useCalendar).filter(({ mode }) => request.modes.includes(mode));
      hoursByLeg.set(key, Math.min(...options.map(({ hours }) => hours)));
    }
    return hoursByLeg.get(key);
  }
  for (const areas of groups) {
    const primary = new Set(areas.flatMap((name2) => regions[name2]));
    const nearby = request.nearby && request.modes.includes("Flight") ? nearbyAirports(primary, request.maxHours) : [];
    const choices = [.../* @__PURE__ */ new Set([...primary, ...nearby])];
    if (choices.length < request.countries || request.included.some((code) => !choices.includes(code))) continue;
    function* visit(route, hours, extended) {
      const from = route.at(-1);
      const stops = route.length - 1;
      if (stops >= request.countries) {
        const homeHours = hoursFor(from, "BOS");
        const key = route.join("-");
        if (homeHours <= request.maxHours && !routesSeen.has(key) && request.included.every((code) => route.includes(code)) && requiredAreas.every((area) => route.some((code) => area.includes(airportRegion[code])))) {
          routesSeen.add(key);
          yield {
            route: [...route, "BOS"],
            hours: hours + homeHours,
            extended,
            crossRegion: new Set(route.slice(1).map((code) => airportRegion[code])).size > 1
          };
        }
      }
      if (stops >= maxStops) return;
      for (const to of choices) {
        if (route.includes(to) || extended && !primary.has(to)) continue;
        const legHours = hoursFor(from, to);
        if (legHours <= request.maxHours) yield* visit([...route, to], hours + legHours, extended || !primary.has(to));
      }
    }
    yield* visit(["BOS"], 0, false);
  }
}
function planSample(request, routes, acceptTrip = () => true, calendars, catalog, allCandidates) {
  const destinations = catalog?.places ?? places;
  const areas = catalog?.areaByAirport ?? airportRegion;
  const firstDay = Date.parse(request.start) / day;
  const lastDay = Date.parse(request.end) / day;
  const maxNights = request.duration + request.flex;
  const minNights = request.duration - request.flex;
  const deadline = request.deadline ? Date.parse(request.deadline) / day : Infinity;
  const dateStrings = /* @__PURE__ */ new Map();
  const pairs = /* @__PURE__ */ new Map();
  const results = [];
  const iso = (value) => {
    if (!dateStrings.has(value)) dateStrings.set(value, new Date(value * day).toISOString().slice(0, 10));
    return dateStrings.get(value);
  };
  function priceFor(option, date) {
    if (calendars) return { price: calendars.get(option.pair)?.get(iso(date)) ?? Infinity, baggageFee: 0 };
    if (option.mode !== "Flight") return { price: option.price, baggageFee: 0 };
    const instant = new Date(date * day);
    const bag = sampleBagFees[request.bag];
    const baggageFee = bag ? bag + (option.hours >= 6 ? 15 : 0) : 0;
    const factor = sampleFlightPriceFactors[instant.getUTCMonth()] * sampleWeekdayFactors[instant.getUTCDay()] * (1 + ((date + option.price) % 13 - 6) / 100);
    return { price: Math.round(option.price * factor) + baggageFee, baggageFee };
  }
  function pair(from, to) {
    const key = from + "-" + to;
    if (!pairs.has(key)) {
      const candidates = catalog ? [{ mode: "Flight", hours: catalog.hours(from, to), time: from === "BOS" ? "18:00" : "10:00", sources: [] }] : legOptions(from, to, Boolean(calendars));
      const options = candidates.filter((option) => request.modes.includes(option.mode) && option.hours <= request.maxHours && (!calendars || option.mode === "Flight")).map((option) => ({ ...option, pair: key }));
      const lower = Math.min(...options.map((option) => {
        if (calendars) return Math.min(Infinity, ...calendars.get(key)?.values() ?? []);
        if (option.mode !== "Flight") return option.price;
        let best = Infinity;
        for (let date = firstDay; date <= Math.min(lastDay + maxNights, deadline); date++) best = Math.min(best, priceFor(option, date).price);
        return best;
      }));
      pairs.set(key, { from, to, options, lower, dates: /* @__PURE__ */ new Map() });
    }
    return pairs.get(key);
  }
  function legsOn(connection, date) {
    if (!connection.dates.has(date)) {
      const departure3 = iso(date);
      const fixed = catalog?.fixedLegs?.get(connection.from + "-" + connection.to);
      if (fixed) {
        const legs2 = fixed.depart.slice(0, 10) === departure3 ? [{ leg: fixed, arrivalDay: Date.parse(fixed.arrive.slice(0, 10)) / day }] : [];
        connection.dates.set(date, legs2);
        return legs2;
      }
      const legs = connection.options.flatMap((option) => {
        if (option.mode === "Ferry" && (departure3 < "2026-11-01" || departure3 > "2027-04-15")) return [];
        const depart = departure3 + " " + option.time;
        const { price, baggageFee } = priceFor(option, date);
        if (!Number.isFinite(price)) return [];
        const arrive = localTime(utcTime(depart, connection.from, destinations) + option.hours * 36e5, connection.to, destinations);
        const arrivalDay = Date.parse(arrive.slice(0, 10)) / day;
        return [{ arrivalDay, leg: {
          from: connection.from,
          to: connection.to,
          mode: option.mode,
          depart,
          arrive,
          hours: option.hours,
          via: option.via,
          price,
          sources: option.sources,
          ...baggageFee ? { baggageFee } : {}
        } }];
      });
      connection.dates.set(date, legs);
    }
    return connection.dates.get(date);
  }
  const ranked = Array.from(routes ?? countryLoops(request), (entry) => ({
    ...entry,
    pairs: entry.route.slice(1).map((to, i) => pair(entry.route[i], to))
  })).map((entry) => ({ ...entry, lower: entry.pairs.reduce((sum, connection) => sum + connection.lower, 0) })).filter((entry) => Number.isFinite(entry.lower)).sort((a, b) => a.lower - b.lower);
  const compare2 = (a, b) => a.total - b.total || Math.abs(a.nights - request.duration) - Math.abs(b.nights - request.duration);
  for (const { route, extended, pairs: connections, lower } of ranked) {
    const ceiling = Math.min(request.budget ?? Infinity, !allCandidates && results.length === 5 ? results.at(-1).total : Infinity);
    if (lower > ceiling) break;
    const byMode = /* @__PURE__ */ new Map();
    const suffix = [0];
    for (let i = connections.length - 1; i >= 0; i--) suffix.unshift(suffix[0] + connections[i].lower);
    const mixed = request.selectedAreas.length && route.slice(1, -1).some((code) => !request.selectedAreas.includes(areas[code]));
    for (let origin = firstDay; origin <= lastDay; origin++) {
      const end = Math.min(origin + maxNights, deadline);
      if (end < origin + minNights) continue;
      let states = [{ arrival: origin, total: 0, modes: "", balance: 0, overnight: false, legs: [] }];
      for (const [index, connection] of connections.entries()) {
        const next = /* @__PURE__ */ new Map();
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
              const modeKey = state.modes + "/" + leg.mode;
              const legs = [...state.legs, leg];
              if (final) {
                const length = arrivalDay - origin;
                if (length < minNights || length > maxNights || mixed && balance <= 0) continue;
                const candidate = { legs, nights: length, route, extended, total, currency: "USD", status: calendars ? "estimate" : "sample" };
                if (!acceptTrip(candidate)) continue;
                const previous = byMode.get(modeKey);
                if (!previous || compare2(candidate, previous) < 0) byMode.set(modeKey, candidate);
              } else {
                const hasOvernight = state.overnight || overnight;
                const key = [arrivalDay, modeKey, balance, hasOvernight].join("|");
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
      results.sort(compare2);
      results.splice(5);
    }
  }
  return allCandidates ? results.sort(compare2) : results;
}
function plan(request, { routes, calendars, acceptTrip, catalog, allCandidates = false } = {}) {
  if (!calendars || catalog) return planSample(request, routes, acceptTrip, calendars, catalog, allCandidates);
  const candidates = /* @__PURE__ */ new Map();
  const step = 1;
  const dates = [.../* @__PURE__ */ new Set([request.start, request.end, ...Array.from({
    length: Math.floor(daysBetween(request.start, request.end) / step)
  }, (_, i) => shift(request.start, (i + 1) * step))])];
  for (const { route, extended } of routes ?? countryLoops(request, true)) {
    for (const date of dates) {
      for (const trip of schedules(route, request, date, calendars)) {
        const key = route.join("-") + " " + trip.legs.map((leg) => leg.mode).join("-");
        const total = trip.legs.reduce((sum, leg) => sum + leg.price, 0);
        const previous = candidates.get(key);
        const priceDifference = previous ? total - previous.total : 0;
        const nightsDifference = previous ? Math.abs(trip.nights - request.duration) - Math.abs(previous.nights - request.duration) : 0;
        const rank = priceDifference || nightsDifference;
        if (!previous || rank < 0) {
          candidates.set(key, { ...trip, route, extended, total, currency: "USD", status: "estimate" });
        }
      }
    }
  }
  return [...candidates.values()].sort((a, b) => a.total - b.total || a.nights - b.nights).slice(0, 5);
}
function sampleRouteOptions(request, route, departure3) {
  const stops = route.slice(1, -1);
  if (route[0] !== "BOS" || route.at(-1) !== "BOS" || stops.length !== request.countries || new Set(stops).size !== stops.length || stops.some((code) => !airportRegion[code]) || request.included.some((code) => !stops.includes(code)) || request.requiredRegions.some((name2) => !stops.some((code) => areasFor([name2]).includes(airportRegion[code]))) || departure3 < request.start || departure3 > request.end) return [];
  const areas = request.selectedAreas.length ? [request.selectedAreas] : Object.keys(regions).map((name2) => [name2]);
  for (const group of areas) {
    const primary = new Set(group.flatMap((name2) => regions[name2]));
    const outside = stops.filter((code) => !primary.has(code));
    if (outside.length && (!request.nearby || outside.length > 1 || !request.modes.includes("Flight") || !nearbyAirports(primary, request.maxHours).includes(outside[0]))) continue;
    return plan({ ...request, start: departure3, end: departure3 }, { routes: [{ route, extended: Boolean(outside.length) }] });
  }
  return [];
}

// travel-evidence.mjs
var checked = "2026-12-18";
var documents = [
  {
    id: "lis-bcn-bus",
    from: "LIS",
    to: "BCN",
    mode: "Bus",
    name: "FlixBus \xB7 Lisbon to Barcelona",
    url: "https://global.flixbus.com/bus-routes/bus-lisbon-barcelona",
    passage: "The route page lists a minimum journey of 16 hours and at least two daily departures."
  },
  {
    id: "bcn-cdg-train",
    from: "BCN",
    to: "CDG",
    mode: "Train",
    name: "SNCF Connect \xB7 Barcelona to Paris",
    url: "https://www.sncf-connect.com/en-en/train/route/barcelona/paris",
    passage: "The route page lists two daily trains, with the earliest leaving at 09:20 and the quickest taking 6 hours 52 minutes."
  },
  {
    id: "hkt-lgk-first",
    from: "HKT",
    to: "LGK",
    mode: "Ferry",
    name: "SmartEnPlus \xB7 Phuket to Koh Lipe",
    url: "https://www.smartenplus.co.th/trips/phuket/koh-lipe",
    passage: "A seasonal 08:30 departure from Rassada Pier reaches Pattaya Beach at 13:30 local time.",
    start: "2026-10-16",
    end: "2027-04-30",
    arrive: "13:30"
  },
  {
    id: "hkt-lgk-second",
    from: "HKT",
    to: "LGK",
    mode: "Ferry",
    name: "Telaga Terminal \xB7 Koh Lipe to Langkawi",
    url: "https://telagaterminal.com/ferry-trips.html",
    passage: "The peak-season 16:00 departure from Koh Lipe reaches Langkawi at 18:30 Malaysia time. Check-in closes 30 minutes before departure.",
    start: "2026-11-01",
    end: "2027-04-15",
    depart: "16:00",
    checkIn: 30
  }
].map((document) => ({ ...document, checked }));
function clock(time) {
  const [hours, minutes2] = time.split(":").map(Number);
  return hours * 60 + minutes2;
}
function connectionEvidence(trip) {
  return trip.legs.map((leg) => {
    const sources = documents.filter((doc) => doc.from === leg.from && doc.to === leg.to && doc.mode === leg.mode);
    if (!sources.length) return {
      from: leg.from,
      to: leg.to,
      mode: leg.mode,
      status: "Unknown",
      explanation: "No operator schedule in the catalog for this leg. Ticket availability and transfers need verification.",
      sources
    };
    if (leg.mode === "Ferry") {
      const [first, second] = sources;
      const day2 = leg.depart.slice(0, 10);
      const inSeason = sources.every((doc) => day2 >= doc.start && day2 <= doc.end);
      const spare = clock(second.depart) - second.checkIn - clock(first.arrive);
      const matches = leg.depart.endsWith("08:30") && inSeason && spare > 0;
      const status = matches ? "Published connection" : "Needs verification";
      const explanation = matches ? `The published services leave ${spare} minutes before onward check-in closes on Koh Lipe. Confirm both tickets and the pier transfer.` : "The bundled departures do not support this precise sample connection. Check date, pier and sailing availability.";
      return { from: leg.from, to: leg.to, mode: leg.mode, status, explanation, sources };
    }
    return {
      from: leg.from,
      to: leg.to,
      mode: leg.mode,
      status: "Route listed",
      explanation: "The operator lists this connection. Check the exact departure and availability before booking.",
      sources
    };
  });
}

// constraint-alternatives.mjs
var areaOf = Object.fromEntries(Object.entries(regions).flatMap(([area, codes]) => codes.map((code) => [code, area])));
var count = (trip) => trip.route.length - 2;
var travel = (trip) => Math.round(trip.legs.reduce((sum, leg) => sum + leg.hours, 0) * 60);
var departure = (trip) => trip.legs[0].depart.slice(0, 10);
var overnightLeg = (trip) => trip.legs.slice(1, -1).some((leg) => leg.depart.slice(0, 10) !== leg.arrive.slice(0, 10));
var codeName = (code) => places[code][0];
var compare = (a, b) => a.trip.total - b.trip.total || travel(a.trip) - travel(b.trip);
function outsideRegion(trip, request) {
  if (!request.selectedAreas.length) return false;
  const outside = trip.route.slice(1, -1).filter((code) => !request.selectedAreas.includes(areaOf[code]));
  if (!outside.length) return false;
  if (!request.nearby || outside.length > 1 || !request.modes.includes("Flight")) return true;
  const connected = regionConnections.some(([a, b, hours]) => hours <= request.maxHours && (outside[0] === a && request.selectedAreas.includes(areaOf[b]) || outside[0] === b && request.selectedAreas.includes(areaOf[a])));
  return !connected || !matchesDestinationNights(trip.legs, request.selectedAreas);
}
function constraintAlternatives(search, trip, request, action, now) {
  const stops = trip.route.slice(1, -1);
  const maxCountries = request.countryMax ?? request.countries;
  const minNights = request.duration - request.flex;
  const maxNights = request.duration + request.flex;
  const variants = [];
  function add(kind, title, patch, qualifies, keepStops = false) {
    variants.push({ kind, title, patch, qualifies, keepStops });
  }
  function monthVariant(month, year) {
    add(
      "month",
      `Leave in ${months[month - 1]}`,
      { month, year, monthsAhead: 0 },
      (candidate) => departure(candidate) < request.start || departure(candidate) > request.end,
      true
    );
  }
  if (action.action === "month") {
    const year = action.year ?? Number(now.slice(0, 4)) + Number(action.month < Number(now.slice(5, 7)));
    const monthStart = new Date(Date.UTC(year, action.month - 1, 1)).toISOString().slice(0, 10);
    const monthEnd = new Date(Date.UTC(year, action.month, 0)).toISOString().slice(0, 10);
    if ([monthStart, now].sort().at(-1) >= request.start && monthEnd <= request.end) {
      return { message: "That month is already included in your original search.", proposals: [], examined: 0, constraintAnalysis: true };
    }
    monthVariant(action.month, year);
  } else {
    const before = /* @__PURE__ */ new Date(request.start + "T00:00:00Z");
    before.setUTCDate(1);
    before.setUTCMonth(before.getUTCMonth() - 1);
    if (new Date(Date.UTC(before.getUTCFullYear(), before.getUTCMonth() + 1, 0)).toISOString().slice(0, 10) >= now) monthVariant(before.getUTCMonth() + 1, before.getUTCFullYear());
    const after = /* @__PURE__ */ new Date(request.end + "T00:00:00Z");
    after.setUTCDate(1);
    after.setUTCMonth(after.getUTCMonth() + 1);
    monthVariant(after.getUTCMonth() + 1, after.getUTCFullYear());
  }
  function durationVariant(nights) {
    if (nights < 3 || nights > 45 || nights >= minNights && nights <= maxNights) return;
    add(
      "duration",
      nights > maxNights ? `Stay ${nights} nights` : `Shorten to ${nights} nights`,
      { duration: nights, flex: 0 },
      (candidate) => candidate.nights < minNights || candidate.nights > maxNights,
      nights > maxNights
    );
  }
  if (action.action === "duration") durationVariant(trip.nights + action.nights);
  else {
    durationVariant(maxNights + 2);
    durationVariant(minNights - 2);
  }
  if (maxCountries < 5) add(
    "add",
    `Visit ${maxCountries + 1} countries`,
    { countries: maxCountries + 1 },
    (candidate) => count(candidate) > maxCountries,
    true
  );
  if (request.countries > 2) add(
    "remove",
    `Visit ${request.countries - 1} countries`,
    { countries: request.countries - 1 },
    (candidate) => count(candidate) < request.countries
  );
  if (!request.overnight) add("overnight", "Allow overnight travel", { overnight: true }, overnightLeg, true);
  for (const mode of modes.filter((mode2) => !request.modes.includes(mode2))) {
    add(
      "mode",
      `Allow ${mode.toLowerCase()} travel`,
      { modes: [...request.modes, mode] },
      (candidate) => candidate.legs.some((leg) => leg.mode === mode),
      true
    );
  }
  for (const code of request.included) {
    add(
      "required",
      `Reconsider ${codeName(code)}`,
      { included: request.included.filter((item) => item !== code) },
      (candidate) => !candidate.route.includes(code)
    );
  }
  if (request.selectedAreas.length) {
    if (!request.nearby) {
      add("region", "Include nearby destinations", { nearby: true }, (candidate) => outsideRegion(candidate, request));
    } else {
      const adjacent = new Set(regionConnections.flatMap(([a, b]) => {
        const from = areaOf[a], to = areaOf[b];
        if (request.selectedAreas.includes(from) === request.selectedAreas.includes(to)) return [];
        return [request.selectedAreas.includes(from) ? to : from];
      }));
      for (const area of adjacent) {
        add(
          "region",
          `Explore ${area} too`,
          { selectedRegions: [...request.selectedRegions, area] },
          (candidate) => outsideRegion(candidate, request) && candidate.route.some((code) => request.selectedAreas.includes(areaOf[code]))
        );
      }
    }
  }
  const relevant = ["overview", "budget"].includes(action.action) ? variants : variants.filter((variant) => variant.kind === action.action || action.action === "region" && variant.kind === "region");
  if (!relevant.length) return { message: "That option is already allowed by your filters, or is outside the supported sample catalog.", proposals: [], examined: 0, constraintAnalysis: true };
  const baseline = plan(request)[0] ?? trip;
  const sameRequest = { ...request, countries: count(trip), countryMax: void 0, included: [.../* @__PURE__ */ new Set([...request.included, ...stops])] };
  const sameStopsBaseline = plan(sameRequest)[0] ?? trip;
  let examined = 0;
  const candidates = [];
  function evaluate(variant) {
    const context = { ...search, countries: search.countries ?? request.countries, ...request.deadline ? { returnBy: request.deadline } : {}, ...variant.patch };
    let revised;
    try {
      revised = criteria(context, now);
    } catch {
      return;
    }
    if (action.action === "add") {
      revised.duration = trip.nights;
      revised.flex = 0;
    }
    if (variant.keepStops) {
      revised.included = [.../* @__PURE__ */ new Set([...revised.included, ...stops])];
      if (!Object.hasOwn(variant.patch, "countries")) {
        revised.countries = count(trip);
        revised.countryMax = variant.kind === "duration" ? request.countryMax : void 0;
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
      const affordable = proposed.total - reference.total <= Math.min(150, Math.max(75, Math.round(reference.total * 0.1)));
      const extraCountry = count(proposed) > count(trip);
      const extraNights = proposed.nights > maxNights && proposed.total <= reference.total + 25;
      const meaningful = saving >= Math.max(25, Math.round(reference.total * 0.03)) || extraCountry && affordable || extraNights || travel(reference) - travel(proposed) >= 360 && affordable;
      const added = proposed.route.slice(1, -1).filter((code) => !stops.includes(code)).map(codeName);
      const title = extraCountry && added.length ? variant.title + " \xB7 " + added.join(", ") : variant.title;
      candidates.push({ title, constraint: variant.title, kind: variant.kind, trip: proposed, search: context, priceDelta, minutesDelta, meaningful });
    }
  }
  if (action.action === "budget" && baseline.total <= action.target) {
    return { message: "The original search already includes an itinerary within that budget.", proposals: baseline.total < trip.total ? [{
      title: "Use a cheaper trip within your filters",
      kind: "existing",
      trip: baseline,
      search,
      priceDelta: baseline.total - trip.total,
      minutesDelta: travel(baseline) - travel(trip)
    }] : [], examined: 0, constraintAnalysis: true };
  }
  for (const variant of relevant) evaluate(variant);
  if (action.action === "budget" && !candidates.some((item) => item.trip.total <= action.target)) {
    const dates = relevant.filter((variant) => variant.kind === "month");
    const others = relevant.filter((variant) => ["remove", "duration", "region", "required", "overnight"].includes(variant.kind));
    for (const date of dates) for (const other of others) {
      evaluate({
        kind: "combined",
        title: date.title + " + " + other.title,
        patch: { ...date.patch, ...other.patch },
        qualifies: (candidate) => date.qualifies(candidate) && other.qualifies(candidate),
        keepStops: other.keepStops
      });
    }
  }
  let proposals;
  let message;
  if (action.action === "overview") {
    const byConstraint = /* @__PURE__ */ new Map();
    for (const item of candidates.filter((item2) => item2.meaningful).sort(compare)) {
      if (!byConstraint.has(item.constraint)) byConstraint.set(item.constraint, item);
    }
    proposals = [...byConstraint.values()].sort(compare).slice(0, 4);
    message = proposals.length ? "These opportunities change one of your original search requirements." : "No meaningful opportunities beyond your current filters.";
  } else if (action.action === "budget") {
    const qualifying = candidates.filter((item) => item.trip.total <= action.target).sort(compare);
    proposals = (qualifying.length ? qualifying : candidates.filter((item) => item.trip.total < baseline.total).sort(compare)).slice(0, 3);
    for (const item of proposals) if (item.trip.total <= action.target) item.search = { ...item.search, budget: Math.min(request.budget ?? Infinity, action.target) };
    message = qualifying.length ? "These constraint changes meet your target budget." : "No tested relaxation reached that budget.";
  } else {
    proposals = candidates.sort(compare).slice(0, 3);
    message = proposals.length ? "These options require the indicated change to your search." : "No feasible sample trip matches that change.";
  }
  return { message, proposals, examined, constraintAnalysis: true };
}

// alternatives.mjs
var cities = Object.keys(places).filter((code) => code !== "BOS");
var actions = ["overview", "month", "duration", "region", "overnight", "dates", "reverse", "replace", "add", "faster", "cost", "budget", "connections"];
var digits = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
var normalize = (text) => text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
var minutes = (trip) => Math.round(trip.legs.reduce((sum, leg) => sum + leg.hours * 60, 0));
var departure2 = (trip) => trip.legs[0].depart.slice(0, 10);
var name = (code) => places[code][0];
var signature = (trip) => JSON.stringify(trip.legs.map(({ from, to, mode, depart, arrive }) => [from, to, mode, depart, arrive]));
var cheapest = (a, b) => a.trip.total - b.trip.total || minutes(a.trip) - minutes(b.trip);
var number = (word) => Number(word) || digits[word];
var cityMention = (text) => cities.filter((code) => places[code].slice(0, 2).some((value) => new RegExp("\\b" + normalize(value) + "\\b").test(text)));
function interpretAlternative(question, trip) {
  const text = normalize(question.trim());
  if (!text) return { action: "overview" };
  const money = [...text.matchAll(/\$([\d,]+)/g)].map((match) => Number(match[1].replaceAll(",", "")));
  const hours = text.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s*(?:hours?|hrs?)/);
  const days = text.match(/(\d+|one|two|three|four|five|six|seven)\s*days?/);
  if (/connection|realistic|feasib|schedule|timetable|transfer/.test(text)) return { action: "connections" };
  if (/\b(?:allow(?:ed|ing)?|include(?:d|s)?|accept(?:ed|ing)?|consider(?:ed|ing)?)\b.*overnight/.test(text)) return { action: "overnight" };
  if (/\b(?:beyond|outside|nearby|expand)\b/.test(text) && /region|destination|asia|europe|africa|america|oceania/.test(text)) return { action: "region" };
  const month = months.findIndex((value) => new RegExp("\\b" + value.toLowerCase() + "\\b").test(text)) + 1;
  if (month) return { action: "month", month, ...text.match(/\b20\d{2}\b/) ? { year: Number(text.match(/\b20\d{2}\b/)[0]) } : {} };
  const nights = text.match(/(\d+|one|two|three|four|five|six|seven)\s*(?:more |extra |fewer |less )?(?:nights?|days?)/);
  if (nights && /stay|extend|longer|shorten|shorter|more nights|fewer nights/.test(text) && !/leave|depart|earlier/.test(text)) {
    return { action: "duration", nights: number(nights[1]) * (/shorter|shorten|fewer|less/.test(text) ? -1 : 1) };
  }
  if (/revers(?:e|ing)|opposite order|other way round/.test(text)) return { action: "reverse" };
  if (/\b(?:replace|swap|reconsider|instead of|skip|already been to)\b/.test(text)) {
    const change = /(?:replace|swap|reconsider|instead of|skip|already been to)\s+([^,.?!]+?)(?=\s+(?:with|for|to)\b|[,.?!]|$)/.exec(text);
    const existing = trip.route.slice(1, -1);
    const from = cityMention(change?.[1] ?? text).filter((code) => existing.includes(code));
    const to = cityMention(text).find((code) => !existing.includes(code));
    const locks = /\bkeep\b/.test(text) ? cityMention(text).filter((code) => existing.includes(code) && code !== from[0]) : [];
    const target = /(?:\breplace\b|\bswap\b).*?\b(?:with|for)\s+([^,.?!]+)/.exec(text)?.[1];
    const unknownTarget = Boolean(target && !to && !/somewhere|anywhere|cheaper|another|different|alternative/.test(target));
    return { action: "replace", ...from.length === 1 ? { from: from[0] } : {}, ...to ? { to } : {}, locks, unknownTarget };
  }
  if (/\b(add|another|extra|fourth|fifth)\b/.test(text) && /countr|destination|stop/.test(text)) return { action: "add" };
  if (/\b(earlier|later|leave|depart|date)\b/.test(text) && !/\b(compromise|under|budget)\b/.test(text)) {
    return {
      action: "dates",
      days: Math.min(7, days ? number(days[1]) : /week/.test(text) ? 7 : 3),
      direction: /earlier/.test(text) ? "earlier" : /later/.test(text) ? "later" : "both"
    };
  }
  if (/\b(faster|save|saved|recover|travel time|less time)\b/.test(text) && (hours || /faster|travel time|less time/.test(text))) {
    return { action: "faster", minHours: hours ? number(hours[1]) : 1, ...money.length ? { extra: money[0] } : {} };
  }
  if (/\b(compromise|under|below|budget)\b/.test(text) && money.length) return { action: "budget", target: money[0] };
  if (/expensive|cost driver|which (city|stop|destination)/.test(text)) return { action: "cost" };
  if (/cheaper|save money|alternatives|what if/.test(text)) return { action: "overview" };
  return null;
}
function validateAction(action, trip) {
  if (!action || !actions.includes(action.action)) return null;
  const stops = trip.route.slice(1, -1);
  const clean = { action: action.action };
  if (action.action === "replace") {
    if (!stops.includes(action.from)) return { ...clean, needsCity: true };
    if (action.unknownTarget) return { ...clean, unknownTarget: true, from: action.from };
    if (action.to && (!cities.includes(action.to) || stops.includes(action.to))) return null;
    return {
      ...clean,
      from: action.from,
      ...action.to ? { to: action.to } : {},
      locks: Array.isArray(action.locks) ? action.locks.filter((code) => stops.includes(code) && code !== action.from) : []
    };
  }
  if (action.action === "month") return Number.isInteger(action.month) && action.month >= 1 && action.month <= 12 && (action.year == null || Number.isInteger(action.year)) ? { ...clean, month: action.month, ...action.year ? { year: action.year } : {} } : null;
  if (action.action === "duration") return Number.isInteger(action.nights) && action.nights !== 0 && Math.abs(action.nights) <= 14 ? { ...clean, nights: action.nights } : null;
  if (action.action === "dates") return {
    ...clean,
    days: Number.isInteger(action.days) && action.days >= 1 && action.days <= 7 ? action.days : 3,
    direction: ["earlier", "later", "both"].includes(action.direction) ? action.direction : "both"
  };
  if (action.action === "faster") {
    if (action.extra != null && (!Number.isInteger(action.extra) || action.extra < 0 || action.extra > 1e5)) return null;
    if (action.minHours != null && (!Number.isFinite(action.minHours) || action.minHours < 0 || action.minHours > 200)) return null;
    return { ...clean, minHours: action.minHours ?? 1, ...action.extra != null ? { extra: action.extra } : {} };
  }
  if (action.action === "budget") return Number.isInteger(action.target) && action.target > 0 && action.target <= 1e5 ? { ...clean, target: action.target } : null;
  return clean;
}
function exploreTrip({ search, trip, question = "" }, now = today()) {
  if (!trip || !Array.isArray(trip.route) || trip.route.length < 4 || trip.route.length > 7 || trip.route[0] !== "BOS" || trip.route.at(-1) !== "BOS" || trip.route.slice(1, -1).some((code) => !cities.includes(code)) || new Set(trip.route.slice(1, -1)).size !== trip.route.length - 2 || !Array.isArray(trip.legs) || trip.legs.length !== trip.route.length - 1 || !trip.legs.every((leg, i) => leg.from === trip.route[i] && leg.to === trip.route[i + 1] && Number.isFinite(leg.price) && leg.price >= 0 && Number.isFinite(leg.hours) && leg.hours > 0 && typeof leg.depart === "string" && typeof leg.arrive === "string") || trip.total !== trip.legs.reduce((sum, leg) => sum + leg.price, 0) || !Number.isInteger(trip.nights) || trip.nights < 3 || trip.nights > 52 || !/^\d{4}-\d{2}-\d{2}$/.test(departure2(trip)) || typeof question !== "string" || question.length > 300) throw new Error("Select a valid sample itinerary.");
  const request = criteria(search, now);
  const action = validateAction(interpretAlternative(question, trip), trip);
  if (!action) return { message: "Ask about another month, trip length, countries, nearby regions, overnight travel, your budget or connection feasibility.", proposals: [], examined: 0 };
  if (action.needsCity) return { message: "Which destination would you like to replace?", proposals: [], examined: 0 };
  if (action.unknownTarget) return { message: "That replacement is outside the available destination catalog. Try another city or ask for a cheaper supported destination.", proposals: [], examined: 0 };
  if (action.action === "connections") return { message: "Here is the schedule evidence available for this itinerary.", evidence: connectionEvidence(trip), proposals: [], examined: 0 };
  if (["overview", "budget", "month", "duration", "region", "overnight"].includes(action.action) || action.action === "add" && trip.route.length - 2 >= (request.countryMax ?? request.countries)) {
    return constraintAlternatives(search, trip, request, action, now);
  }
  const stops = trip.route.slice(1, -1);
  const day2 = departure2(trip);
  const baseline = signature(trip);
  const candidates = /* @__PURE__ */ new Map();
  let examined = 0;
  function price(route, date, title, kind, locks = [], replaced) {
    const count2 = route.length - 2;
    const included = [.../* @__PURE__ */ new Set([...request.included.filter((code) => code !== replaced), ...locks])];
    const revised = { ...request, countries: count2, countryMax: void 0, included, duration: trip.nights, flex: 0 };
    if (kind === "dates") {
      revised.legModes = trip.legs.map((leg) => leg.mode);
      revised.stayNights = trip.legs.slice(1).map((leg, i) => (Date.parse(leg.depart.slice(0, 10)) - Date.parse(trip.legs[i].arrive.slice(0, 10))) / 864e5);
    }
    const context = { ...search, included, ...count2 !== stops.length ? { countries: count2 } : {} };
    if (kind === "faster" && action.extra != null && request.budget != null) {
      revised.budget = Math.max(request.budget, trip.total + action.extra);
      context.budget = revised.budget;
    }
    examined++;
    for (const option of sampleRouteOptions(revised, route, date)) {
      const key = signature(option);
      if (key === baseline) continue;
      const proposal = {
        title,
        kind,
        trip: option,
        search: context,
        ...replaced && request.included.includes(replaced) ? { constraint: "Reconsider " + name(replaced) } : {},
        priceDelta: option.total - trip.total,
        minutesDelta: minutes(option) - minutes(trip)
      };
      candidates.set(kind + ":" + title + ":" + key, proposal);
    }
  }
  function dates(days = 3, direction = "both") {
    for (let offset = -days; offset <= days; offset++) {
      if (direction === "earlier" && offset >= 0 || direction === "later" && offset <= 0 || offset === 0) continue;
      const date = shift(day2, offset);
      if (date < request.start || date > request.end) continue;
      price(trip.route, date, `Leave ${Math.abs(offset)} day${Math.abs(offset) === 1 ? "" : "s"} ${offset < 0 ? "earlier" : "later"}`, "dates");
    }
  }
  function reverse() {
    price(["BOS", ...stops.slice().reverse(), "BOS"], day2, "Reverse your route", "reverse");
  }
  function replace(from, to, locks = [], explicit = false) {
    for (const city of from ? [from] : stops) {
      if (!explicit && request.included.includes(city)) continue;
      for (const replacement of to ? [to] : cities) {
        if (stops.includes(replacement)) continue;
        const route = trip.route.map((code) => code === city ? replacement : code);
        price(route, day2, `Swap ${name(city)} for ${name(replacement)}`, "replace", to ? [...locks, to] : locks, explicit ? city : void 0);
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
        price(route, day2, `Add ${name(city)}`, "add");
      }
    }
  }
  const transport = () => price(trip.route, day2, "Change transport or stay allocation", "faster");
  const selected = action.action;
  if (selected === "dates") dates(action.days, action.direction);
  else if (selected === "reverse") reverse();
  else if (selected === "replace") replace(action.from, action.to, action.locks, true);
  else if (selected === "add") add();
  else if (selected === "cost") replace();
  else if (selected === "faster") transport();
  const all = [...candidates.values()];
  let proposals = [];
  let message = "";
  function distinct(options) {
    const seen = /* @__PURE__ */ new Set();
    return options.filter((item) => {
      const key = signature(item.trip);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  if (selected === "faster") {
    proposals = all.filter((item) => item.minutesDelta <= -60 * action.minHours && (action.extra === void 0 || item.priceDelta <= action.extra)).sort(cheapest).slice(0, 3);
    message = proposals.length ? "These options meet your requested time savings." : "No same-route option meets that time and price trade-off.";
  } else if (selected === "cost") {
    proposals = [...new Map(all.sort(cheapest).reverse().map((item) => [item.title.split(" for ")[0], item])).values()].sort(cheapest);
    message = proposals[0]?.priceDelta < 0 ? `${name(stops.find((code) => !proposals[0].trip.route.includes(code)))} has the largest observed substitution saving.` : "None of the tested single-city substitutions reduced the sample cost.";
  } else {
    proposals = distinct(all.sort(cheapest)).slice(0, 3);
    message = proposals.length ? "Here are the lowest-cost feasible options for that change." : "No feasible option for that change within your trip constraints.";
    if (["dates", "reverse"].includes(selected) && proposals.length && proposals[0].priceDelta >= 0) {
      message = "The initial search already evaluates this type of change within your filters. These tested options do not reduce the selected trip\u2019s cost.";
    }
    if (selected === "replace" && /cheaper|save|less expensive/i.test(question) && proposals.length && proposals[0].priceDelta >= 0) {
      message = "No tested replacement reduced the sample cost. Here are the closest options.";
    }
  }
  return { message, proposals, examined };
}

// sample-trips.mjs
var sampleSettings = { places, regions, regionGroups, regionConnections, minimumDealDiscount, live: false, preview: true };
function sampleSearch(details, now) {
  const options = criteria(details, now);
  const trips = plan(options, { allCandidates: true });
  for (const trip of trips) trip.discoveryArea = airportRegion[trip.route[1]];
  return { trips, reason: "preview", options };
}
export {
  exploreTrip,
  interpret,
  sampleSearch,
  sampleSettings
};
