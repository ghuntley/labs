// Every sound in the pit, synthesised sample by sample. No recordings.
// Pure functions returning Float32Arrays, usable in a worker or in Node.

export const RATE = 32000;
const TAU = Math.PI * 2;

export function rand(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; };
}
const buf = (sec) => new Float32Array(Math.ceil(sec * RATE));

// State-variable filter, Chamberlin style, stable enough below RATE/6.
class SVF {
  constructor() { this.l = 0; this.b = 0; }
  run(x, f, q = 1) {
    const F = 2 * Math.sin((Math.PI * Math.min(f, RATE / 6.5)) / RATE), Q = 1 / q;
    this.l += F * this.b; const h = x - this.l - Q * this.b; this.b += F * h; this.h = h;
    return this;
  }
}
class OnePole { constructor() { this.y = 0; } lp(x, f) { this.y += (1 - Math.exp((-TAU * f) / RATE)) * (x - this.y); return this.y; } }

function norm(b, peak = 0.9) {
  let m = 1e-6; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
  const k = peak / m; for (let i = 0; i < b.length; i++) b[i] *= k;
  const f = Math.min(b.length, 200); for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f;
  return b;
}
function punch(b, drive = 2.5, peak = 0.9) { // saturate so that impacts have body, not just a spike
  norm(b, 1); const k = Math.tanh(drive);
  for (let i = 0; i < b.length; i++) b[i] = (Math.tanh(b[i] * drive) / k) * peak;
  return b;
}
// damped sine partial
function mode(b, t0, f, amp, dec, glide = 0) {
  const s0 = Math.floor(t0 * RATE), n = Math.min(b.length - s0, Math.ceil(dec * 7 * RATE));
  let ph = 0; const w = (TAU * f) / RATE, k = Math.exp(-1 / (dec * RATE)); let e = amp;
  for (let i = 0; i < n; i++) { b[s0 + i] += Math.sin(ph) * e; ph += glide ? w * (1 + glide * (e / amp)) : w; e *= k; }
}
// filtered noise burst. type: 'l' | 'b' | 'h'
function burst(b, r, t0, dur, amp, f, q = 1, type = 'b', att = 0.002, f1 = f, shape = 2) {
  const s0 = Math.floor(t0 * RATE), n = Math.min(b.length - s0, Math.ceil(dur * RATE)), fl = new SVF(), A = Math.max(1, att * RATE);
  for (let i = 0; i < n; i++) {
    const u = i / n; fl.run(r() * 2 - 1, f + (f1 - f) * u, q);
    const v = type === 'l' ? fl.l : type === 'h' ? fl.h : fl.b;
    b[s0 + i] += v * amp * (i < A ? i / A : (1 - u) ** shape);
  }
}
// a scatter of tiny clicks: grit, gravel, splinters
function grit(b, r, t0, span, count, amp, fLo, fHi, dec = 0.004, skew = 2) {
  for (let i = 0; i < count; i++) {
    const u = r() ** skew, t = t0 + u * span, f = fLo * (fHi / fLo) ** r(), a = amp * (0.2 + r()) * (1 - u * 0.8);
    // each grain is a short knock with two inharmonic partials and a puff of band noise
    const d = dec * (0.6 + r() * 1.2);
    mode(b, t, f, a * 0.45, d); mode(b, t, f * (1.41 + r() * 0.3), a * 0.25, d * 0.7);
    if (i % 2 === 0) grain(b, r, t, d * 5, a * 0.8, f);
  }
}
function grain(b, r, t0, dur, amp, f) {
  const s0 = Math.floor(t0 * RATE), n = Math.min(b.length - s0, Math.ceil(dur * RATE)), p = new SVF(), q = new SVF();
  for (let i = 0; i < n; i++) { const u = i / n; b[s0 + i] += q.run(p.run(r() * 2 - 1, f, 1.5).b, f, 1.5).b * amp * 2 * Math.min(1, i / 12) * (1 - u) ** 2; }
}
function thump(b, t0, f, amp, dec, drop = 1) { mode(b, t0, f, amp, dec, drop); }

