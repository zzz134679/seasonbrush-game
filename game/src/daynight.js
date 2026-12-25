// SEASONBRUSH day & night — the island keeps time while you paint it.
//
// A lightweight overlay that sits above the canvas (game.js owns the
// world; this module only tints the light). One full day lasts two
// minutes: dawn gold, bright noon, amber dusk, then a deep-blue night
// with stars and fireflies drifting over the meadows. The tint is kept
// gentle (never darker than 28%) so painting, quests and the minimap
// stay readable at every hour — night is mood, not a difficulty spike.
//
// Press N (or tap the clock chip) to jump to the next phase of day.
// Everything is local: no network, no storage, no assets.

const DAY_LENGTH_MS = 120000; // one full cycle: two minutes
const PHASES = [
  { id: 'dawn', icon: '🌅', label: 'Dawn', at: 0.0 },
  { id: 'morning', icon: '🌤️', label: 'Morning', at: 0.14 },
  { id: 'noon', icon: '☀️', label: 'Noon', at: 0.34 },
  { id: 'afternoon', icon: '🌞', label: 'Afternoon', at: 0.54 },
  { id: 'dusk', icon: '🌇', label: 'Dusk', at: 0.72 },
  { id: 'night', icon: '🌙', label: 'Night', at: 0.86 },
];

// Colour stops for the light tint across the cycle. `a` is the overlay
// alpha; noon is fully clear so the cover screenshot stays bright.
const STOPS = [
  { at: 0.0, rgb: [255, 166, 88], a: 0.16 },   // dawn gold
  { at: 0.14, rgb: [255, 214, 150], a: 0.05 }, // morning honey
  { at: 0.34, rgb: [255, 255, 255], a: 0.0 },  // noon, clear
  { at: 0.54, rgb: [255, 224, 160], a: 0.04 }, // afternoon warmth
  { at: 0.72, rgb: [255, 122, 62], a: 0.18 },  // dusk amber
  { at: 0.86, rgb: [24, 38, 92], a: 0.28 },    // night blue
  { at: 1.0, rgb: [255, 166, 88], a: 0.16 },   // wraps back to dawn
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function tintAt(frac) {
  for (let i = 0; i < STOPS.length - 1; i++) {
    const lo = STOPS[i];
    const hi = STOPS[i + 1];
    if (frac >= lo.at && frac <= hi.at) {
      const t = (frac - lo.at) / Math.max(hi.at - lo.at, 0.0001);
      const rgb = lo.rgb.map((v, k) => Math.round(lerp(v, hi.rgb[k], t)));
      return { rgb, a: lerp(lo.a, hi.a, t) };
    }
  }
  return { rgb: STOPS[0].rgb, a: STOPS[0].a };
}

function phaseAt(frac) {
  let current = PHASES[0];
  for (const phase of PHASES) {
    if (frac >= phase.at) current = phase;
  }
  return current;
}

// Deterministic star field: same sky every night, no Math.random drift
// between frames. Positions are fractions of the viewport.
function makeStars(count) {
  const stars = [];
  let seed = 20261224;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < count; i++) {
    stars.push({ x: next(), y: next() * 0.72, r: 0.8 + next() * 1.7, tw: next() * 6.28 });
  }
  return stars;
}

