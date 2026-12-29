import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverTrips as original } from './baseline-discovery.mjs';
import { discoverTrips as adaptive } from './adaptive-discovery.mjs';
import { discoverTrips as hybrid } from './hybrid-discovery.mjs';
import { discoverTrips as progressive, airport } from '../discovery.mjs';
import { discoverAnchorTrips } from '../anchor-discovery.mjs';
import { discoverLiveTrips } from '../live-discovery.mjs';
import { affordable, priceOnly } from './affordability.mjs';
import { holdoutMarkets, decide } from './holdout.mjs';
import { createFareCache, fareKey } from '../fare-cache.mjs';
import { anchorMarket, cases, developmentSeeds, evaluationSeeds, generatedMarket, referenceDate, fixtureProvider } from './fixtures.mjs';
import { exhaustiveReference, validateResult } from './exhaustive-reference.mjs';
import { archivedReplay } from './archive-replay.mjs';

// Reject all network activity, independently of the fixture provider.
globalThis.fetch = () => { throw new Error('Network disabled in offline benchmark'); };
delete process.env.SERPAPI_API_KEY;
const progressiveOnly = process.argv.includes('--progressive');
const compareAffordability = process.argv.includes('--affordability');
const holdout = process.argv.includes('--holdout');
const anchorOnly = process.argv.includes('--anchor') || compareAffordability || holdout;
if ([progressiveOnly, process.argv.includes('--anchor'), compareAffordability, holdout].filter(Boolean).length > 1)
  throw new Error('Choose one benchmark mode');
const policies = holdout ? { anchor: discoverAnchorTrips, affordable }
  : compareAffordability ? { anchor: discoverAnchorTrips, affordable, priceOnly }
  : anchorOnly ? { anchor: discoverAnchorTrips } : progressiveOnly ? { hybrid, progressive } : { original, adaptive, hybrid };
const developmentOnly = process.argv.includes('--development-only');
const check = process.argv.includes('--check');
if ((check || holdout) && developmentOnly) throw new Error('This mode requires the full fixture suite');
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
    bestPrice:best?.total??null,bestDiscount:best?.anchorDeal?.discount??best?.deal?.discount??null,bestRoute:best?.route??null,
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
  const result=await engine(scenario.details,fixtureProvider(scenario,calls),referenceDate,cap,{audit,fareCache:cache,planningLimit:16});
  if(calls.length>cap)throw new Error('Benchmark request ceiling violated');
  const measurement = metrics(result,audit,calls,scenario,oracle);
  if (measurement.invalidResults) throw new Error(`Invalid itinerary in ${scenario.name} at ${cap} requests`);
  if (compareAffordability || holdout) {
    measurement.qualifiedAreas = new Set(result.trips.map(trip => trip.discoveryArea)).size;
    measurement.qualifiedCountries = [...new Set(result.trips.map(trip => trip.route.length - 2))];
  }
  if (progressiveOnly || anchorOnly) {
    measurement.offerKeys = result.trips.map(trip => JSON.stringify([trip.route, trip.total, trip.seller,
      trip.legs.map(leg => [leg.depart, leg.arrive, leg.flightNumbers]), Boolean(trip.legBookings)]));
    measurement.requestKeys = calls.map(parameters => fareKey(parameters));
    if (progressiveOnly) measurement.checkpoints = audit.checkpoints ?? [];
  }
  return measurement;
}
async function evaluate(scenarios, caps = [9,12,16]){
  const rows=[];
  for(const scenario of scenarios){
    const oracle=exhaustiveReference(scenario);
    const reference={bestPrice:oracle.best?.total??null,bestRoute:oracle.best?.route??null,
      bestDates:oracle.best?.dates??null,bestDiscount:oracle.best?.discount??null,qualifyingRoutes:oracle.qualifying.size,
      routeOrders:oracle.routeOrders,feasibleRoutes:oracle.feasibleRouteOrders,schedulesChecked:oracle.schedulesChecked};
    const previous = {};
    for(const cap of caps){
      const row={name:scenario.name,seed:scenario.seed??null,kind:scenario.kind??'targeted case',cap,reference};
      if (compareAffordability || holdout) row.countries = scenario.details.countries;
      for(const [name,engine] of Object.entries(policies))row[name]=await run(engine,scenario,cap,oracle);
      if (holdout) {
        // Compare actual dispatcher output with the frozen arms, including the
        // full provider request sequence and all dated offers, before aggregation.
        const expected = ['2', '2,3'].includes(String(row.countries))
          ? row.affordable : row.anchor;
        const routed = await run(discoverLiveTrips, scenario, cap, oracle);
        assert.deepEqual(routed, expected, `Routing mismatch for ${row.name} at ${cap} requests`);
        delete routed.requestKeys;
        row.routed = routed;
      }
      if (progressiveOnly || anchorOnly) {
        for (const name of anchorOnly ? Object.keys(policies) : ['progressive']) {
          const current = row[name];
          const prior = previous[name];
          current.prefixPreserved = !prior || prior.requests.every((key,index) => current.requestKeys[index] === key);
          current.lostOffers = prior ? prior.offers.filter(key => !current.offerKeys.includes(key)).length : 0;
          previous[name] = { requests: current.requestKeys, offers: current.offerKeys };
          if (!current.prefixPreserved || current.lostOffers) throw new Error(`${name} lost prior work in ${row.name} at ${cap}`);
        }
        for (const name of Object.keys(policies)) delete row[name].requestKeys;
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
      ...(holdout ? { affordableVsAnchor: comparison(subset, 'anchor', 'affordable'),
        routed: aggregate(subset, 'routed'), routedVsAnchor: comparison(subset, 'anchor', 'routed') } :
        compareAffordability ? { affordableVsAnchor: comparison(subset, 'anchor', 'affordable'),
        affordableVsPriceOnly: comparison(subset, 'priceOnly', 'affordable') } :
        anchorOnly ? {} : progressiveOnly ? { progressiveVsHybrid:comparison(subset,'hybrid','progressive') } : { hybridVsOriginal:comparison(subset,'original'),hybridVsAdaptive:comparison(subset,'adaptive') })}];}));
}
const fixtures = scenarios => anchorOnly ? scenarios.map(anchorMarket) : scenarios;
const fresh = holdout ? holdoutMarkets() : null;
const targeted = holdout ? [] : await evaluate(fixtures(cases));
const development = holdout ? [] : await evaluate(fixtures(developmentSeeds.map(generatedMarket)));
const regressionMarkets = holdout || developmentOnly ? [] : fixtures(evaluationSeeds.map(generatedMarket));
const heldOut = await evaluate(fresh?.primary ?? regressionMarkets);
// The regression cohort has no exact four-country requests. Change only the
// requested count on the existing five-country markets, outside the main totals.
const fourCountry = holdout ? await evaluate(fresh.fourCountry) : compareAffordability ? await evaluate(regressionMarkets
  .filter(scenario => scenario.details.countries === 5)
  .map(scenario => ({ ...scenario, details: { ...scenario.details, countries: 4 } })), [16]) : [];
