// ACES tone mapping and colour grading baked into one 3D LUT. Both backends sample the same table.
// Input: exposed scene-linear RGB, encoded per channel as (log2(x) - LOG_MIN) / (LOG_MAX - LOG_MIN).
// Output: display sRGB.
import { clamp, smooth } from './util.js';
import { LOOK_DEFAULT } from './descriptors.js';

export const LUT_SIZE = 32, LOG_MIN = -12, LOG_MAX = 6;
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const toSrgb = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
export const toLinear = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const logEncode = x => clamp((Math.log2(Math.max(x, 1e-8)) - LOG_MIN) / (LOG_MAX - LOG_MIN));
export const logDecode = u => Math.pow(2, LOG_MIN + u * (LOG_MAX - LOG_MIN));

// Fitted ACES RRT + sRGB ODT (Stephen Hill), with the same 1/0.6 pre-exposure three.js uses,
// so middle grey lands where games on ACESFilmicToneMapping expect it.
export const ACES_PRE = 1 / 0.6;
const rrt = v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
export function aces(r, g, b, out = [0, 0, 0]) {
  r *= ACES_PRE; g *= ACES_PRE; b *= ACES_PRE;
  const R = rrt(0.59719 * r + 0.35458 * g + 0.04823 * b), G = rrt(0.076 * r + 0.90834 * g + 0.01566 * b), B = rrt(0.0284 * r + 0.13383 * g + 0.83777 * b);
  out[0] = clamp(1.60475 * R - 0.53108 * G - 0.07367 * B);
  out[1] = clamp(-0.10208 * R + 1.10813 * G - 0.00605 * B);
  out[2] = clamp(-0.00327 * R - 0.07276 * G + 1.07602 * B);
  return out;
}

const neutralGain = c => { const l = lum(c[0], c[1], c[2]) || 1; return [c[0] / l, c[1] / l, c[2] / l]; };

export function prepareGrade(g = {}) {
  const G = { ...LOOK_DEFAULT.grade, ...g };
  const t = G.temperature || 0, m = G.tint || 0;
  G.wb = neutralGain([1 + 0.25 * t + 0.05 * m, 1 - 0.15 * m, 1 - 0.3 * t + 0.05 * m]);
  G.sh = neutralGain(G.shadows); G.hi = neutralGain(G.highlights);
  G.plain = G.contrast === 1 && G.saturation === 1 && !t && !m && !G.vibrance && !G.bleach && !G.mono && !G.lut && !G.toe && !G.shoulder
    && [0, 1, 2].every(i => G.lift[i] === 0 && G.gamma[i] === 1 && G.gain[i] === 1 && G.shadows[i] === 1 && G.highlights[i] === 1);
  return G;
}

function sampleLut(L, c) {
  const n = L.size, d = L.data, s = d.length / (n * n * n), k = d instanceof Uint8Array ? 1 / 255 : 1;
  const f = [0, 1, 2].map(i => clamp(c[i]) * (n - 1)), i0 = f.map(v => Math.min(n - 2, Math.floor(v))), w = f.map((v, i) => v - i0[i]);
  const o = [0, 0, 0];
  for (let q = 0; q < 8; q++) {
    const a = q & 1, b = (q >> 1) & 1, e = q >> 2, wt = (a ? w[0] : 1 - w[0]) * (b ? w[1] : 1 - w[1]) * (e ? w[2] : 1 - w[2]);
    const p = ((i0[0] + a) + n * ((i0[1] + b) + n * (i0[2] + e))) * s;
    for (let i = 0; i < 3; i++) o[i] += d[p + i] * k * wt;
  }
  return o;
}

