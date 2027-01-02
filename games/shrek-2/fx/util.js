// Colours, chance and small vector helpers. Colours are linear [r, g, b].
import * as THREE from '../vendor/three.module.min.js';

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const outCubic = t => 1 - (1 - clamp(t)) ** 3;
export const outQuad = t => 1 - (1 - clamp(t)) ** 2;
export const inQuad = t => clamp(t) ** 2;
export const backOut = t => { t = clamp(t) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };
// rises over a, holds, falls over b
export const env = (t, a, b) => Math.min(clamp(t / a), clamp((1 - t) / b));

// Seeded, so captures repeat.
export function chance(seed = 1) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.seed = v => { s = v >>> 0; };
  r.range = (a, b) => a + (b - a) * r();
  r.sym = (a = 1) => (r() * 2 - 1) * a;
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = l => l[Math.floor(r() * l.length)];
  r.dir = () => { const y = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - y * y); return [q * Math.cos(a), y, q * Math.sin(a)]; };
  // direction within `spread` radians of d
  r.cone = (d, spread) => {
    const [u, v] = basis(d), c = 1 - r() * (1 - Math.cos(Math.min(spread, Math.PI))), q = Math.sqrt(1 - c * c), a = r() * TAU, x = Math.cos(a) * q, y = Math.sin(a) * q;
    return [d[0] * c + u[0] * x + v[0] * y, d[1] * c + u[1] * x + v[1] * y, d[2] * c + u[2] * x + v[2] * y];
  };
  r.disc = (rad = 1) => { const a = r() * TAU, q = Math.sqrt(r()) * rad; return [Math.cos(a) * q, 0, Math.sin(a) * q]; };
  return r;
}

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a, d = [0, 1, 0]) => { const l = len(a); return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : d; };
export const up = (p, h) => [p[0], p[1] + h, p[2]];
export function basis(d) {
  const u = norm(cross(d, Math.abs(d[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0]));
  return [u, cross(d, u)];
}
export function vec(v) {
  if (!v) return null;
  if (Array.isArray(v) || ArrayBuffer.isView(v)) { const o = v.length === 2 ? [+v[0], 0, +v[1]] : [+v[0], +v[1], +v[2]]; return Number.isFinite(o[0] + o[1] + o[2]) ? o : null; }
  if (v.isObject3D) { const e = v.matrixWorld.elements; return [e[12], e[13], e[14]]; }
  if (v.x !== undefined) return Number.isFinite(v.x + v.y + v.z) ? [v.x, v.y, v.z] : null;
  return v.pos ? vec(v.pos) : null;
}
export const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

// ---------------------------------------------------------------- colour
const cache = new Map(), C = new THREE.Color(), HSL = {};
export function color(c, d = null) {
  if (c === undefined || c === null || c === '' || c === false) return d;
  if (typeof c === 'string' || typeof c === 'number') {
    let v = cache.get(c);
    if (!v) { C.setRGB(1, 1, 1); C.set(c); v = [C.r, C.g, C.b]; cache.set(c, v); }
    return v;
  }
  if (c.isColor) return [c.r, c.g, c.b];
  if (c.length >= 3) { const k = c[0] > 1 || c[1] > 1 || c[2] > 1 ? 1 / 255 : 1; C.setRGB(c[0] * k, c[1] * k, c[2] * k, THREE.SRGBColorSpace); return [C.r, C.g, C.b]; }
  return d;
}
export const WHITE = [1, 1, 1];
export const pale = (c, t = 0.5) => mix(c, WHITE, t);
export const luma = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
// Full-strength version of a hue, for light.
export const vivid = (c, s = 1) => { C.setRGB(c[0], c[1], c[2]); C.getHSL(HSL); const m = Math.max(c[0], c[1], c[2], 1e-3); const n = mul(c, 1 / m), l = luma(n); return n.map(v => clamp(l + (v - l) * s, 0, 1.5)); };
export function hue(c, shift, sat = 1, light = 1) {
  C.setRGB(c[0], c[1], c[2]); C.getHSL(HSL, THREE.SRGBColorSpace);
  C.setHSL((HSL.h + shift + 1) % 1, clamp(HSL.s * sat), clamp(HSL.l * light), THREE.SRGBColorSpace);
  return [C.r, C.g, C.b];
}
export const hsl = (h, s, l) => { C.setHSL(((h % 1) + 1) % 1, s, l, THREE.SRGBColorSpace); return [C.r, C.g, C.b]; };
export const palette = list => list.map(c => color(c));
