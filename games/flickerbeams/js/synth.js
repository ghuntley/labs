// Software synthesis for every sound and every bar of music. No samples, no DOM.
export const SR = 32000;
const TAU = Math.PI * 2;
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const nz = () => rnd() * 2 - 1;
const mtof = m => 440 * 2 ** ((m - 69) / 12);
const buf = s => new Float32Array(Math.ceil(s * SR));

// ---- building blocks, all additive into `o` at offset `at` seconds
function osc(o, at, dur, { f = 440, f1 = f, type = 'sine', a = 0.3, att = 0.003, dec = 0, curve = 2, vib = 0, vr = 6, det = 0, pw = 0.5, fm = 0, fi = 0, hold = false, lp = 0 }) {
  const i0 = Math.floor(at * SR), n = Math.floor(dur * SR);
  let ph = rnd(), ph2 = rnd(), y = 0;
  const k = lp ? 1 - Math.exp((-TAU * lp) / SR) : 1;
  for (let i = 0; i < n && i0 + i < o.length; i++) {
    const t = i / SR, u = i / n;
    let fr = f === f1 ? f : f * (f1 / f) ** u;
    if (vib) fr *= 1 + vib * Math.sin(TAU * vr * t);
    ph += fr / SR; ph -= Math.floor(ph);
    let s;
    switch (type) {
      case 'saw': s = ph * 2 - 1; break;
      case 'sq': s = ph < pw ? 1 : -1; break;
      case 'tri': s = 1 - 4 * Math.abs(ph - 0.5); break;
      default: s = Math.sin(TAU * ph + (fm ? Math.sin(TAU * ph * fm) * fi * (1 - u) : 0));
    }
    if (det) { ph2 += (fr * (1 + det)) / SR; ph2 -= Math.floor(ph2); s = (s + (type === 'saw' ? ph2 * 2 - 1 : type === 'sq' ? (ph2 < pw ? 1 : -1) : Math.sin(TAU * ph2))) * 0.6; }
    if (lp) { y += (s - y) * k; s = y; }
    let e = t < att ? t / att : 1;
    e *= hold ? Math.min(1, (dur - t) / (dec || 0.05)) : (1 - u) ** curve;
    if (i0 + i >= 0) o[i0 + i] += s * a * e;
  }
}
// filtered noise with a sweeping state-variable filter
function noise(o, at, dur, { f = 2000, f1 = f, q = 1, a = 0.3, att = 0.002, curve = 2, mode = 'bp', hold = false, crush = 0 }) {
  const i0 = Math.floor(at * SR), n = Math.floor(dur * SR);
  let lo = 0, bp = 0, held = 0;
  const damp = 1 / q;
  for (let i = 0; i < n && i0 + i < o.length; i++) {
    const t = i / SR, u = i / n;
    const fc = Math.min(SR / 6.5, f === f1 ? f : f * (f1 / f) ** u), F = 2 * Math.sin((Math.PI * fc) / SR);
    let x = nz();
    if (crush) { if (i % crush === 0) held = x; x = held; }
    lo += F * bp; const hi = x - lo - damp * bp; bp += F * hi;
    const s = mode === 'lp' ? lo : mode === 'hp' ? hi : bp;
    let e = t < att ? t / att : 1;
    e *= hold ? Math.sin(Math.PI * u) : (1 - u) ** curve;
    if (i0 + i >= 0) o[i0 + i] += s * a * e;
  }
}
function bell(o, at, m, a = 0.2, dur = 1.2) { const f = mtof(m); osc(o, at, dur, { f, a, fm: 3.5, fi: 1.6, curve: 3 }); osc(o, at, dur * 0.6, { f: f * 2, a: a * 0.3, curve: 3 }); }
function verb(o, mix = 0.25, size = 1, fb = 0.8) {
  const out = new Float32Array(o.length);
  for (const d of [1116, 1277, 1422, 1557, 1617].map(d => Math.floor(d * size * 0.72))) {
    const line = new Float32Array(d); let j = 0, lp = 0;
    for (let i = 0; i < o.length; i++) { const v = line[j]; lp += (v - lp) * 0.35; line[j] = o[i] + lp * fb; out[i] += v * 0.2; if (++j >= d) j = 0; }
  }
  for (const d of [556, 341].map(d => Math.floor(d * 0.72))) {
    const line = new Float32Array(d); let j = 0;
    for (let i = 0; i < o.length; i++) { const b = line[j], v = out[i]; line[j] = v + b * 0.5; out[i] = b - v; if (++j >= d) j = 0; }
  }
  for (let i = 0; i < o.length; i++) o[i] += out[i] * mix;
  return o;
}
function finish(o, peak = 0.8, drive = 1) {
  let m = 1e-6; for (let i = 0; i < o.length; i++) { if (drive !== 1) o[i] = Math.tanh(o[i] * drive); m = Math.max(m, Math.abs(o[i])); }
  const g = peak / m, fadeN = Math.min(200, o.length >> 2);
  for (let i = 0; i < o.length; i++) o[i] *= g;
  for (let i = 0; i < fadeN; i++) o[o.length - 1 - i] *= i / fadeN;
  return o;
}
const S = (dur, fn, peak = 0.8, rv = 0, drive = 1) => () => { seed = 999 + Math.floor(dur * 1000); const o = buf(dur); fn(o); if (rv) verb(o, rv); return finish(o, peak, drive); };
const arp = (o, notes, gap, a = 0.2, dur = 0.8, at = 0) => notes.forEach((m, i) => bell(o, at + i * gap, m, a, dur));

