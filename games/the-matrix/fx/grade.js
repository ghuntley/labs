// Keeps fire and other warm glows reading as intended through a filmic tone curve and a tinted grade.
import { clamp } from './util.js';
import { TUNE } from './tuning.js';

// Display colours of burning fuel, from ember to white hot, after photographed fire.
export const FIRE_STOPS = [0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1];
export const FIRE_COLS = [[0, 0, 0], [60, 14, 6], [128, 46, 20], [200, 84, 32], [240, 124, 46], [250, 158, 62], [251, 190, 84], [252, 220, 112], [253, 242, 170]].map(c => c.map(v => v / 255));
const seg = t => { let i = 0; while (i < FIRE_STOPS.length - 2 && t > FIRE_STOPS[i + 1]) i++; return [i, clamp((t - FIRE_STOPS[i]) / (FIRE_STOPS[i + 1] - FIRE_STOPS[i]))]; };
export function fireColor(t, o = [0, 0, 0]) {
  const [i, u] = seg(clamp(t)), a = FIRE_COLS[i], b = FIRE_COLS[i + 1];
  for (let k = 0; k < 3; k++) o[k] = a[k] + (b[k] - a[k]) * u; return o;
}
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Scene-light encoding of the ramp under a protected grade: red and green share per stop.
// It stays near the best these colours reach unprotected, so edges mixing with the scene remain warm.
const ENC_R = [0, 0.16, 0.5, 1.5, 3.0, 4.4, 6.2, 8.5, 12], ENC_G = [0.06, 0.06, 0.07, 0.08, 0.1, 0.13, 0.17, 0.22, 0.28];
function encAt(t) {
  const [i, u] = seg(clamp(t));
  const r = i === 0 ? ENC_R[1] * u : ENC_R[i] * (ENC_R[i + 1] / ENC_R[i]) ** u;
  return [r, r * (ENC_G[i] + (ENC_G[i + 1] - ENC_G[i]) * u), 0];
}
function decT(r) {
  if (r <= ENC_R[1]) return FIRE_STOPS[1] * Math.max(0, r / ENC_R[1]);
  for (let i = 1; i < ENC_R.length - 1; i++) if (r < ENC_R[i + 1]) return FIRE_STOPS[i] + (FIRE_STOPS[i + 1] - FIRE_STOPS[i]) * Math.log(r / ENC_R[i]) / Math.log(ENC_R[i + 1] / ENC_R[i]);
  return 1;
}

// Share of a scene colour inside the corner that mostly fire occupies: strong red, some green, hardly any blue.
export function fireWeight(r, g, b) {
  if (r <= 0.25) return 0;
  // Haze and smoke laid over fire add neutral light; judge what is left once that is taken away.
  const n = Math.min(b, g), rr = r - n;
  if (rr <= 0.2) return 0;
  const gr = (g - n) / rr, br = b / r;
  const tol = sstep(1.0, 3.0, rr); // only bright flame reaches this far; warm lamplight stays out
  return (1 - sstep(0.04 + 0.06 * tol, 0.1 + 0.12 * tol, br)) * sstep(0.012, 0.035, gr) * (1 - sstep(0.4, 0.6, gr)) * sstep(0.25, 1.0, rr);
}
const _c = [0, 0, 0];
// Protected response for one scene colour; `o` holds the graded colour and is changed in place.
export function protect(r, g, b, o, k = 1) {
  const w = fireWeight(r, g, b) * k; if (w <= 0) return o;
  const n = Math.min(b, g), rr = r - n;
  const t = decT(rr), e = encAt(t), dev = Math.log(Math.max((g - n) / rr, 1e-3) / (e[1] / e[0]));
  fireColor(t + clamp(dev * 0.06, -0.08, 0.08), _c);
  const over = sstep(12, 60, rr) * 0.6; // past the top of the ramp, run on toward white
  const veil = clamp(n / r * 2.5) * 0.6; // some of the haze stays visible over the flame
  for (let i = 0; i < 3; i++) { const c = _c[i] + (1 - _c[i]) * over; o[i] += (c + (Math.max(o[i], c * 0.8) - c) * veil - o[i]) * w; }
  return o;
}

// The renderer's grading function, when it has one. `R.gradeColor(r, g, b)` may be offered directly.
export async function loadGrade(R) {
  if (typeof R.gradeColor === 'function') return () => (r, g, b) => R.gradeColor(r, g, b);
  if (!R.fxLight || !R.look?.grade || !R.uniforms) return null;
  try {
    const m = await import('../gfx/grade.js');
    if (!m.gradeColor || !m.resolveGrade) return null;
    const make = grade => { const G = m.resolveGrade(grade), o = [0, 0, 0]; return (r, g, b) => m.gradeColor(r, g, b, G, o); };
    make.lut = m.LUT_SIZE && m.LOG_MIN != null && m.LOG_MAX != null ? { n: m.LUT_SIZE, lo: m.LOG_MIN, hi: m.LOG_MAX } : null;
    return make;
  } catch (e) { return null; }
}

const err = (o, T) => { const a = o[0] - T[0], b = o[1] - T[1], c = o[2] - T[2]; return 1.5 * a * a + 1.5 * b * b + c * c; };

// Best scene colour for a display colour, searching red and the green share.
function solve(fn, T, rMin) {
  let best = null, be = 1e9;
  const test = (lr, lg) => {
    if (lg < -6.5 || lg > -0.3) return;
    const r = 2 ** lr; if (r < rMin) return;
    const e = err(fn(r, r * 2 ** lg, 0), T) + 0.004 * Math.max(0, lr - 3.3) ** 2;
    if (e < be) { be = e; best = [lr, lg]; }
  };
  for (let lr = Math.max(-5, Math.log2(rMin)); lr <= 4.5; lr += 0.35) for (let lg = -6.5; lg <= -0.3; lg += 0.45) test(lr, lg);
  if (!best) return [rMin, rMin * 0.2, 0];
  for (let s = 0.17; s > 0.03; s /= 2) { const [a, b] = best; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (i || j) test(a + i * s, b + j * s * 1.3); }
  const r = 2 ** best[0]; return [r, r * 2 ** best[1], 0];
}
function solveRamp(fn) {
  const stops = [[0, 0, 0]]; let rMin = 0.03;
  for (let i = 1; i < FIRE_STOPS.length; i++) { const c = solve(fn, FIRE_COLS[i], rMin); stops.push(c); rMin = c[0] * 1.06; }
  return stops;
}

// three.js ACES filmic, for renderers that tone map inside materials.
function aces(r, g, b) {
  const k = 1 / 0.6; r *= k; g *= k; b *= k;
  const f = v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const R = f(0.59719 * r + 0.35458 * g + 0.04823 * b), G = f(0.076 * r + 0.90834 * g + 0.01566 * b), B = f(0.0284 * r + 0.13383 * g + 0.83777 * b);
  const s = v => { v = clamp(v); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; };
  return [s(1.60475 * R - 0.53108 * G - 0.07367 * B), s(-0.10208 * R + 1.10813 * G - 0.00605 * B), s(-0.00327 * R - 0.07276 * G + 1.07602 * B)];
}

export const RAMP_N = 32;
function table(stops) {
  const out = [];
  for (let n = 0; n < RAMP_N; n++) {
    const [i, u] = seg(n / (RAMP_N - 1)), a = stops[i], b = stops[i + 1];
    out.push(i === 0 ? b.map(v => v * u) : a.map((v, k) => (v > 1e-5 && b[k] > 1e-5 ? v * (b[k] / v) ** u : v + (b[k] - v) * u)));
  }
  return out;
}
let plain = null;
export const plainRamp = () => (plain ||= table(solveRamp(aces)));

const memo = new Map();
// Returns {ramp, warm, protect}: scene colours along the fire ramp, a factor on the green share of
// warm emissive colours, and how strongly the fire corner of the grade is to be protected.
export function calibrate(fn, canProtect = false, key = null) {
  const enc = () => table(FIRE_STOPS.map(encAt));
  if (!fn) return { ramp: enc(), warm: 0.75, protect: 0 };
  const mk = key == null ? null : key + canProtect + TUNE.fireProtect;
  if (mk && memo.has(mk)) return memo.get(mk);
  let res;
  try {
    const probe = fn(2.4, 0.24, 0); if (!probe || !Number.isFinite(probe[0])) throw 0;
    // The green share that shows up as a mid orange on screen.
    let lo = 0.6, hi = 2.0;
    for (let i = 0; i < 12; i++) { const k = (lo + hi) / 2, o = fn(2.4, 0.24 * k, 0); if (o[1] / Math.max(o[0], 1e-3) < 0.72) lo = k; else hi = k; }
    const warm = clamp(0.55 + (lo + hi) / 2 * 0.22, 0.65, 1);
    const free = solveRamp(fn);
    let miss = 0; for (let i = 3; i < 8; i++) miss += Math.sqrt(err(fn(...free[i]), FIRE_COLS[i])) / 5; // how far the grade holds fire back
    const k = canProtect && miss > 0.08 ? clamp(TUNE.fireProtect ?? 1) : 0;
    res = k > 0.05 ? { ramp: enc(), warm, protect: k, miss } : { ramp: table(free), warm, protect: 0, miss };
  } catch (e) { res = { ramp: enc(), warm: 0.75, protect: 0 }; }
  if (mk) { if (memo.size > 24) memo.clear(); memo.set(mk, res); }
  return res;
}

// Grades that drain warm highlights leave fire looking salmon pink. While fire is on screen, the
// narrow corner of the grading table that fire lives in gets its colour back. The rest of the
// table is untouched, and the table is restored once the fire is out.
export class FireGrade {
  constructor(R, grade) {
    this.R = R; this.spec = grade?.lut || null; this.saved = new Map(); this.want = 0; this.level = 0;
    const P = R.sys?.post;
    this.ok = !!(this.spec && P && 'lutB' in P && R.hdr !== false);
  }
  set(k) { if (k !== this.want) { this.restore(); this.want = k; } }
  valid(t) { const im = t?.image, n = this.spec.n; return !!(im && im.width === n && im.depth === n && im.data instanceof Uint8Array && im.data.length === n * n * n * 4); }
  entry(t) {
    let e = this.saved.get(t); if (e) return e;
    const { n, lo, hi } = this.spec, d = t.image.data, ax = [];
    for (let i = 0; i < n; i++) ax.push(i === 0 ? 0 : 2 ** (lo + (i / (n - 1)) * (hi - lo)));
    const idx = [], from = [], to = [], o = [0, 0, 0];
    for (let b = 0; b < n; b++) for (let g = 1; g < n; g++) for (let r = g; r < n; r++) {
      if (fireWeight(ax[r], ax[g], ax[b]) <= 0) continue;
      const p = ((b * n + g) * n + r) * 4; idx.push(p);
      for (let i = 0; i < 3; i++) { o[i] = d[p + i] / 255; from.push(d[p + i]); }
      protect(ax[r], ax[g], ax[b], o, this.want);
      for (let i = 0; i < 3; i++) to.push(Math.round(clamp(o[i]) * 255));
    }
    e = { idx, from, to, at: 0 }; this.saved.set(t, e);
    if (this.saved.size > 4) { const [t0, e0] = this.saved.entries().next().value; this.write(t0, e0, 0); this.saved.delete(t0); }
    return e;
  }
  write(t, e, k) {
    if (e.at === k) return; e.at = k; const d = t.image.data;
    for (let j = 0; j < e.idx.length; j++) for (let i = 0; i < 3; i++) { const q = j * 3 + i; d[e.idx[j] + i] = Math.round(e.from[q] + (e.to[q] - e.from[q]) * k); }
    t.needsUpdate = true;
  }
  update(active, rdt, snap) {
    if (!this.ok || this.want <= 0) return;
    this.level = snap || active ? (active ? 1 : 0) : Math.max(0, this.level - rdt * 1.2);
    const k = Math.round(this.level * 6) / 6, P = this.R.sys?.post;
    if (!P) return;
    try {
      if (this.valid(P.lutB) && (k > 0 || this.saved.has(P.lutB))) this.write(P.lutB, this.entry(P.lutB), k);
      if (k === 0) for (const [t, e] of this.saved) this.write(t, e, 0);
    } catch (e) { this.restore(); this.ok = false; }
  }
  restore() { for (const [t, e] of this.saved) this.write(t, e, 0); this.saved.clear(); }
}
