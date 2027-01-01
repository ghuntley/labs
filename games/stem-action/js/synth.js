// Every sound and note is synthesized here. Works on live and offline contexts.
export const midi = n => 440 * 2 ** ((n - 69) / 12);
const noiseCache = new WeakMap();
function noiseBuf(ctx) {
  let b = noiseCache.get(ctx);
  if (!b) { b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = b.getChannelData(0); let s = 22222; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; } noiseCache.set(ctx, b); }
  return b;
}
let nseed = 1; const rnd = () => ((nseed = (nseed * 16807) % 2147483647) / 2147483647);

export function tone(ctx, out, t, { f = 440, f2 = 0, type = 'sine', a = 0.004, d = 0.2, v = 0.2, detune = 0, lp = 0, lp2 = 0, q = 1, hold = 0, vib = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + a + hold + d);
  if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vib; lg.gain.value = f * 0.03; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + a + hold + d + 0.05); }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a);
  if (hold) g.gain.setValueAtTime(v, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
  let n = o;
  if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = q; fl.frequency.setValueAtTime(lp, t); if (lp2) fl.frequency.exponentialRampToValueAtTime(lp2, t + a + hold + d); o.connect(fl); n = fl; }
  n.connect(g).connect(out); o.start(t); o.stop(t + a + hold + d + 0.03);
}
export function noise(ctx, out, t, { type = 'bandpass', f = 1000, f2 = 0, q = 1, a = 0.003, d = 0.2, v = 0.2, hold = 0 }) {
  const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf(ctx); s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + hold + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); if (hold) g.gain.setValueAtTime(v, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
  s.connect(fl).connect(g).connect(out); s.start(t, rnd() * 1.5); s.stop(t + a + hold + d + 0.03);
}
const bell = (ctx, o, t, n, v = 0.12, d = 0.6) => { const f = midi(n); tone(ctx, o, t, { f, d, v }); tone(ctx, o, t, { f: f * 2.01, d: d * 0.5, v: v * 0.4 }); tone(ctx, o, t, { f: f * 3.99, d: d * 0.2, v: v * 0.15 }); };
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