export const SFX = {
  slash0: S(0.22, o => { noise(o, 0, 0.16, { f: 1800, f1: 5200, q: 1.4, a: 0.8, att: 0.015 }); osc(o, 0, 0.14, { f: 900, f1: 300, type: 'tri', a: 0.15 }); }, 0.5),
  slash1: S(0.22, o => { noise(o, 0, 0.16, { f: 2400, f1: 6000, q: 1.4, a: 0.8, att: 0.015 }); osc(o, 0, 0.14, { f: 1100, f1: 380, type: 'tri', a: 0.15 }); }, 0.5),
  slash2: S(0.4, o => { noise(o, 0, 0.3, { f: 900, f1: 4800, q: 1.1, a: 0.9, att: 0.02 }); osc(o, 0, 0.28, { f: 500, f1: 110, type: 'saw', a: 0.25, lp: 1800 }); osc(o, 0, 0.3, { f: 1760, a: 0.08, fm: 2.01, fi: 2 }); }, 0.65),
  spin: S(0.6, o => { for (let i = 0; i < 3; i++) noise(o, i * 0.07, 0.25, { f: 1200, f1: 5000, q: 1.5, a: 0.7, att: 0.02 }); osc(o, 0, 0.5, { f: 220, f1: 880, type: 'saw', a: 0.2, lp: 2500 }); }, 0.7, 0.2),
  hit: S(0.2, o => { osc(o, 0, 0.12, { f: 220, f1: 60, a: 0.9 }); noise(o, 0, 0.07, { f: 3000, q: 0.8, a: 0.9, mode: 'hp' }); noise(o, 0, 0.1, { f: 1200, f1: 500, a: 0.6, crush: 6 }); osc(o, 0, 0.06, { f: 1400, f1: 700, type: 'sq', a: 0.15 }); }, 0.7, 0, 2),
  hitHeavy: S(0.45, o => { osc(o, 0, 0.3, { f: 180, f1: 38, a: 1 }); noise(o, 0, 0.12, { f: 2500, q: 0.7, a: 0.9, mode: 'hp' }); noise(o, 0.01, 0.25, { f: 1500, f1: 200, a: 0.7, crush: 10 }); osc(o, 0, 0.2, { f: 620, f1: 150, type: 'sq', a: 0.2, pw: 0.3 }); }, 0.85, 0.1, 2.5),
  kill: S(0.8, o => { osc(o, 0, 0.4, { f: 160, f1: 30, a: 1 }); noise(o, 0, 0.5, { f: 4000, f1: 200, a: 0.8, mode: 'lp' }); for (let i = 0; i < 6; i++) osc(o, 0.03 + i * 0.035, 0.04, { f: 2400 - i * 300 + rnd() * 400, type: 'sq', a: 0.12, hold: true, dec: 0.005 }); noise(o, 0, 0.2, { f: 3000, a: 0.4, crush: 16 }); }, 0.85, 0.2, 2),
  block: S(0.4, o => { osc(o, 0, 0.35, { f: 1250, a: 0.5, fm: 1.41, fi: 4, curve: 3 }); osc(o, 0, 0.25, { f: 1873, a: 0.3, fm: 2.76, fi: 2 }); noise(o, 0, 0.04, { f: 5000, a: 0.6, mode: 'hp' }); }, 0.55),
  dash: S(0.3, o => { noise(o, 0, 0.24, { f: 600, f1: 3500, q: 2, a: 0.8, att: 0.03, curve: 1.5 }); osc(o, 0, 0.15, { f: 300, f1: 1200, a: 0.25, fm: 2, fi: 1 }); for (let i = 0; i < 3; i++) osc(o, i * 0.03, 0.025, { f: 2000 + i * 700, type: 'sq', a: 0.05 }); }, 0.5),
  chain: S(0.4, o => { noise(o, 0, 0.25, { f: 900, f1: 4500, q: 2, a: 0.7, att: 0.02 }); bell(o, 0, 88, 0.25, 0.35); }, 0.5),
  perfect: S(0.9, o => { arp(o, [84, 91, 96], 0.04, 0.3, 0.7); osc(o, 0, 0.5, { f: 200, f1: 1600, a: 0.2 }); noise(o, 0, 0.5, { f: 6000, f1: 1500, a: 0.2, att: 0.1 }); }, 0.6, 0.4),
  shoot: S(0.25, o => { osc(o, 0, 0.16, { f: 1800, f1: 240, type: 'sq', a: 0.35, pw: 0.25, lp: 5000 }); osc(o, 0, 0.1, { f: 300, f1: 80, a: 0.6 }); noise(o, 0, 0.05, { f: 4000, a: 0.4, mode: 'hp' }); }, 0.5),
  prism: S(0.5, o => { noise(o, 0, 0.35, { f: 5000, f1: 400, a: 1, mode: 'lp' }); osc(o, 0, 0.25, { f: 200, f1: 45, a: 1 }); osc(o, 0, 0.2, { f: 1200, f1: 200, type: 'saw', a: 0.3, lp: 3000 }); }, 0.75, 0.1, 2),
  lance: S(0.9, o => { osc(o, 0, 0.7, { f: 2400, f1: 60, type: 'saw', a: 0.5, det: 0.02, lp: 4000 }); osc(o, 0, 0.5, { f: 140, f1: 30, a: 1 }); noise(o, 0, 0.6, { f: 6000, f1: 300, a: 0.6 }); osc(o, 0, 0.6, { f: 880, a: 0.2, fm: 1.5, fi: 5 }); }, 0.85, 0.3, 2),
  empty: S(0.12, o => { osc(o, 0, 0.03, { f: 180, type: 'sq', a: 0.4 }); osc(o, 0.06, 0.03, { f: 140, type: 'sq', a: 0.4 }); }, 0.3),
  refuse: S(0.1, o => { osc(o, 0, 0.07, { f: 150, f1: 120, type: 'tri', a: 0.5 }); }, 0.25),
  hurt: S(0.6, o => { osc(o, 0, 0.35, { f: 300, f1: 50, type: 'saw', a: 0.7, lp: 1500 }); noise(o, 0, 0.3, { f: 2000, f1: 300, a: 0.8, crush: 12 }); for (let i = 0; i < 5; i++) osc(o, i * 0.045, 0.04, { f: 300 + rnd() * 900, type: 'sq', a: 0.2, hold: true, dec: 0.004 }); }, 0.9, 0.1, 3),
  die: S(2.2, o => { osc(o, 0, 1.8, { f: 440, f1: 27, type: 'saw', a: 0.6, det: 0.03, lp: 1600, curve: 1.2 }); osc(o, 0, 1.2, { f: 110, f1: 25, a: 1 }); for (let i = 0; i < 18; i++) noise(o, i * 0.07 + rnd() * 0.03, 0.05, { f: 500 + rnd() * 4000, a: 0.5 * (1 - i / 18), crush: 8 + i, hold: true }); }, 0.9, 0.35, 2),
  healStart: S(0.6, o => { osc(o, 0, 0.55, { f: 220, f1: 660, a: 0.4, att: 0.3, hold: true, dec: 0.1, fm: 2, fi: 1 }); }, 0.35),
  heal: S(1.2, o => { arp(o, [72, 76, 79, 84], 0.06, 0.3, 0.9); }, 0.55, 0.4),
  tick: S(0.12, o => { osc(o, 0, 0.1, { f: 1320, a: 0.4, type: 'tri' }); }, 0.25),
  pickup: S(0.4, o => { bell(o, 0, 84, 0.4, 0.35); }, 0.4),
  ammo: S(0.1, o => { osc(o, 0, 0.08, { f: 1568, f1: 2093, a: 0.3, type: 'tri' }); }, 0.16),
  cache: S(1.6, o => { arp(o, [76, 79, 83, 86, 91], 0.07, 0.3, 1.1); }, 0.6, 0.4),
  key: S(2.6, o => { arp(o, [69, 76, 81, 83, 88], 0.11, 0.3, 1.8); osc(o, 0, 2.2, { f: mtof(57), a: 0.3, att: 0.2, type: 'saw', det: 0.01, lp: 900 }); osc(o, 0, 2.2, { f: mtof(64), a: 0.2, att: 0.3, type: 'saw', det: 0.01, lp: 900 }); }, 0.7, 0.5),
  crate: S(0.35, o => { noise(o, 0, 0.2, { f: 1400, f1: 400, a: 1, q: 0.8 }); osc(o, 0, 0.1, { f: 180, f1: 70, a: 0.7 }); for (let i = 0; i < 4; i++) noise(o, 0.05 + i * 0.05, 0.04, { f: 2000 + i * 500, a: 0.4, q: 3 }); }, 0.55),
  crystal: S(0.6, o => { bell(o, 0, 93, 0.4, 0.5); bell(o, 0.02, 100, 0.2, 0.4); noise(o, 0, 0.05, { f: 6000, a: 0.3, mode: 'hp' }); }, 0.45, 0.3),
  lever: S(1.2, o => { osc(o, 0, 0.1, { f: 200, f1: 90, type: 'sq', a: 0.5, lp: 1500 }); arp(o, [72, 79], 0.1, 0.3, 0.5, 0.08); noise(o, 0.2, 0.9, { f: 200, f1: 900, a: 0.5, att: 0.2, q: 2 }); osc(o, 0.2, 0.9, { f: 55, f1: 110, type: 'saw', a: 0.3, lp: 400, att: 0.2 }); }, 0.6, 0.2),
  rest: S(1.6, o => { arp(o, [64, 71, 76], 0.12, 0.3, 1.3); }, 0.45, 0.5),
  warn: S(0.3, o => { osc(o, 0, 0.22, { f: 500, f1: 900, type: 'sq', a: 0.3, att: 0.05, lp: 2200, hold: true, dec: 0.08 }); }, 0.22),
  warnShot: S(0.4, o => { for (let i = 0; i < 3; i++) osc(o, i * 0.1, 0.06, { f: 1200 + i * 200, type: 'sine', a: 0.4 }); }, 0.22),
  warnBeam: S(0.95, o => { osc(o, 0, 0.9, { f: 300, f1: 2400, a: 0.4, att: 0.5, hold: true, dec: 0.05, fm: 1.01, fi: 2 }); }, 0.28),
  fuse: S(0.85, o => { for (let i = 0, t = 0; t < 0.8; i++) { osc(o, t, 0.04, { f: 1000 + i * 60, type: 'sq', a: 0.3 }); t += Math.max(0.05, 0.16 - i * 0.015); } }, 0.28),
  eshoot: S(0.25, o => { osc(o, 0, 0.2, { f: 700, f1: 180, a: 0.6, fm: 1.5, fi: 3 }); }, 0.32),
  eswing: S(0.3, o => { noise(o, 0, 0.25, { f: 500, f1: 1800, q: 1.2, a: 1, att: 0.03 }); }, 0.45),
  beam: S(0.6, o => { osc(o, 0, 0.5, { f: 110, f1: 80, type: 'saw', a: 0.7, det: 0.04, lp: 3000 }); noise(o, 0, 0.4, { f: 3000, f1: 800, a: 0.6 }); osc(o, 0, 0.3, { f: 1600, f1: 200, a: 0.4 }); }, 0.55, 0.15, 2),
  boom: S(1.4, o => { osc(o, 0, 0.9, { f: 120, f1: 28, a: 1 }); noise(o, 0, 1.2, { f: 3000, f1: 80, a: 1, mode: 'lp', curve: 2.5 }); noise(o, 0, 0.15, { f: 2000, a: 0.5, crush: 8 }); }, 0.9, 0.25, 2.5),
  thud: S(0.5, o => { osc(o, 0, 0.35, { f: 130, f1: 35, a: 1 }); noise(o, 0, 0.3, { f: 1200, f1: 150, a: 0.7, mode: 'lp' }); }, 0.7, 0.1, 2),
  seal: S(1.0, o => { osc(o, 0, 0.8, { f: 80, f1: 160, type: 'saw', a: 0.5, det: 0.02, lp: 1200, att: 0.05 }); osc(o, 0, 0.15, { f: 880, type: 'sq', a: 0.15 }); osc(o, 0.18, 0.25, { f: 660, type: 'sq', a: 0.15 }); noise(o, 0, 0.6, { f: 400, f1: 3000, a: 0.3, crush: 6 }); }, 0.55, 0.3),
  clear: S(2.2, o => { arp(o, [69, 73, 76, 81, 85], 0.08, 0.3, 1.6); for (const m of [57, 64, 69, 73]) osc(o, 0.1, 1.9, { f: mtof(m), type: 'saw', a: 0.12, att: 0.15, det: 0.008, lp: 1400 }); }, 0.65, 0.45),
  roar: S(2.6, o => { osc(o, 0, 2.3, { f: 70, f1: 42, type: 'saw', a: 0.8, det: 0.03, lp: 700, att: 0.3, vib: 0.04, vr: 9 }); osc(o, 0, 2.3, { f: 105, f1: 61, type: 'saw', a: 0.5, lp: 900, att: 0.4 }); noise(o, 0, 2.3, { f: 300, f1: 1200, a: 0.6, att: 0.5, q: 2, hold: true }); for (let i = 0; i < 10; i++) noise(o, rnd() * 2, 0.06, { f: 3000, a: 0.3, crush: 20, hold: true }); }, 0.9, 0.4, 3),
  choir: S(2.6, o => { for (const m of [57, 60, 64, 69, 71]) { osc(o, 0, 2.4, { f: mtof(m), type: 'saw', a: 0.2, att: 0.5, det: 0.012, lp: 1100, vib: 0.006, vr: 5, curve: 1 }); } bell(o, 0.1, 93, 0.2, 2); }, 0.75, 0.6),
  glitch: S(0.5, o => { for (let i = 0; i < 9; i++) { const t = i * 0.05; if (rnd() < 0.5) noise(o, t, 0.045, { f: 800 + rnd() * 4000, a: 0.6, crush: 4 + ((rnd() * 30) | 0), hold: true }); else osc(o, t, 0.045, { f: 100 + rnd() * 1500, type: 'sq', a: 0.3, hold: true, dec: 0.003 }); } }, 0.4),
  splash: S(0.8, o => { noise(o, 0, 0.7, { f: 2500, f1: 300, a: 1, q: 0.7 }); for (let i = 0; i < 6; i++) osc(o, 0.05 + i * 0.06, 0.06, { f: 400 + rnd() * 800, f1: 1500, a: 0.2 }); }, 0.55, 0.2),
  chorus: S(2.4, o => { osc(o, 0, 1.2, { f: 150, f1: 30, a: 1 }); noise(o, 0, 1.5, { f: 6000, f1: 200, a: 0.6, mode: 'lp' }); for (const m of [57, 64, 69, 73, 76, 81]) osc(o, 0, 2.2, { f: mtof(m), type: 'saw', a: 0.15, att: 0.02, det: 0.01, lp: 3000 }); arp(o, [81, 85, 88, 93], 0.05, 0.25, 1.5); }, 0.9, 0.5, 1.5),
  ready: S(1.0, o => arp(o, [81, 88, 93], 0.08, 0.3, 0.8), 0.45, 0.4),
  stagger: S(1.0, o => { osc(o, 0, 0.8, { f: 900, f1: 100, type: 'saw', a: 0.4, lp: 2500 }); osc(o, 0, 0.8, { f: 600, a: 0.4, fm: 1.41, fi: 6 }); osc(o, 0, 0.4, { f: 100, f1: 40, a: 0.8 }); }, 0.7, 0.3),
  uiMove: S(0.06, o => osc(o, 0, 0.05, { f: 1200, type: 'tri', a: 0.4 }), 0.18),
  uiOk: S(0.3, o => { osc(o, 0, 0.08, { f: 880, type: 'sq', a: 0.2, lp: 3000 }); osc(o, 0.06, 0.2, { f: 1320, type: 'tri', a: 0.4 }); }, 0.3),
  uiBack: S(0.2, o => { osc(o, 0, 0.15, { f: 880, f1: 440, type: 'tri', a: 0.4 }); }, 0.25),
  talk: S(0.08, o => osc(o, 0, 0.06, { f: 320, f1: 280, type: 'sq', a: 0.3, lp: 1200, pw: 0.3 }), 0.14),
  buy: S(1.0, o => { osc(o, 0, 0.2, { f: 1250, a: 0.4, fm: 1.41, fi: 4 }); arp(o, [76, 83, 88], 0.07, 0.3, 0.7, 0.08); }, 0.55, 0.3),
  swap: S(0.15, o => { noise(o, 0, 0.03, { f: 3000, a: 0.6, q: 2 }); noise(o, 0.07, 0.04, { f: 2000, a: 0.6, q: 2 }); }, 0.35),
  step: S(0.08, o => noise(o, 0, 0.06, { f: 700, a: 0.6, q: 1 }), 0.1),
  revive: S(1.4, o => { osc(o, 0, 0.6, { f: 200, f1: 800, a: 0.3, att: 0.2 }); arp(o, [72, 79, 84, 88], 0.07, 0.3, 1, 0.2); }, 0.6, 0.4),
};

