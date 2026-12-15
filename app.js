import { showRoute } from './map.js';

const form = document.querySelector('#search');
const prompt = document.querySelector('#prompt');
const applyButton = document.querySelector('#interpret');
const submit = document.querySelector('#submit');
const note = document.querySelector('#form-note');
const scope = document.querySelector('#scope');
const trips = document.querySelector('#trips');
const filters = document.querySelector('#filters');
const sort = document.querySelector('#sort');
const mapSummary = document.querySelector('#map-summary');
const mapRoute = document.querySelector('#map-route');
const mapTotal = document.querySelector('#map-total');
const apiOrigin = document.querySelector('meta[name="trip-api-origin"]')?.content ?? '';
const input = (name) => form.elements.namedItem(name);
const months = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date(2027, index, 1)));
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const time = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
let places;
let regions = {};
let appliedPrompt = prompt.value;
let promptFields = {};
let results = [];
let selected = null;
let searchedRegion = null;
let groups = [];
let minimumDiscount;

for (const [index, month] of months.entries()) input('month').add(new Option(month, index + 1, index === 0, index === 0));

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function link(label, href) {
  const anchor = node('a', label);
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

async function post(path, body) {
  const response = await fetch(apiOrigin + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'The search could not finish.');
  return data;
}

async function getSettings() {
  try {
    const response = await fetch(apiOrigin + '/api/settings');
    if (!response.ok) throw new Error('The trip planner server is unavailable.');
    return await response.json();
  } catch (error) {
    if (!apiOrigin) throw error;
    const fallback = await fetch(new URL('./settings.json', import.meta.url));
    if (!fallback.ok) throw error;
    return fallback.json();
  }
}

function syncCountryLimit(preserveCount = false) {
  const count = input('countries');
  count.max = Math.min(5, regions[input('region').value]?.length ?? 5);
  if (!preserveCount && Number(count.value) > Number(count.max)) count.value = count.max;
}

function showRequestDetails() {
  const { included, returnBy, year } = promptFields;
  const includes = document.querySelector('#includes');
  const settings = (included ?? []).map((code) => places[code][0]);
  if (returnBy) settings.push(`Return by ${months[returnBy.month - 1]} ${returnBy.day}`);
  if (year) settings.push(String(year));
  includes.textContent = settings.length ? `From your request · ${settings.join(' · ')}` : '';
  includes.hidden = !settings.length;
}

async function applyPrompt() {
  const interpreted = await post('/api/interpret', { prompt: prompt.value });
  const { included, returnBy, year, modes, overnight, ...fields } = interpreted;
  const previousRegion = input('region').value;
  promptFields = { included, returnBy, year };
  for (const [name, value] of Object.entries(fields)) input(name).value = value;
  syncCountryLimit(Object.hasOwn(fields, 'countries'));
  if (input('region').value !== previousRegion) focusRegion();
  if (modes) {
    for (const box of input('mode')) box.checked = modes.includes(box.value);
  }
  if (overnight !== undefined) input('overnight').checked = overnight;
  if (returnBy) input('returnBy').value = '';
  showRequestDetails();
  appliedPrompt = prompt.value;
}

function booking(trip) {
  const box = node('div', null, 'booking');
  box.append(node('p', `Price checked ${new Date(trip.checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ${trip.seller}`, 'trip-summary'));
  if (trip.separateTickets) box.append(node('p', 'This option uses separate tickets.', 'trip-summary'));
  if (trip.baggage.length) box.append(node('p', trip.baggage.join(' · '), 'trip-summary'));
  if (!Object.keys(trip.booking.fields).length) {
    box.append(link('Open seller', trip.booking.url));
    return box;
  }
  const handoff = node('form');
  handoff.action = trip.booking.url;
  handoff.method = 'POST';
  handoff.target = '_blank';
  handoff.rel = 'noopener';
  for (const [name, value] of Object.entries(trip.booking.fields)) {
    const field = node('input');
    field.type = 'hidden';
    field.name = name;
    field.value = value;
    handoff.append(field);
  }
  handoff.append(node('button', 'Open seller', 'primary'));
  box.append(handoff);
  return box;
}

function format(instant) {
  return time.format(new Date(instant.replace(' ', 'T') + 'Z'));
}

function itinerary(trip) {
  const legs = node('ul', null, 'legs');
  for (const leg of trip.legs) {
    const item = node('li');
    const information = node('div');
    information.append(
      node('strong', `${leg.mode} · ${places[leg.from][0]} → ${places[leg.to][0]}${leg.via ? ` via ${leg.via}` : ''}`),
      node('small', `${format(leg.depart)} → ${format(leg.arrive)} local · ${Math.round(leg.hours * 10) / 10} hr`),
    );
    for (const source of leg.sources) information.append(link(source.name, source.url));
    item.append(information);
    if (leg.price !== undefined) item.append(node('strong', money.format(leg.price)));
    legs.append(item);
  }
  const evidence = node('p', `Recent average ${money.format(trip.deal.average)} across ${trip.deal.observations} observed days.`, 'trip-summary');
  return [legs, evidence, booking(trip)];
}

function arrow() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', 'M4 12h15m-6-6 6 6-6 6');
  svg.append(path);
  return svg;
}

