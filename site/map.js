import { mapCenter, mapDots, mapWidth, overviewFrame, overviewGateways, overviewPan, overviewRegions } from './launch-art.js';

const land = ['#1c503c', '#194939', '#21523c', '#1b4e3c', '#22553e', '#1e4938', '#204d39'];
const lime = '#d4f876';
const nearbyGreen = '#97cda5';
const labelPositions = { France: [-.2, 46.5], Spain: [-3.7, 39.8], Portugal: [-8.35, 40.95] };
export const transportIcons = {
  Flight: 'M22 2c-1-1-3 0-4 1l-5 5-8-2-2 2 6 4-3 3H3l-1 1 4 2 2 4 1-1v-3l3-3 4 6 2-2-2-8 5-5c1-1 2-3 1-4Z',
  Train: 'M7 3h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm-2 5h14m-14 5h14m-11 5-3 3m11-3 3 3M8 15h.1m7.9 0h.1',
  Bus: 'M6 3h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM4 7h16M4 13h16m-12 2h.1m7.9 0h.1M7 19v3m10-3v3',
  Ferry: 'M3 14l9-4 9 4-3 5M6 19l-3-5m3-2 1-5h10l1 5M10 7V3h4v4M2 21q3 0 5-2 5 4 10 0 2 2 5 2',
};
const mapTransportIcons = {
  ...transportIcons,
  Bus: 'M3 16V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 1.5l2 4V16H3Zm0-5h18M9 5v6m6-6v6M5 16a2 2 0 1 0 4 0m6 0a2 2 0 1 0 4 0',
  Train: 'M6 16V7a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2Zm0-4h12M8 18l-2 3m10-3 2 3m-8-6h.1m3.9 0h.1',
};
const legIcons = Object.fromEntries(Object.entries(mapTransportIcons).map(([mode, path]) => [mode, new Path2D(path)]));
const canvas = document.querySelector('#route-map');
const ctx = canvas.getContext('2d');
const workspace = canvas.closest('.workspace');
const intro = document.querySelector('#launch-intro');
const zoomIn = document.querySelector('#zoom-in');
const zoomOut = document.querySelector('#zoom-out');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const overview = { lon: 0, lat: 12, spanX: 360, spanY: 160 };
const overviewDots = new Path2D();
for (const [x, y] of mapDots) {
  overviewDots.moveTo(x + 3.6, y);
  overviewDots.arc(x, y, 3.6, 0, 2 * Math.PI);
}
const overviewTile = document.createElement('canvas');
overviewTile.width = mapWidth;
overviewTile.height = 900;
const overviewCtx = overviewTile.getContext('2d');
overviewCtx.fillStyle = '#8bc3a0';
overviewCtx.fill(overviewDots);

const tile = document.createElement('canvas');
tile.width = tile.height = 5;
const tileCtx = tile.getContext('2d');
tileCtx.fillStyle = '#afd19b36';
tileCtx.beginPath();
tileCtx.arc(2.5, 2.5, .75, 0, 2 * Math.PI);
tileCtx.fill();
const dottedLand = ctx.createPattern(tile, 'repeat');
let camera = overview;
let destination = overview;
let cameraFrame;
let driftFrame;
let driftTime = 0;
let preview = null;
let highlightedDots = [];
let nearbyDots = [];
let nearbyStops = [];
let rippleProgress = 1;
let glow = 0;
let world = null;
let worldLoading = null;
let route = [];
let trip = null;
let places = {};
let zoom = 1;
let searching = false;
let scanProgress = 0;

function badge(message, x, y, maxWidth) {
  ctx.font = '650 13px system-ui, sans-serif';
  const w = ctx.measureText(message).width + 19;
  x = Math.max(6, Math.min(x, maxWidth - w - 6));
  ctx.shadowColor = '#061b1666';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#fbfaf4';
  ctx.beginPath();
  ctx.roundRect(x, y - 13, w, 26, 7);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#17382f';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, x + 9, y + 0.5);
}

