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

export const SFX = {
  laser0: () => norm(verb(blaster(2400, 180, 0.32, 0.5, 11), 0.15, 0.2), 0.8),
  laser1: () => norm(verb(blaster(2100, 160, 0.34, 0.6, 12), 0.15, 0.2), 0.8),
  laser2: () => norm(verb(blaster(2700, 200, 0.3, 0.5, 13), 0.15, 0.2), 0.8),
  elaser: () => { seed = 21; let ph = 0; const b = gen(0.28, t => { const f = 300 + 1500 * Math.exp(-t * 22); ph += f / SR; return Math.tanh((Math.sin(ph * TAU + Math.sin(ph * TAU * 2.01) * 3) + ((ph * 0.5) % 1 - 0.5)) * 2) * Math.exp(-t * 14) * Math.min(1, t * 900); }); return norm(b, 0.7); },
  turbo: () => norm(verb(blaster(900, 60, 0.7, 1.2, 31), 0.3, 0.5), 0.8),
  boom0: () => norm(verb(boom(1.6, 90, 41), 0.25, 0.6)),
  boom1: () => norm(verb(boom(1.9, 70, 42), 0.25, 0.6)),
  boom2: () => norm(verb(boom(1.4, 110, 43), 0.25, 0.6)),
  bigboom: () => { const a = boom(4.5, 60, 51), b = boom(2, 100, 52), c = boom(2.5, 80, 53); for (let i = 0; i < b.length; i++) a[i + 9000] += b[i] * 0.6; for (let i = 0; i < c.length; i++) a[i + 26000] += c[i] * 0.6; return norm(verb(a, 0.35, 1.2), 0.95); },
  pop: () => norm(boom(0.7, 120, 44), 0.7),
  hit: () => { seed = 61; const F = svf(); return norm(gen(0.09, t => (F(rnd(), 2500, 2).bp + Math.sin(t * 1300 * TAU) * 0.5 + Math.sin(t * 1970 * TAU) * 0.3) * Math.exp(-t * 55)), 0.6); },
  kill: () => norm(verb(tone([[784, 0], [1175, 0.06], [1568, 0.06]], 0.4, 'tri', 12), 0.2, 0.3), 0.5),
  shield: () => { seed = 71; let ph = 0; const F = svf(); return norm(gen(0.35, t => { ph += (500 + 300 * Math.sin(t * 90)) * Math.exp(-t * 3) / SR; return (Math.sin(ph * TAU) * 0.6 + F(rnd(), 1800, 4).bp) * Math.exp(-t * 11); }), 0.7); },
  hull: () => { seed = 72; const F = svf(); return norm(gen(0.5, t => { let v = F(rnd(), 900, 1).lo * 2; for (const f of [173, 261, 397, 523, 811]) v += Math.sin(t * f * TAU) * 0.25 * Math.exp(-t * (6 + f / 80)); return Math.tanh(v * 1.5) * Math.exp(-t * 8); }), 0.85); },
  torpedo: () => { seed = 81; const F = svf(); let ph = 0; return norm(verb(gen(1.1, t => { ph += (180 + 500 * (1 - Math.exp(-t * 5))) / SR; const wob = 0.6 + 0.4 * Math.sin(t * TAU * 28); return (F(rnd(), 600 + t * 2500, 2).bp * 1.2 + Math.sin(ph * TAU) * 0.5 * wob + Math.sin(t * 70 * TAU) * Math.exp(-t * 12)) * Math.min(1, t * 60) * Math.exp(-t * 3); }), 0.2, 0.4), 0.8); },
  lock: () => norm(tone([[1320, 0, 0.07], [1760, 0.09, 0.16]], 0.26, 'sq', 6), 0.4),
  tick: () => norm(tone([[1100, 0, 0.04]], 0.05, 'sq', 30), 0.3),
  deny: () => norm(tone([[160, 0, 0.08], [130, 0.09, 0.1]], 0.2, 'sq', 10), 0.4),
  alarm: () => norm(tone([[988, 0, 0.1], [740, 0.13, 0.1], [988, 0.26, 0.1], [740, 0.39, 0.1]], 0.52, 'sq', 4), 0.4),
  warn: () => norm(tone([[440, 0, 0.18], [440, 0.24, 0.18]], 0.45, 'tri', 5), 0.5),
  overheat: () => { seed = 91; const F = svf(); return norm(gen(1.0, t => F(rnd(), 4000 - t * 2500, 1).bp * Math.exp(-t * 3.5) + Math.sin(t * 220 * TAU * (1 - t * 0.3)) * 0.3 * Math.exp(-t * 6)), 0.6); },
  evade: () => norm(whoosh(0.6, 300, 1800, 400, 101, 1.2), 0.7),
  boost: () => { const w = whoosh(1.4, 150, 1400, 500, 102, 0.9); let ph = 0; for (let i = 0; i < w.length; i++) { const t = i / SR; ph += (50 + 90 * Math.min(1, t * 1.5)) / SR; w[i] = w[i] * 1.5 + ((ph % 1) * 2 - 1) * 0.25 * Math.sin(Math.PI * t / 1.4); } return norm(w, 0.8); },
  whizz: () => norm(whoosh(0.35, 2500, 1200, 300, 103, 3), 0.6),
  // twin ion howl: detuned, ring-modulated roar with a doppler drop
  flyby: () => { seed = 111; const F = svf(), G = svf(); let a = 0, b = 0, c = 0; return norm(verb(gen(2.2, t => {
    const u = t / 2.2, dop = 1.25 - 0.55 / (1 + Math.exp(-(u - 0.45) * 14)), env = Math.exp(-((u - 0.45) ** 2) / 0.035);
    a += 410 * dop / SR; b += 417 * dop / SR; c += 63 / SR;
    const saw = ((a % 1) * 2 - 1) + ((b % 1) * 2 - 1) + Math.sin(a * TAU * 1.5) * 0.7;
    const roar = F(rnd(), 900 * dop, 2.5).bp * 2.5;
    return Math.tanh(G(saw * (0.6 + 0.4 * Math.sin(c * TAU)) + roar, 2200 * dop, 1).lo * 1.2) * env; }), 0.2, 0.5), 0.8); },
  charge: () => { let ph = 0; return norm(gen(0.5, t => { ph += (300 + t * 1600) / SR; return Math.sin(ph * TAU) * (t / 0.5) * 0.8 + Math.sin(ph * TAU * 1.5) * 0.3 * (t / 0.5); }), 0.35); },
  // astromech chatter
  droid0: () => chirps(5, 1), droid1: () => chirps(7, 2), droid2: () => chirps(4, 3, true),
  ui: () => norm(tone([[880, 0, 0.05], [1320, 0.03, 0.06]], 0.1, 'sine', 40), 0.35),
  back: () => norm(tone([[880, 0, 0.05], [660, 0.03, 0.06]], 0.1, 'sine', 40), 0.3),
  power: () => norm(verb(tone([[392, 0], [523, 0.08], [659, 0.16], [784, 0.24], [1047, 0.32]], 1.0, 'tri', 5), 0.3, 0.5), 0.6),
  foil: () => { seed = 121; const F = svf(); let ph = 0; return norm(gen(0.9, t => { ph += (90 + 60 * t) / SR; const m = t < 0.7 ? (((ph % 1) * 2 - 1) * 0.3 + F(rnd(), 700, 3).bp) * Math.sin(Math.PI * t / 0.7) : 0; const k = t > 0.68 ? Math.sin((t - 0.68) * 120 * TAU) * Math.exp(-(t - 0.68) * 30) + rnd() * Math.exp(-(t - 0.68) * 60) * 0.5 : 0; return m + k; }), 0.6); },
  engine: () => { seed = 131; const F = svf(), G = svf(); let br = 0; return peak(loopify(gen(2.25, t => { br = (br + rnd() * 0.05) * 0.99; let v = 0; for (const [f, g] of [[55, 1], [82.5, 0.5], [110, 0.6], [165.5, 0.25], [220, 0.15]]) v += Math.sin(t * f * TAU + Math.sin(t * TAU * 3) * 0.3) * g; return Math.tanh(v * 0.8) * 0.6 + F(br * 3, 300, 1).lo + G(rnd(), 1200, 2).bp * 0.12; })), 0.8); },
  rush: () => { seed = 132; const F = svf(); return peak(loopify(gen(2.25, t => F(rnd(), 700 + 200 * Math.sin(t * TAU), 0.8).bp + Math.sin(t * 140 * TAU) * 0.1)), 0.8); },
};
function chirps(n, s, sad) {
  seed = s * 977; const segs = []; let t0 = 0;
  for (let i = 0; i < n; i++) { const d = 0.05 + (rnd() * 0.5 + 0.5) * 0.09, f = sad ? 1800 - i * 300 : 1200 + (rnd() * 0.5 + 0.5) * 1800; segs.push([t0, d, f, f * (sad ? 0.7 : 0.7 + (rnd() * 0.5 + 0.5) * 0.8), rnd() > 0.3 ? 40 : 0]); t0 += d + 0.02; }
  let ph = 0;
  return norm(gen(t0 + 0.05, t => { for (const [a, d, f0, f1, tr] of segs) if (t >= a && t < a + d) { const u = (t - a) / d; ph += (f0 + (f1 - f0) * u + Math.sin(t * TAU * tr) * 200 * (tr ? 1 : 0)) / SR; return Math.sin(ph * TAU) * Math.sin(Math.PI * u) ** 0.5; } return 0; }), 0.35);
}
