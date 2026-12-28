import { setMapSearching, showRoute, transportIcons } from './map.js';
import { rankDiscoveries, travelMinutes } from './discoveries.js';

const form = document.querySelector('#search');
const prompt = document.querySelector('#prompt');
const tripRequest = document.querySelector('#trip-request');
const promptForm = document.querySelector('#prompt-form');
const promptNote = document.querySelector('#prompt-note');
const applyButton = document.querySelector('#interpret');
const submit = document.querySelector('#submit');
const liveDiscovery = document.querySelector('#live-discovery');
const fareNote = document.querySelector('#fare-note');
const source = document.querySelector('#source');
const note = document.querySelector('#form-note');
const scope = document.querySelector('#scope');
const resultsTitle = document.querySelector('#results-title');
const trips = document.querySelector('#trips');
const filters = document.querySelector('#filters');
const regionPicker = document.querySelector('#region-picker');
const regionValue = document.querySelector('#region-value');
const regionOptions = document.querySelector('#region-options');
const regionLegend = document.querySelector('#region-legend');
const anywhereButton = document.querySelector('#anywhere');
const countryPicker = document.querySelector('#country-picker');
const countrySlider = countryPicker.querySelector('.country-slider');
const countryMin = document.querySelector('#country-min');
const countryMax = document.querySelector('#country-max');
const countryFlexible = document.querySelector('#country-flex');
const countryValue = document.querySelector('#country-value');
const sort = document.querySelector('#sort');
const mapSummary = document.querySelector('#map-summary');
const mapRoute = document.querySelector('#map-route');
const mapTotal = document.querySelector('#map-total');
const whatIf = document.querySelector('#what-if');
const alternativeLinks = document.querySelector('#alternative-links');
const alternativeRevision = document.querySelector('#alternative-revision');
const alternativeForm = document.querySelector('#alternative-form');
const alternativeQuestion = document.querySelector('#alternative-question');
const alternativeStatus = document.querySelector('#alternative-status');
const alternativeOptions = document.querySelector('#alternative-options');
const alternativeComparison = document.querySelector('#alternative-comparison');
const undoAlternative = document.querySelector('#undo-alternative');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const sampleApi = document.querySelector('meta[name="trip-data"]')?.content === 'sample'
  ? import('./sample-api.js') : null;
const input = (name) => form.elements.namedItem(name);
const monthName = new Intl.DateTimeFormat('en-US', { month: 'long' });
const months = Array.from({ length: 12 }, (_, index) => monthName.format(new Date(2027, index, 1)));
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const time = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const localClock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const calendarTitle = document.querySelector('#calendar-month');
const calendarDays = document.querySelector('#calendar-days');
const calendarSelection = document.querySelector('#calendar-selection');
const calendarMonthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const calendarDateLabel = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' });
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' }).format(new Date());
let calendarMonth = new Date(today.slice(0, 7) + '-01');
let places;
let photoCodes;
let regions = {};
let regionGroups = {};
let regionConnections = [];
let appliedPrompt = prompt.value;
let promptFields = {};
let results = [];
let selected = null;
let searchedRegion = null;
let groups = [];
let minimumDiscount;
let preview = false;
let thumbnailTimer;
let verification;
let discovery;
let lastSearch;
let lastLiveSearch;
let searchLoading = false;
let bookingExpiryTimer;
let alternativeTrip;
let alternativeRun = 0;
const alternativeContexts = new WeakMap();
const alternativeParents = new WeakMap();
const alternativeCache = new WeakMap();

for (const [index, month] of months.entries()) input('month').add(new Option(month, index + 1, index === 0, index === 0));
const dropdowns = [input('month'), input('bag')].map(createDropdown);
const sortDropdown = createDropdown(sort);
const toolbarPanels = [filters, regionPicker, countryPicker, ...dropdowns.map(({ picker }) => picker), sortDropdown.picker];

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function createDropdown(select) {
  const caption = select.labels[0];
  const name = caption.textContent;
  const picker = node('details', null, 'dropdown-picker');
  const trigger = node('summary');
  const value = node('span');
  const menu = node('div', null, 'dropdown-menu');
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', name);
  const buttons = Array.from(select.options, (option) => {
    const button = node('button', option.label);
    button.type = 'button';
    button.value = option.value;
    button.setAttribute('role', 'option');
    return button;
  });
  let options;
  function sync() {
    options = buttons.filter((button, index) => {
      button.hidden = select.options[index].hidden;
      return !button.hidden;
    });
    value.textContent = select.selectedOptions[0].label;
    trigger.setAttribute('aria-label', `${name}: ${value.textContent}`);
    trigger.title = value.textContent;
    trigger.setAttribute('aria-disabled', select.disabled);
    trigger.tabIndex = select.disabled ? -1 : 0;
    if (select.disabled) picker.open = false;
    for (const option of options) {
      const selected = option.value === select.value;
      option.setAttribute('aria-selected', selected);
      option.tabIndex = selected ? 0 : -1;
      option.disabled = select.disabled;
    }
  }
  function close() {
    picker.open = false;
    trigger.focus();
  }
  trigger.append(value);
  menu.append(...buttons);
  picker.append(trigger, menu);
  select.after(picker);
  select.closest('.search-field')?.classList.add('dropdown-field');
  select.hidden = true;
  sync();
  select.addEventListener('change', sync);
  caption.addEventListener('click', (event) => {
    event.preventDefault();
    if (select.disabled) return;
    if (picker.open) close();
    else picker.open = true;
  });
  trigger.addEventListener('click', (event) => {
    if (select.disabled) event.preventDefault();
  });
  picker.addEventListener('toggle', () => {
    if (picker.open) options.find(button => button.value === select.value)?.focus();
  });
  picker.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !picker.contains(event.relatedTarget)) picker.open = false;
  });
  menu.addEventListener('click', (event) => {
    const option = event.target.closest('button');
    if (!option) return;
    if (select.value !== option.value) {
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    close();
  });
  picker.addEventListener('keydown', (event) => {
    if (select.disabled) return;
    if (event.key === 'Escape' && picker.open) {
      event.preventDefault();
      close();
      return;
    }
    if (!picker.open) {
      if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
        event.preventDefault();
        picker.open = true;
      }
      return;
    }
    const current = Math.max(0, options.indexOf(document.activeElement));
    const index = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: options.length - 1 }[event.key];
    if (typeof index === 'number') {
      event.preventDefault();
      options[Math.max(0, Math.min(index, options.length - 1))].focus();
    } else if (event.key.length === 1 && /[a-z]/i.test(event.key) && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const key = event.key.toLowerCase();
      const option = [...options.slice(current + 1), ...options].find((item) => item.textContent.toLowerCase().startsWith(key));
      if (option) {
        event.preventDefault();
        option.focus();
      }
    }
  });
  return { picker, sync };
}