// name → (ctx, out, t, p) ; p.k = pitch multiplier, p.n = step, p.root = key
export const SFX = {
  zap: (c, o, t, p) => { tone(c, o, t, { f: 1250 * p.k, f2: 320, type: 'square', d: 0.07, v: 0.028, lp: 3200 }); tone(c, o, t, { f: 620 * p.k, f2: 200, type: 'triangle', d: 0.08, v: 0.06 }); },
  hit: (c, o, t, p) => noise(c, o, t, { f: 2600 * p.k, q: 2, d: 0.04, v: 0.05 }),
  kill: (c, o, t, p) => { noise(c, o, t, { type: 'lowpass', f: 4000, f2: 200, d: 0.28, v: 0.22 }); tone(c, o, t, { f: 300 * p.k, f2: 60, d: 0.2, v: 0.22 }); tone(c, o, t, { f: 500 * p.k, f2: 1400 * p.k, type: 'square', d: 0.06, v: 0.03, lp: 3000 }); },
  dash: (c, o, t, p) => { noise(c, o, t, { f: 500, f2: 3500 * p.k, q: 1.4, a: 0.02, d: 0.2, v: 0.22 }); tone(c, o, t, { f: 180, f2: 520, d: 0.14, v: 0.08 }); },
  round: (c, o, t, p) => { tone(c, o, t, { f: 260 * p.k, f2: 900, type: 'sawtooth', d: 0.16, v: 0.07, lp: 2500 }); tone(c, o, t, { f: 160, f2: 70, d: 0.14, v: 0.2 }); },
  step: (c, o, t, p) => { const n = p.root + 12 + PENTA[Math.min(8, p.n + 2)]; bell(c, o, t, n, 0.13, 0.4); bell(c, o, t + 0.06, n + 7, 0.09, 0.4); tone(c, o, t, { f: 200, f2: 80, d: 0.12, v: 0.2 }); },
  solve: (c, o, t, p) => {
    const b = p.root + 12 + [0, 2, 4, 7, 9][Math.min(4, p.n)];
    [0, 4, 7, 12, 16].forEach((s, i) => { bell(c, o, t + i * 0.045, b + s, 0.1, 0.7); tone(c, o, t + i * 0.045, { f: midi(b + s), type: 'triangle', d: 0.25, v: 0.06 }); });
    noise(c, o, t, { type: 'lowpass', f: 6000, f2: 150, d: 0.6, v: 0.3 }); tone(c, o, t, { f: 150, f2: 38, d: 0.45, v: 0.4 });
    noise(c, o, t + 0.05, { type: 'highpass', f: 7000, d: 0.5, v: 0.06 });
  },
  miss: (c, o, t) => { tone(c, o, t, { f: 196, type: 'square', d: 0.12, v: 0.06, lp: 1200 }); tone(c, o, t + 0.11, { f: 147, f2: 130, type: 'square', d: 0.22, v: 0.06, lp: 1000 }); },
  bust: (c, o, t) => { tone(c, o, t, { f: 500, f2: 60, type: 'sawtooth', d: 0.5, v: 0.1, lp: 2000, lp2: 200 }); noise(c, o, t, { f: 800, f2: 100, d: 0.4, v: 0.2 }); },
  blocked: (c, o, t) => { tone(c, o, t, { f: 900, type: 'square', d: 0.05, v: 0.04, lp: 2500 }); tone(c, o, t, { f: 1347, d: 0.15, v: 0.06 }); },
  refuse: (c, o, t) => tone(c, o, t, { f: 140, f2: 110, type: 'triangle', d: 0.06, v: 0.08 }),
  lock: (c, o, t) => tone(c, o, t, { f: 1500, f2: 1900, d: 0.04, v: 0.025 }),
  magnet: (c, o, t, p) => { const up = p.n === 1; tone(c, o, t, { f: up ? 110 : 420, f2: up ? 420 : 90, type: 'sawtooth', a: 0.01, d: 0.4, v: 0.12, lp: 1400, lp2: 300, q: 6, vib: 28 }); tone(c, o, t, { f: up ? 220 : 840, f2: up ? 880 : 180, d: 0.35, v: 0.12, vib: 35 }); tone(c, o, t, { f: 120, f2: 45, d: 0.25, v: 0.3 }); },
  circuit: (c, o, t) => { for (let i = 0; i < 7; i++) { noise(c, o, t + i * 0.035 + rnd() * 0.02, { type: 'highpass', f: 2500 + rnd() * 3000, d: 0.04, v: 0.16 }); tone(c, o, t + i * 0.04, { f: 2000 * (0.5 + rnd()), f2: 200, type: 'sawtooth', d: 0.05, v: 0.04 }); } tone(c, o, t, { f: 60, type: 'sawtooth', d: 0.45, v: 0.16, lp: 1800, lp2: 200 }); tone(c, o, t, { f: 120, f2: 40, d: 0.3, v: 0.3 }); },
  heat: (c, o, t) => { noise(c, o, t, { type: 'lowpass', f: 300, f2: 2800, a: 0.06, d: 0.5, v: 0.4 }); noise(c, o, t, { f: 900, f2: 200, a: 0.03, d: 0.6, v: 0.2 }); tone(c, o, t, { f: 90, f2: 40, d: 0.4, v: 0.3 }); },
  cool: (c, o, t, p) => { noise(c, o, t, { type: 'highpass', f: 3000, f2: 8000, a: 0.03, d: 0.5, v: 0.14 }); for (let i = 0; i < 6; i++) bell(c, o, t + i * 0.04, p.root + 24 + PENTA[(i * 2) % 9], 0.045, 0.5); tone(c, o, t, { f: 1800, f2: 500, d: 0.3, v: 0.05 }); },
  light: (c, o, t, p) => { tone(c, o, t, { f: midi(p.root + 12), f2: midi(p.root + 24), type: 'sawtooth', d: 0.12, v: 0.06, lp: 4000 }); [0, 7, 12, 19].forEach(s => tone(c, o, t, { f: midi(p.root + 12 + s), a: 0.01, hold: 0.12, d: 0.4, v: 0.05, type: 'triangle' })); noise(c, o, t, { type: 'highpass', f: 5000, d: 0.4, v: 0.08 }); tone(c, o, t, { f: 140, f2: 50, d: 0.25, v: 0.25 }); },
  strip: (c, o, t, p) => { for (let i = 0; i < 6; i++) tone(c, o, t + rnd() * 0.12, { f: (1800 + rnd() * 2600) * p.k, d: 0.12 + rnd() * 0.15, v: 0.04, type: 'triangle' }); noise(c, o, t, { f: 3500, q: 0.8, d: 0.25, v: 0.2 }); tone(c, o, t, { f: 240, f2: 90, d: 0.15, v: 0.2 }); },
  crash: (c, o, t, p) => { tone(c, o, t, { f: 130 * p.k, f2: 40, d: 0.25, v: 0.35 }); noise(c, o, t, { type: 'lowpass', f: 2500, f2: 200, d: 0.25, v: 0.25 }); tone(c, o, t, { f: 523 * p.k, type: 'square', d: 0.1, v: 0.03, lp: 2000 }); },
  hurt: (c, o, t) => { tone(c, o, t, { f: 220, f2: 55, type: 'sawtooth', d: 0.3, v: 0.18, lp: 1500, lp2: 200 }); noise(c, o, t, { type: 'lowpass', f: 1800, f2: 200, d: 0.25, v: 0.3 }); },
  dodge: (c, o, t, p) => { bell(c, o, t, p.root + 31, 0.06, 0.3); noise(c, o, t, { f: 3000, f2: 7000, d: 0.15, v: 0.06 }); },
  pickup: (c, o, t, p) => { const n = p.root + 24 + PENTA[p.n % 8]; tone(c, o, t, { f: midi(n), d: 0.12, v: 0.07, type: 'triangle' }); tone(c, o, t + 0.05, { f: midi(n + 7), d: 0.16, v: 0.06 }); },
  heal: (c, o, t, p) => [0, 4, 7, 11].forEach((s, i) => tone(c, o, t + i * 0.06, { f: midi(p.root + 12 + s), d: 0.3, v: 0.09, a: 0.01 })),
  dzap: (c, o, t, p) => tone(c, o, t, { f: 1800 * p.k, f2: 2600 * p.k, d: 0.06, v: 0.035 }),
  dlaser: (c, o, t, p) => { tone(c, o, t, { f: 1600 * p.k, f2: 180, type: 'sawtooth', d: 0.22, v: 0.045, lp: 3500, lp2: 500 }); tone(c, o, t, { f: 800 * p.k, f2: 120, d: 0.2, v: 0.06 }); },
  dnova: (c, o, t) => { tone(c, o, t, { f: 200, f2: 50, d: 0.35, v: 0.25 }); noise(c, o, t, { f: 1200, f2: 300, d: 0.3, v: 0.15 }); },
  shield: (c, o, t) => { tone(c, o, t, { f: 300, f2: 600, a: 0.05, d: 0.3, v: 0.08, vib: 12 }); tone(c, o, t, { f: 450, f2: 900, a: 0.05, d: 0.3, v: 0.05 }); },
  hack: (c, o, t) => { for (let i = 0; i < 4; i++) tone(c, o, t + i * 0.04, { f: 800 + Math.floor(rnd() * 8) * 200, type: 'square', d: 0.03, v: 0.025, lp: 4000 }); },
  relay: (c, o, t, p) => { [0, 7, 12, 16, 19, 24].forEach((s, i) => tone(c, o, t + i * 0.05, { f: midi(p.root + 12 + s), type: 'square', d: 0.15, v: 0.035, lp: 3500 })); bell(c, o, t + 0.3, p.root + 36, 0.1, 1); },
  windup: (c, o, t, p) => tone(c, o, t, { f: 300 * p.k, f2: 700 * p.k, a: 0.08, d: 0.25, v: 0.035, type: 'triangle' }),
  warn: (c, o, t) => { tone(c, o, t, { f: 660, type: 'square', d: 0.08, v: 0.035, lp: 2000 }); tone(c, o, t + 0.12, { f: 660, type: 'square', d: 0.08, v: 0.035, lp: 2000 }); },
  eshoot: (c, o, t, p) => tone(c, o, t, { f: 500 * p.k, f2: 180, d: 0.14, v: 0.07, type: 'triangle' }),
  boom: (c, o, t, p) => { tone(c, o, t, { f: 110 * p.k, f2: 30, d: 0.6, v: 0.4 }); noise(c, o, t, { type: 'lowpass', f: 1800, f2: 80, d: 0.7, v: 0.35 }); },
  bigboom: (c, o, t) => { tone(c, o, t, { f: 90, f2: 24, d: 1.8, v: 0.55 }); noise(c, o, t, { type: 'lowpass', f: 5000, f2: 60, d: 2.2, v: 0.5 }); for (let i = 1; i < 6; i++) { noise(c, o, t + i * 0.17, { type: 'lowpass', f: 2000, f2: 100, d: 0.5, v: 0.2 }); tone(c, o, t + i * 0.17, { f: 120, f2: 35, d: 0.4, v: 0.25 }); } },
  rest: (c, o, t, p) => { tone(c, o, t, { f: 600, f2: 150, d: 0.4, v: 0.06, type: 'triangle' }); bell(c, o, t + 0.1, p.root + 19, 0.07, 0.5); },
  wave: (c, o, t, p) => [0, 7, 12].forEach((s, i) => tone(c, o, t + i * 0.09, { f: midi(p.root + s), type: 'sawtooth', a: 0.01, d: 0.3, v: 0.06, lp: 2400, lp2: 500 })),
  clear: (c, o, t, p) => [0, 4, 7, 12].forEach((s, i) => { bell(c, o, t + i * 0.08, p.root + 12 + s, 0.1, 0.8); }),
  eureka: (c, o, t, p) => { for (let i = 0; i < 10; i++) tone(c, o, t + i * 0.04, { f: midi(p.root + PENTA[i] + 12), type: 'square', d: 0.12, v: 0.035, lp: 4000 }); [0, 4, 7, 12, 16].forEach(s => tone(c, o, t + 0.4, { f: midi(p.root + s), type: 'sawtooth', a: 0.02, hold: 0.3, d: 0.8, v: 0.04, lp: 3000, lp2: 600, detune: s * 2 - 8 })); noise(c, o, t, { f: 500, f2: 8000, a: 0.35, d: 0.3, v: 0.1 }); },
  boss: (c, o, t, p) => { [0, 1, 7].forEach(s => tone(c, o, t, { f: midi(p.root - 12 + s), type: 'sawtooth', a: 0.3, hold: 0.8, d: 1, v: 0.09, lp: 300, lp2: 1400 })); SFX.boom(c, o, t, { k: 0.7 }); for (let i = 0; i < 3; i++) tone(c, o, t + i * 0.4, { f: 440, f2: 330, type: 'square', d: 0.25, v: 0.035, lp: 1500 }); },
  win: (c, o, t, p) => { const m = [[0, 0], [4, 0.12], [7, 0.24], [12, 0.36], [7, 0.54], [12, 0.66]]; m.forEach(([s, d], i) => { tone(c, o, t + d, { f: midi(p.root + 12 + s), type: 'square', d: i === 5 ? 1 : 0.14, hold: i === 5 ? 0.3 : 0.03, v: 0.05, lp: 3500 }); tone(c, o, t + d, { f: midi(p.root + s), type: 'sawtooth', d: i === 5 ? 1.2 : 0.14, hold: i === 5 ? 0.3 : 0, v: 0.05, lp: 2000 }); }); [0, 4, 7, 16].forEach(s => bell(c, o, t + 0.66, p.root + 12 + s, 0.08, 1.6)); },
  lose: (c, o, t, p) => [7, 4, 0, -5].forEach((s, i) => tone(c, o, t + i * 0.2, { f: midi(p.root + s), f2: midi(p.root + s - 1), type: 'triangle', d: 0.35, hold: 0.08, v: 0.12 })),
  click: (c, o, t) => tone(c, o, t, { f: 700, f2: 1000, d: 0.05, v: 0.07, type: 'triangle' }),
  back: (c, o, t) => tone(c, o, t, { f: 700, f2: 450, d: 0.06, v: 0.07, type: 'triangle' }),
  code: (c, o, t, p) => [0, 7, 12].forEach((s, i) => tone(c, o, t + i * 0.05, { f: midi(p.root + 24 + s), type: 'square', d: 0.06, v: 0.03, lp: 4000 })),
  star: (c, o, t, p) => { bell(c, o, t, p.root + 24 + [0, 4, 7][p.n % 3], 0.14, 0.9); noise(c, o, t, { type: 'highpass', f: 6000, d: 0.3, v: 0.05 }); },
};

