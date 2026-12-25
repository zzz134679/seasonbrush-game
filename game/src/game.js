// SEASONBRUSH 四季笔 — an open-world island repainted with the seasons.
// One mechanic, four verbs: spring melts, summer dries & ripens, autumn
// lifts, winter freezes. Canvas 2D, no assets, no network.
import { ensureAudio, toggleMute, sfx } from './audio.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const VW = 1280, VH = 720, T = 32, W = 100, H = 68;
const SEASONS = {
  spring: { name: 'Spring', icon: '🌸', col: '#ff7eb6', col2: '#7ed957', verb: 'melt & bloom' },
  summer: { name: 'Summer', icon: '☀️', col: '#ffb52e', col2: '#ffe27a', verb: 'dry & ripen' },
  autumn: { name: 'Autumn', icon: '🍂', col: '#ff8c42', col2: '#d64541', verb: 'leaf whirlwinds' },
  winter: { name: 'Winter', icon: '❄️', col: '#7fd4ff', col2: '#eaf7ff', verb: 'freeze & cross' },
};
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
function hash(x, y, s = 0) { let n = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; n = (n ^ (n >> 13)) | 0; n = Math.imul(n, 1274126177); return ((n ^ (n >> 16)) >>> 0) / 4294967295; }
const key = (x, y) => y * W + x;

// ---------- world generation (deterministic) ----------
const riverX = (y) => 53 + Math.sin(y * 0.17) * 3.2;
function baseTile(x, y) {
  const ex = (x - 50) / 47, ey = (y - 34) / 31.5;
  const d = ex * ex + ey * ey + (hash(x >> 2, y >> 2, 7) - 0.5) * 0.06;
  // shrine plateau (NE) ringed by cliffs, one ramp on its south-west lip;
  // checked before the island ellipse so the summit is land, not sea
  if (x >= 86 && x <= 95 && y >= 3 && y <= 14) return 'plateau';
  if (x >= 83 && x <= 96 && y >= 2 && y <= 17) return (x <= 85 && y >= 15) ? 'path' : 'cliff';
  if (d > 1) return 'deep';
  // lake with a tiny island at its heart
  const lx = (x - 76) / 10.5, ly = (y - 40) / 7.5;
  if (lx * lx + ly * ly < 1) return (Math.abs(x - 76) <= 1 && Math.abs(y - 40) <= 1) ? 'flower' : 'water';
  // the frozen river, north to south
  if (Math.abs(x - riverX(y)) < 2.3 && y > 5 && y < 62) return 'water';
  // southern swamp
  const sx = (x - 69) / 11.5, sy = (y - 56) / 6;
  if (sx * sx + sy * sy < 1) return 'swamp';
  if (d > 0.9) return 'sand';
  // the old painter's path: west gate -> bridge -> autumn woods -> leaf pile
  if (y === 34 && x >= 16 && x <= 80) return 'path';
  if (x === 36 && y >= 20 && y <= 48) return 'path';
  if (x === 80 && y >= 20 && y <= 34) return 'path';
  if (y === 48 && x >= 24 && x <= 58) return 'path';
  const snowLine = 35 + Math.sin(x * 0.22) * 2.5;
  if (x < 49 && y < snowLine) return 'snow';
  if (x < 49) return 'flower';                       // spring valley (SW)
  if (x >= 58 && y < 31) return 'autumn';            // autumn woods (NE)
  if (y > 47) return 'grass';                        // summer meadows (S)
  return 'grass';
}
const base = new Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) base[key(x, y)] = baseTile(x, y);
const painted = new Map(); // tile key -> season

const GATE = { x: 53 * T, y: 34.5 * T };            // ice gate on the bridge
const LEAF_PILE = { x: 80.5 * T, y: 19.5 * T };
const trees = [], rocks = [], fruitTrees = [];
for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
  const b = base[key(x, y)], r = hash(x, y, 3);
  const nearStart = Math.abs(x - 38) < 7 && Math.abs(y - 34) < 5;
  if (nearStart || b === 'path' || b === 'water' || b === 'deep' || b === 'cliff' || b === 'sand') continue;
  const density = { snow: 0.16, flower: 0.1, autumn: 0.3, grass: 0.14, plateau: 0.08, swamp: 0.12 }[b] || 0;
  if (r < density) trees.push({ x: (x + 0.5) * T, y: (y + 0.5) * T, s: 0.8 + hash(x, y, 4) * 0.55, zone: b, seed: hash(x, y, 5) });
  else if (r > 0.985 && b !== 'swamp') rocks.push({ x: (x + 0.5) * T, y: (y + 0.5) * T, s: 0.7 + hash(x, y, 6) });
}
[[60, 51], [63, 53], [78, 52]].forEach(([x, y]) => fruitTrees.push({ x: (x + 0.5) * T, y: (y + 0.5) * T, ripe: false, picked: false, s: 1.15, zone: 'grass', seed: hash(x, y, 9) }));
const shrines = [
  { x: 20.5 * T, y: 13.5 * T, name: 'Winter Shrine', season: 'winter', lit: false },
  { x: 25.5 * T, y: 51.5 * T, name: 'Spring Shrine', season: 'spring', lit: false },
  { x: 66.5 * T, y: 15.5 * T, name: 'Autumn Shrine', season: 'autumn', lit: false },
  { x: 66.5 * T, y: 61.5 * T, name: 'Summer Shrine', season: 'summer', lit: false },
  { x: 90.5 * T, y: 7.5 * T, name: 'Summit Shrine', season: 'spring', lit: false },
];
const spirits = [
  { x: 17.5 * T, y: 17.5 * T, got: false }, { x: 27.5 * T, y: 46.5 * T, got: false },
  { x: 63.5 * T, y: 27.5 * T, got: false }, { x: 76.5 * T, y: 40.5 * T, got: false },
  { x: 89.5 * T, y: 10.5 * T, got: false }, { x: 69.5 * T, y: 55.5 * T, got: false },
];
const signs = [
  { x: 41.5 * T, y: 32.6 * T, text: 'Drag to paint SPRING → melt the ice gate!' },
  { x: 73.5 * T, y: 33.6 * T, text: 'Paint WINTER on the lake, walk the ice.' },
  { x: 78.6 * T, y: 21.6 * T, text: 'Paint AUTUMN on the leaf pile. Hold on…' },
  { x: 59.5 * T, y: 49.6 * T, text: 'Paint SUMMER: dry the swamp, ripen fruit.' },
];
// Clearings: random trees must never spawn on, or wall off, a shrine,
// spirit or fruit tree (trunk collision circles overlap at tile spacing,
// so a dense ring can make a collectible unreachable).
const CLEARINGS = [
  ...shrines.map(s => [s.x, s.y, 3.6 * T]),
  ...spirits.map(s => [s.x, s.y, 3.4 * T]),
  ...fruitTrees.map(f => [f.x, f.y, 3.4 * T]),
  [LEAF_PILE.x, LEAF_PILE.y, 2.6 * T], [GATE.x, GATE.y, 3 * T],
];
for (let i = trees.length - 1; i >= 0; i--)
  if (CLEARINGS.some(([cx, cy, r]) => dist2(trees[i].x, trees[i].y, cx, cy) < r * r)) trees.splice(i, 1);