function legLine(start, end, mode, gateway = false) {
  const [x, y] = start;
  const [toX, toY] = end;
  const bend = Math.min(gateway ? 95 : 32, Math.abs(toX - x) * .19 + 6);
  const midX = (x + toX) / 2;
  const midY = (y + toY - bend) / 2;
  const marker = Math.hypot(toX - x, toY - y) >= 85 ? legIcons[mode] : null;
  const groundMarker = mode === 'Bus' || mode === 'Train';
  ctx.save();
  if (marker) {
    const halfWidth = groundMarker ? 11 : 12;
    const halfHeight = groundMarker ? 10 : 12;
    ctx.beginPath();
    ctx.rect(0, 0, canvas.clientWidth, canvas.clientHeight);
    ctx.rect(midX - halfWidth, midY - halfHeight, 2 * halfWidth, 2 * halfHeight);
    ctx.clip('evenodd');
  }
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(midX, midY - bend / 2, toX, toY);
  ctx.lineCap = 'round';
  ctx.setLineDash(gateway ? [7, 5] : []);
  ctx.strokeStyle = lime;
  ctx.lineWidth = gateway ? 2.5 : 3.6;
  ctx.stroke();
  ctx.restore();
  if (!marker) return;
  ctx.save();
  ctx.translate(midX, midY);
  if (gateway) ctx.rotate(Math.atan2(toY - y, toX - x) + Math.PI / 4);
  ctx.translate(-9, -9);
  ctx.scale(.75, .75);
  ctx.strokeStyle = gateway ? lime : '#f4efcd';
  ctx.lineWidth = groundMarker ? 2.3 : 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(marker);
  ctx.restore();
}

function unwrap(lon, center) {
  return center + (((lon - center + 180) % 360 + 360) % 360) - 180;
}

function clipLine(start, end, width, height) {
  const delta = end.map((value, i) => value - start[i]);
  let enter = 0;
  let exit = 1;
  for (const [i, limit] of [width, height].entries()) {
    if (delta[i] === 0) {
      if (start[i] < 0 || start[i] > limit) return null;
      continue;
    }
    const first = -start[i] / delta[i];
    const last = (limit - start[i]) / delta[i];
    enter = Math.max(enter, Math.min(first, last));
    exit = Math.min(exit, Math.max(first, last));
    if (enter > exit) return null;
  }
  return [enter, exit].map(t => start.map((value, i) => value + t * delta[i]));
}

function gatewayLabel(message, [x, y], width, height) {
  ctx.font = '650 13px system-ui, sans-serif';
  const size = ctx.measureText(message).width + 19;
  const row = Math.max(20, Math.min(height - 100, y < 25 ? y + 22 : y - 20));
  const available = row < 105 ? Math.max(size + 12, width - 66) : width;
  const left = Math.max(6, Math.min(x - size / 2, available - size - 6));
  return { message, left, row, size };
}

function smooth(value) {
  const progress = Math.max(0, Math.min(1, value));
  return progress * progress * (3 - 2 * progress);
}

function viewFor(points) {
  if (!points.length) return overview;
  const xs = points.map(([lon]) => unwrap(lon, points[0][0]));
  const ys = points.map(([, lat]) => lat);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.max(...ys);
  const bottom = Math.min(...ys);
  return {
    lon: (left + right) / 2,
    lat: (top + bottom) / 2,
    spanX: right - left + 17,
    spanY: top - bottom + 12,
  };
}

function containsDot(outline, x, y) {
  let inside = false;
  let [previousX, previousY] = outline.at(-1);
  for (const [nextX, nextY] of outline) {
    if ((nextY > y) !== (previousY > y) &&
      x < nextX + (previousX - nextX) * (y - nextY) / (previousY - nextY)) inside = !inside;
    previousX = nextX;
    previousY = nextY;
  }
  return inside;
}