// ------------------------------------------------------------------ music
// Each song: chords as [root midi, ...intervals], rendered as seamless stems.
const SONGS = {
  title: { bpm: 66, bars: 8, key: 57, prog: [[45, [0, 7, 12, 15, 19]], [41, [0, 7, 12, 16, 19]], [48, [0, 7, 12, 16, 19]], [43, [0, 7, 12, 14, 19]]], mel: [76, 0, 79, 81, 0, 79, 76, 0, 72, 0, 74, 76, 0, 0, 0, 0, 76, 0, 79, 84, 0, 83, 79, 0, 74, 0, 0, 0, 71, 0, 0, 0], pad: 0.5, arp: 0, drums: 0, lead: 'bell' },
  cradle: { bpm: 70, bars: 8, prog: [[45, [0, 7, 12, 14, 15]], [45, [0, 7, 12, 14, 15]], [41, [0, 7, 11, 12, 16]], [40, [0, 7, 12, 15, 19]]], mel: [81, 0, 0, 0, 79, 0, 76, 0, 0, 0, 0, 0, 0, 0, 0, 0, 77, 0, 0, 0, 76, 0, 72, 0, 0, 0, 71, 0, 0, 0, 0, 0], arp: 1, drums: 1, lead: 'bell', sparse: 1 },
  court: { bpm: 76, bars: 8, prog: [[41, [0, 7, 11, 16, 19]], [45, [0, 7, 10, 15, 19]], [38, [0, 7, 10, 15, 17]], [43, [0, 7, 11, 14, 21]]], mel: [76, 0, 77, 79, 0, 0, 84, 0, 83, 0, 79, 0, 76, 0, 0, 0, 77, 0, 76, 74, 0, 0, 72, 0, 74, 0, 0, 0, 0, 0, 0, 0], arp: 2, drums: 0, lead: 'keys' },
  salt: { bpm: 92, bars: 8, prog: [[38, [0, 7, 12, 15, 19]], [34, [0, 7, 12, 16, 19]], [41, [0, 7, 12, 16, 21]], [36, [0, 7, 12, 14, 16]]], mel: [74, 0, 0, 77, 0, 0, 81, 0, 79, 0, 77, 0, 74, 0, 0, 0, 72, 0, 0, 77, 0, 0, 76, 0, 0, 0, 72, 0, 0, 0, 0, 0], arp: 3, drums: 2, lead: 'bell' },
  garden: { bpm: 88, bars: 8, prog: [[40, [0, 7, 10, 14, 15]], [36, [0, 7, 11, 16, 19]], [45, [0, 7, 10, 15, 19]], [47, [0, 7, 10, 15, 18]]], mel: [79, 0, 78, 0, 76, 0, 0, 71, 0, 0, 74, 0, 76, 0, 0, 0, 72, 0, 76, 0, 79, 0, 0, 78, 0, 0, 75, 0, 0, 0, 0, 0], arp: 2, drums: 2, lead: 'keys', wow: 1 },
  throne: { bpm: 80, bars: 8, prog: [[36, [0, 7, 12, 15, 19]], [32, [0, 7, 12, 16, 19]], [39, [0, 6, 12, 15, 19]], [31, [0, 7, 11, 15, 19]]], mel: [72, 0, 0, 0, 75, 0, 74, 0, 72, 0, 0, 0, 68, 0, 0, 0, 67, 0, 0, 0, 70, 0, 72, 0, 71, 0, 0, 0, 0, 0, 0, 0], arp: 1, drums: 3, lead: 'choir' },
  boss: { bpm: 138, bars: 16, mel2: [81, 0, 0, 79, 0, 0, 76, 0, 75, 0, 76, 0, 0, 0, 72, 0, 77, 0, 0, 76, 0, 0, 72, 0, 71, 0, 0, 0, 68, 0, 71, 0], prog: [[33, [0, 7, 12, 15, 19]], [33, [0, 7, 12, 15, 18]], [29, [0, 7, 12, 16, 19]], [28, [0, 7, 12, 16, 20]]], mel: [69, 0, 72, 0, 76, 0, 75, 76, 0, 0, 79, 0, 76, 0, 0, 0, 77, 0, 76, 0, 72, 0, 69, 0, 68, 0, 71, 0, 76, 0, 0, 0], arp: 4, drums: 4, lead: 'saw', per: 1 },
  queen: { bpm: 150, bars: 16, mel2: [89, 0, 88, 0, 86, 0, 81, 0, 86, 0, 0, 0, 82, 0, 0, 0, 86, 0, 84, 0, 82, 0, 79, 0, 81, 0, 85, 0, 88, 0, 0, 0], prog: [[38, [0, 7, 12, 15, 19]], [34, [0, 7, 12, 16, 19]], [31, [0, 7, 12, 15, 22]], [33, [0, 7, 12, 16, 22]]], mel: [86, 0, 0, 84, 81, 0, 77, 0, 82, 0, 0, 81, 77, 0, 74, 0, 79, 0, 82, 0, 86, 0, 84, 82, 81, 0, 0, 0, 85, 0, 88, 0], arp: 4, drums: 4, lead: 'choir', per: 1 },
  dawn: { bpm: 72, bars: 8, prog: [[48, [0, 7, 11, 14, 16]], [45, [0, 7, 10, 14, 15]], [41, [0, 7, 11, 16, 21]], [43, [0, 7, 12, 14, 18]]], mel: [76, 0, 79, 83, 0, 81, 79, 0, 76, 0, 0, 0, 72, 0, 74, 0, 76, 0, 77, 81, 0, 0, 84, 0, 83, 0, 0, 0, 79, 0, 0, 0], arp: 2, drums: 0, lead: 'keys' },
};
export const SONG_NAMES = Object.keys(SONGS);