// ---------- state ----------
const player = { x: 38.5 * T, y: 34.5 * T, vx: 0, vy: 0, face: 1, walk: 0, moving: false, brush: 0, aim: 0, launch: null };
const fox = { x: player.x - 46, y: player.y + 26, hop: 0, face: 1 };
const npc = { x: 35.2 * T, y: 31.8 * T };
const cam = { x: player.x - VW / 2, y: player.y - VH / 2, shake: 0 };
let season = 'spring', painting = false, pointer = { x: VW * 0.68, y: VH * 0.46, down: false, seen: false };
let particles = [], floaters = [], banner = null, toast = null;
let gateMelted = false, gateCracks = 0, gateCrackAt = 0, whirlUntil = 0, fruitPicked = 0;
let startAt = performance.now(), finished = false, paintSfxAt = 0, stepAt = 0;
const counts = { spring: 0, summer: 0, autumn: 0, winter: 0, winterWater: 0, springSnow: 0 };
const quests = [
  { id: 'gate', text: 'Paint SPRING east — melt the ice gate', done: false, at: GATE },
  { id: 'spirits3', text: 'Gather 3 light spirits', done: false, at: spirits[2] },
  { id: 'freeze', text: 'Paint WINTER on water — walk the ice', done: false, at: { x: 76 * T, y: 40 * T } },
  { id: 'whirl', text: 'Ride an AUTUMN leaf whirlwind to the summit', done: false, at: LEAF_PILE },
  { id: 'fruit', text: 'Ripen & pick 3 fruits with SUMMER', done: false, at: fruitTrees[0] },
  { id: 'all', text: 'Light all 5 shrines & gather 6 spirits', done: false, at: shrines[4] },
];
function currentQuest() { return quests.find(q => !q.done) || null; }
function completeQuest(id, msg) {
  const q = quests.find(q => q.id === id);
  if (!q || q.done) return;
  q.done = true; sfx.quest();
  banner = { title: '✓ ' + q.text, sub: msg || '', until: performance.now() + 3400 };
  burst(player.x, player.y - 30, '#ffd76a', 26, 190);
  if (quests.every(q => q.done) && !finished) {
    finished = true;
    const secs = Math.round((performance.now() - startAt) / 1000);
    banner = { title: '🏆 The island wears all four seasons!', sub: `Finished in ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} · Rank ${secs < 300 ? 'S' : secs < 480 ? 'A' : 'B'} — free-roam painting unlocked`, until: performance.now() + 9000 };
  }
}
function showToast(text) { toast = { text, until: performance.now() + 3600 }; }

// A ribbon of spring already blooms behind you: the first frame must read
// "white snow -> painted flowers" before the player touches anything.
function prepaint() {
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const x = (27 + t * 13) * T, y = (39.5 - Math.sin(t * Math.PI) * 4.6 - t * 4.2) * T;
    paintAt(x, y, 'spring', 62, true);
  }
  for (let i = 0; i <= 12; i++) paintAt((39.5 + i * 0.72) * T, (33.6 - Math.sin(i / 12 * Math.PI) * 1.7) * T, 'spring', 54, true);
}

// ---------- the season brush ----------
function tileAt(px, py) { return { x: clamp(Math.floor(px / T), 0, W - 1), y: clamp(Math.floor(py / T), 0, H - 1) }; }
function walkable(px, py) {
  const { x, y } = tileAt(px, py), b = base[key(x, y)], p = painted.get(key(x, y));
  if (Math.abs(px - GATE.x) < 52 && Math.abs(py - GATE.y) < 78) return gateMelted || p === 'spring';
  if (b === 'cliff') return false;
  if (b === 'water' || b === 'deep') return p === 'winter' || p === 'spring';
  if (b === 'swamp') return p === 'summer' || p === 'spring';
  return true;
}
function burst(x, y, col, n = 14, speed = 130, grav = 60) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.85);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0, ttl: 0.55 + Math.random() * 0.7, col, r: 2 + Math.random() * 3.4, grav, petal: Math.random() < 0.5, rot: Math.random() * 6.3 });
  }
}
function paintAt(wx, wy, seas, radius = 76, silent = false) {
  let changed = 0;
  const x0 = Math.floor((wx - radius) / T), x1 = Math.floor((wx + radius) / T);
  const y0 = Math.floor((wy - radius) / T), y1 = Math.floor((wy + radius) / T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
    const cx = (tx + 0.5) * T, cy = (ty + 0.5) * T;
    if (dist2(cx, cy, wx, wy) > radius * radius) continue;
    const k = key(tx, ty);
    if (painted.get(k) === seas) continue;
    const b = base[k];
    if (b === 'cliff') continue;
    painted.set(k, seas); changed++; counts[seas]++;
    if (seas === 'winter' && (b === 'water' || b === 'deep')) counts.winterWater++;
    if (seas === 'spring' && b === 'snow') counts.springSnow++;
    if (!silent && Math.random() < 0.34) {
      const c = SEASONS[seas];
      particles.push({ x: cx + (Math.random() - 0.5) * 26, y: cy + (Math.random() - 0.5) * 26, vx: (Math.random() - 0.5) * 46, vy: -34 - Math.random() * 55, life: 0, ttl: 0.8 + Math.random() * 0.6, col: Math.random() < 0.5 ? c.col : c.col2, r: 2.4 + Math.random() * 3.6, grav: -18, petal: true, rot: Math.random() * 6.3 });
    }
  }
  if (silent) return changed;
  player.brush = 1; player.aim = Math.atan2(wy - player.y, wx - player.x);
  if (wx < player.x) player.face = -1; else player.face = 1;
  const now = performance.now();
  if (changed > 0 && now - paintSfxAt > 130) { paintSfxAt = now; sfx.brush(seas); }
  // --- mechanic triggers ---
  if (seas === 'spring' && !gateMelted && dist2(wx, wy, GATE.x, GATE.y) < 150 * 150 && now - gateCrackAt > 240) {
    gateCrackAt = now; gateCracks++;
    if (gateCracks === 2 || gateCracks === 4 || gateCracks === 5) { sfx.crack(); cam.shake = Math.max(cam.shake, 4); burst(GATE.x, GATE.y - 30, '#dff6ff', 16, 150); showToast('The ice gate is cracking… keep painting spring!'); }
    if (gateCracks >= 6) {
      gateMelted = true; sfx.melt(); cam.shake = 9;
      burst(GATE.x, GATE.y - 20, '#ff9ecb', 42, 230); burst(GATE.x, GATE.y, '#9fe8ff', 30, 190);
      floaters.push({ x: GATE.x, y: GATE.y - 96, text: '🌸 ICE GATE MELTED!', until: now + 2600, col: '#fff3f8' });
      completeQuest('gate', 'Stepping stones bloom across the river — the autumn woods are open.');
    }
  }
  if (seas === 'winter' && counts.winterWater >= 10) completeQuest('freeze', 'Frozen water carries your weight. The lake spirit is reachable.');
  if (seas === 'autumn' && dist2(wx, wy, LEAF_PILE.x, LEAF_PILE.y) < 130 * 130 && whirlUntil < now) {
    whirlUntil = now + 9000; sfx.whirl();
    burst(LEAF_PILE.x, LEAF_PILE.y - 10, '#ffab5e', 30, 170);
    showToast('🍂 A leaf whirlwind rises — step into it!');
  }
  if (seas === 'summer') for (const f of fruitTrees) {
    if (!f.ripe && dist2(wx, wy, f.x, f.y) < 140 * 140) { f.ripe = true; burst(f.x, f.y - 44, '#ffd76a', 18, 120); showToast('☀️ Fruit ripened — walk up to pick it.'); }
  }
  return changed;
}