// ---------------------------------------------------------------- voice-ish breath and effort
function voice(b, r, t0, dur, f0, f1, amp, formants, rough = 0.3, breath = 0.4) {
  const s0 = Math.floor(t0 * RATE), n = Math.min(b.length - s0, Math.floor(dur * RATE));
  const fl = formants.map(() => new SVF()), lp = new OnePole();
  let ph = 0, jit = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    jit += (r() - 0.5) * 0.02; jit *= 0.995;
    const f = (f0 + (f1 - f0) * u) * (1 + jit * rough + 0.01 * Math.sin(u * 40));
    ph += f / RATE; if (ph > 1) ph -= 1;
    const src = (ph < 0.4 ? Math.sin((ph / 0.4) * Math.PI) : ph < 0.6 ? -0.6 * Math.sin(((ph - 0.4) / 0.2) * Math.PI) : 0) - 0.1;
    const x = lp.lp(src, 1800) * (1 - breath * 0.5) + (r() * 2 - 1) * breath * (0.5 + 0.5 * Math.sin(ph * TAU));
    let y = 0; formants.forEach(([ff, g, q], k) => (y += fl[k].run(x, ff, q).b * g));
    const env = Math.min(1, u / 0.12) * (1 - u) ** 1.3;
    b[s0 + i] += y * amp * env;
  }
}
const UH = [[560, 1, 5], [1150, 0.6, 7], [2500, 0.25, 8]], AH = [[720, 1, 5], [1200, 0.6, 7], [2600, 0.25, 8]], OH = [[450, 1, 5], [850, 0.6, 7], [2500, 0.15, 8]], ER = [[500, 1, 5], [1400, 0.5, 7], [2400, 0.2, 8]];

function breath(b, r, dur, formants, peakAt, sweep) {
  const n = Math.floor(dur * RATE), A = formants.map(() => new SVF()), B = formants.map(() => new SVF());
  for (let i = 0; i < n; i++) {
    const u = i / n, x = r() * 2 - 1, env = u < peakAt ? Math.sin((u / peakAt) * 1.5708) ** 2 : Math.cos(((u - peakAt) / (1 - peakAt)) * 1.5708) ** 2;
    let y = 0; formants.forEach(([f, g], k) => { const ff = f * (1 + (sweep - 1) * u); y += B[k].run(A[k].run(x, ff, 1.8).b, ff, 1.8).b * g; });
    b[i] += y * env;
  }
}
function creak(b, r, t0, dur, f0, f1, amp, res = [[400, 6], [900, 8], [1700, 8]]) {
  // stick-slip pulse train through wooden resonances
  const s0 = Math.floor(t0 * RATE), n = Math.min(b.length - s0, Math.floor(dur * RATE)), fl = res.map(() => new SVF());
  let ph = 0, wob = 0, kick = 0, sm = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n; wob = wob * 0.999 + (r() - 0.5) * 0.02;
    ph += ((f0 + (f1 - f0) * u) * (1 + wob)) / RATE;
    if (ph >= 1) { ph -= 1; kick = 0.5 + r(); }
    kick *= 0.93; sm += (kick - sm) * 0.25;
    const x = (sm + (r() - 0.5) * 0.02) * 0.3;
    let y = 0; res.forEach(([f, q], k) => (y += fl[k].run(x, f, q).b));
    b[s0 + i] += y * amp * Math.sin(u * Math.PI) ** 0.7;
  }
}

