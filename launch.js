import { mapCenter, mapDots, overviewFrame } from './launch-art.js';

const lime = '#d4f876';
const markers = [[525, 316], [884, 357], [1560, 423]];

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
  const dots = mapDots.map(([x, y]) => ({
    x,
    y,
    // Dim the dots under the wordmark so the lettering stays legible.
    brightness: 1 - .84 * Math.exp(-(((x - 1000) / 600) ** 6 + ((y - 484) / 148) ** 4)),
    waves: markers.map(([markerX, markerY], index) => {
      const distance = Math.hypot(x - markerX, y - markerY);
      return { start: .42 + index * .24 + distance / 800, strength: Math.exp(-distance / 420) };
    }),
  }));
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const start = performance.now();
  let animation;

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

    for (const { x, y, brightness, waves } of dots) {
      let glow = 0;
      for (const wave of waves) {
        glow = Math.max(glow, Math.exp(-50 * (time - wave.start) ** 2) * wave.strength);
      }
      glow *= 1 - handoff;
      ctx.globalAlpha = (.25 + .57 * glow) * (brightness + (1 - brightness) * handoff);
      ctx.fillStyle = glow > .45 ? lime : '#8bc3a0';
      drawCircle(ctx, x, y, 3.6 + 2 * glow);
      ctx.fill();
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
  draw(start);
  root.classList.remove('launch-pending');
}

playLaunch();