// ---------- input ----------
const keys = new Set();
addEventListener('keydown', (e) => {
  ensureAudio();
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  const pick = { 1: 'spring', 2: 'summer', 3: 'autumn', 4: 'winter' }[k];
  if (pick) setSeason(pick);
  if (k === 'q') cycleSeason(-1);
  if (k === 'e') cycleSeason(1);
  if (k === 'm') showToast(toggleMute() ? '🔇 Sound off' : '🔊 Sound on');
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
function setSeason(s) {
  season = s;
  document.querySelectorAll('#seasons button').forEach(b => b.classList.toggle('on', b.dataset.season === s));
}
function cycleSeason(d) { const list = Object.keys(SEASONS); setSeason(list[(list.indexOf(season) + d + 4) % 4]); }
document.querySelectorAll('#seasons button').forEach(b =>
  b.addEventListener('click', () => { ensureAudio(); setSeason(b.dataset.season); }));

function pointerPos(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * VW, y: (e.clientY - r.top) / r.height * VH };
}
cv.addEventListener('pointerdown', (e) => {
  ensureAudio(); cv.setPointerCapture(e.pointerId);
  pointer = { ...pointerPos(e), down: true, seen: true }; painting = true;
  paintAt(pointer.x + cam.x, pointer.y + cam.y, season);
});
cv.addEventListener('pointermove', (e) => {
  const p = pointerPos(e); pointer.x = p.x; pointer.y = p.y; pointer.seen = true;
  if (painting) paintAt(p.x + cam.x, p.y + cam.y, season);
});
const endPaint = () => { painting = false; pointer.down = false; };
cv.addEventListener('pointerup', endPaint);
cv.addEventListener('pointercancel', endPaint);
// virtual joystick (touch)
const joy = document.getElementById('joy'), knob = document.getElementById('joy-knob');
let joyVec = { x: 0, y: 0 }, joyId = null;
joy.addEventListener('pointerdown', (e) => { ensureAudio(); joyId = e.pointerId; joy.setPointerCapture(joyId); joyMove(e); e.stopPropagation(); });
joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
const joyEnd = () => { joyId = null; joyVec = { x: 0, y: 0 }; knob.style.left = '32px'; knob.style.top = '32px'; };
joy.addEventListener('pointerup', joyEnd); joy.addEventListener('pointercancel', joyEnd);
function joyMove(e) {
  const r = joy.getBoundingClientRect();
  let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
  let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
  joyVec = { x: dx, y: dy };
  knob.style.left = (32 + dx * 30) + 'px'; knob.style.top = (32 + dy * 30) + 'px';
}

// ---------- update ----------
function tryMove(dt) {
  let dx = joyVec.x, dy = joyVec.y;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  const m = Math.hypot(dx, dy);
  player.moving = m > 0.12;
  if (!player.moving) return;
  dx /= Math.max(1, m); dy /= Math.max(1, m);
  const speed = (keys.has('shift') ? 305 : 212) * dt;
  if (dx) player.face = dx > 0 ? 1 : -1;
  const nx = player.x + dx * speed, ny = player.y + dy * speed;
  const blockedByTree = (px, py) => trees.some(t => Math.abs(t.x - px) < 40 && Math.abs(t.y - py) < 40 && dist2(px, py, t.x, t.y + 8) < 17 * 17);
  if (walkable(nx, player.y) && !blockedByTree(nx, player.y)) player.x = clamp(nx, T, (W - 1) * T);
  if (walkable(player.x, ny) && !blockedByTree(player.x, ny)) player.y = clamp(ny, T, (H - 1) * T);
  player.walk += dt * 11;
  const now = performance.now();
  if (now - stepAt > 260) {
    stepAt = now;
    const b = base[key(tileAt(player.x, player.y).x, tileAt(player.x, player.y).y)];
    sfx.step(b === 'snow');
    particles.push({ x: player.x + (Math.random() - 0.5) * 14, y: player.y + 16, vx: (Math.random() - 0.5) * 22, vy: -12, life: 0, ttl: 0.5, col: b === 'snow' ? '#ffffff' : '#cfe8b8', r: 2.6, grav: 26, petal: false, rot: 0 });
  }
}
function update(dt, now) {
  if (player.launch) {
    const L = player.launch, t = clamp((now - L.t0) / 1500, 0, 1);
    player.x = L.x0 + (L.x1 - L.x0) * t;
    player.y = L.y0 + (L.y1 - L.y0) * t - Math.sin(t * Math.PI) * 150;
    if (Math.random() < 0.7) particles.push({ x: player.x, y: player.y + 14, vx: (Math.random() - 0.5) * 60, vy: 40, life: 0, ttl: 0.7, col: '#ffab5e', r: 3.4, grav: 30, petal: true, rot: Math.random() * 6 });
    if (t >= 1) { player.launch = null; burst(player.x, player.y, '#ffe2b0', 22, 150); completeQuest('whirl', 'The summit shrine is yours to light.'); }
  } else tryMove(dt);
  player.brush = Math.max(0, player.brush - dt * 3.2);
  // fox companion trails with a hop
  const fx = player.x - player.face * 52, fy = player.y + 30;
  fox.x += (fx - fox.x) * Math.min(1, dt * 3.4); fox.y += (fy - fox.y) * Math.min(1, dt * 3.4);
  fox.hop += dt * (player.moving ? 13 : 4); fox.face = player.face;
  // camera
  cam.x += (clamp(player.x - VW / 2, 0, W * T - VW) - cam.x) * Math.min(1, dt * 5);
  cam.y += (clamp(player.y - VH / 2, 0, H * T - VH) - cam.y) * Math.min(1, dt * 5);
  cam.shake = Math.max(0, cam.shake - dt * 26);
  // whirlwind pickup
  if (!player.launch && whirlUntil > now && dist2(player.x, player.y, LEAF_PILE.x, LEAF_PILE.y) < 46 * 46) {
    player.launch = { x0: player.x, y0: player.y, x1: 88.5 * T, y1: 12.5 * T, t0: now };
    sfx.whirl(); whirlUntil = 0;
  }
  if (whirlUntil > now && Math.random() < 0.85) {
    const a = now * 0.012 + Math.random() * 6.3;
    particles.push({ x: LEAF_PILE.x + Math.cos(a) * 34, y: LEAF_PILE.y - Math.random() * 130, vx: -Math.sin(a) * 130, vy: -70, life: 0, ttl: 0.8, col: ['#ffab5e', '#ff8c42', '#d64541'][Math.random() * 3 | 0], r: 3.6, grav: 0, petal: true, rot: a });
  }
  // spirits, shrines, fruit
  for (const s of spirits) if (!s.got && dist2(player.x, player.y, s.x, s.y) < 40 * 40) {
    s.got = true; sfx.collect(); burst(s.x, s.y, '#ffe98a', 30, 190);
    const n = spirits.filter(v => v.got).length;
    floaters.push({ x: s.x, y: s.y - 52, text: `✨ Light spirit ${n}/6`, until: now + 2200, col: '#fff6cf' });
    if (n >= 3) completeQuest('spirits3', 'The island is waking up.');
    checkFinale();
  }
  for (const s of shrines) if (!s.lit && dist2(player.x, player.y, s.x, s.y) < 74 * 74) {
    s.lit = true; sfx.collect(); burst(s.x, s.y - 46, SEASONS[s.season].col, 34, 200);
    floaters.push({ x: s.x, y: s.y - 118, text: `⛩ ${s.name} lit (${shrines.filter(v => v.lit).length}/5)`, until: now + 2400, col: '#ffffff' });
    checkFinale();
  }
  for (const f of fruitTrees) if (f.ripe && !f.picked && dist2(player.x, player.y, f.x, f.y + 14) < 52 * 52) {
    f.picked = true; fruitPicked++; sfx.collect(); burst(f.x, f.y - 30, '#ffb52e', 20, 140);
    floaters.push({ x: f.x, y: f.y - 84, text: `🍑 Fruit ${fruitPicked}/3`, until: now + 2000, col: '#fff2cf' });
    if (fruitPicked >= 3) completeQuest('fruit', 'Summer, bottled as juice.');
  }
  // ambient weather: snow over the north, petals over painted spring
  if (Math.random() < 0.55) {
    const wx = cam.x + Math.random() * VW, wy = cam.y - 12;
    const b = base[key(tileAt(wx, clamp(wy + 200, 0, H * T - 1)).x, tileAt(wx, clamp(wy + 200, 0, H * T - 1)).y)];
    const snowy = b === 'snow';
    particles.push({ x: wx, y: wy, vx: snowy ? -18 : 26, vy: snowy ? 52 : 34, life: 0, ttl: 4.5, col: snowy ? 'rgba(255,255,255,.9)' : 'rgba(255,183,213,.85)', r: snowy ? 2.2 : 3.2, grav: 0, petal: !snowy, rot: Math.random() * 6, ambient: true });
  }
  particles = particles.filter(p => (p.life += dt) < p.ttl);
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.grav || 0) * dt; p.rot += dt * 4; }
  floaters = floaters.filter(f => f.until > now);
}
function checkFinale() {
  if (shrines.every(s => s.lit) && spirits.every(s => s.got)) completeQuest('all', '');
}