const _a = [0, 0, 0], _n = [0, 0, 0];
// Scene-linear -> display sRGB.
export function gradeColor(r, g, b, G, out = [0, 0, 0]) {
  if (!G.wb) G = prepareGrade(G);
  r = Math.max(r, 0); g = Math.max(g, 0); b = Math.max(b, 0);
  if (G.plain || G.strength <= 0) { aces(r, g, b, _a); out[0] = toSrgb(_a[0]); out[1] = toSrgb(_a[1]); out[2] = toSrgb(_a[2]); return out; }
  if (G.strength < 1) { aces(r, g, b, _n); for (let i = 0; i < 3; i++) _n[i] = toSrgb(_n[i]); }
  r *= G.wb[0]; g *= G.wb[1]; b *= G.wb[2];
  // Easing ahead of ACES: `toe` opens the deepest shadows, `shoulder` holds back highlights.
  if (G.toe || G.shoulder) {
    const L = lum(r, g, b);
    if (L > 1e-7) {
      const e = Math.log2(L / 0.18); let o = 0;
      if (e < -1.5 && G.toe) { const d = Math.min(-e - 1.5, 8); o += (G.toe * 0.16 * d * d) / (1 + d * 0.4); }
      else if (e > 1 && G.shoulder) { const h = Math.min(e - 1, 8); o -= (G.shoulder * 0.15 * h * h) / (1 + h * 0.4); }
      if (o) { const k = Math.pow(2, o); r *= k; g *= k; b *= k; }
    }
  }
  // contrast in stops around middle grey, mostly on luminance so hues hold
  if (G.contrast !== 1) {
    const L = lum(r, g, b);
    if (L > 1e-7) {
      const f = x => (x > 1e-7 ? 0.18 * Math.pow(x / 0.18, G.contrast) : 0), k = f(L) / L;
      r = r * k * 0.7 + f(r) * 0.3; g = g * k * 0.7 + f(g) * 0.3; b = b * k * 0.7 + f(b) * 0.3;
    }
  }
  aces(r, g, b, _a);
  let R = toSrgb(_a[0]), Gc = toSrgb(_a[1]), B = toSrgb(_a[2]);
  let y = lum(R, Gc, B);
  const mx = Math.max(R, Gc, B), mn = Math.min(R, Gc, B), d = mx - mn, s = mx > 1e-5 ? d / mx : 0;
  let h = 0;
  if (d > 1e-5) { h = mx === R ? ((Gc - B) / d) % 6 : mx === Gc ? (B - R) / d + 2 : (R - Gc) / d + 4; h = (h * 60 + 360) % 360; }
  const hd = Math.abs(((h - 25 + 540) % 360) - 180);
  const skin = (1 - smooth(10, 28, hd)) * smooth(0.08, 0.22, s) * (1 - smooth(0.6, 0.85, s)) * G.skinProtect;
  // split toning
  const ws = 1 - smooth(0.05, 0.5, y), wh = smooth(0.4, 0.95, y), keep = 1 - skin * 0.7;
  R *= 1 + ((G.sh[0] - 1) * ws + (G.hi[0] - 1) * wh) * keep;
  Gc *= 1 + ((G.sh[1] - 1) * ws + (G.hi[1] - 1) * wh) * keep;
  B *= 1 + ((G.sh[2] - 1) * ws + (G.hi[2] - 1) * wh) * keep;
  y = lum(R, Gc, B);
  let sat = G.saturation * (1 + G.vibrance * (1 - s));
  sat += (1 - sat) * skin * (sat < 1 ? 0.6 : 0.8);
  sat *= 1 - G.bleach * smooth(0.5, 1, y);
  R = y + (R - y) * sat; Gc = y + (Gc - y) * sat; B = y + (B - y) * sat;
  if (G.mono && G.monoAmount > 0) {
    const yy = lum(R, Gc, B), w = smooth(0.6, 1, yy), a = G.monoAmount;
    R += (yy * (G.mono[0] + (1 - G.mono[0]) * w) - R) * a; Gc += (yy * (G.mono[1] + (1 - G.mono[1]) * w) - Gc) * a; B += (yy * (G.mono[2] + (1 - G.mono[2]) * w) - B) * a;
  }
  const c = [R, Gc, B];
  for (let i = 0; i < 3; i++) {
    let v = clamp(c[i] * G.gain[i]);
    if (G.gamma[i] !== 1) v = Math.pow(v, 1 / Math.max(G.gamma[i], 0.05));
    c[i] = clamp(v + G.lift[i] * (1 - v) * (1 - v));
  }
  const o = G.lut ? sampleLut(G.lut, c) : c;
  for (let i = 0; i < 3; i++) out[i] = G.strength < 1 ? _n[i] + (o[i] - _n[i]) * G.strength : o[i];
  return out;
}

// RGBA8 table, red fastest. Texel i sits at u = i/(n-1); sample at (u*(n-1)+0.5)/n.
export function buildLUT(grade, n = LUT_SIZE) {
  const G = prepareGrade(grade), d = new Uint8Array(n * n * n * 4), o = [0, 0, 0], ax = new Float32Array(n);
  for (let i = 0; i < n; i++) ax[i] = i === 0 ? 0 : logDecode(i / (n - 1));
  let p = 0;
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    gradeColor(ax[r], ax[g], ax[b], G, o);
    d[p++] = Math.round(o[0] * 255); d[p++] = Math.round(o[1] * 255); d[p++] = Math.round(o[2] * 255); d[p++] = 255;
  }
  return d;
}
export const gradeKey = g => JSON.stringify(g, (k, v) => (k === 'data' && v && v.length ? `lut${v.length}:${v[0]}:${v[v.length >> 1]}:${v[v.length - 2]}` : v));
