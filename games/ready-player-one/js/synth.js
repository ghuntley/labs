// Procedural sound effects, rendered to mono PCM. Shared with the trailer mix.
export const SR = 32000;
let seed = 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const buf = s => new Float32Array(Math.floor(s * SR));
const TAU = Math.PI * 2;

// state-variable filter
function svf() { let lo = 0, bp = 0; return (x, f, q = 1) => { const F = 2 * Math.sin(Math.PI * Math.min(f, SR / 6.5) / SR); lo += F * bp; const hi = x - lo - bp / q; bp += F * hi; svf.lo = lo; svf.bp = bp; svf.hi = hi; return svf; }; }
function norm(b, g = 0.9) { let m = 1e-6; for (const v of b) m = Math.max(m, Math.abs(v)); for (let i = 0; i < b.length; i++) b[i] *= g / m; const f = Math.min(200, b.length >> 2); for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f; return b; }
function gen(s, fn) { const b = buf(s); for (let i = 0; i < b.length; i++) b[i] = fn(i / SR, i); return b; }
function verb(b, mix = 0.25, len = 0.6) {
  const o = new Float32Array(b.length + Math.floor(len * SR)); o.set(b);
  const out = new Float32Array(o.length);
  for (const d of [1117, 1427, 1693, 1999]) { const c = new Float32Array(d); let k = 0, l = 0; for (let i = 0; i < o.length; i++) { const y = c[k]; l += (y - l) * 0.35; c[k] = o[i] + l * 0.78; out[i] += y * 0.25; k = (k + 1) % d; } }
  for (let i = 0; i < o.length; i++) o[i] += out[i] * mix;
  return o;
}
function boom(len, f0, s, crack = 1) {
  seed = s; const A = svf(), B = svf(), C = svf(); let ph = 0, brown = 0;
  return gen(len, t => {
    const w = rnd(); brown = (brown + w * 0.06) * 0.985;
    const env = Math.min(1, t * 300) * Math.exp(-t * 4.2 / len);
    ph += (28 + f0 * Math.exp(-t * 9)) / SR;
    const sub = Math.sin(ph * TAU) * Math.exp(-t * 5 / len * 1.5);
    const body = A(w, 120 + 2600 * Math.exp(-t * 7 / len * 1.6), 0.8).lo;
    const rumble = B(brown * 4, 160, 1.2).lo;
    const cr = C(w, 3000, 0.7).hi * Math.exp(-t * 30) * crack;
    const crackle = (rnd() > 0.996 ? rnd() * 3 : 0) * Math.exp(-t * 3 / len);
    return Math.tanh((sub * 1.1 + body * 1.6 + rumble * 1.5) * env * 1.6 + cr * 0.8 + crackle * 0.3);
  });
}
function tone(notes, len, type = 'sine', dec = 8) {
  return gen(len, t => { let v = 0; for (const [f, st, d = len] of notes) { const u = t - st; if (u < 0 || u > d) continue; const p = u * f * TAU; const w = type === 'sq' ? Math.tanh(Math.sin(p) * 4) * 0.5 : type === 'tri' ? Math.sin(p) + Math.sin(p * 2) * 0.3 : Math.sin(p); v += w * Math.exp(-u * dec) * Math.min(1, u * 500) * Math.min(1, (d - u) * 100); } return v; });
}
function whoosh(len, f0, f1, f2, s, q = 1.5) {
  seed = s; const F = svf();
  return gen(len, t => { const u = t / len, f = u < 0.4 ? f0 + (f1 - f0) * u / 0.4 : f1 + (f2 - f1) * (u - 0.4) / 0.6; return F(rnd(), f, q).bp * Math.sin(Math.PI * Math.min(1, u ** 0.7)) ** 2; });
}
function loopify(b, x = 0.25) { const n = Math.floor(x * SR), o = b.slice(0, b.length - n); for (let i = 0; i < n; i++) { const k = i / n; o[i] = b[i] * k + b[b.length - n + i] * (1 - k); } return o; }
function peak(b, g) { let m = 1e-6; for (const v of b) m = Math.max(m, Math.abs(v)); for (let i = 0; i < b.length; i++) b[i] *= g / m; return b; }

