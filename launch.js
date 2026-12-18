import { mapCenter, mapDots, mapWidth, overviewFrame } from './launch-art.js';

const lime = '#d4f876';
const markers = [[525, 316], [884, 357], [1560, 423]];
const mapHeight = 900;
const waveWindow = .32;
const glowThreshold = .025;

function ease(value) {
  const progress = Math.max(0, Math.min(1, value));
  return progress * progress * (3 - 2 * progress);
}

function drawCircle(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
}

function drawLabel(ctx, text, x, y, progress) {
  ctx.save();
  ctx.globalAlpha = progress;
  ctx.fillStyle = '#f7f7e9';
  ctx.fillText(text, x, y + 22 * (1 - progress));
  ctx.restore();
}

function addDot(batches, { x, y }, radius, opacity, color) {
  radius = Math.round(radius * 10) / 10;
  opacity = Math.round(opacity * 64) / 64;
  if (!opacity) return;
  const key = `${color}/${radius}/${opacity}`;
  if (!batches.has(key)) batches.set(key, { path: new Path2D(), color, opacity });
  const { path } = batches.get(key);
  path.moveTo(x + radius, y);
  path.arc(x, y, radius, 0, 2 * Math.PI);
}

function fillDots(ctx, batches) {
  for (const { path, color, opacity } of batches.values()) {
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity;
    ctx.fill(path);
  }
}

function prepareMap(density) {
  const base = document.createElement('canvas');
  const reveal = document.createElement('canvas');
  for (const layer of [base, reveal]) {
    layer.width = Math.round(mapWidth * density);
    layer.height = Math.round(mapHeight * density);
  }
  const baseCtx = base.getContext('2d');
  const revealCtx = reveal.getContext('2d');
  if (!baseCtx || !revealCtx) return null;
  for (const context of [baseCtx, revealCtx]) {
    context.scale(density, density);
  }

  const waves = [];
  const baseDots = new Map();
  const revealDots = new Map();
  for (const [x, y] of mapDots) {
    const brightness = 1 - .84 * Math.exp(-(((x - 1000) / 600) ** 6 + ((y - 484) / 148) ** 4));
    const dot = { x, y, brightness };
    const opacity = .25 * brightness;
    addDot(baseDots, dot, 3.6, opacity, '#8bc3a0');
    // The second layer restores the dimmed dots as the wordmark moves away.
    addDot(revealDots, dot, 3.6, (.25 - opacity) / (1 - opacity), '#8bc3a0');
    for (const [index, [markerX, markerY]] of markers.entries()) {
      const distance = Math.hypot(x - markerX, y - markerY);
      const strength = Math.exp(-distance / 420);
      if (strength >= glowThreshold) waves.push({ dot, start: .42 + index * .24 + distance / 800, strength });
    }
  }
  fillDots(baseCtx, baseDots);
  fillDots(revealCtx, revealDots);
  waves.sort((a, b) => a.start - b.start);
  return { base, reveal, waves };
}

