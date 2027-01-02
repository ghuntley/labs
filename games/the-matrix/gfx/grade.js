// ACES tone mapping and colour grading, baked into a 3D LUT. Pure JS.
// fx/grade.js imports LUT_SIZE, LOG_MIN, LOG_MAX, resolveGrade and gradeColor from this file.

export const LUT_SIZE = 32;
export const LOG_MIN = -11, LOG_MAX = 6.5; // log2 range of scene-linear input covered by the LUT

// Colour balance measured from the film, per look: [r/g, b/g] in display space for
// shadows, low mids, mids, high mids and highlights (luma bands 0-20-50-80-95-99.7 %).
// `p50` is the measured median luma (0..255) and `sat` the mean HSV saturation.
export const MEASURED = {
  'matrix-noir': { p50: 11, sat: 0.45, rb: [[0.51, 1.09], [0.64, 0.77], [0.67, 0.62], [0.75, 0.71], [0.67, 0.81]] },
  'matrix-night': { p50: 8, sat: 0.47, rb: [[0.64, 0.30], [0.65, 0.48], [0.73, 0.48], [0.65, 0.68], [0.66, 0.84]] },
  club: { p50: 9, sat: 0.46, rb: [[0.30, 0.66], [0.45, 0.65], [0.63, 0.59], [0.69, 0.67], [0.72, 0.71]] },
  office: { p50: 28, sat: 0.74, rb: [[0.48, 0.79], [0.20, 0.81], [0.17, 0.83], [0.34, 0.85], [0.72, 0.88]] },
  interrogation: { p50: 116, sat: 0.36, rb: [[0.59, 0.76], [0.78, 0.64], [0.73, 0.63], [0.79, 0.68], [0.93, 0.77]] },
  'matrix-rain': { p50: 8, sat: 0.66, rb: [[0.20, 0.70], [0.25, 0.83], [0.40, 0.63], [0.44, 0.68], [0.54, 0.80]] },
  pod: { p50: 15, sat: 0.68, rb: [[0.43, 1.72], [0.54, 1.27], [0.53, 1.27], [0.53, 1.24], [0.57, 1.15]] },
  'real-world': { p50: 10, sat: 0.36, rb: [[0.40, 0.95], [0.45, 0.98], [0.70, 1.00], [0.80, 1.06], [0.81, 1.06]] },
  construct: { p50: 91, sat: 0.15, rb: [[1.11, 0.82], [1.11, 0.88], [0.97, 0.99], [0.97, 1.00], [0.97, 1.00]] },
  wasteland: { p50: 14, sat: 0.41, rb: [[0.48, 0.81], [0.53, 1.00], [0.55, 1.08], [0.78, 1.09], [0.87, 1.14]] },
  dojo: { p50: 38, sat: 0.38, rb: [[1.09, 0.88], [1.19, 0.76], [1.21, 0.72], [1.15, 0.78], [1.11, 0.77]] },
  rooftop: { p50: 81, sat: 0.38, rb: [[0.38, 0.94], [0.65, 1.00], [0.70, 0.89], [0.79, 0.85], [0.92, 0.83]] },
  'matrix-day': { p50: 29, sat: 0.38, rb: [[0.67, 0.69], [0.61, 0.91], [0.74, 0.93], [0.87, 0.95], [0.99, 0.94]] },
  'warm-interior': { p50: 5, sat: 0.57, rb: [[0.45, 0.45], [0.59, 0.45], [1.24, 0.52], [1.53, 0.55], [1.05, 0.76]] },
  oracle: { p50: 30, sat: 0.43, rb: [[1.01, 0.61], [1.11, 0.60], [1.07, 0.64], [1.08, 0.70], [1.01, 0.81]] },
  'matrix-interior': { p50: 20, sat: 0.40, rb: [[0.59, 0.49], [0.89, 0.54], [0.93, 0.60], [0.95, 0.67], [0.99, 0.76]] },
  lobby: { p50: 39, sat: 0.30, rb: [[0.38, 0.97], [0.71, 0.92], [0.72, 0.95], [0.75, 0.93], [0.89, 0.90]] },
  subway: { p50: 15, sat: 0.51, rb: [[0.66, 0.92], [0.62, 0.75], [0.56, 0.75], [0.66, 0.78], [0.82, 0.87]] },
  code: { p50: 20, sat: 0.87, rb: [[0.11, 0.13], [0.12, 0.14], [0.13, 0.16], [0.13, 0.22], [0.10, 0.29]] },
};

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const toSrgb = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
export const toLin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