// Map a game event to [sound, opts, minGap].
export function cueFor(e, me) {
  const mine = e.by === me || e.by === undefined;
  switch (e.type) {
    case 'zap': return ['zap', 0, 0.09];
    case 'hit': return ['hit', 0, 0.07];
    case 'kill': return e.src === 'boss' ? ['bigboom', 0, 0] : e.src === 'solve' ? null : ['kill', 0, 0.05];
    case 'dash': return ['dash'];
    case 'round': return ['round'];
    case 'step': return mine ? ['step', e.idx || 0] : null;
    case 'solve': return ['solve', e.streak || 0, mine ? 0 : 0.3, mine ? 1 : 0.4];
    case 'miss': return mine ? ['miss'] : null;
    case 'bust': return mine ? ['bust'] : null;
    case 'blocked': return mine ? ['blocked'] : null;
    case 'refuse': return ['refuse', 0, 0.15];
    case 'lock': return ['lock', 0, 0.2];
    case 'cast': return [e.sci === 'thermal' ? (e.mode === 1 ? 'heat' : 'cool') : e.sci, e.mode];
    case 'surge': return mine ? null : [e.sci === 'thermal' ? (e.mode === 1 ? 'heat' : 'cool') : e.sci, e.mode, 0.2, 0.4];
    case 'strip': return ['strip', 0, 0.08];
    case 'crash': case 'thud': return ['crash', 0, 0.08];
    case 'bridge': return ['circuit'];
    case 'hurt': return ['hurt'];
    case 'ko': return ['bigboom'];
    case 'absorb': return ['blocked'];
    case 'dodge': return ['dodge'];
    case 'pickup': return [e.kind === 'heal' ? 'heal' : 'pickup', 0, 0.05];
    case 'dzap': return ['dzap', 0, 0.08];
    case 'dlaser': return ['dlaser', 0, 0.08];
    case 'dnova': return ['dnova'];
    case 'shield': return ['shield'];
    case 'dhack': return ['hack'];
    case 'relay': case 'revive': return ['relay'];
    case 'wind': return e.act === 8 ? null : [2, 3, 5, 7].includes(e.act) ? ['warn', 0, 0.5] : ['windup', 0, 0.25];
    case 'act': return e.act === 1 ? ['eshoot', 0, 0.1] : e.act === 2 || e.act === 5 || e.act === 7 ? ['boom', 0, 0.15] : e.act === 3 ? ['dash', 0, 0.2] : null;
    case 'rest': return ['rest', 0, 0.5];
    case 'wave': return ['wave'];
    case 'clear': return ['clear'];
    case 'eureka': return ['eureka'];
    case 'boss': case 'phase2': return ['boss'];
    case 'perk': return ['code'];
    case 'codeError': return ['miss'];
  }
  return null;
}

