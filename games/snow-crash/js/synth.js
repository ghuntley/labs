// Procedural sound effects and score, rendered to mono PCM. Shared with the trailer mix.
export const SR = 24000;
const TAU = Math.PI * 2;
let seed = 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const gen = (s, fn) => { const b = new Float32Array(Math.floor(s * SR)); for (let i = 0; i < b.length; i++) b[i] = fn(i / SR, i); return b; };
function svf() { const o = { lo: 0, bp: 0, hi: 0 }; return (x, f, q = 1) => { const F = 2 * Math.sin(Math.PI * Math.min(f, SR / 6.5) / SR); o.lo += F * o.bp; o.hi = x - o.lo - o.bp / q; o.bp += F * o.hi; return o; }; }
function peak(b, g = 0.9) { let m = 1e-6; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); for (let i = 0; i < b.length; i++) b[i] *= g / m; return b; }
function norm(b, g = 0.9) { peak(b, g); const f = Math.min(200, b.length >> 2); for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f; return b; }
function verb(b, mix = 0.25, len = 0.5) {
  const o = new Float32Array(b.length + Math.floor(len * SR)); o.set(b); const out = new Float32Array(o.length);
  for (const d of [837, 1069, 1271, 1499]) { const c = new Float32Array(d); let k = 0, l = 0; for (let i = 0; i < o.length; i++) { const y = c[k]; l += (y - l) * 0.35; c[k] = o[i] + l * 0.78; out[i] += y * 0.25; k = (k + 1) % d; } }
  for (let i = 0; i < o.length; i++) o[i] += out[i] * mix; return o;
}
const loopify = (b, x = 0.2) => { const n = Math.floor(x * SR), o = b.slice(0, b.length - n); for (let i = 0; i < n; i++) { const k = i / n; o[i] = b[i] * k + b[b.length - n + i] * (1 - k); } return o; };
function tone(notes, len, type = 'sine', dec = 8) {
  return gen(len, t => { let v = 0; for (const [f, st, d = len] of notes) { const u = t - st; if (u < 0 || u > d) continue; const p = u * f * TAU; const w = type === 'sq' ? Math.tanh(Math.sin(p) * 4) * 0.5 : type === 'tri' ? Math.sin(p) + Math.sin(p * 2) * 0.3 + Math.sin(p * 3) * 0.1 : Math.sin(p); v += w * Math.exp(-u * dec) * Math.min(1, u * 500) * Math.min(1, (d - u) * 100); } return v; });
}
function whoosh(len, f0, f1, f2, s, q = 1.5) { seed = s; const F = svf(); return gen(len, t => { const u = t / len, f = u < 0.4 ? f0 + (f1 - f0) * u / 0.4 : f1 + (f2 - f1) * (u - 0.4) / 0.6; return F(rnd(), f, q).bp * Math.sin(Math.PI * Math.min(1, u ** 0.7)) ** 2; }); }
function boom(len, f0, s, crack = 1) {
  seed = s; const A = svf(), B = svf(), C = svf(); let ph = 0, br = 0;
  return gen(len, t => {
    const w = rnd(); br = (br + w * 0.06) * 0.985; const env = Math.min(1, t * 300) * Math.exp(-t * 4.2 / len);
    ph += (28 + f0 * Math.exp(-t * 9)) / SR;
    const sub = Math.sin(ph * TAU) * Math.exp(-t * 7 / len), body = A(w, 120 + 2600 * Math.exp(-t * 11 / len), 0.8).lo, rum = B(br * 4, 160, 1.2).lo;
    return Math.tanh((sub * 1.1 + body * 1.6 + rum * 1.5) * env * 1.6 + C(w, 3000, 0.7).hi * Math.exp(-t * 30) * crack * 0.8);
  });
}
// struck metal: inharmonic partials
function clang(f, len, s, dec = 6) { seed = s; const F = svf(), P = [1, 1.47, 2.09, 2.56, 3.39, 4.17].map(r => r * f * (1 + rnd() * 0.02)); return gen(len, t => { let v = F(rnd(), 3500, 1).hi * Math.exp(-t * 60) * 1.5; P.forEach((p, i) => { if (p < 11000) v += Math.sin(t * p * TAU) * Math.exp(-t * dec * (1 + i * 0.35)) / (1 + i * 0.4); }); return v; }); }
function thud(f, len, s, nz = 0.6) { seed = s; const F = svf(); let ph = 0; return gen(len, t => { ph += (f * (1 + 1.5 * Math.exp(-t * 40))) / SR; return Math.tanh((Math.sin(ph * TAU) * 1.4 + F(rnd(), 1400, 0.8).lo * nz * 3 * Math.exp(-t * 25)) * 1.5) * Math.exp(-t * 5 / len) * Math.min(1, t * 1000); }); }
function sweep(f0, f1, len, type = 'sine', dec = 4) { let ph = 0; return gen(len, t => { const u = t / len; ph += f0 * (f1 / f0) ** u / SR; const w = type === 'saw' ? (ph % 1) * 2 - 1 : type === 'sq' ? Math.sign(Math.sin(ph * TAU)) * 0.5 : Math.sin(ph * TAU); return w * Math.exp(-u * dec) * Math.min(1, t * 400); }); }
const mix = (...bs) => { const o = new Float32Array(Math.max(...bs.map(b => b[0].length + Math.floor((b[2] || 0) * SR)))); for (const [b, g = 1, at = 0] of bs) { const k = Math.floor(at * SR); for (let i = 0; i < b.length; i++) o[i + k] += b[i] * g; } return o; };
const N = m => 440 * 2 ** ((m - 69) / 12);

