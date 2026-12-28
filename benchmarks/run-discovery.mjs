import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverTrips as original } from './baseline-discovery.mjs';
import { discoverTrips as adaptive } from './adaptive-discovery.mjs';
import { discoverTrips as hybrid } from './hybrid-discovery.mjs';
import { discoverTrips as progressive, airport } from '../discovery.mjs';
import { createFareCache, fareKey } from '../fare-cache.mjs';
import { cases, developmentSeeds, evaluationSeeds, generatedMarket, referenceDate, fixtureProvider } from './fixtures.mjs';
import { exhaustiveReference, validateResult } from './exhaustive-reference.mjs';
import { archivedReplay } from './archive-replay.mjs';

// Reject all network activity, independently of the fixture provider.
globalThis.fetch = () => { throw new Error('Network disabled in offline benchmark'); };
delete process.env.SERPAPI_API_KEY;
const progressiveOnly = process.argv.includes('--progressive');
const policies = progressiveOnly ? { hybrid, progressive } : { original, adaptive, hybrid };
const developmentOnly = process.argv.includes('--development-only');
const check = process.argv.includes('--check');
if (check && developmentOnly) throw new Error('--check requires the full fixture suite');
const outputArgument = process.argv.find(arg => arg.startsWith('--output-dir='));
const outputDirectory = outputArgument ? resolve(outputArgument.slice('--output-dir='.length)) : fileURLToPath(new URL('.', import.meta.url));
if (!check) await mkdir(outputDirectory, { recursive: true });

function metrics(result, audit, calls, scenario, oracle) {
  const invalid = [];
  const valid = [];
  for (const trip of result.trips) {
    const reason = scenario ? validateResult(trip,scenario) : null;
    const key = trip.route.join('/');
    if (reason || oracle && (!oracle.qualifying.has(key) || trip.total < oracle.best.total))
      invalid.push({route:trip.route,total:trip.total,reason:reason??'outside exhaustive reference'});
    else valid.push(trip);
  }
  const routeOrders = new Set(valid.map(trip=>trip.route.join('/')));
  const dates = new Set(valid.map(trip=>trip.legs.map(leg=>leg.from+'-'+leg.to+':'+leg.depart.slice(0,10)).join('|')));
  const investigated = audit.rankedRoutes?.filter(route => route.investigated) ?? [];
  const ordered = investigated.slice().sort((a,b)=>(a.selectionOrder??0)-(b.selectionOrder??0));
  const areas = new Set(investigated.map(route=>airport(route.route[1])?.area));
  const visitedCountries = new Set(investigated.flatMap(route=>route.route.slice(1,-1).map(code=>airport(code)?.country)));
  const best = valid.reduce((value,trip)=>!value||trip.total<value.total?trip:value,null);
  return {requests:calls.length,reused:result.reusedRequests??0,qualifyingRoutes:routeOrders.size,qualifyingDatedRoutes:dates.size,qualifyingOptions:valid.length,
    bestPrice:best?.total??null,bestDiscount:best?.deal?.discount??null,bestRoute:best?.route??null,
    optimalityGap:best&&oracle?.best?(best.total-oracle.best.total)/oracle.best.total:null,
    missedDeals:oracle?oracle.qualifying.size-routeOrders.size:null,
    verifiedQuotes:result.verifiedQuotes??0,investigatedRoutes:investigated.length,investigatedAreas:areas.size,
    investigatedCountries:visitedCountries.size,discoveredAreas:audit.coveredAreas?.length??0,routesRanked:audit.rankedRoutes?.length??0,invalidResults:invalid.length,invalid,
    firstRoute:ordered[0]?.route??null,routeOrder:ordered.map(route=>route.route),
    stages:Object.fromEntries(['discovery','calendar','flight','seller'].map(stage=>[stage,calls.filter(p=>
      (p.engine==='google_flights_calendar'?'calendar':p.engine?'discovery':p.booking_token?'seller':'flight')===stage).length]))};
}

