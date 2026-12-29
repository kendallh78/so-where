import { airport } from '../discovery.mjs';
import { criteria, regionGroups, shift, utcTime } from '../planner.mjs';
import { fixtureMarket, referenceDate } from './fixtures.mjs';

const DAY=86_400_000;
const day=stamp=>stamp.slice(0,10);
const days=(a,b)=>(Date.parse(b)-Date.parse(a))/DAY;
const expanded=names=>new Set(names.flatMap(name=>regionGroups[name]??[name]));

function nearbyHours(from,to) {
  const [[x,y],[u,v]]=[airport(from).place[3],airport(to).place[3]].map(point=>point.map(value=>value*Math.PI/180));
  const arc=Math.sin((y-v)/2)**2+Math.cos(y)*Math.cos(v)*Math.sin((x-u)/2)**2;
  return Math.max(1.5,1.5+12742*Math.asin(Math.min(1,Math.sqrt(arc)))/700);
}
function routeEligibility(route, request, market) {
  const stops=route.slice(1,-1);
  if(route[0]!=='BOS'||route.at(-1)!=='BOS'||stops.length<request.countries||
    stops.length>(request.countryMax??request.countries)||!request.modes.includes('Flight')||
    stops.some(code=>!market.universe.includes(code)||airport(code)?.country==='US')||
    new Set(stops.map(code=>airport(code)?.country)).size!==stops.length||
    request.included.some(code=>!stops.includes(code))) return null;
  if(request.requiredRegions.some(name=>!stops.some(code=>expanded([name]).has(airport(code).area)))) return null;
  const groups=request.selectedAreas.length?[request.selectedAreas]:Object.values(regionGroups);
  for(const areas of groups){
    const inside=new Set(areas);
    if(!inside.has(airport(stops[0]).area)) continue;
    const outside=stops.filter(code=>!inside.has(airport(code).area));
    if(outside.length && (!request.nearby||!request.selectedAreas.length||outside.length>1))continue;
    if(stops.slice(1).some((code,i)=>inside.has(airport(code).area)!==inside.has(airport(stops[i]).area)&&
      nearbyHours(stops[i],code)>Math.min(request.maxHours,7)))continue;
    return inside;
  }
  return null;
}

// Independent qualification calculation, including comparable observation days;
// the reference never calls the production planner, ranker or deal evaluator.
function qualify(info,request,now){
  if(!info?.seller||!Number.isFinite(info.total)||info.total<=0||request.budget!==null&&info.total>request.budget)return null;
  if(request.bag==='carry-on'&&!info.baggage.carryOn||request.bag==='checked'&&!info.baggage.checked)return null;
  const end=Date.parse(now)/1000;
  const daily=new Map();
  for(const [time,price] of info.history??[]){
    if(!Number.isFinite(time)||time>=end||time<end-90*86400||!Number.isFinite(price)||price<=0)continue;
    const key=Math.floor(time/86400);
    if(!daily.has(key)||daily.get(key).time<time)daily.set(key,{time,price});
  }
  if(daily.size<7)return null;
  const mean=[...daily.values()].reduce((sum,value)=>sum+value.price,0)/daily.size;
  const discount=(mean-info.total)/mean*100;
  if(info.total*100>mean*65||(Number.isFinite(info.typicalLow)&&info.typicalLow>0&&info.total>=info.typicalLow))return null;
  return {total:info.total,average:mean,discount,observations:daily.size};
}

function shape(legs){return legs.map(leg=>({departure_id:leg.from,arrival_id:leg.to,date:day(leg.depart)}));}
function availableOffers(market,legs,request,now){
  const params=shape(legs);
  return [false,true].flatMap(separate=>{
    const info=market.quote(params,separate);
    const result=qualify(info,request,now);
    return result?[{...result,separate:separate||Boolean(info.split)}]:[];
  });
}

function scheduleEligibility(legs,request,areas,now){
  const first=day(legs[0].depart),last=day(legs.at(-1).arrive);
  if(first<[request.start,shift(now,1)].sort().at(-1)||first>request.end||request.deadline&&last>request.deadline||
    Math.abs(days(first,last)-request.duration)>request.flex)return false;
  let inside=0,outside=0;
  for(let i=0;i<legs.length;i++){
    const leg=legs[i];
    if(leg.hours<=0||Math.round(leg.hours*60)>request.maxHours*60||leg.hours>request.maxHours)return false;
    if(!request.overnight&&i>0&&i<legs.length-1&&day(leg.depart)!==day(leg.arrive))return false;
    if(i>0){
      const stay=days(day(legs[i-1].arrive),day(leg.depart));
      if(stay<request.minStay)return false;
      if(areas.has(airport(leg.from).area))inside+=stay;
      else outside+=stay;
    }
  }
  return outside===0||inside>outside;
}