function playLaunch() {
  const root = document.documentElement;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches || !root.classList.contains('launch-pending')) {
    root.classList.remove('launch-pending');
    return;
  }

  const intro = document.querySelector('#launch-intro');
  const canvas = document.querySelector('#launch-canvas');
  const workspace = document.querySelector('.workspace');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    root.classList.remove('launch-pending');
    return;
  }

  const branding = document.querySelector('.brand');
  const fontFamily = getComputedStyle(branding).fontFamily;
  const titleFont = `800 194px ${fontFamily}`;
  const taglineFont = `400 38px ${fontFamily}`;
  const tagline = branding.querySelector('.brand-tagline').textContent;
  ctx.font = titleFont;
  ctx.letterSpacing = '-8px';
  const soWidth = ctx.measureText('so').width;
  const whereWidth = ctx.measureText('where?').width;
  const startX = -(soWidth + whereWidth + 148) / 2;
  const ellipsisX = startX + soWidth + 17;
  const bounds = workspace.getBoundingClientRect();
  const layerDensity = Math.max(1, Math.min(2, overviewFrame(bounds.width, bounds.height).scale * window.devicePixelRatio));
  const map = prepareMap(layerDensity);
  if (!map) {
    root.classList.remove('launch-pending');
    return;
  }
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let start;
  let animation;
  let firstWave = 0;

  function stop() {
    cancelAnimationFrame(animation);
    intro.hidden = true;
    listeners.abort();
  }

  function draw(now) {
    const time = (now - start) / 1000;
    const width = canvas.width;
    const height = canvas.height;
    const bounds = workspace.getBoundingClientRect();
    const target = overviewFrame(bounds.width, bounds.height);
    const density = width / window.innerWidth;
    const handoff = ease((time - 2.12) / .5);
    const mapX = width / 2 + ((bounds.left + target.x) * density - width / 2) * handoff;
    const mapY = height / 2 + ((bounds.top + target.y) * density - height / 2) * handoff;
    const mapScale = target.scale * density;
    const textScale = Math.min(width / 1600, height / 900);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(mapX, mapY);
    ctx.scale(mapScale, mapScale);
    ctx.translate(-mapCenter.x, -mapCenter.y);

    ctx.globalAlpha = 1;
    ctx.drawImage(map.base, 0, 0, mapWidth, mapHeight);
    if (handoff) {
      ctx.globalAlpha = handoff;
      ctx.drawImage(map.reveal, 0, 0, mapWidth, mapHeight);
    }
    while (firstWave < map.waves.length && map.waves[firstWave].start < time - waveWindow) firstWave++;
    const glowing = new Map();
    for (let index = firstWave; index < map.waves.length && map.waves[index].start <= time + waveWindow; index++) {
      const { dot, start, strength } = map.waves[index];
      const glow = Math.exp(-50 * (time - start) ** 2) * strength * (1 - handoff);
      if (glow >= glowThreshold) glowing.set(dot, Math.max(glow, glowing.get(dot) ?? 0));
    }
    if (glowing.size) {
      const erase = new Path2D();
      const batches = new Map();
      for (const [dot, glow] of glowing) {
        erase.rect(dot.x - 4.5, dot.y - 4.5, 9, 9);
        const opacity = (.25 + .57 * glow) * (dot.brightness + (1 - dot.brightness) * handoff);
        addDot(batches, dot, 3.6 + 2 * glow, opacity, glow > .45 ? lime : '#8bc3a0');
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fill(erase);
      ctx.globalCompositeOperation = 'source-over';
      fillDots(ctx, batches);
    }

    markers.forEach(([x, y], index) => {
      const age = time - .42 - index * .24;
      if (age < 0) return;
      ctx.globalAlpha = .87 * ease(age * 6) * (1 - handoff);
      ctx.fillStyle = lime;
      drawCircle(ctx, x, y, 6);
      ctx.fill();

      const ripple = ease(age / 1.1);
      ctx.globalAlpha = .62 * (1 - ripple) * (1 - handoff);
      ctx.strokeStyle = lime;
      ctx.lineWidth = 1.6;
      drawCircle(ctx, x, y, 9 + 36 * ripple);
      ctx.stroke();
    });

    ctx.restore();
    ctx.translate(width / 2, height / 2);
    ctx.scale(textScale, textScale);
    ctx.font = titleFont;
    ctx.letterSpacing = '-8px';
    ctx.textAlign = 'left';
    drawLabel(ctx, 'so', startX, 36, ease(time / .32));
    for (let i = 0; i < 3; i++) {
      const progress = ease((time - .26 - i * .24) / .29);
      ctx.fillStyle = lime;
      ctx.globalAlpha = progress;
      drawCircle(ctx, ellipsisX + i * 38, 23 - 20 * Math.sin(progress * Math.PI), 13 * progress);
      ctx.fill();
    }
    drawLabel(ctx, 'where?', ellipsisX + 131, 36, ease((time - .98) / .48));
    ctx.font = taglineFont;
    ctx.letterSpacing = '0px';
    ctx.textAlign = 'center';
    drawLabel(ctx, tagline, 0, 117, ease((time - 1.33) / .45));
    ctx.globalAlpha = 1;
    animation = requestAnimationFrame(draw);
  }

  function resize() {
    const scale = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(window.innerWidth * scale);
    canvas.height = Math.round(window.innerHeight * scale);
  }

  intro.addEventListener('animationend', stop, options);
  document.addEventListener('pointerdown', stop, options);
  document.addEventListener('keydown', stop, options);
  motion.addEventListener('change', stop, options);
  window.addEventListener('resize', resize, options);
  resize();
  intro.hidden = false;
  start = performance.now();
  draw(start);
  root.classList.remove('launch-pending');
}

playLaunch();