// ---------------------------------------------------------------- the library
export const SOUNDS = {
  // pick into coal
  hit: [5, (r) => {
    const b = buf(0.7), p = 0.9 + r() * 0.2;
    burst(b, r, 0, 0.012, 1.6, 3200, 0.8, 'h', 0.0003);
    thump(b, 0, 95 * p, 1.0, 0.05, 1.2); thump(b, 0, 180 * p, 0.5, 0.03, 0.6);
    burst(b, r, 0, 0.16, 1.3, 900 * p, 0.9, 'b', 0.001, 400);
    burst(b, r, 0.002, 0.09, 0.9, 2400, 1.2, 'b', 0.001, 1500);
    for (const [f, a, d] of [[1870, 0.10, 0.05], [2930, 0.08, 0.04], [4410, 0.05, 0.03], [620, 0.2, 0.03]]) mode(b, 0, f * p, a, d);
    grit(b, r, 0.01, 0.22, 46, 0.5, 700, 5000, 0.004);
    grit(b, r, 0.18, 0.45, 16, 0.16, 1200, 5000, 0.004, 1);
    return punch(b, 3, 0.9);
  }],
  hitHard: [4, (r) => {
    const b = buf(1.1), p = 0.92 + r() * 0.16;
    burst(b, r, 0, 0.015, 1.8, 3000, 0.7, 'h', 0.0003);
    thump(b, 0, 70 * p, 1.4, 0.09, 1.5); thump(b, 0, 140 * p, 0.7, 0.05, 0.8);
    burst(b, r, 0, 0.3, 1.5, 700 * p, 0.8, 'b', 0.001, 250);
    burst(b, r, 0.001, 0.12, 1.1, 2200, 1, 'b', 0.001, 1200);
    for (const [f, a, d] of [[1560, 0.16, 0.09], [2480, 0.12, 0.07], [3720, 0.08, 0.05], [5230, 0.04, 0.04]]) mode(b, 0, f * p, a, d);
    // the crack running through
    for (let i = 0; i < 5; i++) burst(b, r, 0.02 + i * 0.022 + r() * 0.01, 0.02, 0.9 - i * 0.12, 1500 + r() * 2000, 1.5, 'b', 0.0005);
    grit(b, r, 0.01, 0.35, 80, 0.55, 500, 5500, 0.005);
    grit(b, r, 0.25, 0.8, 30, 0.2, 900, 4500, 0.005, 1.2);
    return punch(b, 3.5, 0.9);
  }],
  chipHit: [3, (r) => {
    const b = buf(0.35), p = 0.9 + r() * 0.25;
    burst(b, r, 0, 0.01, 1.2, 3500, 1, 'h', 0.0003); thump(b, 0, 160 * p, 0.5, 0.025, 0.8);
    burst(b, r, 0, 0.06, 0.8, 1600 * p, 1.2, 'b'); mode(b, 0, 2300 * p, 0.12, 0.04);
    grit(b, r, 0.01, 0.25, 18, 0.4, 1500, 6000);
    return punch(b, 2, 0.7);
  }],
  glance: [3, (r) => {
    const b = buf(0.9), p = 0.9 + r() * 0.2;
    burst(b, r, 0, 0.01, 1.5, 4000, 0.8, 'h', 0.0002);
    for (const [f, a, d] of [[1240, 0.5, 0.12], [2110, 0.5, 0.16], [3170, 0.35, 0.12], [4630, 0.25, 0.09], [6020, 0.12, 0.05]]) mode(b, 0, f * p, a, d);
    thump(b, 0, 200, 0.5, 0.03, 0.5);
    burst(b, r, 0.01, 0.25, 0.5, 3500, 3, 'b', 0.01, 1800); // scrape
    grit(b, r, 0.02, 0.3, 20, 0.3, 2000, 7000);
    return norm(b, 0.8);
  }],
  cleat: [2, (r) => { // bright ringing tick that marks a true strike
    const b = buf(0.8);
    for (const [f, a, d] of [[1318.5, 0.5, 0.18], [1975.5, 0.3, 0.14], [2637, 0.15, 0.1], [3951, 0.06, 0.06]]) mode(b, 0, f, a, d);
    return norm(b, 0.5);
  }],
  crumble: [3, (r) => {
    const b = buf(2.6);
    for (let i = 0; i < 7; i++) burst(b, r, i * 0.03 + r() * 0.02, 0.04, 1.4 - i * 0.15, 800 + r() * 2500, 1.2, 'b', 0.0005);
    thump(b, 0.02, 55, 1.6, 0.25, 1.0); thump(b, 0.05, 90, 0.8, 0.15, 0.8);
    burst(b, r, 0, 1.8, 1.6, 500, 0.7, 'l', 0.02, 120, 2.5);
    burst(b, r, 0, 1.0, 0.8, 1800, 0.7, 'b', 0.01, 600, 3);
    grit(b, r, 0, 1.2, 260, 0.6, 300, 5000, 0.007, 1.6);
    for (let i = 0; i < 12; i++) { const t = 0.3 + r() * 1.4; thump(b, t, 120 + r() * 200, 0.35 * (1.8 - t), 0.03, 0.5); burst(b, r, t, 0.05, 0.5 * (1.8 - t), 1200 + r() * 1500, 1.5); }
    grit(b, r, 0.8, 1.6, 60, 0.15, 1500, 6000, 0.003, 1);
    return punch(b, 2.5, 0.9);
  }],
  land: [3, (r) => {
    const b = buf(0.9), p = 0.85 + r() * 0.3;
    thump(b, 0, 62 * p, 1.5, 0.1, 1); thump(b, 0, 130 * p, 0.6, 0.05, 0.6);
    burst(b, r, 0, 0.2, 1.2, 600, 0.8, 'l', 0.001, 200); burst(b, r, 0, 0.05, 0.8, 2000, 1, 'b');
    thump(b, 0.16, 80 * p, 0.5, 0.06, 0.6);
    grit(b, r, 0.01, 0.6, 50, 0.35, 600, 4500, 0.005);
    return punch(b, 2, 0.9);
  }],
  swing: [3, (r) => { const b = buf(0.4); burst(b, r, 0, 0.32, 1, 300, 1.4, 'b', 0.16, 1100, 1.5); burst(b, r, 0.02, 0.28, 0.4, 900, 2, 'b', 0.14, 2200, 1.5); return norm(b, 0.6); }],
  cloth: [3, (r) => { const b = buf(0.45); for (let i = 0; i < 4; i++) burst(b, r, i * 0.07 + r() * 0.03, 0.16, 0.5 + r() * 0.5, 1200 + r() * 1500, 0.8, 'b', 0.05); return norm(b, 0.4); }],
  strain: [4, (r, v) => { const b = buf(0.6), f = 105 + r() * 25; voice(b, r, 0, 0.28 + r() * 0.15, f * 1.1, f * 0.85, 1, [UH, ER, AH, UH][v], 0.5, 0.55); return norm(b, 0.6); }],
  heaveV: [3, (r, v) => { const b = buf(1.1), f = 95 + r() * 20; voice(b, r, 0, 0.8 + r() * 0.2, f, f * 1.25, 1, [ER, UH, OH][v], 0.9, 0.5); return norm(b, 0.6); }],
  hurt: [2, (r) => { const b = buf(0.9), f = 130 + r() * 20; voice(b, r, 0, 0.6, f * 1.2, f * 0.7, 1, AH, 0.8, 0.5); return norm(b, 0.7); }],
  sigh: [2, (r) => { const b = buf(1.4); voice(b, r, 0, 1.2, 120, 80, 0.5, AH, 0.4, 1.0); burst(b, r, 0, 1.2, 0.25, 1100, 1, 'b', 0.15, 600); return norm(b, 0.5); }],
  breathIn: [3, (r) => { const b = buf(0.7); breath(b, r, 0.6, [[900, 1], [1700 + r() * 300, 0.8], [2700, 0.3]], 0.55, 1.25); return norm(b, 0.4); }],
  breathOut: [3, (r) => { const b = buf(0.8); breath(b, r, 0.7, [[550, 1], [1150 + r() * 200, 0.8], [2400, 0.2]], 0.15, 0.8); return norm(b, 0.45); }],
  heart: [1, () => { const b = buf(0.6); thump(b, 0, 52, 1, 0.06, 0.5); thump(b, 0.24, 46, 0.7, 0.06, 0.5); return norm(b, 0.8); }],

  // footsteps
  stepRock: [5, (r) => { const b = buf(0.35); thump(b, 0, 85 + r() * 30, 0.8, 0.03, 0.6); burst(b, r, 0, 0.07, 0.8, 500, 0.8, 'l'); grit(b, r, 0.005, 0.16, 40, 0.5, 900, 5000, 0.003, 1.3); burst(b, r, 0.06, 0.12, 0.25, 2500, 1, 'b', 0.03); return punch(b, 2, 0.6); }],
  stepHeavy: [4, (r) => { const b = buf(0.5); thump(b, 0, 65 + r() * 15, 1.3, 0.05, 0.7); burst(b, r, 0, 0.1, 1, 400, 0.8, 'l'); grit(b, r, 0.005, 0.25, 60, 0.5, 700, 4500, 0.004, 1.3); grit(b, r, 0.05, 0.12, 8, 0.3, 300, 900, 0.012, 1); return punch(b, 2, 0.75); }],
  stepWood: [4, (r) => { const b = buf(0.35), p = 0.9 + r() * 0.2; thump(b, 0, 110 * p, 0.8, 0.04, 0.4); mode(b, 0, 190 * p, 0.5, 0.04); mode(b, 0, 330 * p, 0.3, 0.03); mode(b, 0, 540 * p, 0.15, 0.02); burst(b, r, 0, 0.03, 0.6, 1500, 1, 'b'); grit(b, r, 0, 0.08, 8, 0.2, 1500, 4000); return norm(b, 0.6); }],
  stepMud: [4, (r) => {
    const b = buf(0.6); thump(b, 0, 70, 0.6, 0.04, 0.5);
    burst(b, r, 0, 0.18, 1, 500, 3, 'b', 0.02, 1400); burst(b, r, 0.16, 0.25, 0.8, 1500, 5, 'b', 0.08, 500, 1);
    for (let i = 0; i < 9; i++) bubble(b, 0.03 + r() * 0.35, 200 + r() * 500, 0.3, 0.018, 0.8);
    return norm(b, 0.6);
  }],
  stepWater: [4, (r) => {
    const b = buf(0.8); thump(b, 0, 80, 0.4, 0.04, 0.5);
    burst(b, r, 0, 0.5, 1, 900, 0.7, 'b', 0.03, 2200, 2); burst(b, r, 0.02, 0.3, 0.6, 3500, 0.8, 'b', 0.02, 2500);
    for (let i = 0; i < 22; i++) bubble(b, 0.03 + r() ** 1.5 * 0.5, 400 + r() * 1400, 0.06 + r() * 0.1, 0.008 + r() * 0.012, 0.25);
    return norm(b, 0.6);
  }],
  rattle: [4, (r) => { const b = buf(0.4); for (let i = 0; i < 6; i++) { const t = r() * 0.15; mode(b, t, 300 + r() * 500, 0.4, 0.015); burst(b, r, t, 0.03, 0.6, 1500 + r() * 2000, 2); } return norm(b, 0.45); }],
  strap: [3, (r) => { const b = buf(0.5); creak(b, r, 0, 0.25 + r() * 0.15, 60 + r() * 40, 110 + r() * 60, 1, [[700, 5], [1300, 6], [2300, 6]]); return punch(b, 2, 0.4); }],

  // timber and rock under stress
  creak: [4, (r) => { const b = buf(1.6), f = 25 + r() * 30; creak(b, r, 0, 0.8 + r() * 0.7, f, f * (1.5 + r()), 1, [[180 + r() * 80, 8], [420 + r() * 100, 9], [950, 8]]); return punch(b, 2, 0.6); }],
  groan: [2, (r) => { const b = buf(4); creak(b, r, 0, 3.6, 18, 34, 1, [[90, 6], [160, 8], [310, 8]]); burst(b, r, 0, 3.8, 0.5, 120, 0.7, 'l', 1.5, 60, 1); return norm(b, 0.7); }],
  rumble: [2, (r) => { const b = buf(5); burst(b, r, 0, 4.8, 1, 160, 0.7, 'l', 0.8, 50, 1.5); burst(b, r, 0.3, 3, 0.5, 300, 1, 'l', 0.5, 80); thump(b, 0.5, 38, 0.02, 0.8, 0.3); grit(b, r, 1, 3, 80, 0.004, 800, 3000, 0.004, 1); return norm(b, 0.8); }],
  trickle: [3, (r) => { const b = buf(1.6); grit(b, r, 0, 1.4, 120, 0.5, 1500, 6500, 0.003, 1.2); burst(b, r, 0, 1.3, 0.15, 4000, 1, 'b', 0.2); return norm(b, 0.4); }],
  crackle: [3, (r) => { const b = buf(0.6); for (let i = 0; i < 6; i++) burst(b, r, r() * 0.4, 0.015 + r() * 0.02, 0.5 + r(), 700 + r() * 2500, 2, 'b', 0.0005); creak(b, r, 0, 0.4, 40, 90, 0.6, [[300, 5], [800, 6]]); grit(b, r, 0, 0.5, 30, 0.4, 800, 4000); return punch(b, 2.5, 0.6); }],
  lodge: [2, (r) => { const b = buf(0.6); thump(b, 0, 120, 1, 0.06, 0.3); mode(b, 0, 410, 0.4, 0.12, 0.05); mode(b, 0, 655, 0.25, 0.1, 0.05); for (let i = 0; i < b.length; i++) b[i] *= 0.7 + 0.3 * Math.sin(i / RATE * 90); return norm(b, 0.7); }],
  wrench: [3, (r) => { const b = buf(0.4); creak(b, r, 0, 0.25, 70, 140, 1, [[350, 5], [900, 6], [2000, 5]]); grit(b, r, 0, 0.25, 30, 0.08, 800, 4000); return punch(b, 2.5, 0.6); }],
  drip: [5, (r) => { const b = buf(0.4), f = 700 + r() * 900; bubble(b, 0, f, 1, 0.03 + r() * 0.02, 1.2); bubble(b, 0.01, f * 1.5, 0.3, 0.02, 0.8); burst(b, r, 0, 0.004, 0.3, 4000, 1, 'h', 0.0002); return norm(b, 0.5); }],

  // handling
  stow: [4, (r) => { const b = buf(0.45), p = 0.85 + r() * 0.3; thump(b, 0, 120 * p, 1, 0.04, 0.5); mode(b, 0, 240 * p, 0.5, 0.035); mode(b, 0, 410 * p, 0.3, 0.025); burst(b, r, 0, 0.04, 0.8, 1800, 1.2); burst(b, r, 0.03, 0.12, 0.3, 1200, 1.5, 'b', 0.02, 700); grit(b, r, 0, 0.12, 14, 0.3, 1200, 4000); return punch(b, 1.8, 0.7); }],
  lift1: [2, (r) => { const b = buf(0.25); burst(b, r, 0, 0.15, 0.8, 900, 1.5, 'b', 0.03, 1600); grit(b, r, 0, 0.12, 10, 0.5, 1200, 3500); return norm(b, 0.4); }],
  turn: [3, (r) => { const b = buf(0.15); burst(b, r, 0, 0.08, 1, 1800 + r() * 600, 2, 'b', 0.015, 2600); mode(b, 0.01, 900 + r() * 200, 0.3, 0.01); return norm(b, 0.35); }],
  nope: [1, (r) => { const b = buf(0.3); for (const t of [0, 0.09]) { thump(b, t, 150, 1, 0.03, 0.2); mode(b, t, 233, 0.5, 0.03); burst(b, r, t, 0.02, 0.4, 900, 1); } return norm(b, 0.5); }],
  course: [1, () => { const b = buf(1.2); [0, 4, 7, 12].forEach((s, i) => bell(b, i * 0.055, 392 * 2 ** (s / 12), 0.4, 0.35)); return norm(b, 0.5); }],
  scrape: [3, (r) => { const b = buf(0.7); burst(b, r, 0, 0.6, 1, 700 + r() * 300, 1.2, 'b', 0.1, 500, 1); grit(b, r, 0, 0.55, 90, 0.5, 500, 3500, 0.004, 1); return norm(b, 0.5); }],
  bodyfall: [1, (r) => { const b = buf(1.4); thump(b, 0, 60, 1.5, 0.12, 0.8); burst(b, r, 0, 0.3, 1.2, 500, 0.7, 'l', 0.005, 150); thump(b, 0.18, 75, 0.8, 0.08, 0.6); mode(b, 0.05, 210, 0.4, 0.06); mode(b, 0.22, 260, 0.3, 0.05);
    for (let i = 0; i < 14; i++) { const t = 0.1 + r() ** 1.5 * 1.0; thump(b, t, 140 + r() * 250, 0.4, 0.025, 0.4); burst(b, r, t, 0.04, 0.5, 1500 + r() * 1500, 1.5); } grit(b, r, 0, 1, 80, 0.3, 700, 4000); return punch(b, 2, 0.9); }],
  tub: [3, (r) => { const b = buf(1.3), p = 0.9 + r() * 0.2; thump(b, 0, 75 * p, 1.2, 0.1, 0.7);
    for (const [f, a, d] of [[143, 0.5, 0.25], [227, 0.4, 0.2], [371, 0.3, 0.18], [562, 0.2, 0.12], [890, 0.12, 0.1], [1340, 0.08, 0.07]]) mode(b, 0, f * p, a, d);
    burst(b, r, 0, 0.25, 1, 1200, 0.8, 'b', 0.001, 400); grit(b, r, 0.02, 0.7, 70, 0.4, 500, 4000, 0.006); return punch(b, 2, 0.85); }],
  grind: [2, (r) => { const b = buf(0.7); const n = b.length, f1 = new SVF(), f2 = new SVF(); for (let i = 0; i < n; i++) { const u = i / n, x = r() * 2 - 1, am = 0.6 + 0.4 * Math.sin(u * 50); b[i] = (f1.run(x, 3000 + 500 * Math.sin(u * 9), 3).b + f2.run(x, 1200, 2).b * 0.6) * am * Math.sin(u * Math.PI); } return norm(b, 0.4); }],
  gulp: [2, (r) => { const b = buf(1.0); for (let i = 0; i < 3; i++) { bubble(b, 0.1 + i * 0.28, 180 + r() * 60, 1, 0.04, 1.0); bubble(b, 0.13 + i * 0.28, 320, 0.4, 0.03, 0.8); } return norm(b, 0.5); }],
  pour: [1, (r) => { const b = buf(1.3); burst(b, r, 0, 1.2, 0.4, 1500, 1, 'b', 0.1, 2500, 0.5); for (let i = 0; i < 70; i++) { const t = r() * 1.1; bubble(b, t, 500 + t * 900 + r() * 500, 0.3, 0.015, 0.6); } return norm(b, 0.5); }],

  // the Company's noises
  stamp: [1, (r) => { const b = buf(0.4); thump(b, 0, 110, 1, 0.04, 0.5); mode(b, 0, 260, 0.5, 0.03); burst(b, r, 0, 0.05, 0.9, 1500, 0.8); burst(b, r, 0.08, 0.1, 0.15, 3000, 1, 'b', 0.03); return norm(b, 0.8); }],
  coin: [3, (r) => { const b = buf(0.6); for (let i = 0; i < 3; i++) { const t = i * 0.05 + r() * 0.03, p = 1 + r() * 0.1; for (const [f, a] of [[3520, 1], [5270, 0.6], [6830, 0.4], [4410, 0.3]]) mode(b, t, f * p, a * 0.3, 0.06 + r() * 0.05); } return norm(b, 0.4); }],
  tick: [1, (r) => { const b = buf(0.05); mode(b, 0, 2200, 1, 0.006); burst(b, r, 0, 0.01, 0.5, 3000, 2); return norm(b, 0.3); }],
  click: [1, (r) => { const b = buf(0.12); mode(b, 0, 520, 1, 0.015); mode(b, 0, 1180, 0.4, 0.01); burst(b, r, 0, 0.015, 0.5, 2500, 1); return norm(b, 0.4); }],
  paper: [2, (r) => { const b = buf(0.4); for (let i = 0; i < 6; i++) burst(b, r, r() * 0.2, 0.08 + r() * 0.1, 0.4 + r() * 0.6, 3000 + r() * 2000, 0.8, 'b', 0.02); return norm(b, 0.35); }],
  bellS: [1, () => { const b = buf(3); bell(b, 0, 587.3, 1, 0.9, true); return norm(b, 0.6); }],
  chime: [1, () => { const b = buf(2.5); [0, 7, 12, 16].forEach((s, i) => bell(b, i * 0.09, 293.66 * 2 ** (s / 12), 0.5, 0.7)); return norm(b, 0.55); }],
  whistle: [1, (r) => { // distant pit hooter
    const b = buf(3.2), lp = new SVF(); let ph = [0, 0, 0];
    for (let i = 0; i < b.length; i++) { const t = i / RATE, env = Math.min(1, t / 0.25) * Math.min(1, Math.max(0, (2.8 - t) / 0.6)), bend = 0.94 + 0.06 * Math.min(1, t / 0.4);
      let x = 0; [196, 246.9, 293.7].forEach((f, k) => { ph[k] = (ph[k] + (f * bend) / RATE) % 1; x += (ph[k] * 2 - 1) * 0.3 + Math.sin(ph[k] * TAU) * 0.5; });
      b[i] = lp.run(x + (r() - 0.5) * 0.5, 900, 0.8).l * env; }
    return norm(b, 0.5);
  }],
  chain: [2, (r) => { const b = buf(1.5); for (let i = 0; i < 26; i++) { const t = r() * 1.2, f = 1800 + r() * 2500; mode(b, t, f, 0.3, 0.02); mode(b, t, f * 1.47, 0.2, 0.015); } return norm(b, 0.4); }],
  clank: [2, (r) => { const b = buf(1.5), p = 0.9 + r() * 0.2; thump(b, 0, 80, 1, 0.1, 0.5); for (const [f, a, d] of [[196, 0.6, 0.3], [311, 0.5, 0.25], [467, 0.4, 0.2], [741, 0.3, 0.15], [1187, 0.2, 0.1]]) mode(b, 0, f * p, a, d); burst(b, r, 0, 0.1, 0.8, 1500, 0.8); return norm(b, 0.7); }],
  farHit: [3, (r) => { const b = buf(0.5); thump(b, 0, 110 + r() * 40, 1, 0.04, 0.6); burst(b, r, 0, 0.08, 0.8, 700, 1, 'b'); mode(b, 0, 1400 + r() * 500, 0.15, 0.04); return norm(b, 0.6); }],
  knock: [1, (r) => { const b = buf(0.5); for (const t of [0, 0.16]) { mode(b, t, 180, 1, 0.04); mode(b, t, 420, 0.5, 0.03); burst(b, r, t, 0.02, 0.6, 1200, 1); } return norm(b, 0.6); }],
};