function dotsForRegion(region) {
  return (overviewRegions[region] ?? []).flatMap((outline) => {
    const dots = mapDots.filter(([x, y]) => containsDot(outline, x, y));
    if (!dots.length) return [];
    const centerX = dots.reduce((sum, [x]) => sum + x, 0) / dots.length;
    const centerY = dots.reduce((sum, [, y]) => sum + y, 0) / dots.length;
    const distances = dots.map(([x, y]) => Math.hypot(x - centerX, y - centerY));
    const reach = Math.max(1, ...distances);
    return dots.map(([x, y], i) => ({ x, y, delay: .66 * distances[i] / reach }));
  });
}

function dotsForGateway(code) {
  const center = overviewGateways[code];
  if (!center) return [];
  const [lon, lat] = center;
  return mapDots.map(([x, y]) => ({ x, y, distance: Math.hypot(x - lon, y - lat) }))
    .sort((a, b) => a.distance - b.distance).slice(0, 10)
    .map(({ x, y, distance }) => ({ x, y, delay: Math.min(.66, .35 + distance / 200) }));
}

function drawHighlightedDots(dots, color, opacity) {
  ctx.fillStyle = color;
  for (const { x, y, delay } of dots) {
    const reveal = smooth((rippleProgress - delay) / .26);
    if (!reveal) continue;
    const crest = Math.sin(Math.PI * reveal);
    ctx.globalAlpha = opacity * glow * (.87 * reveal + .13 * crest);
    ctx.beginPath();
    ctx.arc(x, y, 3.6 + 1.1 * crest, 0, 2 * Math.PI);
    ctx.fill();
  }
}

