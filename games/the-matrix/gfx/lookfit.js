// Corrections per look, fitted on captured frames of the game against measured reference frames
// (tests/the-matrix/gfx/fit_looks.py). They act on top of whatever a set authored.
//   level     wanted level of the frame's body in cutscenes, log2 of exposed light
//   key       the exposure key that level was fitted at
//   max, lift most stops taken away or given
//   contrast, sat   multipliers
//   tone      [r, b] display gains against green in shadows, mids and highlights, centred at `at`
//   amb       multiplier on the flat ambient fill
import { TUNE } from './tuning.js';

export const LOOK_FIT = {
  'club': { level: -5.81, key: 0.05, sat: 1, tone: [[1.006, 1.025], [0.961, 1.027], [0.997, 1.001]], at: [0.03, 0.09, 0.23] },
  'dojo': { level: -4.5, key: 0.12, sat: 1.06, tone: [[0.971, 1.111], [0.978, 1.028], [0.984, 1.018]], at: [0.03, 0.167, 0.507] },
  'interrogation': { level: -2.55, key: 0.26, sat: 0.989, tone: [[0.98, 1.022], [0.987, 1.017], [0.996, 1.014]], at: [0.362, 0.529, 0.649], contrast: 1.08, max: 0.4 },
  'lobby': { level: -4.32, key: 0.1, sat: 0.95, tone: [[1.028, 1.011], [1.028, 0.999], [1.005, 1.001]], at: [0.076, 0.203, 0.42] },
  'matrix-day': { level: -4.67, key: 0.125, sat: 1.12, tone: [[0.937, 1.049], [0.963, 1.028], [0.977, 1.009]], at: [0.071, 0.182, 0.42] },
  'matrix-interior': { level: -4.82, key: 0.07, sat: 1.033, tone: [[0.995, 1.012], [0.985, 1.016], [0.979, 0.995]], at: [0.03, 0.121, 0.349], max: 1 },
  'matrix-night': { level: -5.26, key: 0.073, sat: 1.063, tone: [[1.002, 0.899], [1.019, 0.932], [0.995, 0.965]], at: [0.032, 0.092, 0.212] },
  'matrix-noir': { level: -5.83, key: 0.05, sat: 1, tone: [[0.874, 1.019], [0.895, 0.995], [0.941, 1.025]], at: [0.031, 0.091, 0.211] },
  'matrix-rain': { level: -5.85, key: 0.06, sat: 1.006, tone: [[0.905, 1.052], [0.981, 1.009], [0.98, 0.992]], at: [0.03, 0.09, 0.289] },
  'office': { level: -4.6, key: 0.092, sat: 1.061, tone: [[0.915, 1.022], [0.954, 0.999], [0.973, 1.004]], at: [0.063, 0.152, 0.382], max: 1.2 },
  'oracle': { level: -4.41, key: 0.105, sat: 0.989, tone: [[0.97, 1.02], [0.94, 1.02], [0.95, 1.05]], at: [0.092, 0.234, 0.453], max: 1 },
  'pod': { level: -5.47, key: 0.065, sat: 1.016, tone: [[0.936, 0.946], [0.97, 0.962], [0.91, 0.979]], at: [0.039, 0.099, 0.285] },
  'real-world': { level: -5.54, key: 0.06, sat: 1.02, tone: [[1.046, 0.984], [1.025, 0.984], [1.032, 1]], at: [0.035, 0.095, 0.242] },
  'rooftop': { level: -2.3, key: 0.19, sat: 0.961, tone: [[1.075, 1.014], [1.032, 0.995], [1.025, 0.995]], at: [0.215, 0.529, 0.727], max: 0.3, lift: 0.4, shape: 0.6 },
  'subway': { level: -5.32, key: 0.05, sat: 1.18, tone: [[0.95, 1.03], [0.93, 1.04], [0.98, 1.03]], at: [0.03, 0.09, 0.21] },
  'warm-interior': { level: -5.95, key: 0.075, sat: 1.021, tone: [[0.97, 1], [1.03, 1.01], [1.01, 1]], at: [0.031, 0.091, 0.211] },
  'wasteland': { level: -5.9, key: 0.06, sat: 0.924, tone: [[1.097, 0.951], [1.087, 0.951], [1.117, 0.951]], at: [0.036, 0.096, 0.216] },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const FLAT = [[1, 1], [1, 1], [1, 1]], AT = [0.06, 0.2, 0.5];

// `amount` 0..1 scales every correction (env.lookFit). `key` is the key in use, `dim` the share
// of it left by dimming.
export function fitFor(id, amount = 1, key, dim = 1) {
  const f = LOOK_FIT[id], k = amount === false ? 0 : amount === true ? 1 : clamp(+(amount ?? 1) || 0, 0, 1.5);
  if (!f || !k) return { fixed: 0, shape: 0, on: 0, level: -3, max: 0, lift: 0, contrast: 1, sat: 1, amb: 1, tone: FLAT, at: AT };
  const m = v => 1 + ((v ?? 1) - 1) * k;
  // a set keyed brighter or darker than usual moves the wanted level part of the way
  const own = key > 0 ? clamp(Math.log2(key / (f.key || key)), -2, 2) * TUNE.lowKeyFollow : 0;
  return {
    fixed: 0, shape: f.shape ?? 1, on: k, level: f.level + own + Math.log2(Math.max(dim, 0.05)),
    // a set the story has dimmed is dark enough already
    max: (f.max ?? TUNE.lowKeyMax) * clamp((dim - 0.7) / 0.3, 0, 1), lift: (f.lift ?? TUNE.lowKeyLift) * clamp((dim - 0.7) / 0.3, 0, 1),
    contrast: m(f.contrast), sat: m(f.sat), amb: m(f.amb), tone: (f.tone || FLAT).map(t => t.map(m)), at: f.at || AT,
  };
}

// Thins flat light by `k`, but never below `floor`: what an author has already brought down is
// not cut a second time. `amount` 0..1 scales the effect.
export function thin(v, k, floor, amount = 1) {
  if (!(v > 0) || !(amount > 0)) return v;
  return v + (Math.max(v * k, Math.min(v, floor)) - v) * amount;
}

// The grade of a look with its correction folded in. A grade its author built by hand (`bands`)
// takes less of the fitted colour.
export function fitGrade(grade, fit, { skin = 1 } = {}) {
  if (!fit.on) return grade;
  const k = Math.min(1, fit.on), r = v => +v.toFixed(3), own = grade.bands ? TUNE.fitOwnGrade : 1, m = v => r(1 + (v - 1) * own);
  return {
    ...grade,
    contrast: r((grade.contrast ?? 1) * fit.contrast),
    sat: r((grade.sat ?? 1) * m(fit.sat)),
    skin: r((grade.skin ?? 0.5) * (1 + (skin - 1) * k)),
    tone: fit.tone.map(t => t.map(m)), toneAt: fit.at,
  };
}

// How far the frame belongs to a cutscene (1) rather than to play (0).
export function cinematic(g) {
  if (!g?.cam || g.chapter?.mode) return 0;
  if (g.cine) return 1;
  if (g.cam.mode === 'follow') return 0;
  if (g.post?.letterbox > 0.5 || g.postTarget?.letterbox > 0.5) return 1;
  if (g.ctrl !== 'none' || g.combat?.enc) return 0;
  const u = g.ui || {};
  // staged scenes the player takes part in sit between the two
  if (u.activity || u.qte || u.touch || u.timer || u.meter || u.screen) return g.cam.mode === 'shot' ? 0.6 : 0.3;
  return 0.85;
}

// Inputs of the low-key stage for a blend `cine` between play and cutscene.
// raw.cineExposure: stops cutscenes sit below play (negative is darker).
export function lowKeyParams(fit, cine, raw = {}, out = {}) {
  const k = Math.min(1, fit.on), T = TUNE;
  const drop = typeof raw.cineExposure === 'number' ? clamp(-raw.cineExposure, -2, 3) : T.lowKeyCine;
  out.level = fit.level + T.lowKeyCine - drop * cine;
  out.slope = mix(T.lowKeySlopePlay, T.lowKeySlope, cine) * k;
  out.max = mix(Math.min(T.lowKeyMaxPlay, fit.max), fit.max + Math.max(0, drop - T.lowKeyCine), cine) * k;
  out.lift = (fit.lift + Math.max(0, -drop) * cine) * k;
  out.shape = T.lowKeyShape * fit.shape * mix(0.5, 1, cine) * k;
  // exposure an author fixed is moved less, and never up
  if (fit.fixed > 0) { const s = mix(1, T.lowKeyFixed, fit.fixed); out.slope *= s; out.max *= s; out.lift *= 1 - fit.fixed; }
  return out;
}

// Stops taken away from a frame whose body sits at `body`. Mirrors the GLSL in postshaders.js.
export function lowKeyTake(body, p) {
  const over = body - p.level;
  if (over <= 0) return -Math.min(p.lift, -over * p.slope * 0.5);
  // a face filling the frame accounts for a modest excess
  const t = clamp((over - 0.7) / 0.9, 0, 1), ex = over - (p.spare || 0) * (1 - t * t * (3 - 2 * t));
  return Math.min(p.max, Math.max(ex, 0) * p.slope);
}
