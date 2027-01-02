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


function mix(...parts) {
  const n = Math.max(...parts.map(([b, , at = 0]) => b.length + Math.floor(at * SR))), o = new Float32Array(n);
  for (const [b, g = 1, at = 0] of parts) { const k = Math.floor(at * SR); for (let i = 0; i < b.length; i++) o[k + i] += b[i] * g; }
  return o;
}
// plucked string
function pluck(f, len, s, damp = 0.996) {
  seed = s; const n = Math.max(2, Math.round(SR / f)), d = Float32Array.from({ length: n }, rnd); let k = 0;
  return gen(len, () => { const a = d[k], b = d[(k + 1) % n]; d[k] = (a + b) * 0.5 * damp; k = (k + 1) % n; return a; });
}
function knock(f, len, s, noise = 0.5, dec = 30) {
  seed = s; const F = svf(); let ph = 0;
  return gen(len, t => { ph += f * (1 + 0.8 * Math.exp(-t * 60)) / SR; return (Math.sin(ph * TAU) + F(rnd(), f * 6, 1.5).bp * noise * 2 * Math.exp(-t * 40)) * Math.exp(-t * dec) * Math.min(1, t * 1500); });
}
function hiss(len, f, q, s, att = 0.01, dec = 6, mode = 'bp', sweep = 0) {
  seed = s; const F = svf(); return gen(len, t => F(rnd(), Math.max(40, f * (1 + sweep * t / len)), q)[mode] * Math.min(1, t / att) * Math.exp(-t * dec));
}
function chime(notes, len, dec = 6) {
  return gen(len, t => { let v = 0; for (const [f, st, g = 1] of notes) { const u = t - st; if (u < 0) continue; v += g * (Math.sin(u * f * TAU) + 0.35 * Math.sin(u * f * 2.76 * TAU) * Math.exp(-u * 8) + 0.2 * Math.sin(u * f * 2 * TAU)) * Math.exp(-u * dec) * Math.min(1, u * 400); } return v; });
}
function marimba(notes, len) { return gen(len, t => { let v = 0; for (const [f, st] of notes) { const u = t - st; if (u < 0) continue; v += (Math.sin(u * f * TAU) + 0.4 * Math.sin(u * f * 4 * TAU) * Math.exp(-u * 30)) * Math.exp(-u * 9) * Math.min(1, u * 600); } return v; }); }
// a throat: buzzy source through two formants
function cry(len, f0, f1, f2, F1, F2, s, rough = 0.5) {
  seed = s; const A = svf(), B = svf(); let ph = 0, j = 0;
  return gen(len, t => {
    const u = t / len, f = u < 0.3 ? f0 + (f1 - f0) * u / 0.3 : f1 + (f2 - f1) * (u - 0.3) / 0.7;
    j += (rnd() - j) * 0.01; ph += f * (1 + j * rough * 2 + 0.03 * Math.sin(t * 40)) / SR;
    const src = ((ph % 1) * 2 - 1) + rnd() * rough;
    return Math.tanh((A(src, F1 * (0.8 + 0.4 * Math.sin(u * 3)), 3).bp + B(src, F2, 4).bp * 0.6) * 3) * Math.sin(Math.PI * u ** 0.6);
  });
}
function zap(len, f0, f1, s, grit = 0.4) {
  seed = s; let ph = 0; const F = svf();
  return gen(len, t => { const f = f1 + (f0 - f1) * Math.exp(-t * 6 / len); ph += f / SR; return Math.tanh((Math.sin(ph * TAU + Math.sin(ph * TAU * 1.5) * 2) + F(rnd(), f, 2).bp * grit * 2) * 1.6) * Math.exp(-t * 4 / len) * Math.min(1, t * 600); });
}
function horn(notes, len) {
  const F = svf();
  return gen(len, t => { let v = 0, e = 0; for (const [f, st, d] of notes) { const u = t - st; if (u < 0 || u > d) continue; const a = Math.min(1, u * 12) * Math.min(1, (d - u) * 8); e = Math.max(e, a); for (const m of [1, 1.004, 0.5]) v += (((u * f * m) % 1) * 2 - 1) * a * 0.4; } return F(v, 400 + e * 1400, 1).lo; });
}
const D5 = 587.3, st = n => D5 * 2 ** (n / 12);

