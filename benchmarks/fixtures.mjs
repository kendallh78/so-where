import { airport } from '../discovery.mjs';
import { localTime, places, regionGroups, shift, utcTime } from '../planner.mjs';

export const referenceDate = '2026-12-19';
const date = '2027-01-07';
const groups = {
  '/m/02j9z': ['Europe'], '/m/06n3y': ['South America'], '/m/0j0k': ['East Asia','Southeast Asia','South Asia','Central Asia','Middle East'],
  '/m/0dg3n1': ['North Africa','Sub-Saharan Africa'], '/m/05nrg': ['Australia & New Zealand','Pacific Islands'],
  '/m/0chghy': ['Australia & New Zealand'], '/m/01tzh': ['Central America'], '/m/0261m': ['Caribbean'], '/m/059g4': ['North America'],
};
const area = code => airport(code)?.area;
const macro = code => ['Caribbean','North America','Central America','South America'].includes(area(code)) ? 'Americas' : area(code);
const gateway = (code, price, discount = null) => ({ code, price, discount });
const ordinary = { price: 150, typical: 180 };
const qualified = { price: 100, typical: 190 };
const search = { region: 'Anywhere', month: 1, countries: 2, duration: 14, modes: ['Flight'], bag: 'none' };

export const cases = [
  {
    name: 'discount signal versus cheapest gateway', budget: 10, details: search,
    leads: [gateway('SXM', 75, 10), gateway('SDQ', 95, 12), gateway('NAS', 100, 5), gateway('DUB', 180, 58), gateway('LIS', 190, 50), gateway('BCN', 210, 45)],
    regionRates: { Americas: ordinary, Europe: qualified },
  },
  {
    name: 'missing return calendar', budget: 12, details: { ...search, region: 'Caribbean' },
    leads: [gateway('SXM', 75, 25), gateway('AXA', 80, 20), gateway('SDQ', 120, 24), gateway('NAS', 130, 25)],
    regionRates: { Americas: qualified }, edges: { 'AXA-BOS': null },
  },
  {
    name: 'regional diversification after a weak first lead', budget: 16, details: search,
    leads: [gateway('SXM', 65, 60), gateway('AXA', 75, 55), gateway('SDQ', 80, 52), gateway('LIS', 175, 52), gateway('DUB', 180, 50), gateway('BCN', 190, 48)],
    regionRates: { Americas: ordinary, Europe: qualified },
    edges: { 'BOS-SXM': { price: 65, typical: 162.5 }, 'BOS-AXA': { price: 75, typical: 166.67 }, 'BOS-SDQ': { price: 80, typical: 166.67 },
      'BOS-LIS': { price: 175, typical: 365 }, 'BOS-DUB': { price: 180, typical: 360 }, 'BOS-BCN': { price: 190, typical: 365 } },
  },
  {
    name: 'control — broadly discounted market', budget: 16, details: { ...search, region: 'Europe' },
    leads: [gateway('LIS', 150, 45), gateway('DUB', 155, 44), gateway('BCN', 160, 43), gateway('CDG', 170, 42)],
    regionRates: { Europe: qualified },
  },
  {
    name: 'control — ordinary prices only', budget: 16, details: search,
    leads: [gateway('SXM', 100, 15), gateway('SDQ', 110, 15), gateway('LIS', 190, 20), gateway('DUB', 195, 20)],
    regionRates: { Americas: ordinary, Europe: ordinary },
  },
  {
    name: 'split sellers with missing history', budget: 16, details: search,
    leads: [gateway('SXM', 65, 55), gateway('SDQ', 80, 50), gateway('LIS', 175, 48), gateway('DUB', 180, 46)],
    regionRates: { Americas: ordinary, Europe: qualified },
    missingHistory: 'Americas', splitRegion: 'Americas',
  },
  {
    name: 'control — exact five countries', budget: 16, details: { ...search, countries: 5, duration: 21, region: 'Europe' },
    leads: [gateway('LIS', 150, 45), gateway('DUB', 155, 45), gateway('BCN', 160, 45), gateway('CDG', 170, 45), gateway('AMS', 180, 45), gateway('FCO', 190, 45)],
    regionRates: { Europe: qualified },
  },
];

