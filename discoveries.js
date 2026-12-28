export function travelMinutes(trip) {
  return Math.round(trip.legs.reduce((hours, leg) => hours + leg.hours, 0) * 60);
}

// The same value calculation is used for estimated candidates and completed trips.
export function valueScore(total, price, comparison, hours) {
  const savings = comparison > 0 ? Math.max(0, comparison - price) : 0;
  return total + hours * 2 - (savings ? savings * .45 + savings / comparison * 200 : 0);
}

function score(trip) {
  return valueScore(trip.total, trip.anchorDeal?.price, trip.anchorDeal?.comparisonPrice, travelMinutes(trip) / 60);
}

function routeKey(trip) {
  const forward = trip.route.join('/');
  const reverse = trip.route.slice().reverse().join('/');
  return forward < reverse ? forward : reverse;
}

const comparePrice = (a, b) => a.total - b.total;
const comparisons = {
  price: comparePrice,
  time: (a, b) => travelMinutes(a) - travelMinutes(b) || comparePrice(a, b),
  discount: (a, b) => (b.anchorDeal?.discount ?? 0) - (a.anchorDeal?.discount ?? 0) || comparePrice(a, b),
  best: (a, b) => score(a) - score(b) || comparePrice(a, b),
};

export function rankDiscoveries(trips, sort = 'best', worldwide = true) {
  const byRoute = new Map();
  for (const trip of trips) {
    const key = routeKey(trip);
    if (!byRoute.has(key)) byRoute.set(key, []);
    byRoute.get(key).push(trip);
  }
  const groups = [...byRoute.values()];
  for (const options of groups) options.sort(comparisons[sort]);
  groups.sort(([a], [b]) => comparisons[sort](a, b));
  if (sort !== 'best' || !groups.length) return groups;

  // Keep the cheapest offer visible even if a different direction scores better.
  const cheapest = trips.reduce((a, b) => a.total <= b.total ? a : b);
  const cheapestGroup = byRoute.get(routeKey(cheapest));
  cheapestGroup.splice(cheapestGroup.indexOf(cheapest), 1);
  cheapestGroup.unshift(cheapest);
  const selected = [];
  const counts = new Map();
  const visited = new Set();
  while (groups.length && selected.length < 5) {
    const reserved = selected.length === 4 ? groups.indexOf(cheapestGroup) : -1;
    if (reserved !== -1) {
      selected.push(...groups.splice(reserved, 1));
      break;
    }
    let best = 0;
    let lowest = Infinity;
    for (const [index, [trip]] of groups.entries()) {
      const repeats = worldwide ? counts.get(trip.discoveryArea) ?? 0 : 0;
      const overlap = trip.route.slice(1, -1).some(code => visited.has(code));
      const penalty = Math.min(320, 100 + trip.total * .5);
      const priority = score(trip) + (repeats + Number(overlap)) * penalty;
      if (priority < lowest) {
        lowest = priority;
        best = index;
      }
    }
    const [group] = groups.splice(best, 1);
    const [trip] = group;
    selected.push(group);
    counts.set(trip.discoveryArea, (counts.get(trip.discoveryArea) ?? 0) + 1);
    for (const code of trip.route.slice(1, -1)) visited.add(code);
  }
  return [...selected, ...groups];
}