// ---------------------------------------------------------------- music
// One theme, reharmonised per world. Layers: 0 pad+arp, 1 +drums+bass, 2 +lead.
const THEME = [0, null, 7, null, 12, null, 11, 7, null, null, 4, null, 7, null, null, null, 9, null, 7, null, 4, null, 2, 4, null, null, 0, null, null, null, null, null,
  0, null, 7, null, 12, null, 14, 16, null, null, 14, null, 12, null, null, null, 9, null, 12, null, 11, null, 7, 9, null, null, 7, null, null, null, null, null];
export const SONGS = [
  { root: 60, bpm: 112, prog: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], lead: 'triangle', arp: 'triangle' },
  { root: 57, bpm: 124, prog: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], lead: 'square', arp: 'sawtooth', minor: 1 },
  { root: 62, bpm: 116, prog: [[0, 3, 7], [-4, 0, 3], [-7, -3, 0], [-5, -1, 2]], lead: 'sine', arp: 'sine', minor: 1, bell: 1 },
  { root: 55, bpm: 128, prog: [[0, 4, 7], [4, 7, 11], [-3, 0, 4], [-5, -1, 2]], lead: 'sawtooth', arp: 'square' },
  { root: 52, bpm: 140, prog: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 2, 5]], lead: 'sawtooth', arp: 'sawtooth', minor: 1, boss: 1 },
];
const minorize = n => { const m = ((n % 12) + 12) % 12; return m === 4 || m === 9 || m === 11 ? n - 1 : n; };