// The reference reads the full modeled inventory, including region-only listings.
// It prices each leg separately and uses the stated comparison for the dated
// outbound. It never asks the production engine which offers qualify.
function anchorOffer(legs, request, deals) {
  const first = legs[0];
  const lead = deals.find(row => row.departure_airport_code === 'BOS' &&
    row.arrival_airport_code === first.to && row.outbound_date === day(first.depart));
  const average = lead?.average_price;
  if (!(average > 0) || !(lead.price > 0) || lead.price * 100 > average * 65 ||
      first.rate.price * 100 > average * 65) return null;
  let total = 0;
  for (const { rate } of legs) {
    if (rate.seller === false || !(rate.price > 0) ||
        (request.bag === 'carry-on' && !rate.carryOn) ||
        (request.bag === 'checked' && !rate.checked)) return null;
    total += rate.price;
  }
  if (request.budget !== null && total > request.budget) return null;
  return { total, average, discount: (average - first.rate.price) * 100 / average, separate: true };
}

export function exhaustiveReference(scenario,now=referenceDate){
  const market=fixtureMarket(scenario);
  const request=criteria(scenario.details,now,{live:true});
  const start=[request.start,shift(now,1)].sort().at(-1);
  const end=[request.end,request.deadline??request.end].sort()[0];
  const codes=market.universe.filter(code=>code!=='BOS'&&airport(code)?.country!=='US');
  let routeOrders=0, feasibleRouteOrders=0, schedulesChecked=0;
  const qualifying=new Map();
  let best=null;
  // Cache the immutable simulated flight data; the enumeration still evaluates
  // every feasible date combination for variable-price markets.
  const flights=new Map();
  function flight(from,to,date){
    const key=[from,to,date].join('/');
    if(!flights.has(key))flights.set(key,market.flightData(from,to,date));
    return flights.get(key);
  }
  function evaluateRoute(route,areas){
    routeOrders++;
    let found=false, bestForRoute=null;
    const maxNights=request.duration+request.flex;
    function visit(legs,origin){
      const index=legs.length,last=index===route.length-2;
      if(index===route.length-1){
        if(!scheduleEligibility(legs,request,areas,now))return false;
        found=true;schedulesChecked++;
        const offers = scenario.anchorDeals
          ? [anchorOffer(legs, request, scenario.anchorDeals)].filter(Boolean)
          : availableOffers(market,legs,request,now);
        for(const offer of offers){
          const candidate={...offer,route,dates:legs.map(leg=>day(leg.depart))};
          if(!bestForRoute||candidate.total<bestForRoute.total)bestForRoute=candidate;
        }
        // Constant-price fixtures have identical fares and sellers across dates.
        // For anchors this shortcut applies within each fixed outbound listing.
        return market.constant;
      }
      const lower=index?shift(day(legs.at(-1).arrive),request.minStay):origin;
      const latest=index?[shift(origin,maxNights-(route.length-2-index)*request.minStay),request.deadline??'9999-12-31'].sort()[0]:origin;
      for(let date=lower;date<=latest;date=shift(date,1)){
        const leg=flight(route[index],route[index+1],date);
        if(!leg||leg.hours<=0||leg.hours>request.maxHours||Math.round(leg.hours*60)>request.maxHours*60)continue;
        if(!request.overnight&&index>0&&!last&&day(leg.depart)!==day(leg.arrive))continue;
        if(day(leg.arrive)>shift(origin,maxNights)||request.deadline&&day(leg.arrive)>request.deadline)continue;
        if(visit([...legs,leg],origin))return true;
      }
      return false;
    }
    if (scenario.anchorDeals) {
      for (const row of scenario.anchorDeals) {
        if (row.arrival_airport_code === route[1] && row.outbound_date >= start && row.outbound_date <= end) {
          visit([], row.outbound_date);
        }
      }
    } else {
      for(let origin=start;origin<=end;origin=shift(origin,1))if(visit([],origin))break;
    }
    if(found)feasibleRouteOrders++;
    if(bestForRoute){
      qualifying.set(route.join('/'),bestForRoute);
      if(!best||bestForRoute.total<best.total)best=bestForRoute;
    }
  }
  const max=Math.min(request.countryMax??request.countries,Math.floor((request.duration+request.flex)/request.minStay));
  // Enumerate every ordered distinct-country loop in the market's eligible
  // geography. No gateway price, discount hint, beam or request cap prunes it.
  const groups=request.selectedAreas.length?[request.selectedAreas]:Object.values(regionGroups);
  const seen=new Set();
  for(const areas of groups){
    const inside=new Set(areas);
    const choices=codes.filter(code=>inside.has(airport(code).area)||request.nearby&&request.selectedAreas.length);
    function extend(stops,countries){
      if(stops.length>=request.countries){
        const route=['BOS',...stops,'BOS'],key=route.join('/');
        if(!seen.has(key)){
          seen.add(key);
          const eligible=routeEligibility(route,request,market);
          if(eligible)evaluateRoute(route,eligible);
        }
      }
      if(stops.length===max)return;
      for(const code of choices){
        const {country,area}=airport(code);
        if(countries.has(country)||!stops.length&&!inside.has(area))continue;
        if(!inside.has(area)&&stops.some(stop=>!inside.has(airport(stop).area)))continue;
        // An outside prefix is only permitted in the existing nearby-region mode.
        extend([...stops,code],new Set([...countries,country]));
      }
    }
    if(max>=request.countries)extend([],new Set());
  }
  return {best,qualifying,routeOrders,feasibleRouteOrders,schedulesChecked};
}