export const SFX = {
  ui: () => norm(tone([[880, 0, 0.05], [1320, 0.03, 0.06]], 0.1, 'sine', 40), 0.35),
  back: () => norm(tone([[880, 0, 0.05], [660, 0.03, 0.06]], 0.1, 'sine', 40), 0.3),
  next: () => norm(tone([[660, 0, 0.05]], 0.06, 'tri', 50), 0.18),
  deny: () => norm(tone([[160, 0, 0.08], [130, 0.09, 0.1]], 0.2, 'sq', 10), 0.35),
  pick: () => norm(tone([[N(81), 0], [N(88), 0.04]], 0.25, 'tri', 16), 0.4),
  good: () => norm(verb(tone([[N(76), 0], [N(81), 0.07], [N(88), 0.14]], 0.5, 'tri', 9), 0.2, 0.3), 0.5),
  item: () => norm(verb(tone([[N(69), 0], [N(76), 0.08], [N(81), 0.16], [N(85), 0.24]], 0.8, 'tri', 6), 0.3, 0.5), 0.55),
  card: () => norm(tone([[N(93), 0, 0.05], [N(100), 0.06, 0.08]], 0.16, 'sine', 25), 0.2),
  bad: () => norm(mix([tone([[220, 0, 0.3], [233, 0, 0.3]], 0.3, 'sq', 8)], [thud(90, 0.2, 3), 0.6]), 0.5),
  key: () => { seed = 5; const F = svf(); return norm(gen(0.04, t => F(rnd(), 2500, 2).bp * Math.exp(-t * 120)), 0.35); },
  warn: () => norm(tone([[N(81), 0, 0.12], [N(81), 0.16, 0.12]], 0.3, 'sq', 6), 0.35),
  alarm: () => norm(tone([[988, 0, 0.1], [740, 0.13, 0.1], [988, 0.26, 0.1], [740, 0.39, 0.1]], 0.52, 'sq', 4), 0.35),
  tele: () => norm(sweep(500, 1100, 0.3, 'sine', 1), 0.3),
  teleRed: () => norm(mix([sweep(200, 500, 0.45, 'saw', 1), 0.5], [tone([[660, 0, 0.08], [660, 0.12, 0.08]], 0.25, 'sq', 8)]), 0.4),
  // blades
  swish0: () => norm(whoosh(0.22, 800, 3200, 900, 11, 2.5), 0.5), swish1: () => norm(whoosh(0.25, 600, 2600, 700, 12, 2.2), 0.5), swish2: () => norm(whoosh(0.38, 300, 2200, 400, 13, 1.8), 0.65),
  cut0: () => norm(mix([thud(140, 0.18, 21, 1)], [clang(1900, 0.15, 22, 30), 0.25]), 0.75), cut1: () => norm(mix([thud(120, 0.2, 23, 1.2)], [clang(1600, 0.15, 24, 30), 0.25]), 0.75),
  heavy: () => norm(mix([thud(80, 0.4, 25, 1.4)], [clang(1200, 0.3, 26, 15), 0.3]), 0.9),
  punch: () => norm(thud(100, 0.16, 27, 0.8), 0.7),
  block: () => norm(clang(900, 0.4, 31, 12), 0.6),
  parry: () => norm(verb(mix([clang(1250, 1.0, 32, 4)], [clang(1870, 0.8, 33, 5), 0.6], [thud(160, 0.15, 34), 0.6]), 0.3, 0.6), 0.85),
  hurt: () => norm(mix([thud(70, 0.35, 35, 1.2)], [sweep(300, 90, 0.25, 'saw', 5), 0.25]), 0.85),
  down: () => norm(verb(mix([thud(60, 0.6, 36, 1)], [whoosh(0.3, 2000, 800, 200, 37), 0.5]), 0.2, 0.4), 0.85),
  glitch: () => { seed = 38; let h = 0, f = 400; return norm(gen(0.5, (t, i) => { if (i % 700 === 0) { f = 200 + Math.abs(rnd()) * 2400; h = rnd(); } return (h > 0 ? Math.sign(Math.sin(t * f * TAU)) * 0.5 : rnd() * 0.5) * Math.exp(-t * 5); }), 0.45); },
  dash: () => norm(whoosh(0.3, 300, 1400, 300, 41, 1.2), 0.5),
  step0: () => norm(thud(90, 0.07, 42, 1.5), 0.12), step1: () => norm(thud(105, 0.07, 43, 1.5), 0.12),
  shock: () => { seed = 44; return norm(verb(mix([sweep(1800, 60, 0.6, 'saw', 4), 0.5], [gen(0.5, t => rnd() * (Math.sin(t * 300) > 0 ? 1 : 0.2) * Math.exp(-t * 7)), 0.6], [thud(60, 0.5, 45)]), 0.2, 0.4), 0.8); },
  bark: () => { const one = s => { seed = s; const F = svf(); let ph = 0; return gen(0.18, t => { ph += (420 - t * 1200) / SR; return Math.tanh(F(((ph % 1) * 2 - 1) + rnd() * 0.3, 1100, 2).bp * 4) * Math.sin(Math.PI * t / 0.18); }); }; return norm(verb(mix([one(46)], [one(47), 1, 0.22]), 0.2, 0.3), 0.7); },
  power: () => norm(verb(tone([[N(57), 0], [N(64), 0.08], [N(69), 0.16], [N(76), 0.24], [N(81), 0.32]], 1.2, 'tri', 4), 0.3, 0.6), 0.6),
  // vehicles
  boost: () => norm(mix([whoosh(1.2, 150, 1600, 500, 51, 0.9)], [sweep(60, 180, 1.2, 'saw', 2), 0.2]), 0.7),
  near: () => norm(whoosh(0.4, 2200, 1200, 300, 52, 2.5), 0.55),
  crash: () => norm(verb(mix([boom(0.8, 110, 53)], [clang(310, 0.5, 54, 10), 0.5], [clang(2300, 0.4, 55, 14), 0.2]), 0.2, 0.3), 0.9),
  scrape: () => { seed = 56; const F = svf(); return norm(gen(0.35, t => F(rnd(), 2800 + Math.sin(t * 80) * 600, 5).bp * Math.exp(-t * 8)), 0.4); },
  smash: () => norm(mix([thud(180, 0.2, 57, 2)], [clang(500, 0.2, 58, 25), 0.4]), 0.6),
  horn: () => norm(gen(0.45, t => Math.tanh((Math.sin(t * 392 * TAU) + Math.sin(t * 494 * TAU)) * 3) * Math.min(1, t * 50, (0.45 - t) * 30)), 0.4),
  siren: () => { let ph = 0; return norm(gen(0.9, t => { ph += (700 + 500 * Math.sin(t * TAU * 2.2)) / SR; return Math.tanh(Math.sin(ph * TAU) * 2) * Math.min(1, t * 20, (0.9 - t) * 10); }), 0.35); },
  poon: () => norm(mix([sweep(300, 1800, 0.12, 'sine', 1), 0.5], [clang(700, 0.3, 61, 14), 1, 0.1], [thud(150, 0.12, 62), 0.8, 0.1]), 0.6),
  fling: () => norm(mix([whoosh(0.5, 400, 2500, 800, 63), 1], [sweep(300, 900, 0.3, 'sine', 3), 0.3]), 0.55),
  jump: () => norm(mix([thud(220, 0.08, 64, 2)], [whoosh(0.2, 500, 1500, 800, 65), 0.4]), 0.45),
  land: () => norm(mix([thud(110, 0.15, 66, 1.5)], [thud(300, 0.06, 67, 2), 0.5, 0.04]), 0.5),
  splash: () => { seed = 68; const F = svf(); return norm(gen(1.1, t => F(rnd(), 2500 - t * 1500, 0.7).lo * Math.min(1, t * 30) * Math.exp(-t * 4)), 0.7); },
  // guns
  gun0: () => norm(mix([thud(120, 0.12, 71, 2.5)], [clang(2400, 0.06, 72, 60), 0.3]), 0.55), gun1: () => norm(mix([thud(135, 0.12, 73, 2.5)], [clang(2100, 0.06, 74, 60), 0.3]), 0.55),
  shot: () => norm(verb(boom(0.35, 160, 75, 2), 0.3, 0.4), 0.6),
  boom0: () => norm(verb(boom(1.6, 90, 76), 0.25, 0.5)), boom1: () => norm(verb(boom(1.9, 70, 77), 0.25, 0.5)),
  bigboom: () => norm(verb(mix([boom(3.5, 60, 78)], [boom(2, 100, 79), 0.6, 0.3], [boom(2, 80, 80), 0.6, 0.8]), 0.3, 1), 0.95),
  overheat: () => { seed = 81; const F = svf(); return norm(gen(1, t => F(rnd(), 3500 - t * 2000, 1).bp * Math.exp(-t * 3.5)), 0.5); },
  whistle: () => norm(sweep(1800, 500, 1.1, 'sine', -1), 0.2),
  // stings
  win: () => norm(verb(tone([[N(69), 0], [N(73), 0.09], [N(76), 0.18], [N(81), 0.27], [N(57), 0.27]], 1.3, 'tri', 3.5), 0.35, 0.8), 0.6),
  lose: () => norm(verb(tone([[N(64), 0], [N(60), 0.18], [N(57), 0.36], [N(45), 0.36]], 1.5, 'tri', 3), 0.35, 0.8), 0.6),
  chapter: () => norm(verb(tone([[N(57), 0], [N(64), 0], [N(69), 0.12], [N(72), 0.24], [N(76), 0.36], [N(81), 0.6], [N(85), 0.6], [N(45), 0.6]], 2.6, 'tri', 1.8), 0.4, 1.2), 0.65),
  count: () => norm(tone([[N(69), 0, 0.2]], 0.25, 'sq', 8), 0.35), go: () => norm(tone([[N(81), 0, 0.6], [N(88), 0, 0.6]], 0.7, 'sq', 4), 0.4),
  // loops
  engine: () => { seed = 91; const F = svf(); return peak(loopify(gen(1.2, t => { let v = 0; for (const [f, g] of [[50, 1], [100, 0.7], [150, 0.4], [200, 0.3], [300, 0.15]]) v += Math.sin(t * f * TAU) * g; return Math.tanh(v * (0.8 + 0.3 * Math.sin(t * 25 * TAU)) * 1.5) + F(rnd(), 500, 1).lo * 0.5; })), 0.8); },
  hum: () => peak(gen(1, t => Math.sin(t * 110 * TAU) * 0.5 + Math.sin(t * 221 * TAU) * 0.3 + Math.sin(t * 330 * TAU + Math.sin(t * 5 * TAU)) * 0.2), 0.6),
  roll: () => { seed = 92; const F = svf(); return peak(loopify(gen(1.2, t => F(rnd(), 260, 1.5).bp * (0.8 + 0.2 * Math.sin(t * 30 * TAU)) + (t % 0.5 < 0.01 ? rnd() * 0.5 : 0))), 0.8); },
  wind: () => { seed = 93; const F = svf(); return peak(loopify(gen(2.2, t => F(rnd(), 600 + 200 * Math.sin(t * TAU * 0.5), 0.8).bp)), 0.8); },
  rotor: () => { seed = 94; const F = svf(); return peak(loopify(gen(1.2, t => (F(rnd(), 400, 1).lo * 2 + Math.sin(t * 60 * TAU) * 0.5) * (0.3 + 0.7 * Math.max(0, Math.sin(t * 10 * TAU)) ** 3))), 0.8); },
  sea: () => { seed = 95; const F = svf(); return peak(loopify(gen(4.4, t => F(rnd(), 500 + 300 * Math.sin(t * TAU / 4.2), 0.7).lo * (0.5 + 0.5 * Math.sin(t * TAU / 4.2))), 0.4), 0.8); },
  city: () => { seed = 96; const F = svf(); let br = 0; return peak(loopify(gen(3.2, t => { br = (br + rnd() * 0.05) * 0.995; return F(br, 300, 1).lo + Math.sin(t * 60 * TAU) * 0.03; })), 0.8); },
};
export const LOOPS = ['engine', 'hum', 'roll', 'wind', 'rotor', 'sea', 'city'];