export function musicStep(c, o, t, song, i, layer) {
  const S = SONGS[song], sx = 60 / S.bpm / 4, bar = Math.floor(i / 16), s = i % 16, ch = S.prog[bar % 4], R = S.root;
  if (s === 0) for (const n of ch) for (const dt of [-7, 7]) tone(c, o, t, { f: midi(R + n), type: 'sawtooth', a: sx * 4, hold: sx * 8, d: sx * 6, v: 0.016, lp: layer ? 1100 : 700, detune: dt });
  // arp
  const pat = [0, 1, 2, 1, 0, 2, 1, 2], an = R + 12 + ch[pat[s % 8]] + (s % 8 > 5 ? 12 : 0);
  if (layer > 0 || s % 2 === 0) {
    if (S.bell) { if (s % 2 === 0 || layer > 1) bell(c, o, t, an + 12, 0.03, 0.5); }
    else tone(c, o, t, { f: midi(an), type: S.arp, d: sx * 1.6, v: S.arp === 'triangle' ? 0.06 : 0.022, lp: 2600, lp2: 500 });
  }
  if (layer < 1) { if (s === 0) tone(c, o, t, { f: midi(R - 12 + ch[0]), d: sx * 14, v: 0.12, a: 0.02 }); return; }
  // drums
  const kick = S.boss ? s % 4 === 0 || s === 14 : s === 0 || s === 8 || s === 10 || (bar % 2 && s === 6);
  if (kick) { tone(c, o, t, { f: 150, f2: 42, d: 0.22, v: 0.42 }); noise(c, o, t, { f: 3000, d: 0.012, v: 0.05 }); }
  if (s === 4 || s === 12) { noise(c, o, t, { f: 1900, q: 0.7, d: 0.16, v: 0.2 }); tone(c, o, t, { f: 210, f2: 160, d: 0.08, v: 0.12, type: 'triangle' }); }
  if (bar % 4 === 3 && s >= 13) noise(c, o, t, { f: 1500 + s * 60, d: 0.08, v: 0.1 });
  if (s % 2 === 0 || layer > 1) noise(c, o, t, { type: 'highpass', f: 8000, d: s % 4 === 2 ? 0.09 : 0.03, v: s % 4 === 2 ? 0.07 : 0.04 });
  // bass
  if ([0, 3, 6, 8, 10, 11, 14].includes(s) || (S.boss && s % 2 === 0)) tone(c, o, t, { f: midi(R - 24 + ch[0] + (s === 6 || s === 14 ? 12 : 0) + (R < 56 ? 12 : 0)), type: 'sawtooth', d: sx * 1.8, hold: sx * 0.4, v: 0.13, lp: 900, lp2: 160, q: 3 });
  // lead
  if (layer > 1 || (layer === 1 && bar % 8 >= 4)) {
    const n = THEME[i % 64];
    if (n !== null) {
      let len = 1; while (len < 4 && THEME[(i + len) % 64] === null) len++;
      const m = R + 12 + (S.minor ? minorize(n) : n);
      if (S.bell) bell(c, o, t, m, 0.09, 0.8);
      else { tone(c, o, t, { f: midi(m), type: S.lead, a: 0.01, hold: sx * len * 0.6, d: sx * 1.5, v: S.lead === 'triangle' ? 0.11 : 0.04, lp: 3200, lp2: 1200, vib: 5.5 }); tone(c, o, t, { f: midi(m), type: S.lead, detune: 9, a: 0.01, hold: sx * len * 0.6, d: sx * 1.5, v: S.lead === 'triangle' ? 0.05 : 0.025, lp: 2400 }); }
    }
  }
}