export const SFX = {
  ui: () => norm(marimba([[st(0), 0], [st(7), 0.04]], 0.25), 0.3),
  back: () => norm(marimba([[st(7), 0], [st(0), 0.04]], 0.25), 0.25),
  // arms
  bow: () => norm(mix([pluck(110, 0.4, 1), 1], [hiss(0.3, 1800, 2, 2, 0.03, 10, 'bp', -0.5), 0.8], [knock(180, 0.1, 3), 0.5]), 0.7),
  spear: () => norm(mix([whoosh(0.4, 400, 1600, 500, 4, 1.6), 1], [knock(120, 0.15, 5), 0.6]), 0.75),
  bolt: () => norm(mix([knock(260, 0.12, 6, 1, 45), 1], [pluck(196, 0.15, 7, 0.98), 0.6], [hiss(0.08, 3000, 1, 8, 0.002, 50), 0.6]), 0.6),
  pod: () => norm(mix([knock(90, 0.5, 9, 0.8, 10), 1], [zap(0.35, 700, 140, 10, 0.8), 0.5], [hiss(0.5, 900, 1, 11, 0.01, 7, 'bp', 1), 0.8]), 0.8),
  mortar: () => norm(verb(mix([knock(60, 0.8, 12, 1, 6), 1.2], [boom(0.6, 80, 13, 0.3), 0.7], [hiss(0.8, 500, 1, 14, 0.02, 4), 0.6]), 0.2, 0.4), 0.85),
  fire: () => norm(mix([pluck(110, 0.3, 15), 0.8], [hiss(0.5, 700, 0.8, 16, 0.03, 6, 'lo', 1.5), 1.2]), 0.7),
  flame: () => norm(hiss(0.25, 600, 0.7, 17, 0.03, 8, 'lo', 0.6), 0.5),
  jetgun: () => norm(mix([hiss(0.25, 1400, 0.8, 18, 0.02, 9, 'bp', -0.4), 1], [knock(70, 0.2, 19, 0.5, 15), 0.7]), 0.5),
  lance: () => norm(verb(mix([zap(0.8, 1200, 70, 20, 1.2), 0.8], [boom(0.7, 90, 21, 0.5), 0.8], [hiss(0.8, 2000, 1, 22, 0.005, 5, 'bp', -0.7), 0.7]), 0.25, 0.5), 0.85),
  maser: () => { let ph = 0; return norm(verb(gen(0.9, t => { ph += (220 + 600 * Math.exp(-t * 5)) / SR; return (Math.sin(ph * TAU + 3 * Math.sin(ph * TAU * 0.5)) * 0.6 + Math.sin(ph * TAU * 3.01) * 0.3) * (0.7 + 0.3 * Math.sin(t * 180)) * Math.exp(-t * 4) * Math.min(1, t * 200); }), 0.4, 0.8), 0.6); },
  dart: () => norm(mix([hiss(0.1, 3500, 2, 23, 0.002, 40), 1], [zap(0.08, 2000, 900, 24), 0.4]), 0.5),
  spine: () => norm(mix([zap(0.25, 900, 300, 25, 1), 0.6], [hiss(0.2, 2000, 2, 26, 0.005, 18), 1]), 0.6),
  spore: () => { let ph = 0; return norm(mix([gen(0.4, t => { ph += (120 + 300 * t * 3) / SR; return Math.sin(ph * TAU) * Math.exp(-t * 9); }), 1], [hiss(0.4, 500, 2, 27, 0.01, 10), 0.6]), 0.7); },
  swap: () => norm(mix([knock(500, 0.08, 28, 1, 60), 1], [knock(380, 0.1, 29, 1, 50), 1, 0.09]), 0.4),
  swing: () => norm(whoosh(0.25, 500, 2000, 600, 30, 1.5), 0.6),
  // impacts
  boom0: () => norm(verb(boom(1.5, 90, 41), 0.25, 0.6)),
  boom1: () => norm(verb(boom(1.8, 70, 42), 0.25, 0.6)),
  bigboom: () => { const a = mix([boom(4.5, 60, 51), 1], [boom(2, 100, 52), 0.6, 0.3], [boom(2.5, 80, 53), 0.6, 0.8]); return norm(verb(a, 0.35, 1.2), 0.95); },
  splat: () => norm(mix([hiss(0.5, 800, 1.5, 54, 0.005, 9, 'lo', -0.6), 1], [knock(100, 0.3, 55), 0.8]), 0.7),
  thud: () => norm(knock(140, 0.2, 56, 1, 25), 0.5),
  hit: () => norm(mix([knock(900, 0.08, 61, 1, 60), 1], [chime([[1760, 0]], 0.08, 50), 0.4]), 0.55),
  direct: () => norm(verb(chime([[st(12), 0], [st(19), 0.05]], 0.5, 9), 0.2, 0.3), 0.55),
  kill: () => norm(verb(mix([marimba([[st(0), 0], [st(7), 0.07]], 0.5), 1], [knock(90, 0.3, 62, 0.6, 12), 0.8]), 0.2, 0.3), 0.6),
  hurt: () => norm(mix([knock(80, 0.35, 71, 1, 12), 1], [hiss(0.2, 1200, 1, 72, 0.003, 20), 0.7]), 0.8),
  hull: () => { seed = 73; const F = svf(); return norm(gen(0.5, t => { let v = F(rnd(), 900, 1).lo * 2; for (const f of [173, 261, 397, 523, 811]) v += Math.sin(t * f * TAU) * 0.25 * Math.exp(-t * (6 + f / 80)); return Math.tanh(v * 1.5) * Math.exp(-t * 8); }), 0.8); },
  block: () => norm(gen(0.3, t => [1210, 1873, 2790].reduce((a, f) => a + Math.sin(t * f * TAU), 0) * Math.exp(-t * 18)), 0.4),
  bump: () => norm(knock(70, 0.4, 74, 1, 10), 0.8),
  // movement
  dash: () => norm(whoosh(0.5, 300, 1800, 400, 101, 1.2), 0.7),
  jet: () => norm(mix([whoosh(0.8, 200, 1200, 600, 102, 0.9), 1], [knock(60, 0.4, 103, 0.5, 8), 0.5]), 0.6),
  line: () => norm(mix([whoosh(0.3, 1200, 3000, 1500, 104, 3), 1], [pluck(300, 0.2, 105, 0.98), 0.4]), 0.5),
  hooked: () => norm(mix([knock(220, 0.2, 106, 1, 25), 1], [pluck(82, 0.5, 107), 0.8]), 0.65),
  unline: () => norm(pluck(130, 0.25, 108, 0.98), 0.35),
  deny: () => norm(mix([knock(150, 0.1, 109, 0.5, 40), 1], [knock(120, 0.12, 110, 0.5, 40), 1, 0.09]), 0.4),
  splash: () => norm(mix([hiss(1, 1500, 0.7, 111, 0.02, 4, 'bp', -0.5), 1], [hiss(0.6, 400, 1, 112, 0.01, 6), 1]), 0.7),
  // creatures
  roar: () => norm(verb(cry(1.4, 70, 130, 55, 500, 1100, 121, 0.7), 0.3, 0.6), 0.85),
  screech: () => norm(verb(cry(0.7, 500, 900, 450, 1800, 3200, 122, 0.4), 0.25, 0.4), 0.6),
  tele: () => { let ph = 0; return norm(gen(0.45, t => { ph += (250 + t * 900) / SR; return (Math.sin(ph * TAU) + 0.4 * Math.sin(ph * TAU * 2.01)) * (t / 0.45) ** 1.5; }), 0.35); },
  bite: () => norm(mix([knock(110, 0.25, 123, 1.5, 18), 1], [hiss(0.15, 2500, 1, 124, 0.002, 30), 0.8]), 0.75),
  // progress
  gate: () => norm(verb(marimba([[st(0), 0], [st(7), 0.06]], 0.5), 0.25, 0.4), 0.45),
  got: () => norm(verb(mix([marimba([[st(2), 0], [st(9), 0.07]], 0.5), 1], [hiss(0.15, 2000, 1, 131, 0.01, 20), 0.3]), 0.2, 0.3), 0.5),
  used: () => norm(mix([knock(300, 0.15, 132, 1, 30), 1], [marimba([[st(-5), 0.05], [st(2), 0.12]], 0.5), 0.7]), 0.5),
  beep: () => norm(tone([[880, 0, 0.08], [1320, 0.09, 0.12]], 0.25, 'tri', 10), 0.4),
  chop: () => norm(mix([knock(200, 0.2, 133, 1.5, 25), 1], [knock(230, 0.2, 134, 1.5, 25), 0.8, 0.14]), 0.7),
  scan: () => norm(verb(chime([[st(12), 0], [st(19), 0.08], [st(24), 0.16]], 0.8, 6), 0.3, 0.5), 0.4),
  lore: () => norm(verb(chime([[st(0), 0], [st(7), 0.1], [st(12), 0.2], [st(14), 0.3], [st(19), 0.4]], 1.4, 4), 0.35, 0.8), 0.5),
  won: () => norm(verb(mix([marimba([[st(-12), 0], [st(-5), 0.1], [st(0), 0.2], [st(4), 0.3]], 1), 1], [chime([[st(7), 0.3]], 1, 4), 0.4]), 0.3, 0.6), 0.55),
  stroke: () => norm(knock(160, 0.2, 135, 1, 22), 0.55),
  wave: () => norm(verb(horn([[146.8, 0, 0.5], [220, 0.25, 0.7]], 1.1), 0.3, 0.6), 0.5),
  alarm: () => norm(verb(horn([[196, 0, 0.25], [185, 0.3, 0.4]], 0.8), 0.25, 0.4), 0.5),
  dead: () => norm(verb(mix([horn([[146.8, 0, 0.5], [110, 0.4, 1.2]], 1.7), 1], [knock(50, 1, 136, 0.5, 4), 1]), 0.35, 0.8), 0.7),
  // war
  take: () => norm(verb(horn([[293.7, 0, 0.18], [440, 0.18, 0.6]], 0.9), 0.3, 0.5), 0.6),
  lost: () => norm(verb(horn([[311, 0, 0.25], [233, 0.28, 0.6]], 1), 0.3, 0.5), 0.6),
  cap: () => norm(verb(mix([horn([[293.7, 0, 0.15], [293.7, 0.18, 0.15], [440, 0.36, 0.3], [587.3, 0.66, 1.1], [370, 0.66, 1.1]], 1.9), 1], [knock(60, 0.8, 141, 0.6, 5), 0.8, 0.66]), 0.3, 0.8), 0.7),
  ret: () => norm(verb(chime([[st(0), 0], [st(-5), 0.12], [st(0), 0.24]], 0.9, 5), 0.3, 0.5), 0.5),
  victory: () => norm(verb(mix([horn([[146.8, 0, 0.3], [220, 0.3, 0.3], [293.7, 0.6, 0.4], [370, 1, 0.3], [440, 1.3, 2], [293.7, 1.3, 2], [185, 1.3, 2]], 3.4), 1], [knock(55, 1.2, 142, 0.6, 3), 1, 1.3]), 0.35, 1), 0.75),
  defeat: () => norm(verb(horn([[220, 0, 0.5], [196, 0.5, 0.5], [174.6, 1, 0.5], [146.8, 1.5, 1.8], [110, 1.5, 1.8]], 3.4), 0.35, 1), 0.65),
  spawn: () => norm(verb(mix([whoosh(0.6, 300, 2500, 1500, 143, 2), 0.6], [chime([[st(-12), 0.1], [st(-5), 0.2]], 0.7, 6), 0.6]), 0.3, 0.4), 0.4),
  board: () => norm(mix([knock(120, 0.3, 144, 1, 15), 1], [whoosh(1, 100, 800, 500, 145, 1), 1, 0.1]), 0.7),
  // story
  thunder: () => norm(verb(mix([boom(3.5, 50, 151, 1.5), 1], [boom(3, 40, 152, 0.2), 0.8, 0.5]), 0.4, 1), 0.9),
  rumble: () => norm(hiss(2.5, 140, 1, 153, 0.6, 1.2, 'lo'), 0.9),
  copters: () => { seed = 154; const F = svf(); return norm(gen(1.6, t => F(rnd(), 900 + t * 500, 2).bp * (0.5 + 0.5 * Math.sin(t * TAU * (14 + t * 10))) * Math.sin(Math.PI * t / 1.6)), 0.5); },
  snap: () => norm(mix([hiss(0.1, 3000, 1, 155, 0.001, 40), 1], [pluck(70, 0.8, 156), 1]), 0.8),
  mist: () => norm(hiss(1.2, 2500, 0.8, 157, 0.2, 2.5), 0.4),
  // loops
  wind: () => { seed = 161; const F = svf(), G = svf(); return peak(loopify(gen(4.5, t => F(rnd(), 450 + 200 * Math.sin(t * TAU / 4), 0.9).bp + G(rnd(), 1100 + 300 * Math.sin(t * TAU / 2), 3).bp * 0.25), 0.5), 0.8); },
  burn: () => { seed = 162; const F = svf(), G = svf(); let br = 0; return peak(loopify(gen(2.5, t => { br = (br + rnd() * 0.05) * 0.99; return F(br * 3, 400, 1).lo + G(rnd(), 1600, 0.8).bp * 0.35 + Math.sin(t * 60 * TAU) * 0.15; }), 0.5), 0.8); },
  hum: () => { seed = 163; const F = svf(); let br = 0; return peak(loopify(gen(2.5, t => { br = (br + rnd() * 0.05) * 0.99; let v = 0; for (const [f, g] of [[50, 1], [75, 0.5], [100, 0.5], [150, 0.2]]) v += Math.sin(t * f * TAU) * g; return v * 0.4 + F(br * 3, 250, 1).lo; }), 0.5), 0.8); },
};