function drawOverview(width, height, opacity) {
  ctx.save();
  const bounds = workspace.getBoundingClientRect();
  const showSmallWorld = destination === overview && !workspace.classList.contains('world-overview');
  const frame = showSmallWorld ? overviewFrame(width, height) : overviewFrame(bounds.width, bounds.height);
  const scale = frame.scale * zoom * Math.min(1.65, overview.spanX / camera.spanX);
  const pan = unwrap(camera.lon, 0) * mapWidth / 360;
  ctx.translate(width / 2 - pan * scale, height * .48 + (camera.lat - overview.lat) * 5 * scale);
  ctx.scale(scale, scale);
  ctx.translate(-mapCenter.x, -mapCenter.y);
  ctx.globalAlpha = .25 * opacity;
  ctx.drawImage(overviewTile, 0, 0);
  if (glow > 0) {
    drawHighlightedDots(nearbyDots, nearbyGreen, opacity * .75);
    drawHighlightedDots(highlightedDots, lime, opacity * (searching && !reducedMotion.matches ? .4 : 1));
  }
  if (searching && !reducedMotion.matches) {
    const selected = Boolean(preview);
    const wave = scanProgress * 1.36 - .18;
    ctx.fillStyle = lime;
    for (const dot of selected ? highlightedDots : mapDots) {
      const [x, y] = selected ? [dot.x, dot.y] : dot;
      const position = selected ? dot.delay / .66 : x / mapWidth;
      const brightness = Math.max(0, 1 - Math.abs(position - wave) / .18);
      if (!brightness) continue;
      ctx.globalAlpha = opacity * brightness * .9;
      ctx.beginPath();
      ctx.arc(x, y, 3.6 + brightness * 1.5, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  ctx.restore();
}

function countryShape([name, color, lon, lat, rank, polygons]) {
  const path = new Path2D();
  let left = 180;
  let right = -180;
  let bottom = 90;
  let top = -90;
  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (let i = 0; i < ring.length; i++) {
        const [x, y] = ring[i];
        if (i === 0) path.moveTo(x, -y);
        else path.lineTo(x, -y);
        left = Math.min(left, x);
        right = Math.max(right, x);
        bottom = Math.min(bottom, y);
        top = Math.max(top, y);
      }
      path.closePath();
    }
  }
  return { name, lon, lat, rank, path, left, right, bottom, top, fill: land[(color - 1) % land.length] ?? land[0] };
}

function drawCountries(width, height, horizontalScale, scale, opacity) {
  const { lon, lat } = camera;
  const frame = width / (2 * horizontalScale);
  const north = lat + height * .48 / scale;
  const south = lat - height * .52 / scale;
  const offset = Math.round(lon / 360) * 360;
  const shifts = [offset];
  if (lon + frame > offset + 180) shifts.push(offset + 360);
  if (lon - frame < offset - 180) shifts.push(offset - 360);

  ctx.save();
  ctx.translate(width / 2 - lon * horizontalScale, height * .48 + lat * scale);
  ctx.scale(horizontalScale, scale);
  dottedLand.setTransform(new DOMMatrix([1 / horizontalScale, 0, 0, 1 / scale, 0, 0]));
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = '#8ebd8f82';
  ctx.lineWidth = .75 / scale;
  for (const shift of shifts) {
    const west = lon - frame - shift;
    const east = lon + frame - shift;
    ctx.save();
    ctx.translate(shift, 0);
    for (const country of world) {
      if (country.right < west || country.left > east || country.top < south || country.bottom > north) continue;
      ctx.fillStyle = country.fill;
      ctx.fill(country.path, 'evenodd');
      ctx.fillStyle = dottedLand;
      ctx.fill(country.path, 'evenodd');
      ctx.stroke(country.path);
    }
    ctx.restore();
  }
  ctx.restore();
}

function draw() {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const dpr = Math.min(devicePixelRatio, 2);
  const canvasWidth = Math.round(width * dpr);
  const canvasHeight = Math.round(height * dpr);
  if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const stops = route.slice(1, -1).map((code) => places[code][3]);
  const { lon: centerLon, lat: centerLat, spanX, spanY } = camera;
  const ratio = Math.cos(centerLat * Math.PI / 180);
  const scale = zoom * Math.min(width * .89 / (spanX * ratio), height * .8 / spanY);
  const projectX = (lon) => width / 2 + (lon - centerLon) * ratio * scale;
  const projectY = (lat) => height * .48 - (lat - centerLat) * scale;
  const project = ([lon, lat]) => [projectX(unwrap(lon, centerLon)), projectY(lat)];
  const detail = smooth((overview.spanX - spanX / zoom - 18) / 135);
  ctx.clearRect(0, 0, width, height);

  if (detail < 1 || !world) drawOverview(width, height, world ? 1 - detail : 1);
  if (world && detail > 0) drawCountries(width, height, ratio * scale, scale, detail);
  if (detail > 0 && nearbyStops.length) {
    ctx.save();
    ctx.globalAlpha = detail;
    ctx.fillStyle = nearbyGreen;
    for (const code of nearbyStops) {
      const [x, y] = project(places[code][3]);
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  }

  const dots = stops.map(project);
  const labelOpacity = smooth((135 - spanX) / 64);
  if (world && labelOpacity > 0) {
    const occupied = [];
    ctx.globalAlpha = labelOpacity;
    ctx.font = '650 11px system-ui, sans-serif';
    ctx.fillStyle = '#e2edb8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { name, lon, lat, rank } of world) {
      const [labelLon, labelLat] = labelPositions[name] ?? [lon, lat];
      const [x, y] = project([labelLon, labelLat]);
      if (rank > (width < 500 ? 3 : 4) || y < 25 || y > height - 90 ||
        dots.some(([dx, dy]) => Math.abs(dx - x) < 72 && Math.abs(dy - y) < 29)) continue;
      const label = name.toUpperCase();
      const half = ctx.measureText(label).width / 2 + 4;
      if (x - half < 8 || x + half > width - 8 ||
        occupied.some(([left, right, row]) => Math.abs(y - row) < 15 && x - half < right && x + half > left)) continue;
      occupied.push([x - half, x + half, y]);
      ctx.fillText(label, x, y);
    }
    ctx.globalAlpha = 1;
  }
  if (!dots.length) return;

  const first = dots[0];
  const last = dots.at(-1);
  const [homeLon, homeLat] = places.BOS[3];
  const homeAt = ([lon]) => [projectX(unwrap(homeLon, unwrap(lon, centerLon))), projectY(homeLat)];
  const inbound = clipLine(homeAt(stops[0]), first, width, height);
  const outbound = clipLine(last, homeAt(stops.at(-1)), width, height);
  if (inbound) legLine(...inbound, 'Flight', true);
  if (outbound) legLine(...outbound, 'Flight', true);
  for (let i = 1; i < dots.length; i++) legLine(dots[i - 1], dots[i], trip.legs[i].mode);

  const homePoints = [inbound?.[0], outbound?.[1]];
  const labels = homePoints.flatMap((point, i) => point
    ? [gatewayLabel(i ? 'To Boston' : 'From Boston', point, width, height)] : []);
  if (labels.length === 2) {
    const [a, b] = labels;
    if (Math.abs(a.row - b.row) < 29 && a.left < b.left + b.size + 4 && b.left < a.left + a.size + 4) {
      const midpoint = homePoints[0].map((value, i) => (value + homePoints[1][i]) / 2);
      labels.splice(0, 2, gatewayLabel('Boston', midpoint, width, height));
    }
  }
  for (const { message, left, row } of labels) badge(message, left, row, width);
  for (const point of homePoints) {
    if (!point || point[0] < 8 || point[0] > width - 8 || point[1] < 8 || point[1] > height - 8) continue;
    ctx.beginPath();
    ctx.arc(...point, 5, 0, 2 * Math.PI);
    ctx.fillStyle = '#0c2923';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = lime;
    ctx.stroke();
    break;
  }

  for (const [i, [x, y]] of dots.entries()) {
    if (x < -16 || x > width + 16 || y < -16 || y > height + 16) continue;
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#0c2923';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = lime;
    ctx.stroke();
    ctx.fillStyle = '#fbfaf4';
    ctx.font = '750 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(i + 1, x, y + 1);
    const arrival = Date.parse(trip.legs[i].arrive.slice(0, 10));
    const departure = Date.parse(trip.legs[i + 1].depart.slice(0, 10));
    const nights = (departure - arrival) / 86_400_000;
    const label = `${places[route[i + 1]][0]} · ${nights} ${nights === 1 ? 'night' : 'nights'}`;
    ctx.font = '650 13px system-ui, sans-serif';
    const labelWidth = ctx.measureText(label).width + 19;
    badge(label, x + 20 + labelWidth > width - 6 ? x - 20 - labelWidth : x + 20, y, width);
  }
}

function updateZoom(value) {
  zoom = Math.max(.8, Math.min(1.6, Math.round(value * 10) / 10));
  zoomIn.disabled = zoom >= 1.6;
  zoomOut.disabled = zoom <= .8;
  draw();
  syncDrift();
}

function syncDrift() {
  cancelAnimationFrame(driftFrame);
  if (destination !== overview || camera.spanX !== overview.spanX || zoom !== 1 ||
    (!searching && !workspace.classList.contains('world-overview')) ||
    !intro.hidden || document.hidden || reducedMotion.matches) return;

  if (searching) {
    const start = performance.now();
    function scan(now) {
      scanProgress = ((now - start) % 2400) / 2400;
      draw();
      driftFrame = requestAnimationFrame(scan);
    }
    driftFrame = requestAnimationFrame(scan);
    return;
  }
  if (preview) return;
  let previous = performance.now();
  function drift(now) {
    const elapsed = Math.max(0, Math.min(now - previous, 50));
    previous = now;
    driftTime += elapsed;
    camera = { ...overview, lon: idleLongitude() };
    draw();
    driftFrame = requestAnimationFrame(drift);
  }
  driftFrame = requestAnimationFrame(drift);
}

function idleLongitude() {
  return Math.sin(driftTime * 2 * Math.PI / 26000) * overviewPan * 360 / mapWidth;
}

function sameView(first, second) {
  return first === second || (first && second &&
    first.lon === second.lon && first.lat === second.lat && first.spanX === second.spanX && first.spanY === second.spanY);
}

function moveTo(view, highlight) {
  const key = highlight ? JSON.stringify([highlight.areas, highlight.nearby]) : null;
  if (sameView(view, destination) && key === preview) {
    draw();
    syncDrift();
    return;
  }

  cancelAnimationFrame(cameraFrame);
  cancelAnimationFrame(driftFrame);
  destination = view;
  preview = key;
  const from = camera;
  const target = view === overview ? { ...view, lon: idleLongitude() } : view;
  const endLon = unwrap(target.lon, from.lon);
  const moves = !sameView(from, target);
  const zoomingIn = moves && from.spanX === overview.spanX && view !== overview;
  const delay = zoomingIn ? 120 : 0;
  const duration = moves ? 1000 : 760;
  const initialGlow = glow;
  const initialRipple = rippleProgress;
  if (highlight) {
    highlightedDots = highlight.areas.flatMap(dotsForRegion);
    nearbyDots = highlight.nearby.flatMap(dotsForGateway);
  }
  const start = performance.now();

  function animate(now) {
    const elapsed = now - start;
    const progress = reducedMotion.matches ? 1 : Math.min(1, Math.max(0, (elapsed - delay) / duration));
    if (progress === 1) {
      glow = highlight ? 1 : 0;
      rippleProgress = 1;
      camera = target;
      draw();
      syncDrift();
      return;
    }
    if (highlight) {
      rippleProgress = moves ? Math.max(0, 2 * progress - 1) : progress;
      glow = 1;
    } else {
      rippleProgress = Math.min(1, initialRipple + Math.max(0, elapsed) / duration);
      glow = initialGlow * (1 - smooth(progress / .58));
    }
    const ease = smooth(progress);
    camera = progress === 0 ? from : {
      lon: from.lon + (endLon - from.lon) * ease,
      lat: from.lat + (view.lat - from.lat) * ease,
      spanX: from.spanX * (view.spanX / from.spanX) ** ease,
      spanY: from.spanY * (view.spanY / from.spanY) ** ease,
    };
    draw();
    cameraFrame = requestAnimationFrame(animate);
  }

  animate(start);
}

zoomIn.addEventListener('click', () => updateZoom(zoom + .2));
zoomOut.addEventListener('click', () => updateZoom(zoom - .2));
new ResizeObserver(draw).observe(canvas);
new MutationObserver(syncDrift).observe(intro, { attributes: true, attributeFilter: ['hidden'] });
window.addEventListener('load', syncDrift, { once: true });
document.addEventListener('visibilitychange', syncDrift);
reducedMotion.addEventListener('change', syncDrift);

function loadWorld() {
  if (world || worldLoading) return;
  worldLoading = fetch(new URL('./world.json', import.meta.url))
    .then((response) => response.ok ? response.json() : null)
    .then((data) => { world = data?.map(countryShape).sort((a, b) => a.rank - b.rank); draw(); })
    .catch(() => draw())
    .finally(() => { worldLoading = null; });
}

export function showRoute(selection, destinations, region, searched) {
  if (searched) loadWorld();
  trip = selection;
  route = selection?.route ?? [];
  places = destinations;
  const { label, codes, nearby } = region;
  nearbyStops = searched && !selection ? nearby : [];
  const visible = selection ? route.slice(1, -1) : [...codes, ...nearby];
  const positions = visible.map((code) => places[code]?.[3]).filter(Boolean);
  workspace.classList.toggle('world-overview', !searched);
  canvas.setAttribute('aria-label', selection
    ? `Map of ${route.map((code) => places[code][0]).join(' to ')}. Lines show planned connections.`
    : positions.length ? (searched ? `Map of ${label}. Select a trip to view its route.`
      : `World map. ${label} highlighted. Search to zoom in.`) +
        (nearby.length ? ` Nearby candidates: ${nearby.map((code) => places[code][1]).join(', ')}.` : '')
      : 'World map. Choose regions to highlight.');
  if (zoom !== 1) updateZoom(1);
  const view = viewFor(positions);
  const highlight = (!searched || searching) && region.areas.length ? region : null;
  moveTo(searched && !searching ? view : overview, highlight);
}

export function setMapSearching(active) {
  searching = active;
  workspace.classList.toggle('searching', active);
  scanProgress = 0;
  draw();
  syncDrift();
}