async function run(engine,scenario,cap,oracle,cache){
  const calls=[],audit={};
  const result=await engine(scenario.details,fixtureProvider(scenario,calls),referenceDate,cap,{audit,fareCache:cache});
  if(calls.length>cap)throw new Error('Benchmark request ceiling violated');
  const measurement = metrics(result,audit,calls,scenario,oracle);
  if (measurement.invalidResults) throw new Error(`Invalid itinerary in ${scenario.name} at ${cap} requests`);
  if (progressiveOnly) {
    measurement.offerKeys = result.trips.map(trip => JSON.stringify([trip.route, trip.total, trip.seller,
      trip.legs.map(leg => [leg.depart, leg.arrive, leg.flightNumbers]), Boolean(trip.legBookings)]));
    measurement.requestKeys = calls.map(parameters => fareKey(parameters));
    measurement.checkpoints = audit.checkpoints ?? [];
  }
  return measurement;
}
async function evaluate(scenarios){
  const rows=[];
  for(const scenario of scenarios){
    const oracle=exhaustiveReference(scenario);
    const reference={bestPrice:oracle.best?.total??null,bestRoute:oracle.best?.route??null,
      bestDates:oracle.best?.dates??null,bestDiscount:oracle.best?.discount??null,qualifyingRoutes:oracle.qualifying.size,
      routeOrders:oracle.routeOrders,feasibleRoutes:oracle.feasibleRouteOrders,schedulesChecked:oracle.schedulesChecked};
    let previous;
    for(const cap of [9,12,16]){
      const row={name:scenario.name,seed:scenario.seed??null,kind:scenario.kind??'targeted case',cap,reference};
      for(const [name,engine] of Object.entries(policies))row[name]=await run(engine,scenario,cap,oracle);
      if (progressiveOnly) {
        row.progressive.prefixPreserved = !previous || previous.requests.every((key,index) => row.progressive.requestKeys[index] === key);
        row.progressive.lostOffers = previous ? previous.offers.filter(key => !row.progressive.offerKeys.includes(key)).length : 0;
        previous = { requests: row.progressive.requestKeys, offers: row.progressive.offerKeys };
        for (const name of Object.keys(policies)) delete row[name].requestKeys;
        if (!row.progressive.prefixPreserved || row.progressive.lostOffers) throw new Error(`Progressive search lost prior work in ${row.name} at ${cap}`);
      }
      rows.push(row);
    }
  }
  return rows;
}
function quantile(values,p){
  if(!values.length)return null;
  const sorted=values.slice().sort((a,b)=>a-b);
  return sorted[Math.ceil(sorted.length*p)-1];
}
function aggregate(rows,key){
  const data=rows.map(row=>row[key]);
  const qualified=rows.filter(row=>row.reference.bestPrice!==null);
  const found=qualified.filter(row=>row[key].bestPrice!==null);
  const gaps=found.map(row=>row[key].optimalityGap);
  const sum=(field)=>data.reduce((total,r)=>total+(r[field]??0),0);
  const requests=sum('requests');
  return {markets:rows.length,oracleMarkets:qualified.length,discovered:found.length,discoveryRate:qualified.length?found.length/qualified.length:null,
    missedMarkets:qualified.length-found.length,optimalMarkets:gaps.filter(gap=>gap===0).length,optimalityGapMean:gaps.length?gaps.reduce((a,b)=>a+b,0)/gaps.length:null,
    optimalityGapMedian:quantile(gaps,.5),optimalityGapP90:quantile(gaps,.9),optimalityGapMax:gaps.length?Math.max(...gaps):null,
    qualifyingRoutes:sum('qualifyingRoutes'),missedDeals:sum('missedDeals'),requests,requestsPerMarket:rows.length?requests/rows.length:null,
    qualifyingPer100Requests:requests?sum('qualifyingRoutes')*100/requests:null,verifiedQuotes:sum('verifiedQuotes'),
    meanInvestigatedAreas:rows.length?sum('investigatedAreas')/rows.length:null,meanInvestigatedCountries:rows.length?sum('investigatedCountries')/rows.length:null,meanDiscoveredAreas:rows.length?sum('discoveredAreas')/rows.length:null,
    invalidResults:sum('invalidResults')};
}
function comparison(rows,baseline,candidate='hybrid'){
  const paired=rows.filter(row=>row[baseline].bestPrice!==null&&row[candidate].bestPrice!==null);
  const worse=paired.filter(row=>row[candidate].bestPrice>row[baseline].bestPrice);
  const cheaper=paired.filter(row=>row[candidate].bestPrice<row[baseline].bestPrice);
  const regressions=worse.map(row=>({name:row.name,seed:row.seed,kind:row.kind,cap:row.cap,reference:row.reference.bestPrice,
    baseline:row[baseline].bestPrice,[candidate]:row[candidate].bestPrice,difference:row[candidate].bestPrice-row[baseline].bestPrice}));
  return {paired:paired.length,cheaper:cheaper.length,ties:paired.length-worse.length-cheaper.length,moreExpensive:worse.length,
    lostDeal:rows.filter(row=>row[baseline].bestPrice!==null&&row[candidate].bestPrice===null).length,
    gainedDeal:rows.filter(row=>row[baseline].bestPrice===null&&row[candidate].bestPrice!==null).length,
    meanPairedPriceDifference:paired.length?paired.reduce((sum,row)=>sum+row[candidate].bestPrice-row[baseline].bestPrice,0)/paired.length:null,
    worstRegression:regressions.length?Math.max(...regressions.map(r=>r.difference)):0,regressions};
}
function summarize(rows){
  return Object.fromEntries([9,12,16].map(cap=>{const subset=rows.filter(row=>row.cap===cap);
    return [cap,{...Object.fromEntries(Object.keys(policies).map(name=>[name,aggregate(subset,name)])),
      ...(progressiveOnly ? { progressiveVsHybrid:comparison(subset,'hybrid','progressive') } : { hybridVsOriginal:comparison(subset,'original'),hybridVsAdaptive:comparison(subset,'adaptive') })}];}));
}
const targeted=await evaluate(cases);
const development=await evaluate(developmentSeeds.map(generatedMarket));
const heldOut=developmentOnly?[]:await evaluate(evaluationSeeds.map(generatedMarket));
let archive=null;
let reuse=null;
if(!developmentOnly && !check){
  try{
    const saved=await archivedReplay('.fare-usage/discovery/experiments');
    const output={};
    for(const [name,engine] of Object.entries(policies)){
      const calls=[],misses=[],audit={};
      const result=await engine(saved.details,saved.provider(calls,misses),saved.now,16,{seed:saved.seed,seedAreas:saved.seedAreas,audit});
      output[name]={...metrics(result,audit,calls),archiveMisses:misses.length};
    }
    archive={...output,observedOutcome:saved.observedOutcome,limitations:saved.limitations};
  }catch(error){archive={unavailable:error.message};}
}
if(!developmentOnly){
  const selected=cases.find(s=>s.name.includes('broadly discounted'));
  const wider={...selected,details:{...selected.details,duration:16}};
  const narrower={...selected,details:{...selected.details,duration:14}};
  reuse={};
  for(const [name,engine] of Object.entries(policies)){
    const cache=createFareCache({clock:()=>0});
    reuse[name]=[await run(engine,wider,16,exhaustiveReference(wider),cache),await run(engine,narrower,16,exhaustiveReference(narrower),cache)];
    for (const measurement of reuse[name]) delete measurement.requestKeys;
  }
}
const summary={targeted:summarize(targeted),development:summarize(development),heldOut:summarize(heldOut)};
const results={offline:true,progressive:progressiveOnly,seeds:{development:developmentSeeds,heldOut:evaluationSeeds},summary,targeted,development,heldOut,archive,reuse};
const filename = progressiveOnly ? 'results-progressive.json' : developmentOnly ? 'development-results.json' : 'results.json';
if (check) {
  // Compare recorded metrics, allowing additional audit fields in newer checkpoint traces.
  const baseline = JSON.parse(await readFile(new URL(filename, import.meta.url), 'utf8'));
  // Local arrival clocks can change with the runtime's time-zone database.
  // validateResult checks exact flight times and elapsed hours against the fixture.
  // Within a run, progressive retention still compares the full offer keys.
  function datedOffer(key) {
    const [route, total, seller, legs, separate] = JSON.parse(key);
    return [route, total, seller, legs.map(([depart, arrive, flights]) =>
      [depart, arrive.slice(0, 10), flights]), separate];
  }
  function compareRecorded(actual, expected, path) {
    if (path.endsWith('.offerKeys')) {
      assert.deepEqual(actual.map(datedOffer), expected.map(datedOffer), path);
    } else if (Array.isArray(expected)) {
      assert.equal(actual.length, expected.length, path);
      expected.forEach((item, i) => compareRecorded(actual[i], item, `${path}[${i}]`));
    } else if (expected && typeof expected === 'object') {
      for (const [key, value] of Object.entries(expected)) compareRecorded(actual[key], value, `${path}.${key}`);
    } else {
      assert.equal(actual, expected, `${path}: expected ${expected}, got ${actual}`);
    }
  }
  for (const cohort of ['targeted', 'development', 'heldOut']) {
    compareRecorded(results[cohort], baseline[cohort], cohort);
  }
  compareRecorded(reuse, baseline.reuse, 'reuse');
  compareRecorded(summary, baseline.summary, 'summary');
  console.log(`Matched ${filename}: ${targeted.length + development.length + heldOut.length} market/budget pairs and cache reuse. No archive read.`);
} else {
  await writeFile(join(outputDirectory, filename),JSON.stringify(results,null,2)+'\n');
}
if(!check && !developmentOnly){
  const headers=['cohort','name','seed','kind','cap','oracle_best','oracle_qualifying_routes'];
  for(const name of Object.keys(policies))headers.push(...['best_price','gap_percent','qualifying_routes','missed_deals','requests','areas','countries','discovered_areas','invalid'].map(field=>name+'_'+field));
  headers.push(...(progressiveOnly ? ['progressive_minus_hybrid','progressive_lost_hybrid_deal','prefix_preserved','lost_prior_offers'] : ['hybrid_minus_original','hybrid_minus_adaptive','hybrid_lost_original_deal','hybrid_lost_adaptive_deal']));
  const csv=[headers];
  for(const [cohort,rows] of Object.entries({targeted,development,heldOut}))for(const row of rows){
    const values=[cohort,row.name,row.seed,row.kind,row.cap,row.reference.bestPrice,row.reference.qualifyingRoutes];
    for(const name of Object.keys(policies)){const m=row[name];values.push(m.bestPrice,m.optimalityGap===null?null:m.optimalityGap*100,m.qualifyingRoutes,m.missedDeals,m.requests,m.investigatedAreas,m.investigatedCountries,m.discoveredAreas,m.invalidResults);}
    if (progressiveOnly) values.push(row.progressive.bestPrice!==null&&row.hybrid.bestPrice!==null?row.progressive.bestPrice-row.hybrid.bestPrice:null,
      row.progressive.bestPrice===null&&row.hybrid.bestPrice!==null,row.progressive.prefixPreserved,row.progressive.lostOffers);
    else {
      for(const name of ['original','adaptive'])values.push(row.hybrid.bestPrice!==null&&row[name].bestPrice!==null?row.hybrid.bestPrice-row[name].bestPrice:null);
      for(const name of ['original','adaptive'])values.push(row.hybrid.bestPrice===null&&row[name].bestPrice!==null);
    }
    csv.push(values);
  }
  const escape=value=>value===null||value===undefined?'':('"'+String(value).replaceAll('"','""')+'"');
  await writeFile(join(outputDirectory, progressiveOnly ? 'paired-markets-progressive.csv' : 'paired-markets.csv'),csv.map(row=>row.map(escape).join(',')).join('\n')+'\n');
}
function compact(cohort){
  return Object.fromEntries(Object.entries(cohort).map(([cap,group])=>[cap,Object.fromEntries(Object.entries(group).map(([name,value])=>[name,name.includes('Vs')?{paired:value.paired,moreExpensive:value.moreExpensive,cheaper:value.cheaper,lost:value.lostDeal,gained:value.gainedDeal,worst:value.worstRegression}:value]))]));
}
if (!check) console.log(JSON.stringify({development:compact(summary.development),heldOut:developmentOnly?undefined:compact(summary.heldOut),
  named:targeted.filter(row=>(row.name==='missing return calendar'&&row.cap===12)||(row.name.includes('five countries')&&row.cap===16)).map(row=>({name:row.name,cap:row.cap,reference:row.reference.bestPrice,original:row.original?.bestPrice,adaptive:row.adaptive?.bestPrice,hybrid:row.hybrid.bestPrice,progressive:row.progressive?.bestPrice}))},null,2));
