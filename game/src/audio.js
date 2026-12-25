// Tiny synthesized WebAudio: brush chimes, ice cracks, collect arpeggios.
// No assets, no network. Starts lazily on first user gesture.
let ctx = null, master = null, muted = false;
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
let noteIx = 0;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  } catch { ctx = null; }
}
export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; }

function tone(freq, dur = 0.18, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur = 0.12, vol = 0.1, freq = 1800, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master); src.start(t);
}

export const sfx = {
  brush(season) {
    const base = { spring: 0, summer: 2, autumn: 1, winter: 4 }[season] ?? 0;
    tone(PENTA[(base + noteIx++) % PENTA.length], 0.22, 'triangle', 0.1);
    noise(0.09, 0.035, season === 'winter' ? 3200 : 1400);
  },
  crack() { noise(0.16, 0.16, 2600); tone(1560, 0.1, 'square', 0.03, 700); },
  melt() { noise(0.5, 0.12, 900); tone(392, 0.5, 'sine', 0.12, 784); tone(784, 0.6, 'triangle', 0.1, 1174, 0.12); },
  collect() { [659, 880, 1174, 1568].forEach((f, i) => tone(f, 0.3, 'triangle', 0.13, null, i * 0.07)); },
  quest() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, 'triangle', 0.14, null, i * 0.1)); },
  whirl() { noise(0.8, 0.14, 600); tone(300, 0.8, 'sine', 0.1, 900); },
  splash() { noise(0.25, 0.1, 700); },
  step(snow) { noise(0.05, 0.025, snow ? 500 : 900); },
};