// ACES tone mapping: the fitted RRT and sRGB ODT (Stephen Hill). Input and output are linear sRGB.
const rrt = v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
export function aces(r, g, b, out = [0, 0, 0]) {
  const R = rrt(0.59719 * r + 0.35458 * g + 0.04823 * b), G = rrt(0.076 * r + 0.90834 * g + 0.01566 * b), B = rrt(0.0284 * r + 0.13383 * g + 0.83777 * b);
  out[0] = clamp(1.60475 * R - 0.53108 * G - 0.07367 * B);
  out[1] = clamp(-0.10208 * R + 1.10813 * G - 0.00605 * B);
  out[2] = clamp(-0.00327 * R - 0.07276 * G + 1.07602 * B);
  return out;
}

// Scene-referred shaping ahead of ACES, in stops around middle grey. It sets the exposure that
// lands middle grey at `pivot`, applies `contrast`, and eases shadows and highlights so that
// exposure, `key` and authored contrast keep the response sets were lit for.
const SHAPE = { low: 0.94, high: 0.72, stops: 0.56, toe: 0.19, top: 0.094 };
function shape(x, contrast, stops) {
  if (x <= 1e-7) return 0;
  const e = Math.log2(x / 0.18);
  const t = 1 / (1 + Math.exp(-e * 1.5));
  let o = e * (SHAPE.low + (SHAPE.high - SHAPE.low) * t) * contrast;
  if (e < -2.5) { const d = -e - 2.5; o += (SHAPE.toe * d * d) / (1 + d * 0.5); }
  else if (e > 3) { const h = e - 3; o += (SHAPE.top * h * h) / (1 + h * 0.5); }
  return 0.18 * Math.pow(2, o + stops);
}
const grey = x => toSrgb(clamp(rrt(x)));
// Stops that put middle grey at the wanted display level.
const stopCache = new Map();
function stopsFor(pivot) {
  if (pivot === 0.46) return SHAPE.stops;
  let s = stopCache.get(pivot); if (s !== undefined) return s;
  const want = clamp(pivot + (grey(0.18 * Math.pow(2, SHAPE.stops)) - 0.46), 0.05, 0.95);
  let lo = -8, hi = 8;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (grey(0.18 * Math.pow(2, m)) < want) lo = m; else hi = m; }
  stopCache.set(pivot, (s = (lo + hi) / 2));
  return s;
}
// Neutral response of the whole tone map: scene-linear grey -> display grey.
export function filmic(x, contrast = 1, pivotOut = 0.46) {
  if (x <= 0) return 0;
  return grey(shape(x, contrast, stopsFor(pivotOut)));
}

// Build per-band gains (display space, luminance neutral) from measured ratios.
export function bandGains(rb, strength = 0.6) {
  return rb.map(([r, b]) => {
    // limit extreme ratios measured in near-black
    r = clamp(r, 0.45, 1.6); b = clamp(b, 0.45, 1.6);
    const g = [Math.pow(r, strength), 1, Math.pow(b, strength)], l = lum(...g);
    return g.map(v => v / l);
  });
}

export const DEFAULT_GRADE = {
  contrast: 1, pivot: 0.46, sat: 1, strength: 0.6, from: null, bands: null,
  balance: [1, 1, 1],       // scene-linear white balance
  lift: [0, 0, 0],          // display-space black offset
  gamma: 1, gain: [1, 1, 1],
  skin: 0.5,                // how much skin hues resist the tint
  teal: 0,                  // pull blues and cyans toward teal, greens toward the look hue
  warm: 0,                  // saturation boost (+) or cut (-) for warm hues
  cool: 0,                  // same for cool hues
  bleach: 0,                // highlight desaturation
  mono: null,               // [r,g,b] monochrome tint
  monoAmt: 0,
  black: 0,                 // crush
  tone: null, toneAt: null, // [r, b] gains in shadows, mids and highlights, and where those sit
};