class DayNight {
  constructor() {
    this.startedAt = performance.now();
    // Begin mid-morning: bright and welcoming, dusk arrives in ~70s.
    this.offset = DAY_LENGTH_MS * 0.2;
    this.stars = makeStars(150);
    this.fireflies = makeStars(42).map((s) => ({ ...s, y: 0.55 + s.y * 0.4 }));
    this.buildDom();
    this.bindKeys();
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);
  }

  buildDom() {
    this.tint = document.createElement('div');
    this.tint.className = 'daynight-tint';
    this.tint.setAttribute('aria-hidden', 'true');
    this.sky = document.createElement('canvas');
    this.sky.className = 'daynight-sky';
    this.sky.setAttribute('aria-hidden', 'true');
    this.chip = document.createElement('button');
    this.chip.type = 'button';
    this.chip.className = 'daynight-chip';
    this.chip.title = 'Time of day — press N for the next phase';
    this.chip.addEventListener('click', () => this.advance());
    document.body.append(this.tint, this.sky, this.chip);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.sky.width = Math.round(window.innerWidth * dpr);
    this.sky.height = Math.round(window.innerHeight * dpr);
    this.dpr = dpr;
  }

  bindKeys() {
    window.addEventListener('keydown', (event) => {
      if (event.key === 'n' || event.key === 'N') this.advance();
    });
  }

  fraction(now) {
    const elapsed = now - this.startedAt + this.offset;
    return ((elapsed % DAY_LENGTH_MS) + DAY_LENGTH_MS) % DAY_LENGTH_MS / DAY_LENGTH_MS;
  }

  advance() {
    // Jump to the next named phase so players can chase a sunset (or
    // skip the night) without waiting out the whole cycle.
    const frac = this.fraction(performance.now());
    const next = PHASES.find((p) => p.at > frac + 0.001) || PHASES[0];
    const target = next.at * DAY_LENGTH_MS;
    const current = frac * DAY_LENGTH_MS;
    this.offset += (target - current + DAY_LENGTH_MS) % DAY_LENGTH_MS;
    this.announce(next);
  }

  announce(phase) {
    this.chip.textContent = `${phase.icon} ${phase.label} · N`;
    this.chip.classList.add('pulse');
    window.setTimeout(() => this.chip.classList.remove('pulse'), 450);
  }

  nightAmount(frac) {
    // 0 in daylight, 1 deep night; smooth ramps through dusk and dawn.
    if (frac > 0.8 && frac < 0.97) return Math.min(1, (frac - 0.8) / 0.08);
    if (frac >= 0.97) return Math.max(0, 1 - (frac - 0.97) / 0.05);
    return 0;
  }

  drawSky(now, frac) {
    const ctx = this.sky.getContext('2d');
    const w = this.sky.width;
    const h = this.sky.height;
    ctx.clearRect(0, 0, w, h);
    const night = this.nightAmount(frac);
    if (night <= 0.01) return;
    for (const star of this.stars) {
      const twinkle = 0.65 + 0.35 * Math.sin(now * 0.002 + star.tw);
      ctx.globalAlpha = night * twinkle;
      ctx.fillStyle = '#fff7dd';
      ctx.beginPath();
      ctx.arc(star.x * w, star.y * h, star.r * this.dpr, 0, 6.3);
      ctx.fill();
    }
    // Fireflies wander low over the island, brighter than the stars.
    for (const fly of this.fireflies) {
      const driftX = Math.sin(now * 0.0004 + fly.tw * 3) * 26 * this.dpr;
      const driftY = Math.cos(now * 0.0006 + fly.tw * 5) * 14 * this.dpr;
      const glow = 0.45 + 0.55 * Math.abs(Math.sin(now * 0.0016 + fly.tw));
      ctx.globalAlpha = night * glow;
      ctx.fillStyle = '#ffe98a';
      ctx.beginPath();
      ctx.arc(fly.x * w + driftX, fly.y * h + driftY, 2.1 * this.dpr, 0, 6.3);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  tick(now) {
    // Throttle to ~15fps: light changes slowly, and the game canvas
    // should always win the frame budget over this overlay.
    if (this.lastTick && now - this.lastTick < 66) {
      requestAnimationFrame(this.tick);
      return;
    }
    this.lastTick = now;
    const frac = this.fraction(now);
    const tint = tintAt(frac);
    this.tint.style.background =
      `rgba(${tint.rgb[0]},${tint.rgb[1]},${tint.rgb[2]},${tint.a.toFixed(3)})`;
    const phase = phaseAt(frac);
    if (phase.id !== this.shownPhase) {
      this.shownPhase = phase.id;
      this.chip.textContent = `${phase.icon} ${phase.label} · N`;
    }
    this.drawSky(now, frac);
    requestAnimationFrame(this.tick);
  }
}

const dayNight = new DayNight();

// Small public hook, mirroring window.__SB, so playtests and curious
// players can read or advance the island's clock.
window.__SB_DAYNIGHT = {
  phase: () => phaseAt(dayNight.fraction(performance.now())).id,
  fraction: () => dayNight.fraction(performance.now()),
  advance: () => dayNight.advance(),
};
