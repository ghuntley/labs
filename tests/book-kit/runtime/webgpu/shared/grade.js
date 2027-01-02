// ACES fitted RRT+ODT plus grading, baked into one 3D LUT indexed by a log2 encoding.
// Stands in for core/grade.js.
import { rgb } from './desc.js';

export const LUT_SIZE = 32, LOG_MIN = -10, LOG_MAX = 6;   // stops around 1.0
const sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const fit = v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
const oetf = x => x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;

// Same curve and 1/0.6 pre-scale as three.js ACESFilmicToneMapping.
export function aces(r, g, b, out = [0, 0, 0]) {
  r /= 0.6; g /= 0.6; b /= 0.6;
  const R = fit(0.59719 * r + 0.35458 * g + 0.04823 * b), G = fit(0.07600 * r + 0.90834 * g + 0.01566 * b), B = fit(0.02840 * r + 0.13383 * g + 0.83777 * b);
  out[0] = sat(1.60475 * R - 0.53108 * G - 0.07367 * B); out[1] = sat(-0.10208 * R + 1.10813 * G - 0.00605 * B); out[2] = sat(-0.00327 * R - 0.07276 * G + 1.07602 * B);
  return out;
}

function sampleLut(l, c) {
  const n = l.size, d = l.data, st = d.length >= n * n * n * 4 ? 4 : 3, k = d instanceof Uint8Array || d instanceof Uint8ClampedArray ? 1 / 255 : 1;
  const p = c.map(x => sat(x) * (n - 1)), i = p.map(x => Math.min(n - 2, Math.floor(x))), f = p.map((x, j) => x - i[j]), o = [0, 0, 0];
  for (let z = 0; z < 2; z++) for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
    const w = (x ? f[0] : 1 - f[0]) * (y ? f[1] : 1 - f[1]) * (z ? f[2] : 1 - f[2]), q = ((i[0] + x) + n * ((i[1] + y) + n * (i[2] + z))) * st;
    for (let j = 0; j < 3; j++) o[j] += d[q + j] * k * w;
  }
  return o;
}

export function gradeColor(r, g, b, G, out = [0, 0, 0]) {
  const base = aces(r, g, b).map(oetf);
  const t = G.temperature || 0, ti = G.tint || 0;
  let c = [r * (1 + 0.25 * t), g * (1 - 0.15 * ti), b * (1 - 0.25 * t)];
  if (G.contrast !== 1) c = c.map(x => 0.18 * Math.pow(Math.max(x, 0) / 0.18, G.contrast));
  c = aces(c[0], c[1], c[2]).map(oetf);
  let L = lum(...c);
  const ws = 1 - sat(L * 2), wh = sat(L * 2 - 1);
  for (let i = 0; i < 3; i++) {
    c[i] *= 1 + (G.shadows[i] - 1) * ws + (G.highlights[i] - 1) * wh;
    c[i] = Math.pow(sat(c[i] * G.gain[i] + G.lift[i] * (1 - c[i])), 1 / Math.max(0.05, G.gamma[i]));
  }
  L = lum(...c);
  const mx = Math.max(...c), mn = Math.min(...c), s = mx - mn;
  let k = G.saturation * (1 + (G.vibrance || 0) * (1 - s));
  if (G.skinProtect && c[0] > c[1] && c[1] > c[2] && s > 0.05) { const h = (c[1] - c[2]) / s, w = sat(1 - Math.abs(h - 0.4) * 4) * G.skinProtect; k += (1 - k) * w * 0.7; }
  c = c.map(x => L + (x - L) * k);
  if (G.bleach) c = c.map(x => { const o = L < 0.5 ? 2 * x * L : 1 - 2 * (1 - x) * (1 - L); return x + ((o * 0.6 + L * 0.4) - x) * G.bleach; });
  if (G.mono && G.monoAmount) { const m = rgb(G.mono); c = c.map((x, i) => x + (L * m[i] - x) * G.monoAmount); }
  if (G.lut?.data) c = sampleLut(G.lut, c);
  const st = G.strength ?? 1;
  for (let i = 0; i < 3; i++) out[i] = sat(base[i] + (c[i] - base[i]) * st);
  return out;
}

// RGBA8 display-referred LUT.
export function buildLut(G, n = LUT_SIZE, out = new Uint8Array(n * n * n * 4)) {
  const dec = i => Math.pow(2, LOG_MIN + (LOG_MAX - LOG_MIN) * i / (n - 1)), tab = Array.from({ length: n }, (_, i) => dec(i)), c = [0, 0, 0];
  let p = 0;
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    gradeColor(tab[r], tab[g], tab[b], G, c);
    out[p++] = c[0] * 255 + 0.5; out[p++] = c[1] * 255 + 0.5; out[p++] = c[2] * 255 + 0.5; out[p++] = 255;
  }
  return out;
}