function travelHours(trip) {
  return Math.round(trip.legs.reduce((hours, leg) => hours + leg.hours, 0) * 10) / 10;
}

function formatSummary(group, trip) {
  const last = trip.legs.at(-1);
  const depart = shortDate.format(new Date(trip.legs[0].depart.slice(0, 10)));
  const arrive = shortDate.format(new Date(last.arrive.slice(0, 10)));
  group.summary.textContent = `${depart} – ${arrive} · ${trip.nights} nights · Round trip from Boston`;
}

function selectTrip(trip) {
  selected = trip;
  for (const group of groups) {
    const match = group.options.includes(trip);
    group.card.classList.toggle('selected', match);
    for (const [option, radio] of group.radios) radio.checked = option === trip;
    if (match && group.current !== trip) {
      group.current = trip;
      formatSummary(group, trip);
      if (group.details.open) group.detailBody.replaceChildren(...itinerary(trip));
    }
  }
  mapSummary.hidden = !trip;
  if (trip) {
    mapRoute.textContent = trip.route.map((code) => places[code][0]).join(' → ');
    mapTotal.textContent = money.format(trip.total);
  }
  const region = input('region').value;
  showRoute(trip, places, regions[region] ?? [], region, searchedRegion === region);
}

function renderGroup(options) {
  const card = node('article', null, 'trip');
  const title = node('h3', null, 'stops');
  for (const [index, code] of options[0].route.slice(1, -1).entries()) {
    if (index) {
      const separator = arrow();
      separator.classList.add('stop-arrow');
      title.append(separator);
    }
    const number = node('span', String(index + 1), 'stop-index');
    number.setAttribute('aria-hidden', 'true');
    title.append(number, node('span', places[code][0]));
  }
  const summary = node('p', null, 'trip-summary');
  const choices = node('div', null, 'choices');
  const radios = [];
  for (const trip of options) {
    const choice = node('label', null, 'choice');
    const radio = node('input');
    radio.type = 'radio';
    radio.name = 'trip';
    radio.addEventListener('change', () => selectTrip(trip));
    radios.push([trip, radio]);
    const mode = [...new Set(trip.legs.map((leg) => leg.mode))].join(' + ');
    const copy = node('span', null, 'choice-copy');
    copy.append(node('span', mode), node('small', `${travelHours(trip)} hr`));
    const price = node('span', null, 'deal-price');
    price.append(node('strong', money.format(trip.total), 'price'), node('small', `${trip.deal.discount}% below average`));
    choice.append(radio, copy, price);
    choices.append(choice);
  }
  const details = node('details', null, 'view-trip');
  const toggle = node('summary', 'View itinerary');
  toggle.append(arrow());
  const detailBody = node('div');
  details.append(toggle, detailBody);
  const group = { card, summary, options, radios, details, detailBody, current: options[0] };
  formatSummary(group, group.current);
  details.addEventListener('toggle', () => {
    if (details.open) {
      if (!group.options.includes(selected)) selectTrip(group.current);
      detailBody.replaceChildren(...itinerary(group.current));
    }
  });
  card.append(title, summary, choices, details);
  return group;
}

function renderResults(preferred) {
  const byRoute = new Map();
  const ordered = results.slice().sort((a, b) =>
    sort.value === 'time' ? travelHours(a) - travelHours(b) || a.total - b.total : a.total - b.total);
  for (const trip of ordered) {
    const key = trip.route.join('/');
    if (!byRoute.has(key)) byRoute.set(key, []);
    byRoute.get(key).push(trip);
  }
  groups = [...byRoute.values()].map(renderGroup);
  trips.replaceChildren(...groups.map(({ card }) => card));
  sort.disabled = !ordered.length;
  selectTrip(ordered.includes(preferred) ? preferred : ordered[0] ?? null);
}

function emptyResults(title, message) {
  const block = node('div', null, 'empty');
  block.append(node('h3', title), node('p', message));
  trips.replaceChildren(block);
}

function focusRegion() {
  searchedRegion = null;
  note.textContent = '';
  if (!results.length) {
    selectTrip(null);
    return;
  }
  results = [];
  renderResults();
  scope.textContent = `${minimumDiscount}%+ below the recent average`;
  emptyResults('Search this region', 'Choose your dates and bags to check current prices.');
}

