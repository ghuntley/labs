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

const mix = (...parts) => { const n = Math.max(...parts.map(([b, , o = 0]) => b.length + Math.floor(o * SR))); const out = new Float32Array(n); for (const [b, g = 1, o = 0] of parts) { const k = Math.floor(o * SR); for (let i = 0; i < b.length; i++) out[k + i] += b[i] * g; } return out; };
function thud(len, f0, f1, s, nz = 0.6, cut = 900) {
  seed = s; let ph = 0; const F = svf();
  return gen(len, t => { ph += (f1 + (f0 - f1) * Math.exp(-t * 30)) / SR; return Math.tanh((Math.sin(ph * TAU) * 1.2 + F(rnd(), cut, 0.8).lo * nz * 2 * Math.exp(-t * 25)) * 1.5) * Math.exp(-t * 6 / len) * Math.min(1, t * 2000); });
}
function ring(len, f, s, dec = 8) { seed = s; const parts = [1, 2.76, 5.4, 8.93, 1.51].map(k => [f * k * (1 + rnd() * 0.02), 1 / (1 + k * 0.5), dec * (0.7 + k * 0.3)]); return gen(len, t => { let v = 0; for (const [fr, g, d] of parts) v += Math.sin(t * fr * TAU) * g * Math.exp(-t * d); return v; }); }
function noiseHit(len, f, q, dec, s, mode = 'bp') { seed = s; const F = svf(); return gen(len, t => F(rnd(), f, q)[mode] * Math.exp(-t * dec) * Math.min(1, t * 1500)); }
function gun(len, f, s) { return mix([noiseHit(len, 2500, 0.7, 30, s, 'hi'), 0.8], [noiseHit(len, f, 0.8, 12, s + 1, 'lo'), 2], [thud(len, 180, 50, s + 2), 1]); }
function bell(notes, len, dec = 3) { return gen(len, t => { let v = 0; for (const [f, st] of notes) { const u = t - st; if (u < 0) continue; v += (Math.sin(u * f * TAU) + 0.4 * Math.sin(u * f * 2.76 * TAU) * Math.exp(-u * 4) + 0.2 * Math.sin(u * f * 5.4 * TAU) * Math.exp(-u * 8)) * Math.exp(-u * dec) * Math.min(1, u * 400); } return v; }); }
// a breathy, formant-filtered choir-like swell
function choir(len, freqs, s, att = 0.1) {
  seed = s; const F = svf(), G = svf(), ph = freqs.map(() => 0);
  return gen(len, t => { let v = 0; freqs.forEach((f, i) => { ph[i] += f * (1 + 0.006 * Math.sin(t * 30 + i)) / SR; v += (ph[i] % 1) * 2 - 1; }); v /= freqs.length; const e = Math.min(1, t / att) * Math.min(1, (len - t) / (len * 0.6)); return (F(v, 700, 3).bp + G(v, 1150, 4).bp * 0.6 + v * 0.15) * e; });
}
function psi(len, f0, f1, s) {
  seed = s; let ph = 0; const F = svf();
  return gen(len, t => { const u = t / len; ph += (f0 + (f1 - f0) * u) / SR; const e = Math.min(1, t * 40) * (1 - u) ** 1.5; return (Math.sin(ph * TAU + Math.sin(ph * TAU * 1.41) * 2.5) * 0.5 + F(rnd(), 800 + 2500 * (1 - u), 5).bp * 1.5 + Math.sin(ph * TAU * 0.25) * 0.6) * e * (0.75 + 0.25 * Math.sin(t * 70)); });
}
function amb(fn, s, len = 4.5) { seed = s; return peak(loopify(gen(len, fn), 0.5), 0.7); }