function kick(o, t, a = 0.9) { osc(o, t, 0.3, { f: 150, f1: 42, a, curve: 2.5, att: 0.001 }); noise(o, t, 0.012, { f: 3000, a: a * 0.3 }); }
function snare(o, t, a = 0.5) { noise(o, t, 0.2, { f: 1900, q: 0.7, a }); osc(o, t, 0.1, { f: 210, f1: 160, a: a * 0.6, type: 'tri' }); }
function hat(o, t, a = 0.15, d = 0.04) { noise(o, t, d, { f: 4800, mode: 'hp', a, q: 0.8 }); }

function leadNote(o, type, t, m, dur, a) {
  const f = mtof(m);
  if (type === 'bell') bell(o, t, m, a, Math.max(1.4, dur * 2));
  else if (type === 'keys') { osc(o, t, Math.max(1.2, dur * 1.8), { f, a, fm: 1, fi: 1.8, curve: 3 }); osc(o, t, 0.5, { f: f * 3, a: a * 0.08 }); }
  else if (type === 'saw') { osc(o, t, dur, { f, a: a * 0.55, type: 'saw', det: 0.008, lp: 2600, hold: true, att: 0.01, dec: 0.08, vib: 0.004 }); osc(o, t, dur, { f: f / 2, a: a * 0.3, type: 'sq', lp: 1200, hold: true, dec: 0.08 }); }
  else if (type === 'choir') { for (const d of [-0.006, 0.006]) osc(o, t, dur * 1.3, { f: f * (1 + d), a: a * 0.4, type: 'saw', lp: 1300, att: Math.min(0.15, dur * 0.3), hold: true, dec: dur * 0.5, vib: 0.006, vr: 5.2 }); osc(o, t, dur * 1.3, { f: f * 2, a: a * 0.15, att: 0.1, vib: 0.006 }); }
}