// Per-look trims fitted on frames of the game so that each look keeps the brightness and colour
// balance it had before ACES: [stops, saturation, r, g, b gain].
export const TRIMS = {
  code: [0.027, 0.976, 1.04, 0.996, 0.976],
  'matrix-night': [0.005, 0.96, 1, 1, 0.994],
  pod: [0.043, 0.9, 1.04, 0.988, 0.998],
  wasteland: [0.008, 0.956, 1.003, 0.999, 1.004],
  dojo: [-0.007, 1.053, 1.002, 1, 0.997],
  oracle: [0.002, 0.977, 1.008, 0.998, 0.977],
  club: [0.03, 1.1, 0.992, 1.001, 1.02],
  'warm-interior': [0.013, 0.976, 1.006, 0.999, 0.982],
  alarm: [0.001, 0.9, 0.971, 1.003, 1.038],
};
const NO_TRIM = { stops: 0, sat: 1.06, gain: [1, 1, 1] };
function trimFor(o) {
  const t = TRIMS[o.fit ?? o.from];
  return t ? { stops: t[0], sat: NO_TRIM.sat * t[1], gain: [t[2], t[3], t[4]] } : NO_TRIM;
}

export function resolveGrade(g = {}) {
  const o = { ...DEFAULT_GRADE, ...g };
  const m = MEASURED[o.from];
  o.gains = o.bands ? bandGains(o.bands, o.strength) : m ? bandGains(m.rb, o.strength) : null;
  // band centres in display luma, stretched to the brighter gameplay exposure
  o.centres = o.centresOverride || [0.06, 0.16, 0.32, 0.55, 0.82];
  o.tones = Array.isArray(o.tone) && o.tone.length === 3 ? o.tone.map(([r, b]) => { const l = lum(r, 1, b); return [r / l, 1 / l, b / l]; }) : null;
  o.stops = stopsFor(o.pivot);
  o.trim = trimFor(o);
  return o;
}

function hueOf(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 1e-5) return [0, 0];
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, d / mx];
}
const hueW = (h, c, w) => { const d = Math.abs(((h - c + 540) % 360) - 180); return 1 - sstep(w * 0.4, w, d); };