let archive=null;
let reuse=null;
if(!developmentOnly && !check && !anchorOnly){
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
if(!developmentOnly && !holdout){
  const selected=fixtures(cases).find(s=>s.name.includes('broadly discounted'));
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
if (holdout) {
  results.seeds = { heldOut: fresh.primary.map(market => market.seed), fourCountry: fresh.fourCountry.map(market => market.seed) };
  results.fourCountry = fourCountry;
  summary.fourCountry = summarize(fourCountry);
  results.decision = decide(summary.heldOut, summary.fourCountry);
  delete summary.targeted;
  delete summary.development;
}
if (compareAffordability) {
  // Preserve the historical output schema for the frozen reports only.
  results.seeds.regression = results.seeds.heldOut;
  delete results.seeds.heldOut;
  results.regression = results.heldOut;
  delete results.heldOut;
  summary.regression = summary.heldOut;
  delete summary.heldOut;
  results.fourCountry = fourCountry;
  results.byCountryCount = Object.fromEntries([2, '2,3', 3, 4, 5].map(count => {
    const rows = [...heldOut, ...fourCountry].filter(row => row.cap === 16 && String(row.countries) === String(count));
    return [count, Object.fromEntries(Object.keys(policies).map(name => [name, aggregate(rows, name)]))];
  }));
}
const filename = holdout ? 'results-holdout.json'
  : compareAffordability ? (developmentOnly ? 'development-affordability.json' : 'results-affordability.json')
  : anchorOnly ? (developmentOnly ? 'development-anchor.json' : 'results-anchor.json')
  : progressiveOnly ? 'results-progressive.json' : developmentOnly ? 'development-results.json' : 'results.json';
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
  for (const cohort of ['targeted', 'development', compareAffordability ? 'regression' : 'heldOut']) {
    compareRecorded(results[cohort], baseline[cohort], cohort);
  }
  compareRecorded(reuse, baseline.reuse, 'reuse');
  compareRecorded(summary, baseline.summary, 'summary');
  if (holdout) {
    compareRecorded(results.seeds, baseline.seeds, 'seeds');
    compareRecorded(fourCountry, baseline.fourCountry, 'fourCountry');
    compareRecorded(results.decision, baseline.decision, 'decision');
  }
  if (compareAffordability) {
    compareRecorded(fourCountry, baseline.fourCountry, 'fourCountry');
    compareRecorded(results.byCountryCount, baseline.byCountryCount, 'byCountryCount');
  }
  const count = targeted.length + development.length + heldOut.length + (holdout ? fourCountry.length : 0);
  console.log(`Matched ${filename}: ${count} market/budget pairs${holdout ? ' and live routing' : ' and cache reuse'}. No archive read.`);
  if (holdout) console.log(JSON.stringify({ routed: summary.heldOut[16].routed, paired: summary.heldOut[16].routedVsAnchor,
    fourCountry: summary.fourCountry[16].routed.discovered }));
} else {
  await writeFile(join(outputDirectory, filename),JSON.stringify(results,null,2)+'\n');
}
if(!check && !developmentOnly){
  const headers=['cohort','name','seed','kind','cap','oracle_best','oracle_qualifying_routes'];
  for(const name of Object.keys(policies))headers.push(...['best_price','gap_percent','qualifying_routes','missed_deals','requests','areas','countries','discovered_areas','invalid'].map(field=>name+'_'+field));
  if (holdout) headers.push('countries_requested', 'affordable_minus_anchor');
  else if (compareAffordability) headers.push('countries_requested', 'affordable_minus_anchor', 'affordable_minus_price_only');
  else if (anchorOnly) headers.push('prefix_preserved', 'lost_prior_offers');
  else headers.push(...(progressiveOnly ? ['progressive_minus_hybrid','progressive_lost_hybrid_deal','prefix_preserved','lost_prior_offers'] : ['hybrid_minus_original','hybrid_minus_adaptive','hybrid_lost_original_deal','hybrid_lost_adaptive_deal']));
  const csv=[headers];
  for(const [cohort,rows] of Object.entries({targeted,development,heldOut,fourCountry}))for(const row of rows){
    const values=[compareAffordability && cohort === 'heldOut' ? 'regression' : cohort,row.name,row.seed,row.kind,row.cap,row.reference.bestPrice,row.reference.qualifyingRoutes];
    for(const name of Object.keys(policies)){const m=row[name];values.push(m.bestPrice,m.optimalityGap===null?null:m.optimalityGap*100,m.qualifyingRoutes,m.missedDeals,m.requests,m.investigatedAreas,m.investigatedCountries,m.discoveredAreas,m.invalidResults);}
    if (compareAffordability || holdout) {
      const baselines = holdout ? ['anchor'] : ['anchor', 'priceOnly'];
      values.push(String(row.countries), ...baselines.map(name =>
        row.affordable.bestPrice === null || row[name].bestPrice === null ? null : row.affordable.bestPrice - row[name].bestPrice));
    } else if (anchorOnly) values.push(row.anchor.prefixPreserved, row.anchor.lostOffers);
    else if (progressiveOnly) values.push(row.progressive.bestPrice!==null&&row.hybrid.bestPrice!==null?row.progressive.bestPrice-row.hybrid.bestPrice:null,
      row.progressive.bestPrice===null&&row.hybrid.bestPrice!==null,row.progressive.prefixPreserved,row.progressive.lostOffers);
    else {
      for(const name of ['original','adaptive'])values.push(row.hybrid.bestPrice!==null&&row[name].bestPrice!==null?row.hybrid.bestPrice-row[name].bestPrice:null);
      for(const name of ['original','adaptive'])values.push(row.hybrid.bestPrice===null&&row[name].bestPrice!==null);
    }
    csv.push(values);
  }
  const escape=value=>value===null||value===undefined?'':('"'+String(value).replaceAll('"','""')+'"');
  const csvName = holdout ? 'paired-markets-holdout.csv' : compareAffordability ? 'paired-markets-affordability.csv' : anchorOnly ? 'paired-markets-anchor.csv'
    : progressiveOnly ? 'paired-markets-progressive.csv' : 'paired-markets.csv';
  await writeFile(join(outputDirectory, csvName),csv.map(row=>row.map(escape).join(',')).join('\n')+'\n');
}
function compact(cohort){
  return Object.fromEntries(Object.entries(cohort).map(([cap,group])=>[cap,Object.fromEntries(Object.entries(group).map(([name,value])=>[name,name.includes('Vs')?{paired:value.paired,moreExpensive:value.moreExpensive,cheaper:value.cheaper,lost:value.lostDeal,gained:value.gainedDeal,worst:value.worstRegression}:value]))]));
}
if (!check && holdout) console.log(JSON.stringify({ decision: results.decision, heldOut: compact(summary.heldOut), fourCountry: compact(summary.fourCountry) }, null, 2));
if (!check && !holdout) console.log(JSON.stringify({development:compact(summary.development),
  ...(compareAffordability ? { regression: compact(summary.regression) } : { heldOut: developmentOnly ? undefined : compact(summary.heldOut) }),
  named:targeted.filter(row=>(row.name==='missing return calendar'&&row.cap===12)||(row.name.includes('five countries')&&row.cap===16)).map(row=>({name:row.name,cap:row.cap,reference:row.reference.bestPrice,original:row.original?.bestPrice,adaptive:row.adaptive?.bestPrice,hybrid:row.hybrid?.bestPrice,progressive:row.progressive?.bestPrice,anchor:row.anchor?.bestPrice}))},null,2));