const mix = (...parts) => { const n = Math.max(...parts.map(([b, , at = 0]) => b.length + Math.floor(at * SR))), o = new Float32Array(n); for (const [b, g = 1, at = 0] of parts) { const s = Math.floor(at * SR); for (let i = 0; i < b.length; i++) o[s + i] += b[i] * g; } return o; };
const hz = n => 440 * 2 ** ((n - 69) / 12);
const arp = (ns, gap, len, type = 'tri', dec = 6) => tone(ns.map((n, i) => [hz(n), i * gap]), len, type, dec);
function sweep(len, f0, f1, type = 'sine', dec = 6, curve = 1) { let ph = 0; return gen(len, t => { const u = t / len; ph += f0 * (f1 / f0) ** (u ** curve) / SR; const w = type === 'sq' ? (ph % 1 < 0.5 ? 0.6 : -0.6) : type === 'saw' ? (ph % 1) * 2 - 1 : Math.sin(ph * TAU); return w * Math.exp(-t * dec) * Math.min(1, t * 600); }); }
function noise(len, f0, f1, dec, s, mode = 'bp', q = 1) { seed = s; const F = svf(); return gen(len, t => F(rnd(), f0 * (f1 / f0) ** (t / len), q)[mode] * Math.exp(-t * dec) * Math.min(1, t * 800)); }
function thud(len, f, s) { return mix([sweep(len, f * 2.5, f, 'sine', 5 / len, 0.4)], [noise(len * 0.6, 1800, 300, 30, s, 'lo'), 0.8]); }
function clang(len, f, s) { seed = s; const P = [1, 2.76, 5.4, 8.93, 1.51].map(r => [f * r * (1 + rnd() * 0.02), 5 + r * 2]); return gen(len, t => { let v = 0; for (const [q, d] of P) v += Math.sin(t * q * TAU) * Math.exp(-t * d); return v * 0.3 + rnd() * Math.exp(-t * 120); }); }
function zap(len, f0, f1, s) { seed = s; let ph = 0; return gen(len, t => { ph += (f1 + (f0 - f1) * Math.exp(-t * 18)) / SR; return Math.tanh(Math.sin(ph * TAU + Math.sin(ph * TAU * 1.5) * 2.5) * 1.5) * Math.exp(-t * 5 / len) * Math.min(1, t * 900); }); }
function crackle(len, s) { seed = s; const F = svf(); let g = 0; return gen(len, t => { if (rnd() > 0.995) g = 1; g *= 0.995; return F(rnd(), 2500, 0.8).bp * (0.2 + g) * Math.exp(-t * 4 / len) + ((t * 90) % 1 - 0.5) * 0.3 * Math.exp(-t * 6 / len); }); }
function shimmer(len, base, s) { seed = s; const ns = Array.from({ length: 10 }, (_, i) => [hz(base + [0, 4, 7, 11, 12, 14, 16, 19, 23, 24][i]), i * len * 0.05]); return tone(ns, len, 'sine', 5); }
function roar(len, f, s) { seed = s; const F = svf(), G = svf(); let ph = 0; return gen(len, t => { const u = t / len; ph += f * (1 + 0.4 * Math.sin(u * 3)) * (1 + 0.05 * Math.sin(t * 40)) / SR; const x = ((ph % 1) * 2 - 1) + ((ph * 1.49 % 1) * 2 - 1) * 0.6 + F(rnd(), 600, 1.5).bp * 2; return Math.tanh(G(x, 500 + 900 * Math.sin(u * 3), 1.2).lo * 2) * Math.sin(Math.PI * u ** 0.6); }); }

