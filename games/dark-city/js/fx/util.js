// Small helpers shared across the effects.
import * as THREE from '../vendor/three.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = sat(t); return t * t * (3 - 2 * t); };
export const sstep = (a, b, v) => smooth((v - a) / (b - a));
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const outCubic = t => 1 - (1 - sat(t)) ** 3;
export const outExpo = t => (t >= 1 ? 1 : 1 - 2 ** (-10 * sat(t)));
export const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

// Seeded generator (mulberry32) that can be rewound.
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.seed = s => { a = s >>> 0; };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.s = (k = 1) => (r() * 2 - 1) * k;
  r.int = n => Math.floor(r() * n);
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  // count that keeps its average when scaled below one
  r.n = x => { const f = Math.floor(x); return f + (r() < x - f ? 1 : 0); };
  r.ball = (out = [0, 0, 0]) => {
    const z = r.s(), t = r() * 6.283185307, q = Math.sqrt(1 - z * z);
    out[0] = q * Math.cos(t); out[1] = z; out[2] = q * Math.sin(t); return out;
  };
  return r;
}

export const isVec = v => !!v && (Array.isArray(v) || ArrayBuffer.isView(v) ? v.length >= 3 : typeof v.x === 'number');

// Reads [x,y,z], a Vector3, {x,y,z} or an Object3D into `out`.
export function vec(v, out = [0, 0, 0], d = null) {
  if (v) {
    if (v.isObject3D) { v.getWorldPosition(_v); out[0] = _v.x; out[1] = _v.y; out[2] = _v.z; return out; }
    if (typeof v[0] === 'number') { out[0] = v[0]; out[1] = v[1] || 0; out[2] = v[2] || 0; return out; }
    if (typeof v.x === 'number') { out[0] = v.x; out[1] = v.y || 0; out[2] = v.z || 0; return out; }
    if (v.root?.isObject3D) return vec(v.root, out, d);
  }
  if (d) { out[0] = d[0]; out[1] = d[1]; out[2] = d[2]; return out; }
  return null;
}
const _v = new THREE.Vector3();

export function norm(v, d = [0, 1, 0]) {
  const l = Math.hypot(v[0], v[1], v[2]);
  if (l < 1e-8) { v[0] = d[0]; v[1] = d[1]; v[2] = d[2]; return v; }
  v[0] /= l; v[1] /= l; v[2] /= l; return v;
}
export const dirOf = (v, d = [0, 1, 0]) => norm(vec(v, [0, 0, 0], d), d);

// Two unit vectors perpendicular to n.
export function basis(n) {
  const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const t = norm([a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]);
  const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  return [t, b];
}

const _c = new THREE.Color();
// Any colour three understands, or linear [r,g,b], as linear [r,g,b].
export function col(c, d = null) {
  if (c === undefined || c === null) return d;
  if (Array.isArray(c)) { const k = c[0] > 1 || c[1] > 1 || c[2] > 1 ? (c[0] > 16 || c[1] > 16 || c[2] > 16 ? 1 / 255 : 1) : 1; return [c[0] * k, c[1] * k, c[2] * k]; }
  if (c.isColor) return [c.r, c.g, c.b];
  try { _c.set(c); } catch { return d; }
  return [_c.r, _c.g, _c.b];
}
export const hex = c => _c.setRGB(Math.min(1, c[0]), Math.min(1, c[1]), Math.min(1, c[2])).getHex();
export const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// Smooth deterministic wobble in -1..1.
export const wob = (t, s = 0) => Math.sin(t * 1.0 + s * 12.9898) * 0.5 + Math.sin(t * 2.31 + s * 78.233) * 0.3 + Math.sin(t * 4.77 + s * 37.719) * 0.2;

export const NONE = Object.freeze({ set() { return NONE; }, stop() {}, remove() {}, obj: null, alive: false });

export function objOf(o) { return o?.isObject3D ? o : o?.root?.isObject3D ? o.root : o?.obj?.isObject3D ? o.obj : null; }

export function attached(o, scene) { for (; o; o = o.parent) if (o === scene) return true; return false; }
export function shown(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }
