import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { anchorMarket, cases, developmentSeeds, evaluationSeeds, generatedMarket } from './fixtures.mjs';

// Fixed before running either policy. A new evaluation needs a new cohort.
const masterSeed = 892721895;
const frozenInputs = [
  'anchor-discovery.mjs', 'discovery.mjs', 'planner.mjs', 'serpapi.mjs', 'fare-cache.mjs',
  'site/discoveries.js', 'benchmarks/affordability.mjs', 'benchmarks/fixtures.mjs',
  'benchmarks/exhaustive-reference.mjs', 'data/airports.json',
];
const frozenDigest = 'a50643610816f7f91abfab06b3013aaafffbf8c22b5208484c04c3b19b6e271c';
// The saved decision keeps the original digest. The replay also checks the
// current implementation with optional cross-search ticket reuse disabled.
const replayDigest = '210006f5484709e4f248ceec106087f1245ae83d4144ccbd94b647c78248b49f';
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function holdoutMarkets() {
  const sources = frozenInputs.map(path => [path, readFileSync(new URL('../' + path, import.meta.url), 'utf8')]);
  assert.equal(digest(sources), replayDigest, 'The replay policies, inventory or reference changed');
  const used = new Set([...developmentSeeds, ...evaluationSeeds]);
  const inventoryKey = ({ edges, regionRates, leads }) => digest({ edges, regionRates, leads });
  const inventories = new Set([...cases, ...[...used].map(generatedMarket)].map(inventoryKey));
  let state = masterSeed;
  function market(kind) {
    // Randomize the seed independently of the generator's seed % 10 scenario selector.
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const seed = 10 * (state % 429496729) + kind;
    assert.ok(!used.has(seed), 'Seed collision');
    used.add(seed);
    const scenario = generatedMarket(seed);
    const inventory = inventoryKey(scenario);
    assert.ok(!inventories.has(inventory), 'Duplicate fare inventory');
    inventories.add(inventory);
    return anchorMarket(scenario);
  }
  const primary = Array.from({ length: 200 }, (_, index) => market(index % 10));
  const fourCountry = Array.from({ length: 20 }, () => {
    const scenario = market(7);
    return { ...scenario, details: { ...scenario.details, countries: 4 } };
  });
  return { primary, fourCountry };
}

// Exact one-sided sign test. Prices are paired only where both searches succeeded.
function signProbability(wins, losses) {
  const n = wins + losses;
  let mass = 2 ** -n;
  let tail = 0;
  for (let i = 0; i <= n; i++) {
    if (i >= wins) tail += mass;
    mass *= (n - i) / (i + 1);
  }
  return Math.min(1, tail);
}

export function decide(primary, fourCountry) {
  const { anchor, affordable, affordableVsAnchor: paired } = primary[16];
  const probability = signProbability(paired.cheaper, paired.moreExpensive);
  const gates = {
    pairedPriceWins: probability < 0.05,
    moreExactMinima: affordable.optimalMarkets > anchor.optimalMarkets,
    preserveDiscovery: affordable.discovered >= anchor.discovered,
    preserveFourCountryDiscovery: fourCountry[16].affordable.discovered >= fourCountry[16].anchor.discovered,
  };
  return { masterSeed, frozenDigest, probability, gates,
    selected: Object.values(gates).every(Boolean) ? 'affordable' : 'anchor' };
}