// ---------------------------------------------------------------- score
// Each track: tempo, chord roots (MIDI) per bar, and which layers play.
const TRACKS = {
  theme: { bpm: 92, prog: [[45, 0], [41, 1], [48, 1], [43, 1], [45, 0], [41, 1], [50, 0], [40, 1]], drums: 1, bass: 1, arp: 1, lead: [76, 0, 74, 72, 0, 0, 69, 0, 72, 0, 0, 74, 76, 0, 79, 0] },
  drive: { bpm: 128, prog: [[45, 0], [45, 0], [41, 1], [43, 1], [45, 0], [48, 1], [41, 1], [40, 1]], drums: 2, bass: 2, arp: 2, lead: [81, 0, 0, 79, 0, 76, 0, 0, 77, 0, 76, 0, 74, 0, 0, 0] },
  fight: { bpm: 144, prog: [[40, 0], [40, 0], [41, 1], [40, 0], [43, 1], [41, 1], [40, 0], [38, 1]], drums: 3, bass: 3, arp: 0, lead: [64, 0, 65, 0, 64, 0, 0, 70, 69, 0, 0, 0, 67, 0, 65, 0] },
  calm: { bpm: 72, prog: [[45, 0], [41, 1], [43, 1], [40, 0]], drums: 0, bass: 0, arp: 1 },
  meta: { bpm: 108, prog: [[50, 0], [46, 1], [53, 1], [48, 1], [50, 0], [46, 1], [43, 0], [45, 1]], drums: 1, bass: 1, arp: 2 },
  tense: { bpm: 96, prog: [[38, 0], [38, 0], [39, 1], [38, 0]], drums: 4, bass: 1, arp: 0 },
  sea: { bpm: 80, prog: [[43, 0], [39, 1], [46, 1], [41, 1]], drums: 4, bass: 0, arp: 1 },
};
export const MUSIC = Object.keys(TRACKS);