// Returns { base, drive } mono loops of equal length. `drive` is the combat layer.
export function renderSong(name) {
  const s = SONGS[name]; seed = name.length * 7919 + s.bpm;
  const beat = 60 / s.bpm, bar = beat * 4, per = s.per || 2, len = bar * s.bars, tail = 3;
  const base = buf(len + tail), drive = buf(len + tail), wet = buf(len + tail);
  const nCh = s.bars / per;
  for (let c = 0; c < nCh; c++) {
    const [root, iv] = s.prog[c % s.prog.length], t0 = c * per * bar, dur = per * bar;
    // pad
    iv.forEach((v, i) => {
      if (i === 0) return;
      const f = mtof(root + 12 + v);
      osc(base, t0, dur + 0.8, { f, type: 'saw', a: 0.05, att: Math.min(1.2, dur * 0.4), hold: true, dec: 1.0, det: 0.007, lp: s.drums === 4 ? 1500 : 800, vib: s.wow ? 0.004 : 0.0015, vr: 0.7 });
      osc(wet, t0, dur + 0.5, { f: f * 2, a: 0.025, att: dur * 0.4, hold: true, dec: 0.8 });
    });
    osc(base, t0, dur + 0.3, { f: mtof(root), a: 0.16, att: 0.3, hold: true, dec: 0.5 });
    osc(base, t0, dur + 0.3, { f: mtof(root + 12), type: 'tri', a: 0.05, att: 0.5, hold: true, dec: 0.5 });
    // arpeggio
    const steps = per * (s.arp === 4 ? 16 : 8), sd = dur / steps;
    for (let i = 0; i < steps; i++) {
      const t = t0 + i * sd, pat = [1, 2, 3, 4, 3, 2, 4, 3][i % 8], m = root + 24 + iv[pat];
      if (s.arp === 1 && i % 3 === 0 && rnd() < 0.8) bell(wet, t, m + 12, 0.05, 1.6);
      if (s.arp === 2) osc(wet, t, 0.9, { f: mtof(m), a: 0.06, fm: 2, fi: 1.2, curve: 3, vib: s.wow ? 0.006 : 0 });
      if (s.arp === 3 && i % 2 === 0 || s.arp === 3 && i % 8 === 3) osc(wet, t, 0.5, { f: mtof(m), type: 'tri', a: 0.09, curve: 3 });
      if (s.arp === 4) osc(base, t, sd * 0.95, { f: mtof(m), type: 'sq', pw: 0.3, a: 0.035, lp: 2400 });
      // combat layer: pulsing bass and offbeat stabs
      if (s.drums && s.drums < 4) {
        osc(drive, t, sd * 0.9, { f: mtof(root + (i % 4 === 3 ? 12 : 0) + 12), type: 'saw', a: 0.11, lp: 700, det: 0.01 });
        if (i % 4 === 2) for (const v of iv.slice(1, 4)) osc(drive, t, sd * 1.5, { f: mtof(root + 24 + v - 12), type: 'saw', a: 0.035, lp: 1800, det: 0.01 });
      }
      if (s.drums === 4) {
        if (i % 2 === 0 || i % 8 === 7) osc(drive, t, sd * 1.6, { f: mtof(root + 12 + (i % 8 === 6 ? 12 : 0)), type: 'saw', a: 0.16, lp: 900, det: 0.012 });
        if (i % 16 === 0 || i % 16 === 6 || i % 16 === 12) for (const v of iv.slice(1)) osc(drive, t, sd * 3, { f: mtof(root + 24 + v), type: 'saw', a: 0.04, lp: 2600, det: 0.012 });
      }
    }
  }
  // melody: 32 eighth-notes spread over the loop (or twice for boss)
  const reps = s.per === 1 ? s.bars / 4 : 1, mstep = len / (32 * reps);
  for (let r = 0; r < reps; r++) for (let i = 0; i < 32; i++) {
    const mel = r === 2 && s.mel2 ? s.mel2 : s.mel, m = mel[i]; if (!m) continue;
    let n = 1; while (n < 6 && !mel[(i + n) % 32]) n++;
    const t = (r * 32 + i) * mstep, other = s.lead === 'saw' ? 'choir' : 'saw';
    leadNote(s.drums === 4 ? drive : wet, r === 2 ? other : s.lead, t, m, n * mstep * 0.95, s.lead === 'bell' ? 0.09 : 0.13);
    if (s.drums === 4) { leadNote(wet, 'bell', t, m + 12, 0.5, 0.04); if (r % 2 === 1) leadNote(drive, other, t, m - 12, n * mstep, 0.1); }
  }
  // drums
  for (let b = 0; b < s.bars; b++) for (let i = 0; i < 16; i++) {
    const t = b * bar + (i * beat) / 4;
    if (s.drums === 1) { if (i === 0 || i === 10) kick(drive, t, 0.5); if (i === 8) snare(drive, t, 0.25); if (i % 4 === 2) hat(drive, t, 0.08); }
    if (s.drums === 2) { if ([0, 6, 8].includes(i) || (b % 2 && i === 11)) kick(drive, t, 0.6); if (i === 4 || i === 12) snare(drive, t, 0.32); if (i % 2 === 0) hat(drive, t, i % 4 ? 0.1 : 0.05); if (b % 4 === 3 && i > 12) snare(drive, t, 0.15); }
    if (s.drums === 3) { if (i % 8 === 0 || i === 3 || i === 14) kick(drive, t, 0.7); if (i === 8) { snare(drive, t, 0.4); noise(wet, t, 0.6, { f: 900, a: 0.15 }); } if (i % 2) hat(drive, t, 0.06); }
    if (s.drums === 4) {
      const half = b >= 8 && b < 10; // a half-time breath before the last phrase
      if (half ? [0, 10].includes(i) : [0, 4, 8, 12].includes(i) || (b % 2 && (i === 7 || i === 10))) kick(drive, t, 0.75);
      if (half ? i === 8 : i === 4 || i === 12) snare(drive, t, 0.45);
      hat(drive, t, i % 4 === 2 ? 0.14 : 0.06, i % 4 === 2 ? 0.12 : 0.03);
      if (b % 4 === 3 && i >= 12) { snare(drive, t, 0.25 + (i - 12) * 0.05); osc(drive, t, 0.2, { f: 200 - (i - 12) * 30, f1: 80, a: 0.4 }); }
      if (i === 0 && b % 4 === 0) noise(drive, t, 1.5, { f: 5000, mode: 'hp', a: 0.12 });
    }
  }
  // sea wash and the odd corrupted blip
  if (s.drums < 4) {
    for (let t = 0; t < len; t += bar * 2) noise(base, t, bar * 2 + 1, { f: 300, f1: 700, a: 0.05, hold: true, q: 0.7, att: 0.5 });
    if (name !== 'dawn' && name !== 'court') for (let i = 0; i < 6; i++) { const t = Math.floor(rnd() * s.bars * 8) * (beat / 2); for (let k = 0; k < 3; k++) osc(wet, t + k * 0.06, 0.04, { f: mtof(84 + [0, 3, 7, 10][(rnd() * 4) | 0]), type: 'sq', a: 0.012, hold: true, dec: 0.005 }); }
  }
  // echo + reverb on the wet bus
  const dl = Math.floor(beat * 0.75 * SR);
  for (let i = dl; i < wet.length; i++) wet[i] += wet[i - dl] * 0.35;
  verb(wet, 0.9, 1.6, 0.86);
  for (let i = 0; i < base.length; i++) base[i] += wet[i];
  if (s.drums) verb(drive, 0.18, 1, 0.7);
  const fold = x => { const n = Math.floor(len * SR), o = x.slice(0, n); for (let i = n; i < x.length; i++) o[(i - n) % n] += x[i]; return o; };
  const B = fold(base), D = s.drums ? fold(drive) : null;
  const level = (x, target) => { let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i]; const g = target / Math.sqrt(e / x.length || 1); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * g); return x; };
  level(B, D ? (s.drums === 4 ? 0.09 : 0.13) : 0.15);
  if (D) level(D, s.drums === 4 ? 0.17 : 0.13);
  return { base: B, drive: D, bpm: s.bpm };
}

// Building blocks for offline scoring of captured footage.
export const kit = { osc, noise, bell, verb, finish, kick, snare, hat, leadNote, mtof, buf, reseed: s => { seed = s; } };