// ---------- rendering ----------
const TILE_COL = {
  deep: '#1d5f8a', water: '#2f86bd', snow: '#eef5fc', flower: '#69b864', grass: '#7fbe5f',
  autumn: '#cf8438', sand: '#eed9a4', swamp: '#5f7a45', cliff: '#8d7a66', plateau: '#8fc97a', path: '#e3cd9c',
};
const PAINT_COL = { spring: '#74c365', summer: '#a8cf57', autumn: '#d98a3d', winter: '#e8f4fc' };
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function ellipse(x, y, rx, ry, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.3); ctx.fill(); }

function drawTile(tx, ty, now) {
  const k = key(tx, ty), b = base[k], p = painted.get(k);
  const x = tx * T - cam.x, y = ty * T - cam.y;
  let col = TILE_COL[b];
  if (p) {
    if ((b === 'water' || b === 'deep') && p === 'winter') col = '#bfe9f7';
    else if ((b === 'water' || b === 'deep') && p === 'spring') col = '#3f9e8f';
    else if (b === 'swamp' && p === 'summer') col = '#c9b978';
    else col = PAINT_COL[p];
  }
  // gentle per-tile value variation keeps flat colour from looking tiled
  const v = hash(tx, ty, 11);
  ctx.fillStyle = col; ctx.fillRect(x - 0.5, y - 0.5, T + 1, T + 1);
  ctx.fillStyle = v > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(20,50,30,.035)';
  ctx.fillRect(x, y, T, T);
  const eff = p || b;
  if (eff === 'water' || eff === 'deep' || (p === 'spring' && b === 'water')) {
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.6; ctx.beginPath();
    const wy = y + 8 + hash(tx, ty, 12) * 16 + Math.sin(now * 0.0016 + tx * 1.7 + ty) * 2;
    ctx.moveTo(x + 4, wy); ctx.quadraticCurveTo(x + 16, wy - 3, x + 28, wy); ctx.stroke();
    if (p === 'spring') { // lily pads with blossoms = a walkable vine bridge
      ellipse(x + 10 + v * 12, y + 12 + v * 10, 8, 5.5, '#3e9e57');
      ellipse(x + 12 + v * 12, y + 9 + v * 10, 3.4, 3.4, '#ff9ecb');
    }
  } else if (p === 'winter' && (b === 'water' || b === 'deep')) {
    ctx.strokeStyle = 'rgba(90,160,200,.55)'; ctx.lineWidth = 1.3; ctx.beginPath();
    ctx.moveTo(x + 4, y + 26); ctx.lineTo(x + 15, y + 14); ctx.lineTo(x + 27, y + 20); ctx.stroke();
    ellipse(x + 9 + v * 14, y + 8 + v * 8, 5, 2.6, 'rgba(255,255,255,.8)');
  } else if (eff === 'snow' || (p === 'winter')) {
    ellipse(x + 8 + v * 16, y + 10 + hash(tx, ty, 13) * 14, 5, 2.2, 'rgba(255,255,255,.55)');
    if (v > 0.72) ellipse(x + 20, y + 22, 2, 2, '#cfe6f7');
  } else if (eff === 'flower' || p === 'spring') {
    ctx.strokeStyle = 'rgba(38,110,52,.55)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) { const gx = x + 5 + hash(tx, ty, 20 + i) * 22, gy = y + 24; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 2, gy - 7); ctx.stroke(); }
    const cols = ['#ff7eb6', '#ffd166', '#ffffff', '#c39bff'];
    for (let i = 0; i < 4; i++) {
      if (hash(tx, ty, 30 + i) < 0.42) continue;
      const fx = x + 5 + hash(tx, ty, 40 + i) * 23, fy = y + 6 + hash(tx, ty, 50 + i) * 21;
      ellipse(fx, fy, 3.1, 3.1, cols[(tx + ty + i) % 4]); ellipse(fx, fy, 1.3, 1.3, '#fff3b0');
    }
  } else if (eff === 'autumn' || p === 'autumn') {
    const cols = ['#e2703a', '#d64541', '#f2a541', '#b8542e'];
    for (let i = 0; i < 4; i++) ellipse(x + 5 + hash(tx, ty, 60 + i) * 23, y + 6 + hash(tx, ty, 70 + i) * 21, 3.6, 2.2, cols[(tx * 3 + ty + i) % 4]);
  } else if (eff === 'swamp') {
    ellipse(x + 9 + v * 14, y + 12 + v * 10, 10, 5.5, 'rgba(52,84,58,.75)');
    ctx.strokeStyle = '#7fae56'; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(x + 8, y + 28); ctx.quadraticCurveTo(x + 10, y + 14, x + 7, y + 7);
    ctx.moveTo(x + 24, y + 28); ctx.quadraticCurveTo(x + 22, y + 15, x + 26, y + 9); ctx.stroke();
  } else if (eff === 'cliff') {
    ctx.fillStyle = 'rgba(60,45,35,.35)'; ctx.fillRect(x, y + 20, T, 4); ctx.fillRect(x, y + 8, T, 3);
    ellipse(x + 10 + v * 12, y + 13, 7, 4.5, 'rgba(255,240,220,.35)');
  } else if (eff === 'path') {
    ellipse(x + 8 + v * 16, y + 10 + hash(tx, ty, 14) * 13, 4.6, 3, 'rgba(160,125,80,.5)');
  } else { // grass / sand / plateau / summer
    ctx.strokeStyle = eff === 'sand' ? 'rgba(190,155,95,.6)' : 'rgba(46,120,54,.5)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) { const gx = x + 5 + hash(tx, ty, 80 + i) * 22; ctx.beginPath(); ctx.moveTo(gx, y + 26); ctx.lineTo(gx + 2.5, y + 18); ctx.stroke(); }
    if (p === 'summer' && v > 0.6) ellipse(x + 16, y + 13, 3, 3, '#ffe27a');
  }
}
function drawTree(t, now) {
  const x = t.x - cam.x, y = t.y - cam.y, s = t.s;
  const tile = tileAt(t.x, t.y), p = painted.get(key(tile.x, tile.y));
  const kind = p || t.zone;
  ellipse(x, y + 14 * s, 20 * s, 7 * s, 'rgba(24,48,36,.28)');
  ctx.fillStyle = '#6d4a2f'; ctx.fillRect(x - 3.4 * s, y - 4 * s, 6.8 * s, 19 * s);
  const sway = Math.sin(now * 0.0012 + t.seed * 9) * 1.6;
  const palettes = {
    snow: ['#2e6b5e', '#3a8570', '#ffffff'], flower: ['#e88bb8', '#f5b8d2', '#fff0f6'],
    spring: ['#e88bb8', '#f5b8d2', '#fff0f6'], autumn: ['#d96c33', '#e8933f', '#f6c453'],
    summer: ['#3f9e4d', '#5cb85c', '#a8e063'], winter: ['#2e6b5e', '#478a76', '#ffffff'],
    grass: ['#3f8f4f', '#57a75a', '#8fd07a'], plateau: ['#3f8f4f', '#57a75a', '#8fd07a'], swamp: ['#4a7a52', '#5f9463', '#9db98a'],
  };
  const pal = palettes[kind] || palettes.grass;
  const blobs = [[0, -34, 21], [-15, -22, 15], [15, -22, 15], [-7, -44, 14], [8, -45, 13]];
  blobs.forEach(([bx, by, br], i) => ellipse(x + (bx + sway) * s, y + by * s, br * s, br * 0.86 * s, pal[i % 2]));
  ellipse(x + (sway - 5) * s, y - 46 * s, 11 * s, 6.5 * s, pal[2]);
  if (kind === 'snow' || kind === 'winter') ellipse(x + sway * s, y - 30 * s, 13 * s, 5 * s, 'rgba(255,255,255,.9)');
  if (kind === 'flower' || kind === 'spring') for (let i = 0; i < 5; i++)
    ellipse(x + (hash(t.x | 0, i, 3) - 0.5) * 38 * s, y - (24 + hash(t.y | 0, i, 4) * 26) * s, 2.6 * s, 2.6 * s, '#ffffff');
}
function drawGate(now) {
  const x = GATE.x - cam.x, y = GATE.y - cam.y;
  // stepping stones under the ice, revealed as it melts
  for (let i = -2; i <= 2; i++) ellipse(x + i * 30, y + (i % 2 ? 12 : -8), 17, 10, gateMelted ? '#cbba88' : '#b9a888');
  if (gateMelted) {
    for (let i = -2; i <= 2; i++) { ellipse(x + i * 30 - 8, y - 16, 4, 4, '#ff9ecb'); ellipse(x + i * 30 + 9, y + 18, 3.4, 3.4, '#ffd166'); }
    return;
  }
  const shrink = 1 - gateCracks * 0.09;
  ellipse(x, y + 34, 74, 16, 'rgba(30,70,100,.3)');
  const shards = [[-46, 6, 34, 92], [-16, -6, 40, 128], [18, -2, 38, 112], [48, 8, 30, 80], [0, 16, 30, 66]];
  for (const [sx, sy, sw, sh] of shards) {
    const h = sh * shrink, w = sw * shrink;
    const g = ctx.createLinearGradient(x + sx, y + sy - h, x + sx, y + sy + 30);
    g.addColorStop(0, '#eafaff'); g.addColorStop(0.55, '#a8dcf5'); g.addColorStop(1, '#5fa8cf');
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(x + sx - w / 2, y + sy + 32); ctx.lineTo(x + sx - w * 0.18, y + sy - h);
    ctx.lineTo(x + sx + w * 0.3, y + sy - h * 0.72); ctx.lineTo(x + sx + w / 2, y + sy + 32); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.stroke();
  }
  if (gateCracks > 0) { // cracks spider across the gate
    ctx.strokeStyle = 'rgba(30,80,110,.8)'; ctx.lineWidth = 2;
    for (let i = 0; i < gateCracks * 2; i++) {
      const a = hash(i, 3, 8) * 6.3;
      ctx.beginPath(); ctx.moveTo(x, y - 34);
      ctx.lineTo(x + Math.cos(a) * (26 + i * 7), y - 34 + Math.sin(a) * (20 + i * 6)); ctx.stroke();
    }
  }
  const pulse = 1 + Math.sin(now * 0.005) * 0.08;
  ctx.font = `700 ${15 * pulse}px Georgia,serif`; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16,42,60,.82)'; rr(x - 86, y - 158, 172, 30, 15); ctx.fill();
  ctx.fillStyle = '#ffe9f4'; ctx.fillText('🌸 paint spring here!', x, y - 137);
}
function drawShrine(s, now) {
  const x = s.x - cam.x, y = s.y - cam.y, c = SEASONS[s.season];
  ellipse(x, y + 16, 46, 13, 'rgba(24,48,36,.3)');
  if (s.lit) { const g = ctx.createRadialGradient(x, y - 30, 4, x, y - 30, 84); g.addColorStop(0, 'rgba(255,220,130,.55)'); g.addColorStop(1, 'rgba(255,220,130,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 30, 84, 0, 6.3); ctx.fill(); }
  ctx.fillStyle = '#a63d40';
  ctx.fillRect(x - 34, y - 52, 9, 68); ctx.fillRect(x + 25, y - 52, 9, 68);
  ctx.fillRect(x - 46, y - 66, 92, 11); ctx.fillRect(x - 38, y - 44, 76, 8);
  ctx.fillStyle = '#7e2c30'; ctx.fillRect(x - 46, y - 66, 92, 4);
  // lanterns
  for (const lx of [-52, 52]) {
    ctx.fillStyle = '#5d5d66'; ctx.fillRect(x + lx - 3, y - 16, 6, 32);
    ellipse(x + lx, y - 24, 9, 11, s.lit ? '#ffd76a' : '#9aa3ab');
    if (s.lit) ellipse(x + lx, y - 24, 4.5, 6, '#fff3c4');
  }
  ctx.font = '20px serif'; ctx.textAlign = 'center'; ctx.fillText(c.icon, x, y - 76 + Math.sin(now * 0.003 + x) * 3);
  if (!s.lit) { ctx.font = '700 12px Georgia,serif'; ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillText(s.name, x, y + 34); }
}
function drawSpirit(s, now) {
  if (s.got) return;
  const x = s.x - cam.x, y = s.y - cam.y + Math.sin(now * 0.004 + s.x) * 6;
  const g = ctx.createRadialGradient(x, y, 2, x, y, 40);
  g.addColorStop(0, 'rgba(255,240,170,.95)'); g.addColorStop(0.4, 'rgba(255,210,110,.45)'); g.addColorStop(1, 'rgba(255,210,110,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 40, 0, 6.3); ctx.fill();
  ellipse(x, y, 11, 13, '#fff7d6');
  ellipse(x - 3.6, y - 2, 1.9, 2.6, '#5a4632'); ellipse(x + 3.6, y - 2, 1.9, 2.6, '#5a4632');
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y + 2.4, 3.6, 0.25, 2.9); ctx.stroke();
  ellipse(x - 13, y - 3, 7, 3.6, 'rgba(255,255,255,.85)'); ellipse(x + 13, y - 3, 7, 3.6, 'rgba(255,255,255,.85)');
}
function drawPlayer(now) {
  const x = player.x - cam.x, bob = player.moving ? Math.abs(Math.sin(player.walk)) * 4.5 : Math.sin(now * 0.003) * 1.6;
  const y = player.y - cam.y - bob, f = player.face;
  ellipse(player.x - cam.x, player.y - cam.y + 19, 21, 7.5, 'rgba(20,40,34,.34)');
  // flowing scarf
  ctx.strokeStyle = '#e14b5a'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath();
  ctx.moveTo(x - f * 6, y - 34);
  ctx.quadraticCurveTo(x - f * 30, y - 30 + Math.sin(now * 0.008) * 5, x - f * 46, y - 18 + Math.sin(now * 0.008 + 1.4) * 7);
  ctx.stroke();
  // cloak
  const g = ctx.createLinearGradient(x, y - 42, x, y + 18);
  g.addColorStop(0, '#2a9d8f'); g.addColorStop(1, '#1d6f68');
  ctx.fillStyle = g; ctx.beginPath();
  ctx.moveTo(x, y - 44);
  ctx.quadraticCurveTo(x + 19, y - 30, x + 16, y + 12 + Math.sin(player.walk) * (player.moving ? 3 : 0));
  ctx.quadraticCurveTo(x, y + 19, x - 16, y + 12 - Math.sin(player.walk) * (player.moving ? 3 : 0));
  ctx.quadraticCurveTo(x - 19, y - 30, x, y - 44); ctx.fill();
  ctx.strokeStyle = 'rgba(16,54,50,.65)'; ctx.lineWidth = 2; ctx.stroke();
  ellipse(x, y + 13, 15, 4.6, '#f4d58d'); // hem trim
  // boots
  const step = player.moving ? Math.sin(player.walk) * 8 : 0;
  ellipse(x - 8 + step * 0.5, y + 18, 6.4, 4, '#5a3d26'); ellipse(x + 8 - step * 0.5, y + 18, 6.4, 4, '#5a3d26');
  // head, hair, hat
  ellipse(x, y - 52, 14.5, 15.5, '#ffd9b8');
  ctx.fillStyle = '#4a3226'; ctx.beginPath(); ctx.arc(x, y - 56, 14.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ellipse(x - 13, y - 44, 5, 10, '#4a3226'); ellipse(x + 13, y - 44, 5, 10, '#4a3226');
  ellipse(x, y - 66, 21, 6, '#e9b44c'); // straw hat brim
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(x, y - 66, 12.5, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#e14b5a'; ctx.fillRect(x - 12.5, y - 69, 25, 4.6);
  ellipse(x + f * 5.4, y - 51, 2, 2.7, '#33241c'); ellipse(x - f * 4.6, y - 51, 2, 2.7, '#33241c');
  ellipse(x + f * 9.4, y - 45.5, 3.6, 2.3, 'rgba(255,150,160,.75)');
  ctx.strokeStyle = '#a05a44'; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.arc(x + f * 1, y - 45, 3.8, 0.3, 2.8); ctx.stroke();
  // the giant season brush, swung toward the pointer
  const swing = Math.sin(player.brush * Math.PI) * 0.85;
  const ang = (painting || player.brush > 0.02) ? player.aim : (f > 0 ? -0.5 : Math.PI + 0.5);
  const hx = x + f * 13, hy = y - 30;
  const bx = hx + Math.cos(ang - swing) * 74, by = hy + Math.sin(ang - swing) * 74;
  ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx - Math.cos(ang) * 16, hy - Math.sin(ang) * 16); ctx.lineTo(bx, by); ctx.stroke();
  const c = SEASONS[season];
  const tipG = ctx.createRadialGradient(bx, by, 2, bx, by, 30);
  tipG.addColorStop(0, '#ffffff'); tipG.addColorStop(0.35, c.col); tipG.addColorStop(1, c.col2);
  ctx.fillStyle = tipG; ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.quadraticCurveTo(bx + Math.cos(ang + 2.5) * 21, by + Math.sin(ang + 2.5) * 21, bx + Math.cos(ang) * 42, by + Math.sin(ang) * 42);
  ctx.quadraticCurveTo(bx + Math.cos(ang - 2.5) * 21, by + Math.sin(ang - 2.5) * 21, bx, by); ctx.fill();
  ellipse(hx, hy, 5.6, 5.6, '#ffd9b8'); // hand on the brush
  if (painting) for (let i = 0; i < 3; i++)
    particles.push({ x: player.x + (bx - x) + (Math.random() - 0.5) * 22, y: player.y + (by - y) + (Math.random() - 0.5) * 22, vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 50, life: 0, ttl: 0.65, col: Math.random() < 0.5 ? c.col : c.col2, r: 3 + Math.random() * 3.4, grav: 12, petal: true, rot: Math.random() * 6 });
}
function drawFox(now) {
  const x = fox.x - cam.x, y = fox.y - cam.y - Math.abs(Math.sin(fox.hop)) * 7, f = fox.face;
  ellipse(fox.x - cam.x, fox.y - cam.y + 11, 16, 5.4, 'rgba(20,40,34,.3)');
  ctx.strokeStyle = '#e8833a'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath();
  ctx.moveTo(x - f * 13, y); ctx.quadraticCurveTo(x - f * 30, y - 12 + Math.sin(now * 0.01) * 4, x - f * 36, y - 2); ctx.stroke();
  ellipse(x - f * 36, y - 2, 6, 6, '#fff4e4');
  ellipse(x, y, 17, 11.5, '#f09543');
  ellipse(x + f * 4, y + 5, 11, 6.4, '#fff4e4');
  ellipse(x + f * 16, y - 8, 10.5, 9.5, '#f09543');
  ctx.fillStyle = '#f09543';
  ctx.beginPath(); ctx.moveTo(x + f * 9, y - 15); ctx.lineTo(x + f * 12, y - 26); ctx.lineTo(x + f * 17, y - 15); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + f * 18, y - 15); ctx.lineTo(x + f * 23, y - 25); ctx.lineTo(x + f * 25, y - 13); ctx.fill();
  ellipse(x + f * 21, y - 4.5, 5.4, 4.2, '#fff4e4');
  ellipse(x + f * 25.4, y - 6, 2.1, 1.8, '#33241c'); ellipse(x + f * 17, y - 10, 1.8, 2.4, '#33241c');
  ellipse(x - 8, y + 11, 4.6, 3.2, '#c96f2e'); ellipse(x + 9, y + 11, 4.6, 3.2, '#c96f2e');
}
function drawNpc(now) {
  const x = npc.x - cam.x, y = npc.y - cam.y;
  if (x < -90 || x > VW + 90 || y < -120 || y > VH + 60) return;
  ellipse(x, y + 17, 19, 7, 'rgba(20,40,34,.32)');
  ctx.fillStyle = '#6b5b95'; ctx.beginPath();
  ctx.moveTo(x, y - 40); ctx.quadraticCurveTo(x + 17, y - 24, x + 14, y + 15);
  ctx.quadraticCurveTo(x, y + 20, x - 14, y + 15); ctx.quadraticCurveTo(x - 17, y - 24, x, y - 40); ctx.fill();
  ellipse(x, y - 50, 13.5, 14.5, '#f2c9a4');
  ellipse(x, y - 36, 8.5, 9, '#f4f1ea'); // beard
  ellipse(x, y - 63, 19, 5.4, '#574b7a'); ctx.fillStyle = '#6b5b95';
  ctx.beginPath(); ctx.arc(x, y - 63, 11.5, Math.PI, 0); ctx.fill();
  ellipse(x - 4.6, y - 50, 1.9, 2.5, '#33241c'); ellipse(x + 4.6, y - 50, 1.9, 2.5, '#33241c');
  if (dist2(player.x, player.y, npc.x, npc.y) < 210 * 210) {
    const lines = ['“Paint spring east, child —', 'melt the ice gate!”'];
    ctx.font = '700 15px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,250,238,.95)'; rr(x - 118, y - 132, 236, 52, 14); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 9, y - 82); ctx.lineTo(x + 9, y - 82); ctx.lineTo(x, y - 68); ctx.fill();
    ctx.fillStyle = '#3c3350'; ctx.fillText(lines[0], x, y - 110); ctx.fillText(lines[1], x, y - 89);
  }
}

function drawSign(s) {
  const x = s.x - cam.x, y = s.y - cam.y;
  if (x < -160 || x > VW + 160 || y < -80 || y > VH + 60) return;
  ellipse(x, y + 14, 15, 5, 'rgba(20,40,34,.3)');
  ctx.fillStyle = '#7a5230'; ctx.fillRect(x - 3, y - 8, 6, 22);
  ctx.fillStyle = '#a97c50'; rr(x - 17, y - 30, 34, 24, 5); ctx.fill();
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2; rr(x - 17, y - 30, 34, 24, 5); ctx.stroke();
  ctx.font = '14px serif'; ctx.textAlign = 'center'; ctx.fillText('🪧', x, y - 12);
  if (dist2(player.x, player.y, s.x, s.y) < 190 * 190) {
    ctx.font = '700 15px Georgia,serif';
    const w = ctx.measureText(s.text).width + 30;
    ctx.fillStyle = 'rgba(38,30,20,.88)'; rr(x - w / 2, y - 76, w, 34, 12); ctx.fill();
    ctx.fillStyle = '#ffefc9'; ctx.fillText(s.text, x, y - 54);
  }
}
function drawLeafPile(now) {
  const x = LEAF_PILE.x - cam.x, y = LEAF_PILE.y - cam.y;
  if (x < -90 || x > VW + 90 || y < -140 || y > VH + 60) return;
  ellipse(x, y + 10, 44, 15, 'rgba(90,50,20,.32)');
  const cols = ['#e2703a', '#d64541', '#f2a541', '#c65b2e'];
  for (let i = 0; i < 16; i++) ellipse(x + (hash(i, 7, 2) - 0.5) * 72, y + (hash(i, 9, 3) - 0.5) * 22, 11, 6.5, cols[i % 4]);
  if (whirlUntil > now) {
    ctx.strokeStyle = 'rgba(255,190,120,.75)'; ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      const yy = y - 26 - i * 38, rad = 34 - i * 7;
      ctx.beginPath(); ctx.ellipse(x, yy, rad, rad * 0.34, 0, now * 0.01 + i, now * 0.01 + i + 4.2); ctx.stroke();
    }
  }
}
function drawFruitTree(f, now) {
  drawTree(f, now);
  const x = f.x - cam.x, y = f.y - cam.y;
  for (let i = 0; i < 7; i++) {
    const fx = x + (hash(i, f.x | 0, 5) - 0.5) * 52, fy = y - 30 - hash(i, f.y | 0, 6) * 34;
    ellipse(fx, fy, f.ripe && !f.picked ? 6.4 : 4, f.ripe && !f.picked ? 6.4 : 4, f.picked ? 'rgba(140,170,110,.5)' : f.ripe ? '#ff9e57' : '#a9c46a');
    if (f.ripe && !f.picked) ellipse(fx - 2, fy - 2, 2, 2, '#ffe3c2');
  }
}
function render(now) {
  const shX = cam.shake ? (Math.random() - 0.5) * cam.shake : 0;
  const shY = cam.shake ? (Math.random() - 0.5) * cam.shake : 0;
  ctx.save(); ctx.translate(shX, shY);
  // sea backdrop + distant northern peaks (depth behind the island)
  const sea = ctx.createLinearGradient(0, 0, 0, VH);
  sea.addColorStop(0, '#2b7cae'); sea.addColorStop(1, '#174e75');
  ctx.fillStyle = sea; ctx.fillRect(-14, -14, VW + 28, VH + 28);
  const tx0 = clamp(Math.floor(cam.x / T) - 1, 0, W - 1), tx1 = clamp(Math.ceil((cam.x + VW) / T) + 1, 0, W - 1);
  const ty0 = clamp(Math.floor(cam.y / T) - 1, 0, H - 1), ty1 = clamp(Math.ceil((cam.y + VH) / T) + 1, 0, H - 1);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) drawTile(tx, ty, now);
  if (cam.y < 190) { // snow peaks along the north shore
    for (let i = 0; i < 9; i++) {
      const mx = i * 165 + 30 - (cam.x * 0.35 % 165), mh = 92 + hash(i, 4, 2) * 66, my = 118 - cam.y * 0.55;
      ctx.fillStyle = 'rgba(96,120,150,.92)'; ctx.beginPath();
      ctx.moveTo(mx - 96, my); ctx.lineTo(mx, my - mh); ctx.lineTo(mx + 96, my); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4faff'; ctx.beginPath();
      ctx.moveTo(mx - 30, my - mh * 0.68); ctx.lineTo(mx, my - mh); ctx.lineTo(mx + 30, my - mh * 0.68);
      ctx.lineTo(mx + 12, my - mh * 0.58); ctx.lineTo(mx, my - mh * 0.68); ctx.lineTo(mx - 13, my - mh * 0.56);
      ctx.closePath(); ctx.fill();
    }
  }
  drawLeafPile(now);
  // depth-sorted entities
  const ents = [];
  for (const t of trees) if (t.x > cam.x - 70 && t.x < cam.x + VW + 70 && t.y > cam.y - 90 && t.y < cam.y + VH + 70) ents.push({ y: t.y, fn: () => drawTree(t, now) });
  for (const f of fruitTrees) ents.push({ y: f.y, fn: () => drawFruitTree(f, now) });
  for (const r of rocks) if (r.x > cam.x - 50 && r.x < cam.x + VW + 50 && r.y > cam.y - 50 && r.y < cam.y + VH + 50)
    ents.push({ y: r.y, fn: () => { const x = r.x - cam.x, y = r.y - cam.y; ellipse(x, y + 7, 15 * r.s, 6 * r.s, 'rgba(30,44,40,.3)'); ellipse(x, y, 14 * r.s, 10 * r.s, '#93a0a8'); ellipse(x - 4 * r.s, y - 4 * r.s, 8 * r.s, 5.4 * r.s, '#c3ced4'); } });
  for (const s of shrines) ents.push({ y: s.y, fn: () => drawShrine(s, now) });
  for (const s of signs) ents.push({ y: s.y, fn: () => drawSign(s) });
  ents.push({ y: GATE.y + 30, fn: () => drawGate(now) });
  ents.push({ y: npc.y, fn: () => drawNpc(now) });
  ents.push({ y: fox.y, fn: () => drawFox(now) });
  ents.push({ y: player.y, fn: () => drawPlayer(now) });
  ents.sort((a, b) => a.y - b.y).forEach(e => e.fn());
  for (const s of spirits) drawSpirit(s, now);
  // particles
  for (const p of particles) {
    const a = clamp(1 - p.life / p.ttl, 0, 1);
    ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x - cam.x, p.y - cam.y); ctx.rotate(p.rot);
    ctx.fillStyle = p.col;
    if (p.petal) { ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, 6.3); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 6.3); ctx.fill(); }
    ctx.restore();
  }
  // drifting cloud shadows + warm light + vignette
  for (let i = 0; i < 3; i++) {
    const cx = ((now * 0.008 * (i + 1) + i * 520) % (VW + 520)) - 260;
    ellipse(cx, 120 + i * 230, 230, 62, 'rgba(26,54,74,.13)');
  }
  const light = ctx.createRadialGradient(VW * 0.72, VH * 0.16, 60, VW * 0.72, VH * 0.16, 900);
  light.addColorStop(0, 'rgba(255,226,160,.20)'); light.addColorStop(1, 'rgba(255,226,160,0)');
  ctx.fillStyle = light; ctx.fillRect(0, 0, VW, VH);
  const vig = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.52, VW / 2, VH / 2, VH * 0.98);
  vig.addColorStop(0, 'rgba(10,26,38,0)'); vig.addColorStop(1, 'rgba(10,26,38,.34)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, VW, VH);
  // brush cursor ring
  if (pointer.seen) {
    const c = SEASONS[season];
    ctx.strokeStyle = c.col; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(pointer.x, pointer.y, 76 * (painting ? 0.92 : 1), 0, 6.3); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(pointer.x, pointer.y, 70, 0, 6.3); ctx.stroke();
    ctx.font = '26px serif'; ctx.textAlign = 'center'; ctx.fillText(c.icon, pointer.x, pointer.y + 9);
  }
  // floaters
  ctx.textAlign = 'center';
  for (const f of floaters) {
    const rise = (2600 - (f.until - now)) * 0.014;
    ctx.font = '700 21px Georgia,serif';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(24,42,56,.75)';
    ctx.strokeText(f.text, f.x - cam.x, f.y - cam.y - rise);
    ctx.fillStyle = f.col; ctx.fillText(f.text, f.x - cam.x, f.y - cam.y - rise);
  }
  ctx.restore();
  drawHud(now);
}
function drawHud(now) {
  ctx.textAlign = 'left';
  // title plate
  const tg = ctx.createLinearGradient(18, 16, 430, 96);
  tg.addColorStop(0, 'rgba(18,44,62,.88)'); tg.addColorStop(1, 'rgba(18,44,62,.66)');
  ctx.fillStyle = tg; rr(18, 16, 418, 82, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,190,.65)'; ctx.lineWidth = 1.6; rr(18, 16, 418, 82, 18); ctx.stroke();
  ctx.font = '700 31px Georgia,serif'; ctx.fillStyle = '#fff6df';
  ctx.fillText('SEASONBRUSH 四季笔', 36, 54);
  ctx.font = 'italic 15.5px Georgia,serif'; ctx.fillStyle = '#ffd9a8';
  ctx.fillText('Paint the seasons. Open the island.', 37, 80);
  ctx.font = '19px serif'; ctx.fillText('🌸☀️🍂❄️', 318, 82);
  // quest plate
  const q = currentQuest();
  ctx.fillStyle = 'rgba(18,44,62,.78)'; rr(18, 108, 418, 104, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; rr(18, 108, 418, 104, 16); ctx.stroke();
  ctx.font = '700 14px Georgia,serif'; ctx.fillStyle = '#9fd8ff';
  ctx.fillText('QUESTS', 36, 132);
  ctx.font = '700 14.5px Georgia,serif'; ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'right';
  ctx.fillText(`✨ ${spirits.filter(s => s.got).length}/6   ⛩ ${shrines.filter(s => s.lit).length}/5`, 418, 132);
  ctx.textAlign = 'left';
  const shown = quests.filter(v => !v.done).slice(0, 2);
  const doneShown = quests.filter(v => v.done).slice(-1);
  let qy = 158;
  for (const v of doneShown) { ctx.font = '15px Georgia,serif'; ctx.fillStyle = 'rgba(190,240,200,.85)'; ctx.fillText('✓ ' + v.text, 36, qy); qy += 26; }
  shown.forEach((v, i) => {
    ctx.font = i === 0 ? '700 16.5px Georgia,serif' : '15px Georgia,serif';
    ctx.fillStyle = i === 0 ? '#ffffff' : 'rgba(255,255,255,.62)';
    ctx.fillText((i === 0 ? '➤ ' : '· ') + v.text, 36, qy); qy += 26;
  });
  if (!q) { ctx.font = '700 16px Georgia,serif'; ctx.fillStyle = '#ffe9a8'; ctx.fillText('🏆 Island restored — paint freely!', 36, qy); }
  // minimap
  const mw = 196, mh = 134, mx = VW - mw - 18, my = 16;
  ctx.fillStyle = 'rgba(14,38,56,.85)'; rr(mx - 6, my - 6, mw + 12, mh + 12, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,190,.55)'; rr(mx - 6, my - 6, mw + 12, mh + 12, 16); ctx.stroke();
  for (let ty = 0; ty < H; ty += 2) for (let tx = 0; tx < W; tx += 2) {
    const b = base[key(tx, ty)], p = painted.get(key(tx, ty));
    ctx.fillStyle = p ? PAINT_COL[p] : TILE_COL[b];
    ctx.fillRect(mx + tx / W * mw, my + ty / H * mh, mw / W * 2 + 0.6, mh / H * 2 + 0.6);
  }
  if (q && q.at) {
    const pulse = 4 + Math.sin(now * 0.008) * 2;
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(mx + q.at.x / (W * T) * mw, my + q.at.y / (H * T) * mh, pulse + 4, 0, 6.3); ctx.stroke();
    ctx.font = '13px serif'; ctx.textAlign = 'center';
    ctx.fillText('⭐', mx + q.at.x / (W * T) * mw, my + q.at.y / (H * T) * mh + 4.5);
  }
  ellipse(mx + player.x / (W * T) * mw, my + player.y / (H * T) * mh, 4.6, 4.6, '#ffffff');
  ellipse(mx + player.x / (W * T) * mw, my + player.y / (H * T) * mh, 3, 3, '#e14b5a');
  // controls pill + current brush
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(18,44,62,.78)'; rr(18, VH - 52, 486, 36, 18); ctx.fill();
  ctx.font = '700 14.5px Georgia,serif'; ctx.fillStyle = '#eaf4ff';
  ctx.fillText('WASD move · drag to paint · 1-4 seasons · G guide · M sound', 36, VH - 29);
  // toast / banner
  if (toast && toast.until > now) {
    ctx.font = '700 17px Georgia,serif'; ctx.textAlign = 'center';
    const w = ctx.measureText(toast.text).width + 44;
    ctx.fillStyle = 'rgba(24,48,66,.9)'; rr(VW / 2 - w / 2, VH - 168, w, 42, 21); ctx.fill();
    ctx.fillStyle = '#fff3d6'; ctx.fillText(toast.text, VW / 2, VH - 141);
  }
  if (banner && banner.until > now) {
    const a = clamp((banner.until - now) / 700, 0, 1);
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20,46,64,.92)'; rr(VW / 2 - 330, 122, 660, banner.sub ? 88 : 62, 22); ctx.fill();
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2.4; rr(VW / 2 - 330, 122, 660, banner.sub ? 88 : 62, 22); ctx.stroke();
    ctx.font = '700 25px Georgia,serif'; ctx.fillStyle = '#fff6df';
    ctx.fillText(banner.title, VW / 2, 162);
    if (banner.sub) { ctx.font = 'italic 16px Georgia,serif'; ctx.fillStyle = '#ffd9a8'; ctx.fillText(banner.sub, VW / 2, 190); }
    ctx.restore();
  }
}

// ---------- boot / loop ----------
prepaint();
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  update(dt, now); render(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test / automation hooks (also handy for screenshot staging).
window.__SB = {
  state: () => ({
    player: { x: Math.round(player.x), y: Math.round(player.y) },
    season, gateMelted, gateCracks, counts: { ...counts },
    spirits: spirits.filter(s => s.got).length,
    shrines: shrines.filter(s => s.lit).length,
    questsDone: quests.filter(q => q.done).map(q => q.id),
    fruitPicked, fruits: fruitTrees.map(f => ({ ripe: f.ripe, picked: f.picked })),
    banner: banner ? { title: banner.title, sub: banner.sub } : null,
    paintedTiles: painted.size, finished,
  }),
  paintAt: (x, y, s) => paintAt(x, y, s || season),
  teleport: (x, y) => { player.x = x; player.y = y; cam.x = clamp(x - VW / 2, 0, W * T - VW); cam.y = clamp(y - VH / 2, 0, H * T - VH); },
  setSeason, tile: T,
  gate: { ...GATE }, leafPile: { ...LEAF_PILE },
};