export function music(name) {
  const M = TRACKS[name], beat = 60 / M.bpm, bars = M.prog.length * (M.prog.length < 8 ? 2 : 1), len = Math.round(bars * 4 * beat * SR), o = new Float32Array(len);
  seed = name.length * 31 + M.bpm;
  const add = (at, dur, fn) => { const s0 = Math.round(at * SR), n = Math.floor(dur * SR); for (let i = 0; i < n; i++) o[(s0 + i) % len] += fn(i / SR); };
  const kick = at => { let ph = 0; add(at, 0.3, t => { ph += (45 + 110 * Math.exp(-t * 30)) / SR; return Math.sin(ph * TAU) * Math.exp(-t * 11) * 0.9; }); };
  const snare = at => { const F = svf(); add(at, 0.25, t => (F(rnd(), 1800, 0.8).bp * 1.2 + Math.sin(t * 190 * TAU) * 0.5) * Math.exp(-t * 18) * 0.5); };
  const hat = (at, g = 0.12) => { let l = 0; add(at, 0.06, t => { const w = rnd(), h = w - l; l = w; return h * Math.exp(-t * 70) * g; }); };
  const bass = (at, m, dur, g = 0.3) => { const f = N(m), F = svf(); let ph = 0; add(at, dur, t => { ph += f / SR; return (F((ph % 1) * 2 - 1, 200 + 900 * Math.exp(-t * 12), 1.5).lo + Math.sin(ph * TAU) * 0.6) * Math.min(1, t * 200, (dur - t) * 60) * g; }); };
  const pluck = (at, m, g = 0.1, dec = 9) => { const f = N(m); add(at, 0.5, t => (Math.sin(t * f * TAU + Math.sin(t * f * 2 * TAU) * 1.2 * Math.exp(-t * 10))) * Math.exp(-t * dec) * Math.min(1, t * 300) * g); };
  const pad = (at, m, dur, g) => { const f = N(m), F = svf(); let a = 0, b = 0.3; add(at, dur + 0.6, t => { a += f / SR; b += f * 1.006 / SR; return F(((a % 1) + (b % 1)) - 1, 700, 0.8).lo * Math.min(1, t / 0.5, Math.max(0, (dur + 0.6 - t) / 0.8)) * g; }); };
  const lead = (at, m, dur, g = 0.1) => { const f = N(m), F = svf(); let a = 0, b = 0; add(at, dur, t => { const v = 1 + Math.sin(t * 30) * 0.004 * Math.min(1, t * 3); a += f * v / SR; b += f * 1.004 / SR; return F(((a % 1) * 2 - 1) + ((b % 1) < 0.5 ? 0.6 : -0.6), 1800, 1).lo * Math.min(1, t * 40, (dur - t) * 12) * g; }); };
  for (let bar = 0; bar < bars; bar++) {
    const [root, maj] = M.prog[bar % M.prog.length], ch = [0, maj ? 4 : 3, 7, 12], t0 = bar * 4 * beat, s16 = beat / 4;
    for (const c of ch.slice(0, 3)) pad(t0, root + 12 + c, 4 * beat, M.drums > 1 ? 0.05 : 0.09);
    if (!M.bass) pad(t0, root, 4 * beat, 0.12);
    for (let i = 0; i < 16; i++) {
      const at = t0 + i * s16;
      if (M.drums === 1) { if (i === 0 || i === 10) kick(at); if (i === 8) snare(at); if (i % 2 === 0) hat(at, 0.07); }
      if (M.drums === 2) { if (i % 4 === 0) kick(at); if (i % 8 === 4) snare(at); if (i % 2 === 0 || i % 4 === 3) hat(at, i % 4 === 2 ? 0.14 : 0.07); }
      if (M.drums === 3) { if ([0, 3, 6, 8, 10, 11].includes(i)) kick(at); if (i % 8 === 4 || (bar % 4 === 3 && i > 12)) snare(at); hat(at, 0.08); }
      if (M.drums === 4) { if (i === 0 || i === 3) kick(at); if (i % 4 === 2) hat(at, 0.05); }
      if (M.bass === 1 && i % 2 === 0) bass(at, root - 12 + (i % 8 === 6 ? 12 : 0), s16 * 1.8, 0.22);
      if (M.bass === 2) bass(at, root - 12 + (i % 2 ? 12 : 0), s16 * 0.9, 0.22);
      if (M.bass === 3 && [0, 2, 3, 6, 8, 10, 11, 14].includes(i)) bass(at, root - 12, s16 * 1.5, 0.3);
      if (M.arp === 1 && i % 2 === 0) pluck(at, root + 24 + ch[[0, 1, 2, 3, 2, 1, 2, 3][i / 2]], 0.07, 6);
      if (M.arp === 2) pluck(at, root + 24 + ch[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]], 0.06, 12);
    }
    if (M.lead && bar >= 2) for (let i = 0; i < 4; i++) { const n = M.lead[((bar % 4) * 4 + i)]; if (n) { let d = 1; while (d < 3 && !M.lead[((bar % 4) * 4 + i + d) % 16]) d++; lead(t0 + i * beat, n, d * beat * 0.95, M.drums === 3 ? 0.09 : 0.07); } }
  }
  // wrap-around echo keeps the loop seamless
  const d = Math.round(beat * 0.75 * SR), e = new Float32Array(len);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < len; i++) { const j = (i - d + len) % len; e[i] = (o[j] + e[j]) * 0.28; }
  for (let i = 0; i < len; i++) o[i] = Math.tanh((o[i] + e[i]) * 1.2);
  return peak(o, 0.8);
}