function hours(from, to) {
  const points = [airport(from).place[3], airport(to).place[3]].map(point => point.map(value => value * Math.PI / 180));
  const [[x,y],[u,v]] = points;
  const arc = Math.sin((y-v)/2)**2 + Math.cos(y)*Math.cos(v)*Math.sin((x-u)/2)**2;
  return Math.max(1.5, 1.5 + 12742 * Math.asin(Math.min(1,Math.sqrt(arc))) / 700);
}
const historyOffsets = Array.from({ length: 14 }, (_, index) => index + 1);
function offer(price, rate = {}) {
  const baggage_prices = [...(rate.carryOn ? ['1 free carry-on'] : []), ...(rate.checked ? ['1 free checked bag'] : [])];
  return { price, book_with: 'Offline fixture seller', baggage_prices, booking_request: { url: 'https://www.google.com/travel/clk/f', post_data: 'u=fixture' } };
}

// The provider and exhaustive reference read the same finite market data. No
// search policy or verification decisions are shared with the reference.
export function fixtureMarket(scenario) {
  const byCode = new Map(scenario.leads.map(lead => [lead.code, lead]));
  const universe = scenario.universe ?? [...new Set([...Object.keys(places), ...byCode.keys()])];
  const known = new Set(universe);
  function rate(from, to, day) {
    if (!known.has(from) || !known.has(to) || from === to) return null;
    const key = from + '-' + to;
    if (Object.hasOwn(scenario.edges ?? {}, key)) {
      const edge = scenario.edges[key];
      if (!edge) return null;
      if (!scenario.variable) return edge;
      const elapsed = Math.round((Date.parse(day) - Date.parse('2027-01-01')) / 86_400_000);
      const cycle = ((elapsed + edge.offset) % 7 + 7) % 7;
      if (edge.closed?.includes(cycle)) return null;
      return { ...edge, price: Math.max(25, Math.round(edge.price * edge.factors[cycle])) };
    }
    if (scenario.variable) return null;
    const home = from === 'BOS' || to === 'BOS';
    const region = macro(from === 'BOS' ? to : from);
    const base = scenario.regionRates[region] ?? { price: 270, typical: 300 };
    const a = from === 'BOS' ? to : from;
    if (!home && macro(from) !== macro(to)) return { price: 500, typical: 550 };
    if (from === 'BOS' && byCode.has(to)) {
      const lead = byCode.get(to);
      return { price: lead.price, typical: lead.discount !== null ? lead.price / (1 - lead.discount / 100) : base.typical * 2 };
    }
    const unknown = !byCode.has(a) || (!home && !byCode.has(to));
    const price = base.price * (home ? 1.5 : 1) * (unknown ? 1.7 : 1);
    return { price: Math.round(price), typical: base.typical * (home ? 1.5 : 1) * (unknown ? 1.7 : 1) };
  }
  function flightData(from, to, day, legRate = rate(from,to,day)) {
    if (!legRate) return null;
    const destinations = { [from]: airport(from).place, [to]: airport(to).place };
    const duration = legRate.duration ?? hours(from, to);
    const depart = day + ' ' + (legRate.time ?? (from === 'BOS' ? '18:00' : '10:00'));
    const arrive = localTime(utcTime(depart, from, destinations) + duration * 3600000, to, destinations);
    return { from, to, depart, arrive, hours: duration, rate:legRate };
  }
  function priceHistory(from, to, value) {
    const region = macro(from === 'BOS' ? to : from);
    const offsets = region === scenario.missingHistory ? [] : value.historyOffsets ?? historyOffsets;
    return new Map(offsets.map(offset => [offset, value.typical]));
  }
  function quote(legs, separate = false) {
    const rates = legs.map(leg => rate(leg.departure_id, leg.arrival_id, leg.date));
    if (rates.some(value => !value)) return null;
    const region = macro(legs[0].departure_id === 'BOS' ? legs[0].arrival_id : legs[0].departure_id);
    const split = legs.length > 1 && (region === scenario.splitRegion || scenario.splitTickets);
    const factor = separate || split || legs.length === 1 ? 1 : scenario.packageFactor ?? 1;
    const total = Math.round(rates.reduce((sum,value)=>sum+value.price,0) * factor);
    const histories = legs.map((leg,i)=>priceHistory(leg.departure_id,leg.arrival_id,rates[i]));
    const shared = [...histories[0].keys()].filter(offset=>histories.every(history=>history.has(offset)));
    const historyUnavailable = !separate && legs.length > 1 && (scenario.noPackageHistory || region === scenario.missingHistory);
    const price_history = historyUnavailable ? [] : shared.map(offset=>[Date.parse(shift(referenceDate,-offset))/1000,
      histories.reduce((sum,history)=>sum+history.get(offset),0)]);
    const mean = rates.reduce((sum,value)=>sum+value.typical,0);
    const insights = price_history.length ? {price_history,typical_price_range:[mean*.8,mean*1.3]} : null;
    const seller = rates.every(value=>value.seller!==false) && (separate || split || scenario.packageSeller!==false || legs.length===1);
    const baggage = { carryOn:rates.every(value=>value.carryOn), checked:rates.every(value=>value.checked) };
    return { rates, total, history:price_history, typicalLow:mean*.8, insights, seller, split, baggage };
  }
  return { universe, rate, flightData, quote, constant:!scenario.variable };
}