async function search() {
  submit.disabled = true;
  applyButton.disabled = true;
  note.textContent = '';
  filters.open = false;
  trips.setAttribute('aria-busy', 'true');
  let submittedRegion;
  try {
    if (prompt.value !== appliedPrompt) await applyPrompt();
    const fields = new FormData(form);
    const options = {
      ...promptFields,
      region: fields.get('region'), month: Number(fields.get('month')),
      duration: Number(fields.get('duration')), flex: Number(fields.get('flex')),
      countries: Number(fields.get('countries')), minStay: Number(fields.get('minStay')),
      maxHours: Number(fields.get('maxHours')), modes: fields.getAll('mode'),
      overnight: fields.has('overnight'), bag: fields.get('bag'),
      returnBy: fields.get('returnBy') || promptFields.returnBy,
      budget: fields.get('budget') ? Number(fields.get('budget')) : null,
    };
    submittedRegion = options.region;
    searchedRegion = submittedRegion;
    scope.textContent = 'Checking fare history and booking options…';
    if (!results.length) trips.replaceChildren();
    selectTrip(selected);
    const result = await post('/api/search', options);
    if (searchedRegion !== submittedRegion) return;
    const checked = result.window &&
      `${date.format(new Date(result.window.start))} – ${date.format(new Date(result.window.end))}`;
    scope.textContent = checked
      ? `${minimumDiscount}%+ below average · ${checked}${result.incomplete ? ' · partial coverage' : ''}`
      : `${minimumDiscount}%+ below the recent average`;
    results = result.trips;
    note.textContent = '';
    renderResults();
    if (!result.trips.length) {
      const message = result.reason === 'live-unavailable' ? 'Connect live fares to check prices against recent history.'
        : result.aboveBudget ? 'Standout fares were found above your budget.'
          : 'No verified fare met your filters and the discount threshold in this search.';
      emptyResults('No standout deals', message);
    }
  } catch (error) {
    if (!submittedRegion) {
      note.textContent = error.message;
      return;
    }
    if (searchedRegion !== submittedRegion) return;
    scope.textContent = 'Search unavailable';
    results = [];
    renderResults();
    emptyResults('Search unavailable', error.message);
  } finally {
    trips.setAttribute('aria-busy', 'false');
    submit.disabled = false;
    applyButton.disabled = false;
  }
}

applyButton.addEventListener('click', async () => {
  applyButton.disabled = true;
  submit.disabled = true;
  try {
    await applyPrompt();
    note.textContent = 'Search settings updated.';
  } catch (error) {
    note.textContent = error.message;
  } finally {
    applyButton.disabled = false;
    submit.disabled = false;
  }
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  search();
});
sort.addEventListener('change', () => renderResults(selected));
input('region').addEventListener('change', () => {
  syncCountryLimit();
  const allowed = regions[input('region').value];
  if (allowed && promptFields.included) {
    promptFields.included = promptFields.included.filter((code) => allowed.includes(code));
    showRequestDetails();
  }
  focusRegion();
});
document.addEventListener('pointerdown', (event) => {
  if (filters.open && !filters.contains(event.target)) filters.open = false;
});
filters.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  filters.open = false;
  filters.querySelector('summary').focus();
});
form.addEventListener('invalid', (event) => {
  if (filters.contains(event.target)) filters.open = true;
}, true);

try {
  const settings = await getSettings();
  places = settings.places;
  regions = settings.regions;
  const regionPicker = input('region');
  const initialRegion = regionPicker.value;
  regionPicker.replaceChildren(new Option('Anywhere', 'Anywhere'));
  for (const [label, names] of Object.entries(settings.regionGroups)) {
    const group = node('optgroup');
    group.label = label;
    for (const name of names) group.append(new Option(name, name));
    regionPicker.append(group);
  }
  regionPicker.value = initialRegion;
  syncCountryLimit();
  minimumDiscount = settings.minimumDealDiscount;
  const source = document.querySelector('#source');
  source.textContent = settings.live ? 'Live fares' : 'Live fares unavailable';
  source.dataset.available = settings.live;
  scope.textContent = `${minimumDiscount}%+ below the recent average`;
  renderResults();
  emptyResults(settings.live ? 'Search for standout deals' : 'No standout deals',
    settings.live ? 'Choose your dates and bags to check current prices.' : 'Connect live fares to check prices against recent history.');
  trips.setAttribute('aria-busy', 'false');
} catch (error) {
  scope.textContent = 'Search unavailable';
  emptyResults('Search unavailable', error.message);
  trips.setAttribute('aria-busy', 'false');
  submit.disabled = true;
  applyButton.disabled = true;
}