const _a = [0, 0, 0], TONE_AT = [0.06, 0.2, 0.5];
// Scene-linear RGB -> display sRGB.
export function gradeColor(r, g, b, G, out = [0, 0, 0]) {
  r = Math.max(0, r * G.balance[0]); g = Math.max(0, g * G.balance[1]); b = Math.max(0, b * G.balance[2]);
  const T = G.trim || NO_TRIM;
  // Shaping follows luminance, with a share per channel so that bright colours converge gently.
  const L = lum(r, g, b), stops = (G.stops ?? stopsFor(G.pivot ?? 0.46)) + T.stops, con = G.contrast ?? 1;
  const Ls = shape(L, con, stops), k = L > 1e-7 ? Ls / L : 0;
  let sr = r * k, sg = g * k, sb = b * k;
  sr += (shape(r, con, stops) - sr) * 0.3; sg += (shape(g, con, stops) - sg) * 0.3; sb += (shape(b, con, stops) - sb) * 0.3;
  // a slight inset keeps deeply saturated light inside the gamut ACES renders well
  const sl = lum(sr, sg, sb), inset = 0.06;
  aces(sr + (sl - sr) * inset, sg + (sl - sg) * inset, sb + (sl - sb) * inset, _a);
  let R = toSrgb(_a[0]), Gc = toSrgb(_a[1]), B = toSrgb(_a[2]);
  // mid tones keep a little of their unshifted hue
  const mx = Math.max(r, g, b);
  if (mx > 1e-6 && mx < 4) {
    const t = clamp(rrt(Ls)) / Math.max(L, 1e-6);
    const w = 0.2 * (1 - sstep(0.5, 4, mx));
    R += (toSrgb(Math.min(1, r * t)) - R) * w; Gc += (toSrgb(Math.min(1, g * t)) - Gc) * w; B += (toSrgb(Math.min(1, b * t)) - B) * w;
  }
  let y = lum(R, Gc, B);
  const [h, s] = hueOf(R, Gc, B);
  const skinW = hueW(h, 25, 28) * sstep(0.08, 0.25, s) * (1 - sstep(0.6, 0.85, s));
  const warmW = hueW(h, 25, 55) * sstep(0.05, 0.3, s), coolW = hueW(h, 200, 70) * sstep(0.05, 0.3, s);

  if (G.teal) {
    // rotate blues toward cyan-green and yellows slightly toward green
    const bw = hueW(h, 225, 45) * G.teal, yw = hueW(h, 62, 22) * G.teal * 0.5, mw = hueW(h, 300, 50) * G.teal;
    Gc += (B - Gc) * 0.45 * bw; B -= (B - R) * 0.12 * bw;
    R -= (R - B) * 0.35 * yw;
    R -= (R - Gc) * 0.3 * mw;
  }
  let sat = G.sat * T.sat * (1 + G.warm * warmW) * (1 + G.cool * coolW);
  sat *= 1 - G.bleach * sstep(0.55, 1, y);
  sat *= 1 - 0.35 * (1 - sstep(0, 0.12, y)); // film loses chroma in deep shadow
  y = lum(R, Gc, B);
  R = y + (R - y) * sat; Gc = y + (Gc - y) * sat; B = y + (B - y) * sat;

  if (G.gains) {
    const C = G.centres; let i = 0;
    while (i < C.length - 2 && y > C[i + 1]) i++;
    const t = sstep(C[i], C[i + 1], y), a = G.gains[i], c = G.gains[i + 1];
    const k = (1 - G.skin * skinW) * (1 - sstep(0.86, 1.0, y) * 0.7);
    R *= 1 + (a[0] + (c[0] - a[0]) * t - 1) * k;
    Gc *= 1 + (a[1] + (c[1] - a[1]) * t - 1) * k;
    B *= 1 + (a[2] + (c[2] - a[2]) * t - 1) * k;
  }
  if (G.tones) {
    const C = G.toneAt || TONE_AT, i = y > C[1] ? 1 : 0, t = sstep(C[i], C[i + 1], y), a = G.tones[i], c = G.tones[i + 1];
    const k = (1 - G.skin * 0.6 * skinW) * (1 - sstep(0.86, 1.0, y) * 0.8);
    R *= 1 + (a[0] + (c[0] - a[0]) * t - 1) * k;
    Gc *= 1 + (a[1] + (c[1] - a[1]) * t - 1) * k;
    B *= 1 + (a[2] + (c[2] - a[2]) * t - 1) * k;
  }
  if (G.mono && G.monoAmt) {
    const yy = lum(R, Gc, B), w = sstep(0.7, 1, yy) * 0.5;
    R += (yy * (G.mono[0] + (1 - G.mono[0]) * w) - R) * G.monoAmt;
    Gc += (yy * (G.mono[1] + (1 - G.mono[1]) * w) - Gc) * G.monoAmt;
    B += (yy * (G.mono[2] + (1 - G.mono[2]) * w) - B) * G.monoAmt;
  }
  const fin = (v, i) => {
    v = v * G.gain[i] * T.gain[i];
    if (G.black) v = (v - G.black) / (1 - G.black);
    v = clamp(v);
    if (G.gamma !== 1) v = Math.pow(v, 1 / G.gamma);
    return clamp(v + G.lift[i] * (1 - v) * (1 - v));
  };
  out[0] = fin(R, 0); out[1] = fin(Gc, 1); out[2] = fin(B, 2);
  return out;
}

export const logDecode = u => Math.pow(2, LOG_MIN + u * (LOG_MAX - LOG_MIN));
export const logEncode = x => clamp((Math.log2(Math.max(x, 1e-8)) - LOG_MIN) / (LOG_MAX - LOG_MIN));

// RGBA float LUT, red fastest.
export function buildLUT(grade, n = LUT_SIZE) {
  const G = grade.gains !== undefined ? grade : resolveGrade(grade);
  const d = new Float32Array(n * n * n * 4), o = [0, 0, 0], ax = [];
  for (let i = 0; i < n; i++) ax.push(i === 0 ? 0 : logDecode(i / (n - 1)));
  let p = 0;
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    gradeColor(ax[r], ax[g], ax[b], G, o);
    d[p++] = o[0]; d[p++] = o[1]; d[p++] = o[2]; d[p++] = 1;
  }
  return d;
}