// Give the anchor benchmark explicit comparison prices and regional visibility.
// The historical fixtures retain their original percentage-only Deals responses.
export function anchorMarket(scenario) {
  const market = fixtureMarket(scenario);
  const anchorDeals = scenario.leads.filter(lead => lead.discount !== null).map(lead => {
    const outbound = lead.date ?? date;
    const rate = market.rate('BOS', lead.code, outbound);
    return {
      departure_airport_code: 'BOS', arrival_airport_code: lead.code, outbound_date: outbound,
      price: lead.price, average_price: rate.typical, discount_percentage: lead.discount,
      flight_duration: Math.round((rate.duration ?? hours('BOS', lead.code)) * 60),
    };
  });
  return { ...scenario, anchorDeals };
}

export function fixtureProvider(scenario, calls) {
  const market = fixtureMarket(scenario);
  return async parameters => {
    calls.push(parameters);
    if (scenario.anchorDeals && parameters.engine === 'google_flights_deals') {
      const region = parameters.query?.replace('One-way flights to ', '');
      const [start, end = start] = parameters.outbound_date.split(',');
      const deals = scenario.anchorDeals.filter(row => {
        const code = row.arrival_airport_code;
        if (row.outbound_date < start || row.outbound_date > end) return false;
        if (!region) return scenario.leads.find(lead => lead.code === code).worldwide !== false;
        const subregion = area(code);
        if (region === 'North America') return ['North America', 'Central America', 'Caribbean'].includes(subregion);
        return subregion === region || regionGroups[region]?.includes(subregion);
      });
      return { search_parameters: parameters, deals };
    }
    if (parameters.engine === 'google_flights_deals') return { deals: scenario.leads.filter(lead => lead.discount !== null && lead.worldwide !== false).map(lead => ({
      arrival_airport_code: lead.code, outbound_date: lead.date ?? date, price: lead.price, discount_percentage: lead.discount,
      flight_duration: Math.round((market.rate('BOS',lead.code,lead.date??date)?.duration ?? hours('BOS', lead.code))*60),
    })) };
    if (parameters.engine === 'google_travel_explore') {
      const areas = groups[parameters.arrival_area_id];
      return { destinations: scenario.leads.filter(lead => areas ? areas.includes(area(lead.code)) : lead.worldwide !== false).map(lead => ({
        destination_airport: { code: lead.code }, start_date: lead.date ?? date, flight_price: lead.price,
        flight_duration: Math.round((market.rate('BOS',lead.code,lead.date??date)?.duration??hours('BOS',lead.code))*60),
      })) };
    }
    if (parameters.engine === 'google_flights_calendar') {
      const prices = [];
      for (let d = parameters.date_range_start; d <= parameters.date_range_end; d = shift(d,1)) {
        const rate=market.rate(parameters.departure_id,parameters.arrival_id,d);
        if(rate) prices.push({outbound_date:d,price:rate.price});
      }
      return { prices };
    }
    const legs = parameters.type === 2 ? [{ departure_id: parameters.departure_id, arrival_id: parameters.arrival_id, date: parameters.outbound_date }]
      : JSON.parse(parameters.multi_city_json);
    const info = market.quote(legs, parameters.type===2);
    if (!info) return {};
    const history = info.insights ? {price_insights:info.insights} : {};
    if (parameters.booking_token) {
      if(!info.seller) return {booking_options:[],...history};
      if (parameters.type === 3 && info.split) return { booking_options: [{ separate_tickets: true, together: { price: info.total },
        ...Object.fromEntries(info.rates.map((rate, i) => ['flight_' + (i+1), offer(rate.price,rate)])) }], ...history };
      return { booking_options: [{ together: offer(info.total,info.baggage) }], ...history };
    }
    const index = Number(parameters.departure_token ?? 0);
    const leg=legs[index];
    const flight=market.flightData(leg.departure_id,leg.arrival_id,leg.date,info.rates[index]);
    return { best_flights: [{price:info.total,total_duration:Math.round(flight.hours*60),departure_token:String(index+1),booking_token:'fixture-booking',
      flights:[{flight_number:'OF '+(100+index),departure_airport:{id:flight.from,time:flight.depart},arrival_airport:{id:flight.to,time:flight.arrive}}]}], ...history };
  };
}