const D5 = 587.3, N = k => D5 * 2 ** (k / 12);
export const SFX = {
  ui: () => norm(mix([noiseHit(0.06, 1800, 2, 80, 1), 1], [tone([[N(0), 0, 0.08]], 0.08, 'sine', 50), 0.5]), 0.3),
  back: () => norm(mix([noiseHit(0.06, 1200, 2, 80, 2), 1], [tone([[N(-5), 0, 0.08]], 0.08, 'sine', 50), 0.5]), 0.28),
  page: () => norm(whoosh(0.18, 1500, 3500, 2000, 3, 1), 0.18),
  deny: () => norm(mix([thud(0.15, 160, 110, 4, 0.3), 1], [tone([[147, 0, 0.12]], 0.15, 'tri', 20), 0.6]), 0.35),
  swing0: () => norm(whoosh(0.22, 500, 2200, 700, 11, 1.6), 0.5),
  swing1: () => norm(whoosh(0.24, 600, 2600, 800, 12, 1.6), 0.5),
  swing2: () => norm(mix([whoosh(0.36, 300, 1800, 400, 13, 1.3), 1], [psi(0.3, 200, 120, 14), 0.15]), 0.65),
  hit0: () => norm(mix([thud(0.22, 220, 70, 21, 1, 1500), 1], [noiseHit(0.12, 3000, 1.5, 40, 22), 0.7], [ring(0.2, 900, 23, 25), 0.15]), 0.8),
  hit1: () => norm(mix([thud(0.22, 250, 80, 24, 1, 1800), 1], [noiseHit(0.12, 3600, 1.5, 40, 25), 0.7], [ring(0.2, 1100, 26, 25), 0.15]), 0.8),
  hit2: () => norm(verb(mix([thud(0.4, 200, 45, 27, 1.2, 1500), 1.2], [noiseHit(0.2, 2500, 1, 25, 28), 0.9], [ring(0.4, 700, 29, 12), 0.25]), 0.2, 0.3), 0.95),
  clash: () => norm(verb(mix([ring(0.6, 1250, 31, 9), 1], [ring(0.5, 1870, 32, 12), 0.6], [noiseHit(0.1, 4000, 1, 50, 33, 'hi'), 0.8]), 0.2, 0.3), 0.6),
  kill: () => norm(verb(mix([thud(0.5, 160, 40, 35, 1, 800), 1], [noiseHit(0.3, 1200, 1, 15, 36), 0.5]), 0.2, 0.4), 0.8),
  shot: () => norm(verb(mix([gun(0.4, 1400, 41), 1], [boom(0.3, 120, 42, 0.5), 0.4, 0.06]), 0.25, 0.4), 0.8),
  las: () => norm(blaster(2600, 300, 0.2, 0.4, 43), 0.5),
  reload: () => norm(mix([noiseHit(0.05, 2500, 3, 90, 44), 1], [noiseHit(0.06, 1800, 3, 70, 45), 1, 0.25], [ring(0.1, 2000, 46, 50), 0.4, 0.5], [noiseHit(0.06, 3000, 2, 80, 47), 1, 0.5]), 0.4),
  dodge: () => norm(mix([whoosh(0.3, 300, 1200, 400, 51, 1), 1], [thud(0.15, 120, 60, 52, 0.8), 0.3, 0.22]), 0.5),
  perfect: () => norm(verb(mix([bell([[N(12), 0], [N(19), 0.05]], 0.8, 5), 0.6], [whoosh(0.5, 3000, 1500, 300, 53, 2), 0.6]), 0.3, 0.6), 0.55),
  will: () => norm(verb(mix([psi(0.7, 500, 120, 61), 0.8], [thud(0.5, 140, 40, 62, 0.5), 1], [choir(0.7, [147, 220, 294], 63, 0.03), 1.2]), 0.35, 0.8), 0.9),
  sight: () => norm(verb(mix([choir(1.4, [294, 440, 587], 64, 0.3), 1], [bell([[N(12), 0.1], [N(19), 0.25], [N(24), 0.4]], 1.4, 3), 0.3]), 0.4, 1), 0.55),
  charge: () => { const b = psi(0.3, 100, 600, 65).reverse(); return norm(b, 0.6); },
  forbid: () => norm(verb(mix([boom(1.8, 70, 66), 1], [psi(1.4, 900, 60, 67), 0.6], [choir(1.6, [147, 156, 208, 294], 68, 0.02), 1.6]), 0.4, 1.2), 1),
  backlash: () => norm(verb(mix([psi(1.2, 1200, 200, 69), 1], [choir(1.2, [139, 147, 208], 70, 0.05), 1.5]), 0.4, 1), 0.85),
  zap: () => { seed = 71; const F = svf(); return norm(gen(0.4, t => F(rnd() * (rnd() > 0.6 ? 1 : 0.2), 2500, 1).bp * Math.exp(-t * 8) + Math.sin(t * 90 * TAU) * 0.4 * Math.exp(-t * 10)), 0.6); },
  hurt: () => norm(mix([thud(0.3, 150, 50, 75, 1.2, 700), 1], [noiseHit(0.15, 900, 1, 30, 76), 0.6]), 0.85),
  wind: () => norm(mix([whoosh(0.35, 400, 1400, 1600, 77, 3), 1], [tone([[N(-12), 0.05, 0.2]], 0.3, 'tri', 12), 0.15]), 0.3),
  aim: () => { let ph = 0; return norm(gen(0.5, t => { ph += (600 + t * 1400) / SR; return Math.sin(ph * TAU) * (t / 0.5) * (0.6 + 0.4 * Math.sin(t * 120)); }), 0.22); },
  cast: () => norm(verb(psi(0.8, 150, 500, 78), 0.3, 0.5), 0.45),
  boom: () => norm(verb(boom(1.5, 90, 81), 0.25, 0.6), 0.9),
  slam: () => norm(verb(mix([thud(0.7, 120, 35, 82, 1.5, 600), 1], [boom(0.8, 80, 83, 0.4), 0.6]), 0.25, 0.5), 0.9),
  debris: () => norm(verb(mix([thud(0.5, 130, 40, 84, 1.5, 900), 1], [noiseHit(0.6, 1500, 0.7, 8, 85), 0.5], [noiseHit(0.2, 2500, 1, 20, 86), 0.4, 0.12]), 0.2, 0.4), 0.75),
  beam: () => norm(verb(mix([psi(0.7, 220, 180, 87), 1], [noiseHit(0.7, 1500, 1, 4, 88), 0.6]), 0.3, 0.5), 0.7),
  roar: () => { seed = 91; let ph = 0; const F = svf(); return norm(verb(gen(1.4, t => { ph += (70 + 25 * Math.sin(t * 2.2) + rnd() * 8) / SR; const e = Math.min(1, t * 6) * Math.max(0, 1 - t / 1.4); return Math.tanh(F(((ph % 1) * 2 - 1) + rnd() * 0.6, 500 + 300 * Math.sin(t * 3), 2).bp * 4) * e; }), 0.3, 0.8), 0.8); },
  boss: () => norm(verb(mix([boom(2, 55, 92, 0.3), 1], [choir(2, [73.4, 110, 146.8, 155.6], 93, 0.2), 1.5], [bell([[146.8, 0]], 2, 1.5), 0.5]), 0.4, 1.2), 0.9),
  clue: () => norm(verb(mix([bell([[N(0), 0], [N(7), 0.09]], 1, 4), 1], [whoosh(0.2, 1500, 3000, 2000, 95), 0.3]), 0.3, 0.6), 0.5),
  reveal: () => norm(verb(bell([[N(12), 0], [N(15), 0.08], [N(19), 0.16], [N(24), 0.24]], 1.4, 3), 0.4, 0.8), 0.5),
  good: () => norm(verb(bell([[N(-5), 0], [N(0), 0.1], [N(7), 0.2]], 1.2, 3.5), 0.3, 0.6), 0.5),
  ok: () => norm(verb(bell([[N(-5), 0]], 0.7, 5), 0.25, 0.4), 0.4),
  bad: () => norm(verb(mix([thud(0.4, 110, 55, 96, 0.5), 1], [bell([[N(-11), 0], [N(-12), 0]], 0.6, 6), 0.5]), 0.2, 0.4), 0.55),
  glyph: () => norm(verb(mix([bell([[N(0), 0]], 0.8, 5), 1], [choir(0.4, [294], 97, 0.02), 0.6]), 0.3, 0.5), 0.5),
  choice: () => norm(verb(mix([bell([[146.8, 0], [220, 0.02]], 2.2, 1.8), 1], [thud(0.6, 90, 40, 98, 0.3), 0.6]), 0.4, 1.2), 0.7),
  dark: () => norm(verb(mix([bell([[138.6, 0], [196, 0.02]], 2.2, 1.8), 1], [choir(1.8, [73.4, 103.8], 99, 0.2), 1.2]), 0.4, 1.2), 0.7),
  alarm: () => norm(verb(mix([choir(0.8, [294, 311, 440], 100, 0.02), 1], [thud(0.4, 150, 50, 101), 0.8]), 0.3, 0.5), 0.7),
  done: () => norm(verb(mix([bell([[N(-12), 0], [N(-5), 0.12], [N(0), 0.24], [N(4), 0.36]], 1.8, 2.5), 1], [choir(1.6, [147, 220, 294, 370], 102, 0.2), 0.8]), 0.35, 1), 0.6),
  step: () => norm(mix([noiseHit(0.08, 700, 1, 60, 103, 'lo'), 1], [noiseHit(0.05, 2500, 1, 90, 104), 0.2]), 0.25),
  gate: () => norm(verb(bell([[N(7), 0], [N(12), 0.05]], 0.5, 8), 0.2, 0.3), 0.4),
  heart: () => norm(mix([thud(0.2, 80, 45, 105, 0.1), 1], [thud(0.2, 70, 40, 106, 0.1), 0.7, 0.25]), 0.6),
  // loops
  engine: () => { const F = svf(); let br = 0; return amb(t => { br = (br + rnd() * 0.05) * 0.99; let v = 0; for (const [f, g] of [[55, 1], [82.5, 0.5], [110, 0.6], [165, 0.25]]) v += Math.sin(t * f * TAU) * g; return Math.tanh(v * 0.8) * 0.6 + F(br * 3, 400, 1).lo; }, 111, 2.5); },
  wind_: () => { const F = svf(), G = svf(); return amb(t => F(rnd(), 400 + 250 * Math.sin(t * 1.4), 1.5).bp * (0.6 + 0.4 * Math.sin(t * 2.1)) + G(rnd(), 1100 + 300 * Math.sin(t * 0.9), 6).bp * 0.3, 112); },
  rain: () => { const F = svf(), G = svf(); return amb(() => F(rnd(), 3000, 0.5).bp * 0.5 + G(rnd(), 500, 0.7).lo * 0.6 + (rnd() > 0.998 ? rnd() : 0), 113); },
  fire: () => { const F = svf(); let c = 0; return amb(t => { if (rnd() > 0.9993) c = 1; c *= 0.995; return F(rnd(), 300 + 100 * Math.sin(t * 3), 1).lo * 1.5 + rnd() * c * 0.5; }, 114); },
  hum: () => { const F = svf(); return amb(t => Math.sin(t * 50 * TAU) * 0.5 + Math.sin(t * 100 * TAU) * 0.3 + Math.sin(t * 150.5 * TAU) * 0.1 + F(rnd(), 250, 1).lo * 0.8, 115); },
  hall: () => { const F = svf(); return amb(t => F(rnd(), 200, 2).bp * 2 + Math.sin(t * 73.5 * TAU) * 0.08 * (0.5 + 0.5 * Math.sin(t * 1.4)), 116); },
  warp: () => { const F = svf(), G = svf(); return amb(t => F(rnd(), 600 + 400 * Math.sin(t * 1.3), 8).bp * (0.5 + 0.5 * Math.sin(t * 5.3)) + G(rnd(), 1300 + 500 * Math.sin(t * 0.7), 10).bp * (0.5 + 0.5 * Math.sin(t * 3.1)) + Math.sin(t * 55 * TAU + Math.sin(t * 0.7 * TAU) * 3) * 0.3, 117); },
};
