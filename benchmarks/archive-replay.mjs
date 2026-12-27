import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { gatewayFares } from '../discovery.mjs';
import { shift } from '../planner.mjs';

export async function archivedReplay(directory) {
  const names = await readdir(directory);
  let audit;
  for (const name of names.filter(name => /^worldwide-audit-.*Z\.json$/.test(name)).sort().reverse()) {
    const candidate = JSON.parse(await readFile(join(directory, name), 'utf8'));
    if (candidate.followup?.verified && candidate.archive && candidate.worldwide?.window) {
      audit = candidate;
      break;
    }
  }
  const priorName = names.filter(name => /^\d{4}-.*\.json$/.test(name)).sort().at(-1);
  if (!audit || !priorName) throw new Error('Saved discovery and worldwide audit reports are required for archive replay.');
  const original = JSON.parse(await readFile(join(directory, priorName),'utf8'));
  const now = audit.date;
  const window = audit.worldwide.window;
  const toDeal = ({ code, price, depart, discount }) => ({ arrival_airport_code: code, price, outbound_date: depart, discount_percentage: discount });
  const toExplore = ({ code, price, depart }) => ({ destination_airport: { code }, flight_price: price, start_date: depart });
  const seed = gatewayFares({ deals: audit.continental.flatMap(region => region.fares ?? []).map(toDeal) }, 'google_flights_deals', window);
  const seedAreas = audit.continental.map(region => region.area);
  const originalExplore = original.report[0].cheapest.map(toExplore);
  const originalDeals = original.report[2].cheapest.map(toDeal);
  const regions = new Map([[original.report[1].region, original.report[1].cheapest]]);
  for (const row of audit.continental) regions.set(row.area, row.fares ?? []);
  const actual = audit.followup.verified;
  const observedRoute = audit.audit.rankedRoutes.find(route => route.route.join() === actual.route.join());
  const knownDates = new Map(observedRoute.calendarEstimate.legs.map(leg => [leg.from+'-'+leg.to, [{ outbound_date:leg.depart.slice(0,10), price:leg.price }]]));
  for (const record of audit.audit.calendars) {
    if (!record.observations) knownDates.set(record.pair, []);
    else if (record.minimum === record.maximum) {
      const end = shift(window.end,audit.details.duration+audit.details.flex+2);
      const dates = [];
      for(let day=window.start;day<=end;day=shift(day,1)) dates.push({outbound_date:day,price:record.minimum});
      // The audit saved a constant range and the exact number of dates. Use it
      // only when the recorded range contains exactly that many daily observations.
      if (dates.length===record.observations) knownDates.set(record.pair,dates);
    }
  }
  const seller = audit.archive.find(entry => entry.stage==='seller' && entry.selectedFlights?.length===actual.legs.length);
  const segments = seller.selectedFlights;
  const offer = {
    booking_options:seller.sellers.map(group => ({
      separate_tickets:group.separateTickets,
      ...Object.fromEntries(group.offers.map(row => [row.name,{ book_with:row.seller,price:row.price,booking_request:row.booking }])),
    })),
    selected_flights:segments.map(group => ({flights:group.map(segment => ({flight_number:segment.flight_number}))})),
  };
  function provider(calls, misses) {
    return async parameters => {
      calls.push(parameters);
      if (parameters.engine==='google_flights_deals') return {deals: originalDeals};
      if (parameters.engine==='google_travel_explore') {
        if (!parameters.arrival_area_id) return {destinations:originalExplore};
        const known = regions.get(parameters.arrival_area_id);
        if (known) return {destinations:known.map(toExplore)};
      } else if (parameters.engine==='google_flights_calendar') {
        const pair=parameters.departure_id+'-'+parameters.arrival_id;
        if (knownDates.has(pair)) return {prices:knownDates.get(pair).filter(row=>row.outbound_date>=parameters.date_range_start&&row.outbound_date<=parameters.date_range_end)};
      } else if (parameters.type===3) {
        const route=JSON.parse(parameters.multi_city_json);
        if (route.every((leg,i)=>leg.departure_id===actual.legs[i]?.from&&leg.arrival_id===actual.legs[i]?.to&&leg.date===actual.legs[i]?.depart.slice(0,10))&&route.length===actual.legs.length) {
          if (parameters.booking_token) return offer;
          const index=Number(parameters.departure_token??0);
          return {best_flights:[{price:actual.total,total_duration:Math.round(actual.legs[index].hours*60),departure_token:String(index+1),booking_token:'archive-fixture',
            flights:segments[index].map(segment=>({flight_number:segment.flight_number,departure_airport:{id:segment.departure_id,time:segment.depart},arrival_airport:{id:segment.arrival_id,time:segment.arrive}}))}]};
        }
      }
      misses.push({engine:parameters.engine??'google_flights',from:parameters.departure_id,to:parameters.arrival_id,area:parameters.arrival_area_id,
        reason:'response not preserved in local archive'});
      throw new Error('Response not preserved in local archive');
    };
  }
  return { now, details:audit.details, seed, seedAreas, provider, observedOutcome:{route:actual.route,total:actual.total,
    average:audit.followup.historyAudit.history.average,discount:audit.followup.historyAudit.history.discount,
    observations:audit.followup.historyAudit.history.observations,qualified:Boolean(actual.deal)},
    limitations:'Saved normalized gateway observations, selected fares, calendar summaries and seller handoffs are replayed. Unrecorded route responses and raw daily history are unavailable.' };
}
