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
// dispersive "guy wire" chirp: the classic blaster
function blaster(f0, f1, len, grit, s) {
  seed = s; let ph = 0, ph2 = 0; const F = svf();
  // chain of allpasses smears a click into a descending chirp
  const N = 24, ap = new Float32Array(N * 2);
  const b = gen(len, (t, i) => {
    const f = f1 + (f0 - f1) * Math.exp(-t * 16);
    ph += f / SR; ph2 += f * 1.503 / SR;
    const env = Math.exp(-t * (5 / len)) * Math.min(1, t * 800);
    let x = ((ph % 1) * 2 - 1) * 0.6 + Math.sin(ph2 * TAU + Math.sin(ph * TAU * 0.5) * 2) * 0.6;
    let c = (i < 40 ? rnd() : 0) + rnd() * 0.15 * Math.exp(-t * 30);
    for (let k = 0; k < N; k++) { const y = -0.6 * c + ap[k]; ap[k] = c + 0.6 * y; c = y; }
    const n = F(rnd(), f * 1.5, 3).bp;
    return Math.tanh((x + n * grit + c * 2) * 1.8) * env;
  });
  return b;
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

function gun(len, f, s, body = 1) {
  seed = s; const A = svf(), B = svf(); let ph = 0;
  return gen(len, t => { ph += (50 + f * Math.exp(-t * 40)) / SR; const w = rnd();
    return Math.tanh((A(w, 900 + 5000 * Math.exp(-t * 30), 0.7).lo * 2 * Math.exp(-t * 22) + Math.sin(ph * TAU) * body * Math.exp(-t * 18) + B(w, 3500, 1).hi * Math.exp(-t * 90)) * 1.5); });
}
function thud(f, len, s, nz = 0.5, cut = 600) {
  seed = s; const F = svf(); let ph = 0;
  return gen(len, t => { ph += f * (1 + Math.exp(-t * 50)) / SR; return (Math.sin(ph * TAU) + F(rnd(), cut, 1).lo * nz * 3) * Math.exp(-t * 6 / len) * Math.min(1, t * 600); });
}
function metal(fs, len, s, dec = 10) {
  seed = s; return gen(len, t => { let v = rnd() * Math.exp(-t * 120); fs.forEach((f, i) => { v += Math.sin(t * f * TAU) * Math.exp(-t * dec * (1 + i * 0.4)) / (i + 1); }); return v; });
}
function pluck(f, len, s) {
  seed = s; const n = Math.floor(SR / f), d = Float32Array.from({ length: n }, rnd); let k = 0;
  return gen(len, () => { const v = d[k]; d[k] = (v + d[(k + 1) % n]) * 0.497; k = (k + 1) % n; return v; });
}
const mix = (...parts) => { const n = Math.max(...parts.map(([b, , o = 0]) => b.length + Math.floor(o * SR))); const out = new Float32Array(n); for (const [b, g, o = 0] of parts) { const j = Math.floor(o * SR); for (let i = 0; i < b.length; i++) out[i + j] += b[i] * g; } return out; };
const sweep = (f0, f1, len, g = 1) => { let ph = 0; return gen(len, t => { const u = t / len; ph += f0 * (f1 / f0) ** u / SR; return Math.sin(ph * TAU) * Math.sin(Math.PI * u) * g; }); };

export const SFX = {
  ui: () => norm(tone([[660, 0, 0.05], [990, 0.03, 0.07]], 0.11, 'sine', 40), 0.3),
  back: () => norm(tone([[660, 0, 0.05], [440, 0.03, 0.07]], 0.11, 'sine', 40), 0.28),
  next: () => norm(tone([[520, 0, 0.05]], 0.06, 'sine', 60), 0.18),
  beam: () => { seed = 5; const F = svf(); return peak(loopify(gen(1.25, t => Math.tanh(Math.sin(t * 110 * TAU) * 2 + Math.sin(t * 221 * TAU) + Math.sin(t * 1320 * TAU + Math.sin(t * 8 * TAU) * 4) * 0.4) * 0.5 + F(rnd(), 3000, 2).bp * 0.5)), 0.7); },
  zap: () => norm(verb(blaster(2200, 200, 0.25, 0.5, 11), 0.15, 0.2), 0.6),
  bolt: () => { let ph = 0; return norm(gen(0.3, t => { ph += (260 + 1100 * Math.exp(-t * 18)) / SR; return Math.tanh(Math.sin(ph * TAU + Math.sin(ph * TAU * 1.51) * 3) * 2) * Math.exp(-t * 12) * Math.min(1, t * 900); }), 0.6); },
  rifle: () => norm(verb(gun(0.35, 160, 21), 0.25, 0.5), 0.8),
  pistol: () => norm(verb(gun(0.45, 120, 22, 1.4), 0.25, 0.5), 0.85),
  carbine: () => norm(verb(mix([blaster(1600, 240, 0.2, 0.6, 23), 0.7], [gun(0.15, 200, 24), 0.5]), 0.15, 0.2), 0.7),
  reload: () => norm(mix([metal([1800, 2900], 0.08, 1, 50), 0.6], [metal([1200, 2300], 0.1, 2, 40), 0.8, 0.5], [metal([2200, 3400], 0.08, 3, 50), 0.7, 0.8]), 0.4),
  launch: () => norm(verb(mix([thud(90, 0.3, 31), 1], [whoosh(0.5, 400, 1500, 500, 32), 0.6]), 0.2, 0.3), 0.7),
  rocket: () => norm(verb(mix([thud(70, 0.4, 33), 1], [whoosh(1.1, 500, 2500, 600, 34, 1), 1.4]), 0.2, 0.4), 0.8),
  boom0: () => norm(verb(boom(1.5, 90, 41), 0.25, 0.6)),
  boom1: () => norm(verb(boom(1.8, 70, 42), 0.25, 0.6)),
  bigboom: () => norm(verb(mix([boom(3.5, 60, 51), 1], [boom(2, 100, 52), 0.6, 0.3]), 0.35, 1), 0.95),
  swing: () => norm(whoosh(0.25, 500, 2200, 700, 61, 2), 0.45),
  slash: () => norm(mix([thud(120, 0.15, 62, 1, 2000), 1], [metal([900, 1530, 2400], 0.2, 63, 25), 0.4]), 0.7),
  punch: () => norm(thud(80, 0.18, 64, 1, 900), 0.75),
  clang: () => norm(verb(metal([620, 1340, 2210, 3170], 0.6, 65, 8), 0.2, 0.3), 0.6),
  parry: () => norm(verb(mix([metal([1250, 1870, 2790, 3640], 0.9, 66, 5), 1], [tone([[2093, 0]], 0.5, 'sine', 8), 0.3]), 0.3, 0.5), 0.65),
  bow: () => norm(mix([pluck(110, 0.4, 67), 1], [whoosh(0.3, 1500, 3000, 1000, 68, 2), 0.5]), 0.6),
  throw: () => norm(whoosh(0.4, 300, 1400, 400, 69, 1.5), 0.6),
  hit: () => norm(tone([[1500, 0, 0.05], [2250, 0, 0.04]], 0.06, 'sine', 70), 0.3),
  kill: () => norm(mix([thud(70, 0.3, 71, 0.8), 1], [tone([[587, 0], [880, 0.05]], 0.3, 'tri', 14), 0.25]), 0.55),
  hurt: () => norm(mix([thud(60, 0.35, 72, 1.2, 1200), 1], [metal([180, 263, 410], 0.3, 73, 14), 0.4]), 0.85),
  step0: () => norm(thud(90, 0.09, 74, 2, 900), 0.25), step1: () => norm(thud(100, 0.09, 75, 2, 1100), 0.25),
  servo: () => norm(mix([thud(60, 0.14, 76, 1, 700), 1], [sweep(300, 420, 0.12), 0.15]), 0.3),
  jump: () => norm(whoosh(0.25, 300, 900, 500, 77), 0.3),
  land: () => norm(thud(65, 0.2, 78, 1.2, 800), 0.5),
  dodge: () => norm(whoosh(0.35, 300, 1600, 400, 79, 1.2), 0.55),
  deny: () => norm(tone([[160, 0, 0.08], [130, 0.09, 0.1]], 0.2, 'sq', 10), 0.3),
  overheat: () => { seed = 91; const F = svf(); return norm(gen(1.0, t => F(rnd(), 4000 - t * 2500, 1).bp * Math.exp(-t * 3.5) + Math.sin(t * 220 * TAU * (1 - t * 0.3)) * 0.3 * Math.exp(-t * 6)), 0.55); },
  windup: () => norm(sweep(300, 900, 0.45), 0.22),
  warn: () => norm(verb(mix([sweep(180, 260, 1.1), 1], [sweep(271, 390, 1.1), 0.6], [sweep(362, 520, 1.1), 0.3]), 0.4, 0.8), 0.6),
  alarm: () => norm(tone([[880, 0, 0.12], [660, 0.15, 0.12], [880, 0.3, 0.12]], 0.45, 'sq', 5), 0.3),
  pickup: () => norm(tone([[660, 0], [990, 0.07]], 0.3, 'tri', 12), 0.4),
  use: () => norm(mix([metal([700, 1100], 0.1, 81, 40), 0.5], [tone([[440, 0.02], [660, 0.08]], 0.3, 'sine', 12), 0.6]), 0.4),
  good: () => norm(tone([[784, 0], [1175, 0.05]], 0.25, 'tri', 14), 0.35),
  bad: () => norm(tone([[196, 0, 0.15], [185, 0, 0.2]], 0.22, 'sq', 10), 0.3),
  tick: () => norm(tone([[1000, 0, 0.04]], 0.05, 'sine', 50), 0.25),
  done: () => norm(verb(tone([[587, 0], [740, 0.09], [880, 0.18], [1175, 0.27]], 1.0, 'tri', 5), 0.3, 0.6), 0.45),
  rally: () => norm(verb(mix([tone([[294, 0], [440, 0.08], [587, 0.16]], 1.0, 'tri', 4), 1], [whoosh(0.8, 200, 2000, 800, 82), 0.5]), 0.3, 0.6), 0.6),
  gate: () => norm(tone([[880, 0], [1320, 0.04]], 0.3, 'sine', 12), 0.35),
  warp: () => norm(verb(mix([sweep(80, 1600, 1.2), 0.6], [whoosh(1.6, 200, 4000, 200, 83, 1), 1.5], [boom(1.5, 60, 84, 0.3), 0.8, 1.0]), 0.4, 1), 0.8),
  powerdown: () => norm(mix([sweep(600, 40, 1.2), 1], [thud(50, 0.5, 85), 0.6, 1.0]), 0.6),
  trigger: () => norm(verb(mix([sweep(100, 140, 2), 1], [sweep(151, 213, 2), 0.8], [sweep(1200, 1900, 2), 0.2], [boom(1.5, 50, 86, 0.2), 1]), 0.4, 1), 0.7),
  release: () => norm(verb(mix([sweep(500, 120, 1.6), 1], [tone([[294, 0.8], [440, 1.0]], 2.4, 'sine', 2), 0.6]), 0.4, 1), 0.5),
  quake: () => { seed = 87; const F = svf(); let br = 0; return norm(gen(4, t => { br = (br + rnd() * 0.05) * 0.995; return (F(br * 4, 140, 1).lo + Math.sin(t * 38 * TAU) * 0.4) * Math.sin(Math.PI * t / 4) * (0.7 + 0.3 * Math.sin(t * 9)); }), 0.9); },
  radio: () => { seed = 88; const F = svf(); return norm(mix([gen(0.12, t => F(rnd(), 2000, 2).bp * (1 - t / 0.12)), 0.6], [tone([[1200, 0, 0.05]], 0.06, 'sine', 30), 0.4]), 0.2); },
  dead: () => norm(verb(mix([sweep(220, 55, 1.5), 1], [thud(50, 0.8, 89), 1]), 0.4, 1), 0.7),
  roar: () => { seed = 90; const F = svf(); let ph = 0; return norm(verb(gen(1.2, t => { ph += (70 + 30 * Math.sin(t * 3)) / SR; return F(((ph % 1) * 2 - 1) + rnd() * 0.8, 500, 2).lo * Math.sin(Math.PI * t / 1.2); }), 0.4, 0.8), 0.7); },
  // ambience loops
  wind: () => { seed = 131; const F = svf(); return peak(loopify(gen(4.5, t => F(rnd(), 400 + 250 * Math.sin(t * TAU / 4.5) + 80 * Math.sin(t * 2.1), 1.2).bp), 0.5), 0.8); },
  hum: () => { seed = 132; const F = svf(); return peak(loopify(gen(2.5, t => Math.sin(t * 60 * TAU) * 0.5 + Math.sin(t * 120 * TAU) * 0.3 + Math.sin(t * 180 * TAU) * 0.1 + F(rnd(), 300, 1).lo * 0.8)), 0.6); },
  rain: () => { seed = 133; const F = svf(); return peak(loopify(gen(2.5, () => F(rnd(), 3500, 0.6).bp + (rnd() > 0.998 ? 2 : 0))), 0.6); },
  engine: () => { seed = 134; const F = svf(); let br = 0; return peak(loopify(gen(2.25, t => { br = (br + rnd() * 0.05) * 0.99; let v = 0; for (const [f, g] of [[55, 1], [82.5, 0.5], [110, 0.6], [165, 0.25]]) v += Math.sin(t * f * TAU) * g; return Math.tanh(v) * 0.5 + F(br * 3, 400, 1).lo; })), 0.8); },
  fire: () => { seed = 135; const F = svf(); let c = 0; return peak(loopify(gen(2.5, () => { if (rnd() > 0.9993) c = 0.5 + Math.abs(rnd()); c *= 0.985; return Math.tanh(F(rnd(), 500, 0.8).lo * 4 + rnd() * c); })), 0.6); },
};