export function validateResult(trip,scenario,now=referenceDate){
  const market=fixtureMarket(scenario);
  const request=criteria(scenario.details,now,{live:true});
  const areas=routeEligibility(trip.route,request,market);
  if(!areas||trip.legs.length!==trip.route.length-1||trip.status!=='quoted')return 'route eligibility';
  const legs=[];
  for(const [i,leg] of trip.legs.entries()){
    if(leg.from!==trip.route[i]||leg.to!==trip.route[i+1]||leg.mode!=='Flight')return 'incorrect leg';
    const actual=market.flightData(leg.from,leg.to,day(leg.depart));
    if(!actual||actual.depart!==leg.depart||actual.arrive!==leg.arrive)return 'incorrect dated flight';
    const destinations={ [leg.from]:airport(leg.from).place,[leg.to]:airport(leg.to).place };
    const duration=(utcTime(leg.arrive,leg.to,destinations)-utcTime(leg.depart,leg.from,destinations))/3_600_000;
    if(Math.abs(duration-leg.hours)>1e-8)return 'incorrect travel time';
    legs.push(actual);
  }
  if(!scheduleEligibility(legs,request,areas,now))return 'schedule eligibility';
  if (scenario.anchorDeals) {
    const offer = anchorOffer(legs, request, scenario.anchorDeals);
    const anchor = trip.anchorDeal;
    if (!offer || trip.total !== offer.total || !anchor || anchor.from !== 'BOS' ||
        anchor.to !== legs[0].to || anchor.depart !== day(legs[0].depart) ||
        anchor.price !== legs[0].rate.price || anchor.comparisonPrice !== offer.average ||
        anchor.discount !== Math.floor(offer.discount + 1e-9)) return 'incorrect anchor qualification';
    if (trip.legBookings?.length !== legs.length || legs.some((leg, index) => {
      const ticket = trip.legBookings[index];
      return ticket.from !== leg.from || ticket.to !== leg.to || ticket.total !== leg.rate.price ||
        trip.legs[index].price !== leg.rate.price || ticket.booking?.url !== 'https://www.google.com/travel/clk/f' ||
        ticket.booking?.fields?.u !== 'fixture';
    })) return 'incorrect ticket or handoff';
    return null;
  }
  const offers=availableOffers(market,legs,request,now).filter(offer=>offer.total===trip.total&&offer.separate===Boolean(trip.legBookings||trip.separateTickets));
  if(!offers.length)return 'price, seller, baggage or historical threshold';
  if(!trip.deal||!offers.some(offer=>Math.abs(offer.average-trip.deal.average)<1e-6&&
    Math.floor(offer.discount+1e-9)===trip.deal.discount&&offer.observations===trip.deal.observations))return 'incorrect discount evidence';
  if(trip.legBookings){
    if(trip.legBookings.length!==legs.length||trip.legBookings.reduce((sum,booking)=>sum+booking.total,0)!==trip.total||
      trip.legBookings.some((booking,i)=>booking.from!==legs[i].from||booking.to!==legs[i].to||booking.booking?.url!=='https://www.google.com/travel/clk/f'))return 'missing or incompatible ticket handoff';
  }else if(trip.booking?.url!=='https://www.google.com/travel/clk/f')return 'missing seller handoff';
  return null;
}