function bubble(b, t0, f, amp, dec = 0.02, rise = 0.5) {
  const s0 = Math.floor(t0 * RATE), n = Math.min(b.length - s0, Math.ceil(dec * 6 * RATE)); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / RATE; ph += (TAU * f * (1 + rise * (t / (dec * 4)))) / RATE; b[s0 + i] += Math.sin(ph) * amp * Math.exp(-t / dec) * Math.min(1, i / 20); }
}
export function bell(b, t0, f, amp, dec, church = false) {
  const parts = church ? [[0.5, 0.5, 1.4], [1, 1, 1], [1.19, 0.5, 0.8], [1.5, 0.3, 0.6], [2, 0.5, 0.5], [2.51, 0.25, 0.35], [3.01, 0.15, 0.25], [4.07, 0.1, 0.2]] : [[1, 1, 1], [2, 0.35, 0.6], [3, 0.12, 0.4], [4.2, 0.08, 0.25]];
  for (const [m, a, d] of parts) if (f * m < RATE / 2.2) mode(b, t0, f * m, amp * a, dec * d);
}

export function render(name, v = 0) {
  const [n, fn] = SOUNDS[name];
  let h = 7; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return fn(rand(h + v * 7919), v % n);
}

// ---------------------------------------------------------------- beds (seamless loops)
function loopify(b, fade = 1) {
  const f = Math.floor(fade * RATE), n = b.length - f, o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = b[i];
  for (let i = 0; i < f; i++) { const u = i / f; o[i] = b[i] * Math.sqrt(u) + b[n + i] * Math.sqrt(1 - u); }
  return o;
}
export const BEDS = {
  air(seed = 1) { // the breath of the ventilation, deep and slow
    const r = rand(seed), b = buf(13), a = new SVF(), c = new SVF(), d = new OnePole(); let br = 0;
    for (let i = 0; i < b.length; i++) { const t = i / RATE, x = r() * 2 - 1; br = br * 0.995 + x * 0.05;
      const sw = 0.6 + 0.4 * Math.sin((t / 12) * TAU * 2 + seed);
      b[i] = a.run(x, 140 + 60 * Math.sin((t / 12) * TAU), 1.2).l * 1.0 + c.run(x, 420 + 200 * Math.sin((t / 6) * TAU + 1), 2.5).b * 0.12 * sw + d.lp(br, 90) * 2; }
    return norm(loopify(b), 0.7);
  },
  fan(seed = 2) { // machinery at the shaft
    const r = rand(seed), b = buf(9), a = new SVF();
    for (let i = 0; i < b.length; i++) { const t = i / RATE; const hum = Math.sin(TAU * 50 * t) * 0.3 + Math.sin(TAU * 100 * t) * 0.25 + Math.sin(TAU * 150.0 * t) * 0.08;
      b[i] = hum * (0.8 + 0.2 * Math.sin(TAU * 0.5 * t)) + a.run(r() * 2 - 1, 600, 0.8).l * 0.5 * (0.75 + 0.25 * Math.sin(TAU * 12 * t)); }
    return norm(loopify(b), 0.5);
  },
  water(seed = 3) {
    const r = rand(seed), b = buf(9); const a = new SVF();
    for (let i = 0; i < b.length; i++) { const t = i / RATE; b[i] = a.run(r() * 2 - 1, 500 + 250 * Math.sin(t * 1.3) + 100 * Math.sin(t * 3.1), 1.5).b * 0.25 * (0.6 + 0.4 * Math.sin(t * 0.9)); }
    for (let i = 0; i < 160; i++) bubble(b, r() * 8.8, 300 + r() * 1200, 0.05 + r() * 0.1, 0.02, 0.5);
    return norm(loopify(b), 0.5);
  },
};

// Impulse response of a rock heading: dense early slaps, darkening tail.
export function impulse(sec = 2.6, seed = 5) {
  return [0, 1].map((ch) => {
    const r = rand(seed + ch * 100), b = buf(sec), lp = new OnePole(), lp2 = new OnePole();
    for (let i = 0; i < b.length; i++) { const t = i / RATE, u = t / sec; const x = (r() * 2 - 1) * Math.exp(-t * 3.0) * Math.min(1, t / 0.01); b[i] = lp2.lp(lp.lp(x, 5000 * (1 - u) ** 2 + 300), 6000 * (1 - u) + 500); }
    for (let k = 0; k < 14; k++) { const i = Math.floor((0.008 + r() * 0.09) * RATE); b[i] += (r() < 0.5 ? -1 : 1) * (0.9 - k * 0.05) * 2; }
    return b;
  });
}