export function randomCase(seed) {
  let state = seed >>> 0;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const clusters = [
    ['Americas', ['SXM','SDQ','NAS','AXA'], 85, 130],
    ['Europe', ['DUB','LIS','BCN','AMS'], 155, 160],
    ['North Africa', ['CMN','TUN','CAI'], 215, 180],
    ['Southeast Asia', ['HKT','LGK','SGN'], 390, 220],
  ];
  const leads = [], regionRates = {}, edges = {};
  for (const [region,codes,base,scale] of clusters) {
    const local = Math.round(55+random()*scale);
    const typical = local/(1-random()*.60);
    regionRates[region] = { price:local, typical };
    for (const code of codes) {
      leads.push(gateway(code, Math.round(base+random()*scale), Math.round(5+random()*65)));
      if (random() < .12) edges[code+'-BOS'] = null;
    }
  }
  return { name: 'seed ' + seed, budget:16, details:search, leads, regionRates, edges };
}

// Disjoint deterministic cohorts. Their IDs are fixed before policy tuning.
export const developmentSeeds = Array.from({length:40},(_,i)=>1000+i);
export const evaluationSeeds = Array.from({length:80},(_,i)=>7000+i);

const marketGroups = [
  {region:'Caribbean',codes:['SXM','SDQ','NAS','AXA','MBJ'],base:85},
  {region:'Europe',codes:['LIS','BCN','DUB','CDG','AMS','FCO','LHR','STN'],base:150},
  {region:'North Africa',codes:['CMN','TUN','CAI','RAI'],base:220},
  {region:'Southeast Asia',codes:['HKT','LGK','SGN','SIN','BKK'],base:370},
  {region:'Central America',codes:['GUA','SJO','PTY','SAL','BZE'],base:130},
  {region:'East Asia',codes:['HND','NRT','ICN','TPE','HKG'],base:340},
];
const marketKinds=['balanced','expensive gateway discount','missing return','regional hidden gateway','ordinary market',
  'sparse dates and overnight restrictions','baggage and seller constraints','five countries','required destinations and budget','missing package or ticket history'];