function link(label, href) {
  const anchor = node('a', label);
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

async function post(path, body) {
  if (sampleApi) {
    const api = await sampleApi;
    if (path === '/api/discover' || path === '/api/verify') throw new Error('Live fares are available in private mode.');
    if (path === '/api/alternatives') return api.exploreTrip(body);
    return path === '/api/interpret' ? api.interpret(body.prompt) : api.sampleSearch(body);
  }
  const response = await fetch(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'The search could not finish.');
  return data;
}

async function getSettings() {
  if (sampleApi) return (await sampleApi).sampleSettings;
  const response = await fetch('/api/settings');
  if (!response.ok) throw new Error('The trip planner server is unavailable.');
  return response.json();
}

function regionSelection() {
  const names = [...regionOptions.querySelectorAll('input:checked')].map((box) => box.value);
  const areas = [...new Set(names.flatMap((name) => regionGroups[name] ?? [name]))];
  const codes = [...new Set(areas.flatMap((area) => regions[area] ?? []))];
  const maxHours = Number(input('maxHours').value);
  const canExtend = input('destinationFlex').value === 'nearby' && [...input('mode')].some((box) => box.checked && box.value === 'Flight');
  const nearby = canExtend ? [...new Set(regionConnections.flatMap(([from, to, hours]) => {
    if (codes.includes(from) === codes.includes(to) || hours > maxHours) return [];
    const other = codes.includes(from) ? to : from;
    return places[other][4] <= maxHours ? [other] : [];
  }))] : [];
  return { names, areas, codes, nearby, label: names.join(', ') || 'Anywhere' };
}

function refreshRegions() {
  const { names, label } = regionSelection();
  regionValue.textContent = names.length <= 1 ? label : `${names.length} regions`;
  regionPicker.querySelector('summary').title = label;
  anywhereButton.setAttribute('aria-pressed', !names.length);
}

function updateCountryCount() {
  const flexible = countryFlexible.checked;
  const min = countryMin.valueAsNumber;
  const max = countryMax.valueAsNumber;
  countryMax.hidden = !flexible;
  countryMin.setAttribute('aria-label', flexible ? 'Minimum countries' : 'Exact country count');
  input('countries').value = flexible ? `${min}-${max}` : String(min);
  countryValue.textContent = flexible ? `${min}–${max}` : String(min);
  countrySlider.style.setProperty('--from', flexible ? `${(min - 2) / 3 * 100}%` : '0%');
  countrySlider.style.setProperty('--to', `${((flexible ? max : min) - 2) / 3 * 100}%`);
}

function setCountryCount(countries) {
  const [min, max = min] = Array.isArray(countries) ? countries : [countries];
  countryMin.value = min;
  countryMax.value = max;
  countryFlexible.checked = min !== max;
  updateCountryCount();
}

function moveCountryHandle(handle, value) {
  if (countryFlexible.checked) {
    value = handle === countryMin ? Math.min(value, countryMax.valueAsNumber - 1) : Math.max(value, countryMin.valueAsNumber + 1);
  }
  handle.value = value;
  updateCountryCount();
}

function regionCheckbox(name) {
  const label = node('label');
  const box = node('input');
  box.type = 'checkbox';
  box.name = 'selectedRegions';
  box.value = name;
  label.append(box, name);
  return label;
}

function fillRegions() {
  for (const [name, subregions] of Object.entries({ ...regionGroups, 'Middle East': ['Middle East'] })) {
    const row = node('div', null, 'region-choice');
    row.append(regionCheckbox(name));
    const children = subregions.filter((area) => area !== name && area !== 'Middle East');
    if (children.length) {
      const expand = node('details');
      const label = node('summary');
      label.setAttribute('aria-label', `Expand ${name} subregions`);
      const icon = arrow();
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.querySelector('path').setAttribute('d', 'm6 9 6 6 6-6');
      label.append(icon);
      const childList = node('div', null, 'region-subregions');
      childList.append(...children.map(regionCheckbox));
      expand.append(label, childList);
      row.append(expand);
    }
    regionOptions.append(row);
  }
}

function selectRegions(names) {
  for (const box of regionOptions.querySelectorAll('input')) {
    box.checked = names.includes(box.value);
    if (box.checked && box.closest('.region-subregions')) box.closest('details').open = true;
  }
}

function showRequestDetails() {
  const { included, requiredRegions, returnBy, year } = promptFields;
  const includes = document.querySelector('#includes');
  const settings = (included ?? []).map((code) => places[code][0]);
  if (returnBy) settings.push(`Return by ${months[returnBy.month - 1]} ${returnBy.day}`);
  if (requiredRegions?.length) settings.push(`Visit each: ${requiredRegions.join(', ')}`);
  if (year) settings.push(String(year));
  includes.hidden = !settings.length;
  if (!settings.length) return;
  const clear = node('button', 'Clear', 'clear-request');
  clear.type = 'button';
  clear.setAttribute('aria-label', 'Clear extra trip requirements');
  clear.addEventListener('click', () => {
    promptFields = {};
    prompt.value = appliedPrompt = '';
    showRequestDetails();
    submit.focus();
  });
  includes.replaceChildren(`From your request · ${settings.join(' · ')} `, clear);
}

async function applyPrompt() {
  const request = prompt.value;
  const interpreted = await post('/api/interpret', { prompt: request.replace(/\s+/g, ' ').trim() });
  if (!Object.keys(interpreted).length) throw new Error('Try a destination, month or trip length, like “Two weeks in Europe in January”.');
  const { included, requiredRegions, returnBy, year, modes, overnight, monthsAhead, region, selectedRegions, countries, ...fields } = interpreted;
  const previousRegion = regionSelection().label;
  promptFields = { included, requiredRegions, returnBy, year };
  if (selectedRegions || region) selectRegions(selectedRegions ?? [region]);
  for (const [name, value] of Object.entries(fields)) input(name).value = value;
  if (countries) setCountryCount(countries);
  if (monthsAhead) input('month').value = `next-${monthsAhead}`;
  for (const dropdown of dropdowns) dropdown.sync();
  if (modes) {
    for (const box of input('mode')) box.checked = modes.includes(box.value);
  }
  if (overnight !== undefined) input('overnight').checked = overnight;
  refreshRegions();
  if (regionSelection().label !== previousRegion) focusRegion();
  if (returnBy) input('returnBy').value = '';
  showRequestDetails();
  if (filters.open) renderCalendar();
  appliedPrompt = request;
}

function renderCalendar(focusDate) {
  const selectedDate = input('returnBy').value;
  const { returnBy } = promptFields;
  const year = calendarMonth.getUTCFullYear();
  const month = calendarMonth.getUTCMonth();
  const monthStart = calendarMonth.toISOString().slice(0, 7);
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  calendarTitle.textContent = calendarMonthLabel.format(calendarMonth);
  filters.querySelector('[data-month="-1"]').disabled = monthStart <= today.slice(0, 7);
  calendarSelection.textContent = selectedDate ? date.format(new Date(selectedDate)) :
    returnBy ? `From your request: ${months[returnBy.month - 1]} ${returnBy.day}` : '';
  const firstAvailable = monthStart === today.slice(0, 7) ? today : `${monthStart}-01`;
  const tabbableDate = focusDate ?? (selectedDate.startsWith(monthStart) && selectedDate >= today ? selectedDate : firstAvailable);
  const days = Array.from({ length: calendarMonth.getUTCDay() }, () => node('span'));
  for (let number = 1; number <= daysInMonth; number++) {
    const iso = `${monthStart}-${String(number).padStart(2, '0')}`;
    const button = node('button', String(number));
    button.type = 'button';
    button.dataset.date = iso;
    button.disabled = iso < today;
    button.tabIndex = iso === tabbableDate ? 0 : -1;
    button.setAttribute('aria-label', calendarDateLabel.format(new Date(iso)));
    button.setAttribute('aria-pressed', iso === selectedDate);
    if (iso === today) button.setAttribute('aria-current', 'date');
    days.push(button);
  }
  calendarDays.replaceChildren(...days);
  if (focusDate) calendarDays.querySelector(`[data-date="${focusDate}"]`)?.focus();
}

function setReturnDate(value) {
  input('returnBy').value = value;
  delete promptFields.returnBy;
  showRequestDetails();
  renderCalendar(value || undefined);
}

function closeFilters() {
  filters.open = false;
  filters.querySelector('summary').focus();
}

function previewBooking(offer, route) {
  const dialog = node('dialog', null, 'booking-preview');
  dialog.setAttribute('aria-labelledby', 'booking-preview-title');
  const heading = node('h2', 'Booking preview');
  heading.id = 'booking-preview-title';
  const close = node('button', 'Back to trip', 'primary');
  close.type = 'button';
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.append(
    heading,
    node('p', 'Sample fare · Separate ticket', 'trip-summary'),
    node('h3', `${offer.mode} · ${route}`),
    node('p', `${format(offer.depart)} → ${format(offer.arrive)} local`, 'trip-summary'),
    node('strong', money.format(offer.total), 'booking-preview-price'),
  );
  if (offer.baggageFee) dialog.append(node('p', `Includes ${money.format(offer.baggageFee)} in sample baggage fees.`, 'trip-summary'));
  dialog.append(node('p', 'For a verified live fare, this step opens the selected seller with your flight or journey details. This sample preview requires no payment or live fare lookup.', 'trip-summary'), close);
  document.body.append(dialog);
  dialog.showModal();
}

function destinationName(code) {
  return code === 'AXA' ? places[code][1] : places[code][0];
}

function quoteExpiry(trip) {
  const checked = Date.parse(trip.checkedAt);
  const anchorChecked = trip.anchorDeal ? Date.parse(trip.anchorDeal.checkedAt) : checked;
  return Math.min(checked, anchorChecked) + 10 * 60_000;
}

function quoteExpired(trip) {
  return trip.status !== 'sample' && (!Number.isFinite(quoteExpiry(trip)) || Date.now() >= quoteExpiry(trip));
}

function bookingAction(offer, sample, route) {
  const label = sample ? 'Preview booking' : offer.seller;
  const description = `${sample ? 'Preview booking' : 'Book'} ${route}${sample ? '' : ` with ${offer.seller}`} · ${money.format(offer.total)}`;
  if (sample) {
    const button = node('button', label, 'primary seller-button');
    button.type = 'button';
    button.setAttribute('aria-label', description);
    button.append(icon('M7 17 17 7M7 7h10v10'));
    button.addEventListener('click', () => previewBooking(offer, route));
    return button;
  }
  if (!Object.keys(offer.booking.fields).length) {
    const button = link(label, offer.booking.url);
    button.className = 'primary seller-button';
    button.setAttribute('aria-label', description);
    button.append(icon('M7 17 17 7M7 7h10v10'));
    return button;
  }
  const handoff = node('form', null, 'seller-handoff');
  handoff.action = offer.booking.url;
  handoff.method = 'POST';
  handoff.target = '_blank';
  handoff.rel = 'noopener';
  for (const [name, value] of Object.entries(offer.booking.fields)) {
    const field = node('input');
    field.type = 'hidden';
    field.name = name;
    field.value = value;
    handoff.append(field);
  }
  const button = node('button', label, 'primary seller-button');
  button.type = 'submit';
  button.setAttribute('aria-label', description);
  button.append(icon('M7 17 17 7M7 7h10v10'));
  handoff.append(button);
  return handoff;
}

function format(instant) {
  return time.format(new Date(instant.replace(' ', 'T') + 'Z'));
}

function legTiming(leg) {
  const depart = new Date(leg.depart.replace(' ', 'T') + 'Z');
  const arrive = new Date(leg.arrive.replace(' ', 'T') + 'Z');
  const days = Math.round((Date.parse(leg.arrive.slice(0, 10)) - Date.parse(leg.depart.slice(0, 10))) / 86_400_000);
  const arrivalDay = days > 0 ? ` +${days}` : days < 0 ? ` ${days}` : '';
  return `${shortDate.format(depart)} · ${localClock.format(depart)} → ${localClock.format(arrive)}${arrivalDay} · ${formatTravel(Math.round(leg.hours * 60))}`;
}

function baggageLine(baggage = []) {
  if (!baggage.length) return null;
  const formatted = baggage.map(value => {
    if (/^1 free carry-on$/i.test(value)) return 'Carry-on included';
    const checked = /^1st checked bag:\s*(\d+(?:\.\d+)?)$/i.exec(value);
    return checked ? `Checked bag ${money.format(Number(checked[1]))}` : value;
  });
  const row = node('p', null, 'booking-meta');
  row.append(icon('M9 7V4h6v3M5 7h14a2 2 0 0 1 2 2v11H3V9a2 2 0 0 1 2-2ZM8 11v6m8-6v6'), node('span', formatted.join(' · ')));
  return row;
}

function booking(trip, group) {
  const sample = trip.status === 'sample';
  const box = node('section', null, 'booking-tickets');
  box.setAttribute('aria-label', 'Itinerary and booking');
  const fares = sample ? trip.legs.map(leg => ({ ...leg, total: leg.price })) : trip.legBookings;
  if (sample || trip.separateTickets) {
    const notice = node('p', null, 'booking-notice');
    const copy = node('span');
    copy.append(node('strong', fares ? `${fares.length} separate tickets.` : 'Separate tickets.'), ' Check every fare before booking.');
    notice.append(icon('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 9v5m0-9v.1'), copy);
    box.append(notice);
  }
  const expiredNote = node('p', 'These fares have expired. Run a new live search for current prices.', 'booking-notice booking-expired');
  expiredNote.hidden = true;
  expiredNote.setAttribute('role', 'status');
  box.append(expiredNote);
  const legs = node('ol', null, 'booking-legs');
  for (const [index, leg] of trip.legs.entries()) {
    const item = node('li', null, 'booking-leg');
    const number = node('span', String(index + 1), 'booking-leg-number');
    const information = node('div', null, 'booking-leg-main');
    const route = `${destinationName(leg.from)} → ${destinationName(leg.to)}`;
    information.append(node('strong', route + (leg.via ? ` via ${leg.via}` : ''), 'booking-leg-route'), node('p', legTiming(leg), 'booking-meta'));
    const offer = fares?.[index];
    const facts = node('div', null, 'booking-leg-facts');
    if (leg.flightNumbers?.length) facts.append(node('p', leg.flightNumbers.join(' · '), 'booking-meta'));
    if (leg.mode !== 'Flight') facts.append(node('p', leg.mode, 'booking-meta'));
    const baggage = baggageLine(offer?.baggage);
    if (baggage) facts.append(baggage);
    if (sample && leg.baggageFee) facts.append(node('p', `${money.format(leg.baggageFee)} for baggage included`, 'booking-meta'));
    if (leg.arrive.slice(0, 10) > leg.depart.slice(0, 10)) {
      const overnight = node('p', null, 'booking-overnight');
      overnight.append(icon('M20.5 15A9 9 0 0 1 9 3.5 9 9 0 1 0 20.5 15Z'), node('span', `Arrives ${shortDate.format(new Date(leg.arrive.slice(0, 10)))}`));
      facts.append(overnight);
    }
    if (facts.childElementCount) information.append(facts);
    if (trip.anchorDeal && leg.from === trip.anchorDeal.from && leg.to === trip.anchorDeal.to && leg.depart.slice(0, 10) === trip.anchorDeal.depart) {
      information.append(node('span', `${trip.anchorDeal.discount}% below Google’s typical fare`, 'booking-anchor'));
    }
    for (const source of leg.sources ?? []) information.append(link(source.name, source.url));
    const price = node('div', null, 'booking-leg-price');
    if (leg.price !== undefined) price.append(node('strong', money.format(leg.price)));
    if (offer) price.append(bookingAction(offer, sample, route));
    item.append(number, information, price);
    legs.append(item);
  }
  box.append(legs);
  if (!sample && !fares) {
    const bundled = node('div', null, 'booking-combined');
    const baggage = baggageLine(trip.baggage);
    if (baggage) bundled.append(baggage);
    bundled.append(node('strong', money.format(trip.total)), bookingAction(trip, false, 'complete trip'));
    box.append(bundled);
  }
  if (!sample) {
    const showExpired = () => {
      expiredNote.hidden = false;
      for (const button of box.querySelectorAll('button')) button.disabled = true;
      for (const anchor of box.querySelectorAll('.seller-button')) {
        if (anchor.tagName !== 'A') continue;
        anchor.removeAttribute('href');
        anchor.setAttribute('aria-disabled', 'true');
      }
      updateTripCard(group, trip);
    };
    const guard = event => {
      if (quoteExpired(trip) && (event.type === 'submit' || event.target.closest('.seller-button'))) {
        event.preventDefault();
        showExpired();
      }
    };
    box.addEventListener('click', guard, true);
    box.addEventListener('submit', guard, true);
    if (quoteExpired(trip)) showExpired();
    else bookingExpiryTimer = setTimeout(showExpired, quoteExpiry(trip) - Date.now());
  }
  return box;
}

function fareComparison(deal) {
  const comparison = node('div', null, 'fare-comparison');
  const savings = node('p', null, 'fare-savings');
  savings.append(node('strong', `${money.format(deal.savings)} less`), node('span', `${deal.discount}% below typical`));
  const bars = node('dl', null, 'fare-bars');
  for (const [label, value] of [
    ['Google Flights typical', deal.comparisonPrice],
    ['Quoted fare', deal.price],
  ]) {
    const row = node('div');
    row.style.setProperty('--fare-width', `${100 * value / deal.comparisonPrice}%`);
    row.append(node('dt', label), node('dd', money.format(value)));
    bars.append(row);
  }
  comparison.append(savings, bars);
  return comparison;
}

function fareMethodology(deal, quoted) {
  const details = node('details', null, 'fare-methodology');
  const summary = node('summary', null, 'fare-footer');
  const label = node('span', 'How Google compares fares');
  label.append(icon('m6 9 6 6 6-6'));
  summary.append(quoted, label);
  const explanation = node('p', 'The discount compares the quoted fare with the typical fare that Google Flights reports for this flight.');
  const recent = deal.recentHistory;
  if (recent) {
    explanation.append(` The separate average for ${recent.observations} days of recent price history was ${money.format(recent.average)}.`);
  }
  const source = link('Google Flights comparison method', 'https://support.google.com/travel/answer/16497283');
  details.append(summary, explanation, source);
  return details;
}

function fareDetails(trip) {
  const details = node('details', null, 'booking-fare-details');
  details.open = true;
  const summary = node('summary');
  const title = node('span', 'Fare details', 'booking-fare-title');
  title.append(icon('m6 9 6 6 6-6'));
  summary.append(title);
  const evidence = node('div', null, 'booking-evidence');
  if (trip.status === 'sample') {
    evidence.append(node('p', 'Sample schedules and prices. Check live fares for availability.'));
  } else {
    const deal = trip.anchorDeal;
    if (deal) {
      summary.append(node('strong', `${destinationName(deal.from)} → ${destinationName(deal.to)} only`, 'fare-comparison-route'));
      evidence.append(fareComparison(deal));
    } else if (trip.deal) {
      evidence.append(node('p', `Recent average ${money.format(trip.deal.average)} across ${trip.deal.observations} observed days.`));
    }
    const checked = new Date(trip.checkedAt);
    const day = checked.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const clock = checked.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const quoted = node('time', `Quoted ${day} · ${clock}`);
    quoted.dateTime = trip.checkedAt;
    if (deal) {
      evidence.append(fareMethodology(deal, quoted));
    } else {
      const footer = node('div', null, 'fare-footer');
      footer.append(quoted, node('span', 'Confirm prices with each seller.'));
      evidence.append(footer);
    }
  }
  details.append(summary, evidence);
  return details;
}

function renderBooking(group, trip) {
  clearTimeout(bookingExpiryTimer);
  group.detailBody.replaceChildren(booking(trip, group), fareDetails(trip));
  if (trip.status === 'sample' && verification && !alternativeParents.has(trip) && trip.legs.length + 1 <= verification.perCheck && trip.legs.every(leg => leg.mode === 'Flight')) {
    const check = node('div', null, 'booking-check');
    const button = node('button', 'Check current prices', 'primary');
    button.type = 'button';
    const status = node('p', 'Check live availability for this sample trip.', 'booking-meta');
    status.setAttribute('role', 'status');
    button.addEventListener('click', async () => {
      if (!window.confirm(`Check this itinerary using up to ${trip.legs.length + 1} SerpApi requests?`)) return;
      button.disabled = true;
      status.textContent = 'Checking the selected flight dates…';
      try {
        const { quote } = await post('/api/verify', { search: lastSearch, route: trip.route, departures: trip.legs.map(leg => leg.depart) });
        if (!check.isConnected) return;
        if (quote) {
          renderBooking(group, quote);
          updateTripCard(group, quote);
          displayTripOnMap(quote);
        } else {
          status.textContent = 'No seller quote was verified for this itinerary.';
        }
      } catch (error) {
        status.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });
    check.append(button, status);
    group.detailBody.prepend(check);
  }
}

function setBookingExpanded(group, expanded) {
  group.detailBody.hidden = !expanded;
  group.trigger.setAttribute('aria-expanded', expanded);
  if (expanded) {
    renderBooking(group, group.current);
  } else {
    clearTimeout(bookingExpiryTimer);
    group.detailBody.replaceChildren();
    updateTripCard(group, group.current);
  }
}

function icon(pathData) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', pathData);
  svg.append(path);
  return svg;
}

function arrow() {
  return icon('M4 12h15m-6-6 6 6-6 6');
}

function formatTravel(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours}h${remainder ? ` ${remainder}m` : ''}` : `${remainder}m`;
}

function transport(trip, includeText) {
  const modes = [...new Set(trip.legs.map((leg) => leg.mode))];
  const label = node('span', null, 'transport');
  for (const mode of modes) label.append(icon(transportIcons[mode]));
  label.append(node('span', modes.join(' + '), includeText ? 'transport-name' : 'sr-only'));
  return label;
}

function updateTripCard(group, trip) {
  if (group.route !== trip.route) {
    group.route = trip.route;
    const route = trip.route.slice(1, -1);
    group.title.replaceChildren();
    for (const [index, code] of route.entries()) {
      if (index) {
        const separator = arrow();
        separator.classList.add('stop-arrow');
        group.title.append(separator);
      }
      group.title.append(node('span', destinationName(code)));
    }
    group.nearby.hidden = !trip.extended;
    const photo = destinationThumbnail(route);
    if (group.photo) group.photo.replaceWith(photo);
    group.photo = photo;
  }
  const last = trip.legs.at(-1);
  const depart = shortDate.format(new Date(trip.legs[0].depart.slice(0, 10)));
  const arrive = shortDate.format(new Date(last.arrive.slice(0, 10)));
  group.summary.textContent = `${depart} – ${arrive} · ${trip.nights} nights`;
  group.meta.replaceChildren(transport(trip, false), node('span', formatTravel(travelMinutes(trip))));
  group.amount.textContent = money.format(trip.total);
  group.totalLabel.hidden = !trip.anchorDeal;
  group.cheapestBadge.hidden = results.length <= 1 || trip.total !== group.cheapest;
  group.discount.textContent = quoteExpired(trip) ? 'Fare quote expired' : trip.anchorDeal ? `${trip.anchorDeal.discount}% below Google typical fare · ${trip.anchorDeal.from} → ${trip.anchorDeal.to}` : trip.deal ? `${trip.deal.discount}% below average` : '';
  const faster = group.options.filter((other) => other.route.join('/') === trip.route.join('/') && travelMinutes(other) < travelMinutes(trip) && other.total > trip.total)
    .sort((a, b) => travelMinutes(a) - travelMinutes(b) || a.total - b.total)[0];
  group.tradeoff.hidden = !faster;
  if (faster) {
    group.tradeoff.textContent = `Save ${formatTravel(travelMinutes(trip) - travelMinutes(faster))} for ${money.format(faster.total - trip.total)} more`;
  }
}

function displayTripOnMap(trip, proposed = false) {
  mapSummary.hidden = !trip;
  if (trip) {
    mapRoute.textContent = (proposed ? 'Preview · ' : '') + trip.route.map(destinationName).join(' → ');
    mapTotal.textContent = money.format(trip.total);
  }
  const region = regionSelection();
  const searched = searchedRegion === region.label;
  regionLegend.hidden = searched || !region.areas.length;
  regionLegend.lastElementChild.hidden = !region.nearby.length;
  showRoute(trip, places, region, searched);
}

function impact(proposal) {
  const { priceDelta, minutesDelta } = proposal;
  const price = priceDelta < 0 ? `Save ${money.format(-priceDelta)}` : priceDelta > 0 ? `${money.format(priceDelta)} more` : 'Same price';
  const time = minutesDelta < 0 ? `${formatTravel(-minutesDelta)} less travel` :
    minutesDelta > 0 ? `${formatTravel(minutesDelta)} more travel` : 'Same travel time';
  return `${price} · ${time}`;
}

function alternativeButton(text, action, className) {
  const button = node('button', text, className);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}

function previewAlternative(proposal, trigger) {
  if (!selected) return;
  const current = selected;
  const proposed = proposal.trip;
  for (const button of alternativeOptions.querySelectorAll('.alternative-option')) button.setAttribute('aria-expanded', button === trigger);
  displayTripOnMap(proposed, true);
  const comparison = node('dl', null, 'alternative-metrics');
  for (const [label, before, after] of [
    ['Sample transport', money.format(current.total), money.format(proposed.total)],
    ['Travel time', formatTravel(travelMinutes(current)), formatTravel(travelMinutes(proposed))],
    ['Countries', current.route.length - 2, proposed.route.length - 2],
    ['Nights away', current.nights, proposed.nights],
    ['Departure', shortDate.format(new Date(current.legs[0].depart.slice(0, 10))), shortDate.format(new Date(proposed.legs[0].depart.slice(0, 10)))],
    ['Return', shortDate.format(new Date(current.legs.at(-1).arrive.slice(0, 10))), shortDate.format(new Date(proposed.legs.at(-1).arrive.slice(0, 10)))],
  ]) {
    comparison.append(node('dt', label), node('dd', `${before} → ${after}`));
  }
  const route = proposed.legs.slice(1).map((leg, i) => {
    const nights = (Date.parse(leg.depart.slice(0, 10)) - Date.parse(proposed.legs[i].arrive.slice(0, 10))) / 86_400_000;
    return `${places[leg.from][0]} · ${nights} nights`;
  }).join(' → ');
  const modes = [...new Set(proposed.legs.map(leg => leg.mode))].join(' + ');
  const buttons = node('div', null, 'alternative-actions');
  buttons.append(alternativeButton('Keep current', () => {
    resetComparison();
    trigger.focus({ preventScroll: true });
  }), alternativeButton(`Use ${money.format(proposed.total)} trip`, () => {
    if (selected !== current) return;
    const sameItinerary = trip => trip.total === proposed.total && trip.legs.length === proposed.legs.length &&
      trip.legs.every((leg, i) => ['from', 'to', 'depart', 'arrive', 'mode'].every(field => leg[field] === proposed.legs[i][field]));
    const replaced = results.find(sameItinerary);
    alternativeContexts.set(proposed, proposal.search);
    alternativeParents.set(proposed, { trip: current, replaced, constraint: proposal.constraint });
    results = [...results.filter(trip => trip !== replaced), proposed];
    renderResults(proposed);
    updateSampleScope();
  }, 'primary'));
  alternativeComparison.replaceChildren(node('h4', proposal.title),
    ...(proposal.constraint && proposal.constraint !== proposal.title ? [node('p', `Changed requirement · ${proposal.constraint}`, 'alternative-requirement')] : []),
    node('p', route), node('p', modes), comparison, node('p', impact(proposal), 'alternative-impact'), buttons);
  alternativeComparison.hidden = false;
  alternativeOptions.hidden = true;
  alternativeForm.hidden = false;
  alternativeComparison.querySelector('button').focus({ preventScroll: true });
  alternativeComparison.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

function renderAlternatives(result, question) {
  alternativeOptions.replaceChildren();
  alternativeOptions.hidden = false;
  alternativeComparison.hidden = true;
  alternativeStatus.classList.toggle('sr-only', !question && result.proposals.length > 0);
  alternativeStatus.textContent = result.message ?? '';
  if (result.evidence) {
    for (const leg of result.evidence) {
      const article = node('article', null, 'alternative-evidence');
      article.append(node('strong', `${places[leg.from][0]} → ${places[leg.to][0]} · ${leg.status}`), node('p', leg.explanation));
      for (const source of leg.sources) {
        const citation = node('p', null, 'alternative-source');
        citation.append(link(source.name, source.url), node('span', ` · Reviewed ${source.checked}`));
        article.append(node('p', source.passage), citation);
      }
      alternativeOptions.append(article);
    }
  }
  for (const [index, proposal] of result.proposals.entries()) {
    const button = alternativeButton('', () => previewAlternative(proposal, button), 'alternative-option');
    const extraNights = proposal.trip.nights - selected.nights;
    const title = !question && proposal.kind === 'duration' && extraNights > 0
      ? `Stay ${extraNights} extra night${extraNights === 1 ? '' : 's'}`
      : proposal.title.replace(/\b1 day\b/, 'a day');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'alternative-comparison');
    button.setAttribute('aria-label', `${title}. ${impact(proposal)}`);
    const price = proposal.priceDelta < 0 ? `−${money.format(-proposal.priceDelta)}` :
      proposal.priceDelta > 0 ? `+${money.format(proposal.priceDelta)}` : 'Same price';
    const delta = node('span', price, 'alternative-delta');
    if (proposal.minutesDelta <= -60) {
      delta.append(node('small', `${formatTravel(-proposal.minutesDelta)} saved`));
    }
    button.append(node('strong', title), delta, arrow());
    if (question || index < 3) alternativeOptions.append(button);
    else {
      let more = alternativeOptions.querySelector('details');
      if (!more) {
        more = node('details', null, 'more-alternatives');
        more.append(node('summary', 'More opportunities'));
        alternativeOptions.append(more);
      }
      more.append(button);
    }
  }
}

async function investigateAlternatives(question = '') {
  const trip = selected;
  if (!trip || !lastSearch) return;
  const run = ++alternativeRun;
  if (!question) {
    whatIf.hidden = true;
    alternativeComparison.replaceChildren();
  }
  alternativeComparison.hidden = true;
  displayTripOnMap(trip);
  alternativeOptions.replaceChildren();
  alternativeStatus.classList.remove('sr-only');
  alternativeStatus.textContent = 'Investigating this itinerary…';
  alternativeForm.querySelector('button').disabled = true;
  try {
    const search = alternativeContexts.get(trip) ?? lastSearch;
    const result = !question && alternativeCache.has(trip) ? alternativeCache.get(trip) :
      await post('/api/alternatives', { search, trip, question });
    if (run !== alternativeRun || selected !== trip) return;
    if (!question) alternativeCache.set(trip, result);
    if (!question) {
      const insights = result.proposals.filter(item => item.meaningful && item.constraint);
      if (!insights.length) return;
      renderAlternatives({ ...result, proposals: insights }, question);
      whatIf.open = !window.matchMedia('(max-width: 840px)').matches;
      whatIf.hidden = false;
    } else {
      renderAlternatives(result, question);
    }
  } catch (error) {
    if (run === alternativeRun && selected === trip) {
      alternativeStatus.textContent = error.message;
    }
  } finally {
    if (run === alternativeRun) alternativeForm.querySelector('button').disabled = false;
  }
}

function updateAlternatives(trip) {
  if (!trip || trip.status !== 'sample' || !lastSearch) {
    whatIf.hidden = true;
    alternativeLinks.hidden = true;
    alternativeTrip = null;
    ++alternativeRun;
    return;
  }
  const group = groups.find(item => item.options.includes(trip));
  if (!group) return;
  group.detailBody.before(alternativeLinks);
  const previous = alternativeParents.get(trip);
  undoAlternative.hidden = !previous;
  alternativeRevision.hidden = !previous;
  alternativeRevision.textContent = previous?.constraint ? `Changed requirement · ${previous.constraint}` : 'Revised itinerary';
  alternativeLinks.hidden = undoAlternative.hidden;
  if (alternativeTrip !== trip) {
    alternativeTrip = trip;
    alternativeQuestion.value = '';
    investigateAlternatives();
  }
}

function resetComparison() {
  alternativeComparison.hidden = true;
  alternativeOptions.hidden = false;
  alternativeForm.hidden = true;
  for (const button of alternativeOptions.querySelectorAll('.alternative-option')) button.setAttribute('aria-expanded', 'false');
  displayTripOnMap(selected);
}

whatIf.addEventListener('toggle', () => {
  if (!whatIf.open && !alternativeComparison.hidden) resetComparison();
});

alternativeForm.addEventListener('submit', event => {
  event.preventDefault();
  const question = alternativeQuestion.value.trim();
  if (question) investigateAlternatives(question);
});
undoAlternative.addEventListener('click', () => {
  const previous = alternativeParents.get(selected);
  if (!previous) return;
  results = results.filter(trip => trip !== selected);
  if (previous.replaced) results.push(previous.replaced);
  renderResults(previous.trip);
  updateSampleScope();
});

function selectTrip(trip) {
  selected = trip;
  for (const group of groups) {
    const match = group.options.includes(trip);
    group.card.classList.toggle('selected', match);
    group.trigger.setAttribute('aria-current', match);
    group.content.hidden = !match;
    if (!match && !group.detailBody.hidden) setBookingExpanded(group, false);
    for (const [option, radio] of group.radios) radio.checked = option === trip;
    if (match && group.current !== trip) {
      group.current = trip;
      updateTripCard(group, trip);
      if (!group.detailBody.hidden) renderBooking(group, trip);
    }
  }
  tripRequest.hidden = Boolean(trip) || searchLoading;
  if (tripRequest.hidden) tripRequest.open = false;
  resetComparison();
  updateAlternatives(trip);
}

function destinationThumbnail(route) {
  const button = node('button', null, 'trip-photo');
  button.type = 'button';
  const visual = node('span', null, 'trip-photo-image');
  const caption = node('span', null, 'trip-photo-caption');
  const next = icon('m9 5 7 7-7 7');
  visual.setAttribute('aria-hidden', 'true');
  caption.setAttribute('aria-hidden', 'true');
  button.append(visual, caption, next);

  let index = 0;
  function showStop() {
    const code = route[index];
    const city = destinationName(code);
    visual.style.setProperty('--city-image', photoCodes.has(code)
      ? `url("./destinations/${code}.webp")` : 'linear-gradient(145deg, #376650, #0b352b)');
    caption.textContent = city;
    button.setAttribute('aria-label', `${city}, stop ${index + 1} of ${route.length}. Show next destination`);
  }
  function advance() {
    index = (index + 1) % route.length;
    showStop();
    if (!reducedMotion.matches) visual.animate?.([{ opacity: .5 }, { opacity: 1 }], 240);
  }
  button.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
    clearInterval(thumbnailTimer);
    thumbnailTimer = setInterval(() => {
      if (reducedMotion.matches) clearInterval(thumbnailTimer);
      else advance();
    }, 1800);
  });
  button.addEventListener('pointerleave', () => clearInterval(thumbnailTimer));
  button.addEventListener('click', () => {
    clearInterval(thumbnailTimer);
    advance();
  });
  showStop();
  return button;
}

function renderGroup(options, cheapest) {
  const card = node('article', null, 'trip');
  const header = node('div', null, 'trip-card-header');
  const trigger = node('button', null, 'trip-overview');
  trigger.type = 'button';
  const title = node('span', null, 'stops');
  const nearby = node('span', 'Includes a nearby stop', 'trip-summary');
  const heading = node('span', null, 'trip-heading');
  const summary = node('span', null, 'trip-summary');
  const meta = node('span', null, 'trip-meta');
  heading.append(title, summary, meta, nearby);
  const overviewPrice = node('span', null, 'overview-price');
  const cheapestBadge = node('small', 'Cheapest', 'cheapest-badge');
  const amount = node('strong', null, 'price');
  const discount = node('small', null, 'overview-discount');
  const totalLabel = node('small', 'Total transportation', 'trip-summary');
  overviewPrice.append(cheapestBadge, amount, totalLabel, discount);
  const chevron = icon('m6 9 6 6 6-6');
  chevron.classList.add('trip-chevron');
  trigger.append(heading, overviewPrice, chevron);
  const choices = node('div', null, 'choices');
  const radios = [];
  const directions = options.some(trip => trip.route.join('/') !== options[0].route.join('/'));
  for (const trip of options) {
    const choice = node('label', null, 'choice');
    const radio = node('input');
    radio.type = 'radio';
    radio.name = 'trip';
    radio.addEventListener('change', () => {
      selectTrip(trip);
      if (detailBody.hidden) setBookingExpanded(group, true);
    });
    radios.push([trip, radio]);
    const copy = node('span', null, 'choice-copy');
    if (directions) {
      choice.classList.add('direction-choice');
      copy.append(node('strong', trip.route.slice(1, -1).map(destinationName).join(' → '), 'choice-route'));
    }
    copy.append(transport(trip, true), node('small', formatTravel(travelMinutes(trip))));
    const price = node('span', null, 'deal-price');
    const priceLabel = trip.status === 'sample' ? 'Sample fare' : trip.anchorDeal ? `${trip.anchorDeal.discount}% below Google typical anchor fare` : trip.deal ? `${trip.deal.discount}% below average${trip.legBookings ? ' · Individual tickets' : ''}` : 'Verified transport';
    price.append(node('strong', money.format(trip.total), 'price'), node('small', priceLabel));
    choice.append(radio, copy, price);
    choices.append(choice);
  }
  const detailBody = node('div', null, 'itinerary-body');
  detailBody.id = `itinerary-${options[0].route.join('-')}`;
  detailBody.hidden = true;
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', detailBody.id);
  const content = node('div', null, 'trip-content');
  const tradeoff = node('p', null, 'trip-tradeoff');
  if (options.length > 1) content.append(choices, tradeoff);
  content.append(detailBody);
  const group = { card, trigger, content, title, nearby, summary, meta, amount, cheapestBadge, discount, totalLabel, cheapest,
    tradeoff, options, radios, detailBody, current: options[0] };
  updateTripCard(group, group.current);
  trigger.addEventListener('click', () => {
    if (selected !== group.current) selectTrip(group.current);
    if (!alternativeComparison.hidden) resetComparison();
    const expanded = detailBody.hidden;
    setBookingExpanded(group, expanded);
    if (!expanded) displayTripOnMap(group.current);
  });
  header.append(group.photo, trigger);
  card.append(header, content);
  return group;
}

function renderResults(preferred) {
  clearTimeout(bookingExpiryTimer);
  clearInterval(thumbnailTimer);
  const discount = sort.querySelector('[value="discount"]');
  discount.hidden = !results.some(trip => trip.anchorDeal && !quoteExpired(trip));
  if (discount.hidden && sort.value === 'discount') sort.value = 'best';
  const ranked = rankDiscoveries(results, sort.value, !lastSearch?.selectedRegions?.length);
  const visible = ranked.slice(0, 5);
  const chosen = preferred && ranked.find(options => options.includes(preferred));
  const cheapest = results.reduce((min, trip) => Math.min(min, trip.total), Infinity);
  if (chosen && !visible.includes(chosen)) {
    const replace = visible.findLastIndex(options => options[0].total !== cheapest);
    visible[replace < 0 ? 4 : replace] = chosen;
  }
  groups = visible.map(options => renderGroup(options, cheapest));
  resultsTitle.textContent = results.length ? 'Here’s what’s out there.' : 'Standout deals';
  trips.replaceChildren(...groups.map(({ card }) => card));
  sort.disabled = !results.length;
  sortDropdown.sync();
  selectTrip(chosen ? preferred : visible[0]?.[0] ?? null);
}

function resultCount() {
  const routes = `${groups.length} ${groups.length === 1 ? 'route' : 'routes'}`;
  const count = groups.reduce((sum, group) => sum + group.options.length, 0);
  return `${routes} · ${count} ${count === 1 ? 'travel option' : 'travel options'}`;
}

function updateSampleScope() {
  scope.textContent = results.length ? `${resultCount()} · Sample fares` : 'Sample fares';
}

function emptyResults(title, message) {
  const block = node('div', null, 'empty');
  block.append(node('h3', title), node('p', message));
  trips.replaceChildren(block);
}

function showLoading(live) {
  searchLoading = true;
  if (!live) submit.setAttribute('aria-busy', 'true');
  setMapSearching(true);
  results = [];
  renderResults();
  resultsTitle.textContent = 'Somewhere, soon.';
  scope.textContent = 'Comparing routes, dates and transport.';
  const placeholders = Array.from({ length: 3 }, () => {
    const card = node('div', null, 'trip');
    const row = node('div', null, 'trip-card-header loading-card');
    const details = node('div', null, 'loading-lines');
    details.append(node('span', null, 'loading-shape loading-title'),
      node('span', null, 'loading-shape loading-date'),
      node('span', null, 'loading-shape loading-mode'));
    row.append(node('div', null, 'loading-shape loading-photo'), details, node('div', null, 'loading-shape loading-price'));
    card.setAttribute('aria-hidden', 'true');
    card.append(row);
    return card;
  });
  trips.replaceChildren(...placeholders);
}

function finishLoading() {
  if (!searchLoading) return;
  searchLoading = false;
  submit.removeAttribute('aria-busy');
  tripRequest.hidden = Boolean(selected);
  setMapSearching(false);
}

function focusRegion() {
  finishLoading();
  searchedRegion = null;
  note.textContent = '';
  if (!results.length) {
    selectTrip(null);
    return;
  }
  results = [];
  renderResults();
  scope.textContent = preview ? 'Sample fares' : `${minimumDiscount}%+ below Google typical anchor fare`;
  emptyResults('Search this region', preview ? 'Search to preview sample itineraries.' : 'Choose your dates and bags to check current prices.');
}

async function search(live = false) {
  if (submit.disabled || (live && (!discovery || !form.reportValidity()))) return;
  if (live && !window.confirm(`Find live flight deals using up to ${discovery.perSearch} SerpApi requests? Only qualifying seller quotes will appear.`)) return;
  submit.disabled = true;
  liveDiscovery.disabled = true;
  applyButton.disabled = true;
  note.textContent = '';
  for (const panel of toolbarPanels) panel.open = false;
  trips.setAttribute('aria-busy', 'true');
  let submittedRegion;
  try {
    if (prompt.value !== appliedPrompt) await applyPrompt();
    const fields = new FormData(form);
    const departure = fields.get('month');
    const rolling = departure.startsWith('next-');
    const counts = fields.get('countries').split('-').map(Number);
    const options = {
      ...promptFields,
      selectedRegions: fields.getAll('selectedRegions'), nearby: fields.get('destinationFlex') === 'nearby',
      ...(rolling ? { monthsAhead: Number(departure.slice(5)) } : { month: Number(departure) }),
      duration: Number(fields.get('duration')), flex: Number(fields.get('flex')),
      countries: counts.length === 1 ? counts[0] : counts, minStay: Number(fields.get('minStay')),
      maxHours: Number(fields.get('maxHours')), modes: fields.getAll('mode'),
      overnight: fields.has('overnight'), bag: fields.get('bag'),
      returnBy: fields.get('returnBy') || promptFields.returnBy,
      budget: fields.get('budget') ? Number(fields.get('budget')) : null,
    };
    tripRequest.open = false;
    submittedRegion = regionSelection().label;
    searchedRegion = submittedRegion;
    showLoading(live);
    const loadingTime = !sampleApi && new URLSearchParams(window.location.search).has('preview-loading') ? 6000 : 2600;
    const [result] = await Promise.all([
      post(live ? '/api/discover' : '/api/search', live && lastLiveSearch === JSON.stringify(options) ? { ...options, exploreMore: true } : options),
      new Promise(resolve => setTimeout(resolve, loadingTime)),
    ]);
    if (searchedRegion !== submittedRegion) return;
    finishLoading();
    if (prompt.value === appliedPrompt) {
      prompt.value = '';
      appliedPrompt = '';
      promptNote.textContent = '';
    }
    lastSearch = options;
    if (live) lastLiveSearch = JSON.stringify(options);
    if (result.places) places = { ...places, ...result.places };
    source.textContent = result.reason === 'preview' ? 'Sample fares' : 'Live fares';
    source.dataset.available = result.reason !== 'preview';
    fareNote.textContent = result.reason === 'preview' ? 'Sample fares and schedules · AI-generated destination illustrations'
      : 'Live transportation quotes · Anchor savings based on Google Flights’ reported typical fare. Prices can change.';
    results = result.trips;
    renderResults();
    if (result.reason === 'preview') {
      updateSampleScope();
      if (!results.length) emptyResults('No sample trips for these filters', 'Try a broader region, fewer countries, or more flexible filters.');
      return;
    }
    const checked = result.window &&
      `${date.format(new Date(result.window.start))} – ${date.format(new Date(result.window.end))}`;
    const coverage = checked ?? `${minimumDiscount}%+ below Google typical anchor fare`;
    scope.textContent = [results.length ? resultCount() : '', coverage].filter(Boolean).join(' · ');
    if (!result.trips.length) {
      const message = result.reason === 'live-unavailable' ? 'Connect live fares to check current prices.'
        : result.aboveBudget ? 'Promising routes exceeded your transport budget.'
          : result.qualification === 'anchor' && !result.verifiedAnchors ? 'No deal meeting the 35% anchor discount could be verified for these dates.'
            : 'No qualifying complete itinerary could be verified within this search budget.';
      emptyResults('No standout deals', message);
    }
  } catch (error) {
    if (!submittedRegion) {
      note.textContent = error.message;
      return;
    }
    if (searchedRegion !== submittedRegion) return;
    finishLoading();
    scope.textContent = 'Search unavailable';
    results = [];
    renderResults();
    emptyResults('Search unavailable', error.message);
  } finally {
    finishLoading();
    trips.setAttribute('aria-busy', 'false');
    submit.disabled = false;
    liveDiscovery.disabled = false;
    applyButton.disabled = false;
  }
}

liveDiscovery.addEventListener('click', () => search(true));

promptForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (applyButton.disabled) return;
  applyButton.disabled = true;
  submit.disabled = true;
  try {
    await applyPrompt();
    tripRequest.open = false;
    note.textContent = discovery
      ? 'Choose Let’s find out for sample trips or Search live deals for current prices.'
      : 'Search settings updated. Choose Let’s find out to see sample trips.';
  } catch (error) {
    promptNote.textContent = error.message;
  } finally {
    applyButton.disabled = false;
    submit.disabled = false;
    if (!tripRequest.open) submit.focus();
  }
});
prompt.addEventListener('input', () => { promptNote.textContent = ''; });
prompt.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    promptForm.requestSubmit();
  }
});
tripRequest.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !tripRequest.open) return;
  tripRequest.open = false;
  tripRequest.querySelector('summary').focus();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  search();
});
sort.addEventListener('change', () => {
  renderResults();
  if (results[0]?.status === 'sample') updateSampleScope();
});
input('month').addEventListener('change', () => {
  delete promptFields.year;
  showRequestDetails();
});
function regionChanged() {
  delete promptFields.requiredRegions;
  const { codes, nearby } = regionSelection();
  if (codes.length && promptFields.included) {
    promptFields.included = promptFields.included.filter((code) => codes.includes(code) || nearby.includes(code));
  }
  showRequestDetails();
  refreshRegions();
  focusRegion();
}
regionOptions.addEventListener('change', (event) => {
  const selectedName = event.target.value;
  if (event.target.checked) {
    for (const box of regionOptions.querySelectorAll('input:checked')) {
      if (regionGroups[box.value]?.some((name) => box.value !== selectedName && name === selectedName) ||
        regionGroups[selectedName]?.some((name) => name !== selectedName && name === box.value)) box.checked = false;
    }
  }
  regionChanged();
});
anywhereButton.addEventListener('click', () => { selectRegions([]); regionChanged(); });
for (const [picker, done] of [[regionPicker, '#region-done'], [countryPicker, '#country-done']]) {
  const close = () => {
    picker.open = false;
    picker.querySelector('summary').focus();
  };
  document.querySelector(done).addEventListener('click', close);
  picker.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && picker.open) close();
  });
}
countrySlider.addEventListener('input', ({ target }) => moveCountryHandle(target, target.valueAsNumber));
countrySlider.addEventListener('click', (event) => {
  if (event.target !== countrySlider) return;
  const { left, width } = countrySlider.getBoundingClientRect();
  const value = Math.min(5, Math.max(2, 2 + Math.round(3 * (event.clientX - left - 12) / (width - 24))));
  const closerToMax = Math.abs(value - countryMax.valueAsNumber) < Math.abs(value - countryMin.valueAsNumber);
  moveCountryHandle(countryFlexible.checked && closerToMax ? countryMax : countryMin, value);
});
countryFlexible.addEventListener('change', () => {
  if (countryFlexible.checked) {
    const min = Math.min(countryMin.valueAsNumber, 4);
    countryMin.value = min;
    countryMax.value = Math.max(countryMax.valueAsNumber, min + 1);
  }
  updateCountryCount();
});
updateCountryCount();
document.addEventListener('pointerdown', (event) => {
  for (const panel of toolbarPanels) {
    const field = panel.closest('.dropdown-field') ?? panel;
    if (panel.open && !field.contains(event.target)) panel.open = false;
  }
});
filters.addEventListener('change', ({ target }) => {
  if (!['destinationFlex', 'maxHours', 'mode'].includes(target.name)) return;
  refreshRegions();
  focusRegion();
});
filters.addEventListener('toggle', () => {
  if (!filters.open) return;
  calendarMonth = new Date((input('returnBy').value || today).slice(0, 7) + '-01');
  renderCalendar();
});
filters.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { month, step, date: day, filterAction } = button.dataset;
  if (month) {
    calendarMonth.setUTCMonth(calendarMonth.getUTCMonth() + Number(month));
    renderCalendar();
  }
  if (day) setReturnDate(day);
  if (step) {
    const field = button.parentElement.querySelector('input');
    if (step === '1') field.stepUp();
    else field.stepDown();
  }
  if (filterAction === 'clear') setReturnDate('');
  if (filterAction === 'reset') {
    for (const field of filters.querySelectorAll('input')) {
      if (['checkbox', 'radio'].includes(field.type)) field.checked = field.defaultChecked;
      else field.value = field.defaultValue;
    }
    calendarMonth = new Date(today.slice(0, 7) + '-01');
    setReturnDate('');
    refreshRegions();
    focusRegion();
  }
  if (filterAction === 'close' || (filterAction === 'apply' &&
    [...filters.querySelectorAll('input[type="number"]')].every((field) => field.reportValidity()))) {
    closeFilters();
  }
});
calendarDays.addEventListener('keydown', (event) => {
  const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  const day = event.target.dataset.date;
  const offset = offsets[event.key];
  if (!day || !offset) return;
  event.preventDefault();
  const targetDate = new Date(Date.parse(day) + offset * 86_400_000).toISOString().slice(0, 10);
  if (targetDate < today) return;
  calendarMonth = new Date(targetDate.slice(0, 7) + '-01');
  renderCalendar(targetDate);
});
filters.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && filters.open) closeFilters();
});
form.addEventListener('invalid', (event) => {
  if (filters.contains(event.target)) filters.open = true;
}, true);

try {
  const settings = await getSettings();
  places = settings.places;
  photoCodes = new Set([...Object.keys(places), 'AXA']);
  regions = settings.regions;
  regionGroups = settings.regionGroups;
  regionConnections = settings.regionConnections ?? [];
  fillRegions();
  refreshRegions();
  minimumDiscount = settings.minimumDealDiscount;
  preview = settings.preview === true;
  verification = settings.verification;
  discovery = settings.discovery;
  liveDiscovery.hidden = !discovery;
  source.textContent = preview ? 'Sample fares' : settings.live ? 'Live fares' : 'Live fares unavailable';
  source.dataset.available = settings.live;
  scope.textContent = preview ? 'Sample fares' : `${minimumDiscount}%+ below Google typical anchor fare`;
  renderResults();
  if (preview) emptyResults('Preview a sample trip', 'Search to see example prices, routes, and itinerary details.');
  else emptyResults(settings.live ? 'Search for standout deals' : 'No standout deals',
      settings.live ? 'Choose your dates and bags to check current prices.' : 'Connect live fares to check current prices.');
  trips.setAttribute('aria-busy', 'false');
} catch (error) {
  scope.textContent = 'Search unavailable';
  emptyResults('Search unavailable', error.message);
  trips.setAttribute('aria-busy', 'false');
  submit.disabled = true;
  applyButton.disabled = true;
}