export const SFX = {
  ui: () => norm(tone([[880, 0, 0.05], [1320, 0.03, 0.06]], 0.1, 'sine', 40), 0.3),
  back: () => norm(tone([[880, 0, 0.05], [660, 0.03, 0.06]], 0.1, 'sine', 40), 0.28),
  open: () => norm(mix([whoosh(0.25, 500, 2500, 1500, 3), 0.5], [tone([[660, 0], [990, 0.05]], 0.25, 'sine', 18)]), 0.3),
  deny: () => norm(tone([[160, 0, 0.08], [130, 0.09, 0.1]], 0.2, 'sq', 10), 0.35),
  swing0: () => norm(whoosh(0.22, 500, 2200, 700, 11, 1.6), 0.5),
  swing1: () => norm(whoosh(0.24, 600, 2600, 800, 12, 1.6), 0.5),
  swing2: () => norm(whoosh(0.2, 450, 1900, 600, 13, 1.6), 0.5),
  heavy: () => norm(mix([whoosh(0.4, 250, 1500, 300, 14, 1.2)], [sweep(0.3, 140, 60), 0.5]), 0.7),
  hit0: () => norm(mix([thud(0.18, 90, 21)], [noise(0.08, 3000, 1200, 50, 22), 0.7]), 0.75),
  hit1: () => norm(mix([thud(0.2, 80, 23)], [noise(0.08, 2400, 1000, 50, 24), 0.7]), 0.75),
  hit2: () => norm(mix([thud(0.16, 100, 25)], [noise(0.08, 3500, 1500, 50, 26), 0.7]), 0.75),
  bighit: () => norm(verb(mix([thud(0.4, 55, 27)], [clang(0.4, 420, 28), 0.35], [noise(0.2, 2500, 500, 20, 29), 0.8]), 0.2, 0.3), 0.9),
  crit: () => norm(mix([clang(0.35, 1300, 30)], [thud(0.2, 80, 31)]), 0.7),
  kill: () => norm(verb(mix([thud(0.3, 60, 32)], [noise(0.5, 3000, 400, 8, 33), 0.5], [arp([76, 83], 0.05, 0.3, 'tri', 14), 0.25]), 0.2, 0.3), 0.7),
  hurt: () => norm(mix([thud(0.3, 70, 34)], [sweep(0.2, 300, 120, 'saw', 14), 0.25]), 0.8),
  bolt: () => norm(verb(zap(0.25, 1800, 400, 35), 0.15, 0.2), 0.45),
  ebolt: () => norm(zap(0.3, 900, 200, 36), 0.4),
  impact: () => norm(mix([noise(0.15, 2500, 800, 30, 37)], [sweep(0.1, 900, 300, 'sine', 30), 0.5]), 0.4),
  fire: () => norm(verb(mix([whoosh(0.5, 300, 1500, 600, 38, 0.8)], [noise(0.5, 400, 200, 5, 39, 'lo')]), 0.2, 0.3), 0.7),
  boom0: () => norm(verb(boom(1.3, 90, 41), 0.25, 0.5), 0.85),
  boom1: () => norm(verb(boom(1.5, 70, 42), 0.25, 0.5), 0.85),
  bigboom: () => norm(verb(mix([boom(3.5, 60, 51)], [boom(1.8, 100, 52), 0.6, 0.3], [boom(2, 80, 53), 0.6, 0.8]), 0.3, 1), 0.95),
  zap: () => norm(verb(mix([crackle(0.6, 54)], [thud(0.4, 60, 55), 0.6]), 0.25, 0.4), 0.75),
  nova: () => norm(verb(mix([whoosh(0.45, 300, 2400, 500, 56)], [thud(0.35, 60, 57), 0.8], [clang(0.4, 600, 58), 0.2]), 0.2, 0.3), 0.8),
  dash: () => norm(mix([whoosh(0.4, 300, 2500, 900, 59, 1)], [sweep(0.35, 150, 500, 'saw', 6), 0.15]), 0.7),
  beam: () => { seed = 60; const F = svf(); let a = 0; return norm(verb(gen(1.1, t => { a += (110 + 20 * Math.sin(t * 30)) / SR; return Math.tanh(((a % 1) * 2 - 1) + ((a * 1.51 % 1) * 2 - 1) + F(rnd(), 1500, 1).bp * 2) * Math.min(1, t * 20) * Math.min(1, (1.1 - t) * 3); }), 0.2, 0.4), 0.8); },
  rain: () => norm(verb(mix([sweep(1.2, 1200, 200, 'sine', 1.5), 0.4], [whoosh(1.4, 200, 1200, 300, 61, 0.8)]), 0.3, 0.5), 0.6),
  dodge: () => norm(whoosh(0.3, 300, 1200, 400, 62, 1), 0.5),
  perfect: () => norm(verb(mix([sweep(0.6, 1600, 400, 'sine', 5)], [shimmer(0.6, 84, 63), 0.6]), 0.3, 0.5), 0.5),
  jump: () => norm(whoosh(0.18, 300, 900, 500, 64, 1), 0.25),
  land: () => norm(thud(0.15, 70, 65), 0.4),
  step0: () => norm(noise(0.07, 900, 400, 60, 66, 'lo'), 0.3),
  step1: () => norm(noise(0.07, 1100, 450, 60, 67, 'lo'), 0.3),
  stomp: () => norm(verb(mix([thud(0.6, 35, 68)], [clang(0.3, 180, 69), 0.15]), 0.2, 0.4), 0.7),
  heal: () => norm(verb(shimmer(0.9, 72, 70), 0.35, 0.6), 0.5),
  coin: () => norm(tone([[1568, 0, 0.08], [2093, 0.06, 0.3]], 0.36, 'tri', 12), 0.3),
  pickup: () => norm(verb(arp([72, 76, 79, 84], 0.05, 0.6, 'tri', 9), 0.25, 0.4), 0.5),
  page: () => norm(verb(mix([noise(0.25, 3000, 5000, 12, 71), 0.5], [shimmer(0.8, 79, 72)]), 0.3, 0.5), 0.45),
  level: () => norm(verb(mix([arp([60, 64, 67, 72, 76, 79, 84], 0.07, 1.6, 'tri', 3)], [tone([[hz(48), 0.4], [hz(55), 0.4]], 1.6, 'sine', 2.5)]), 0.35, 0.8), 0.7),
  fanfare: () => norm(verb(mix([arp([55, 60, 64, 67], 0.12, 1, 'saw', 4), 0.3], [tone([[hz(60), 0.5], [hz(64), 0.5], [hz(67), 0.5], [hz(72), 0.5], [hz(48), 0.5]], 3, 'tri', 1.3)], [shimmer(2, 84, 73), 0.4, 0.5]), 0.4, 1.2), 0.8),
  quest: () => norm(verb(arp([67, 72, 76], 0.09, 0.9, 'tri', 6), 0.3, 0.5), 0.45),
  right: () => norm(arp([76, 83], 0.08, 0.5, 'tri', 8), 0.45),
  wrong: () => norm(tone([[196, 0, 0.15], [185, 0.16, 0.25]], 0.45, 'sq', 6), 0.35),
  use: () => norm(tone([[520, 0, 0.06], [780, 0.04, 0.1]], 0.16, 'tri', 30), 0.35),
  warn: () => norm(tone([[330, 0, 0.12], [330, 0.16, 0.12]], 0.32, 'tri', 8), 0.4),
  windup: () => norm(gen(0.35, t => Math.sin(t * TAU * (200 + t * 600)) * (t / 0.35) * Math.min(1, (0.35 - t) * 20)), 0.3),
  roar: () => norm(verb(roar(1.6, 70, 74), 0.3, 0.8), 0.85),
  growl: () => norm(roar(0.5, 110, 75), 0.4),
  die: () => norm(verb(mix([thud(0.6, 45, 76)], [arp([64, 60, 57, 52], 0.18, 1.6, 'tri', 3), 0.6]), 0.35, 0.8), 0.7),
  tele: () => norm(verb(mix([sweep(0.9, 200, 2400, 'sine', 2.5), 0.5], [shimmer(1, 76, 77)], [whoosh(0.9, 300, 4000, 2000, 78), 0.5]), 0.35, 0.6), 0.6),
  gate: () => norm(verb(mix([thud(1, 40, 79)], [tone([[hz(40), 0], [hz(47), 0.1], [hz(52), 0.2], [hz(59), 0.3]], 2.2, 'tri', 1.5)], [noise(1.5, 200, 800, 2, 80, 'lo')]), 0.4, 1), 0.8),
  alarm: () => norm(tone([[880, 0, 0.18], [660, 0.22, 0.18], [880, 0.44, 0.18], [660, 0.66, 0.18]], 0.9, 'sq', 3), 0.35),
  shatter: () => norm(verb(mix([boom(2, 60, 81)], ...[0, 1, 2, 3, 4, 5].map(i => [clang(0.8, 1500 + i * 430, 82 + i), 0.3, i * 0.07])), 0.35, 0.8), 0.85),
  transform: () => norm(verb(mix([sweep(1.5, 100, 1600, 'saw', 1.5), 0.2], [shimmer(1.8, 72, 90)], [boom(1.5, 60, 91), 0.8, 0.6]), 0.35, 0.8), 0.8),
  chime: () => norm(verb(tone([[hz(84), 0], [hz(91), 0.12], [hz(96), 0.24]], 1.2, 'sine', 4), 0.35, 0.6), 0.45),
  mount: () => norm(verb(mix([shimmer(0.7, 67, 92)], [whoosh(0.5, 300, 1500, 600, 93), 0.6]), 0.3, 0.4), 0.5),
  // arcade
  a_shoot: () => norm(sweep(0.1, 1400, 300, 'sq', 20), 0.18),
  a_kill: () => norm(mix([noise(0.25, 3000, 300, 14, 94)], [sweep(0.2, 500, 80, 'sq', 14), 0.5]), 0.3),
  a_blip: () => norm(sweep(0.06, 400, 600, 'sq', 20), 0.18),
  a_coin: () => norm(tone([[988, 0, 0.07], [1319, 0.07, 0.25]], 0.33, 'sq', 8), 0.25),
  a_power: () => norm(arp([60, 64, 67, 72, 76, 79], 0.04, 0.5, 'sq', 8), 0.25),
  a_flap: () => norm(sweep(0.08, 200, 400, 'sq', 20), 0.15),
  a_hurt: () => norm(sweep(0.25, 300, 100, 'sq', 8), 0.28),
  a_die: () => norm(sweep(0.7, 800, 80, 'sq', 3), 0.3),
  a_win: () => norm(arp([72, 76, 79, 84, 79, 84], 0.09, 1.1, 'sq', 5), 0.3),
  a_lose: () => norm(arp([67, 63, 60, 55], 0.16, 1.1, 'sq', 4), 0.3),
  a_swing: () => norm(noise(0.1, 2000, 800, 25, 95), 0.25),
  a_hit: () => norm(mix([sweep(0.12, 200, 80, 'sq', 20)], [noise(0.1, 1500, 500, 30, 96)]), 0.3),
  note: () => norm(verb(gen(0.6, t => (Math.sin(t * 440 * TAU) + 0.4 * Math.sin(t * 880 * TAU) * Math.exp(-t * 8) + 0.2 * ((t * 441) % 1 - 0.5)) * Math.exp(-t * 6) * Math.min(1, t * 400)), 0.25, 0.4), 0.4),
  kick: () => norm(sweep(0.25, 150, 45, 'sine', 14, 0.4), 0.6),
  bass: () => { const F = svf(); return norm(gen(0.3, t => F(((t * 110) % 1) * 2 - 1, 500, 1).lo * Math.exp(-t * 8) * Math.min(1, t * 300)), 0.4); },
  // ambience
  wind: () => { seed = 131; const F = svf(); return peak(loopify(gen(4.5, t => F(rnd(), 400 + 200 * Math.sin(t * 1.4), 0.7).bp * (0.7 + 0.3 * Math.sin(t * 2.1))), 0.5), 0.6); },
  rainfall: () => { seed = 132; const F = svf(), G = svf(); return peak(loopify(gen(3.5, () => F(rnd(), 2500, 0.6).hi * 0.5 + G(rnd(), 500, 0.7).lo * 0.5 + (rnd() > 0.999 ? 1 : 0)), 0.5), 0.6); },
  hum: () => { seed = 133; const F = svf(); return peak(loopify(gen(4.5, t => Math.sin(t * 55 * TAU) * 0.5 + Math.sin(t * 82.5 * TAU) * 0.25 + F(rnd(), 200, 1).lo * 2), 0.5), 0.5); },
};