export function generatedMarket(seed) {
  let state=seed>>>0;
  const draw=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
  const integer=(min,max)=>Math.floor(min+draw()*(max-min+1));
  const shuffle=values=>{
    const array=values.slice();
    for(let i=array.length-1;i>0;i--){const j=integer(0,i);[array[i],array[j]]=[array[j],array[i]];}
    return array;
  };
  const kind=seed%marketKinds.length;
  let groups=shuffle(marketGroups).slice(0,kind===7?1:integer(2,3));
  if(kind===7)groups=[shuffle(marketGroups.filter(group=>new Set(group.codes.map(code=>airport(code)?.country)).size>=5))[0]];
  const groupCodes=groups.map(group=>({...group,codes:shuffle(group.codes.filter(code=>airport(code))).slice(0,kind===7?6:integer(3,4))}));
  const universe=['BOS',...new Set(groupCodes.flatMap(group=>group.codes))];
  const membership=new Map(groupCodes.flatMap(group=>group.codes.map(code=>[code,group])));
  const edges={};
  const scenario={name:'market '+seed,seed,kind:marketKinds[kind],variable:true,universe,edges,leads:[],budget:16,
    details:{...search,duration:integer(8,10),flex:integer(0,1),minStay:2,maxHours:32,
      returnBy:'2027-01-'+String(integer(15,19)).padStart(2,'0'),countries:kind===0?[2,3]:2},
    packageFactor:draw()<.25?.88:draw()<.25?1.15:1,packageSeller:draw()>.08};
  if(kind===7)Object.assign(scenario.details,{region:groups[0].region,countries:5,duration:12,flex:1,returnBy:'2027-01-17'});
  if(kind===5)Object.assign(scenario.details,{overnight:false,maxHours:integer(10,18),countries:integer(2,3)});
  if(kind===6)scenario.details.bag=draw()<.5?'carry-on':'checked';
  if(kind===8){
    const group=groupCodes[0];const code=group.codes.find(code=>Object.hasOwn(places,code));
    scenario.details.region=group.region;
    if(code)scenario.details.included=[code];
    scenario.details.budget=integer(300,1100);
  }
  if(kind===9){scenario.noPackageHistory=true;scenario.splitTickets=draw()<.6;}
  if(kind===4){scenario.packageFactor=1;scenario.packageSeller=true;}
  for(const from of universe)for(const to of universe){
    if(from===to)continue;
    const home=from==='BOS'||to==='BOS';
    const group=membership.get(from==='BOS'?to:from);
    const other=membership.get(to==='BOS'?from:to);
    const duration=hours(from,to);
    let price=Math.round(home?group.base*(.6+draw()*1.6):60+duration*20+draw()*95);
    let discount=kind===4?draw()*.15:.03+draw()*.65;
    if(kind===1&&from==='BOS'&&group===groupCodes[0]){price=Math.round(price*1.65);discount=.60+draw()*.18;}
    if(kind===1&&to==='BOS'&&group===groupCodes[0])price=Math.round(price*1.8);
    if(!home&&group!==other&&macro(from)!==macro(to))price=Math.round(price*1.5);
    const factors=kind===4?Array.from({length:7},()=>.96+draw()*.08):Array.from({length:7},()=>.75+draw()*.55);
    const closed=kind===5&&draw()<.45?shuffle([0,1,2,3,4,5,6]).slice(0,2):[];
    const historyOffsets = kind===9&&draw()<.25?shuffle(Array.from({length:14},(_,i)=>i+1)).slice(0,integer(3,9)):undefined;
    edges[from+'-'+to]={price,typical:price/(1-discount),factors,offset:integer(0,6),closed,historyOffsets,
      seller:kind!==6||draw()>.15,carryOn:kind!==6||draw()>.22,checked:kind!==6||draw()>.36,
      ...(kind===5&&from!=='BOS'&&to!=='BOS'&&draw()<.35?{time:'23:00'}:{}),
      duration:Math.max(1.25,Math.round(duration*4)/4)};
  }
  if(kind===2){
    for(const code of shuffle(groupCodes[0].codes).slice(0,2))edges[code+'-BOS']=null;
  }
  const market=fixtureMarket(scenario);
  for(const group of groupCodes)for(const code of group.codes){
    let departure='2027-01-'+String(integer(1,6)).padStart(2,'0');
    for(let i=0;i<7&&!market.rate('BOS',code,departure);i++)departure=shift(departure,1);
    const rate=market.rate('BOS',code,departure);
    if(!rate)continue;
    const discount=Math.max(0,Math.min(94,Math.round((rate.typical-rate.price)/rate.typical*100)));
    scenario.leads.push({code,price:rate.price,discount:draw()<.12?null:discount,date:departure,
      worldwide:kind===3&&group!==groupCodes[0]?false:draw()>.15});
  }
  return scenario;
}