export function makeBus(ctx, dest) {
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  comp.connect(dest);
  const sfx = ctx.createGain(), mus = ctx.createGain(), duck = ctx.createGain();
  sfx.connect(comp); mus.connect(duck).connect(comp);
  // cheap stereo-ish space: a feedback delay for music
  const dl = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), send = ctx.createGain();
  dl.delayTime.value = 0.27; fb.gain.value = 0.3; lp.frequency.value = 2200; send.gain.value = 0.22;
  mus.connect(send).connect(dl); dl.connect(lp).connect(fb).connect(dl); lp.connect(duck);
  return { sfx, mus, duck, comp };
}

// Per-cue trim so quiet blips and big hits sit together in the mix.
const TRIM = { zap: 2.6, hit: 3, dash: 2.6, miss: 3, bust: 2.2, blocked: 2.2, refuse: 1.8, lock: 2.5, hurt: 2, dodge: 2.5, pickup: 2.4, dzap: 2.6, dlaser: 2.6, hack: 4, relay: 3, windup: 2.5, warn: 3.5, eshoot: 2.2, wave: 3, eureka: 2.2, click: 2, back: 2, code: 3.5, boom: 0.7, kill: 0.9, solve: 0.85, shield: 1.6, round: 1.4 };
export function playCue(ctx, out, name, t, p, vol = 1) {
  const k = (TRIM[name] || 1) * vol;
  if (k !== 1) { const g = ctx.createGain(); g.gain.value = k; g.connect(out); out = g; }
  SFX[name](ctx, out, t, p);
}
