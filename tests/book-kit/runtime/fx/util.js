import * as THREE from '../three.js';
import { rng } from '../core/util.js';

const C = new THREE.Color();
// Accepts Vector3, [x,y,z] or {x,y,z}.
export function vec(v, out = new THREE.Vector3()) {
  if (!v) return out.set(0, 0, 0);
  return v.x === undefined ? out.set(v[0], v[1], v[2]) : out.set(v.x, v.y, v.z);
}
// Linear [r,g,b] stays as given. Hex numbers and CSS strings are read as sRGB.
export function rgb(c, fallback = [1, 1, 1]) {
  if (c == null) return fallback;
  if (c.isColor) return [c.r, c.g, c.b];
  if (typeof c === 'object') return [c[0], c[1], c[2]];
  C.set(c); return [C.r, C.g, C.b];
}
export const objectOf = a => (a?.isObject3D ? a : a?.root?.isObject3D ? a.root : a?.object?.isObject3D ? a.object : null);

// A point that may move: position, Object3D, Figure, or a function returning a position.
export function anchor(a) {
  if (a == null) return null;
  if (typeof a === 'function') return out => { const r = a(out); return r && r !== out ? vec(r, out) : out; };
  const o = objectOf(a);
  if (o) return out => o.getWorldPosition(out);
  const p = vec(a); const f = out => out.copy(p); f.fixed = true; return f;
}

// Finds a named attachment on props, figures, creatures and plain hierarchies.
// Returns { obj, offset: Vector3, oriented }.
export function findSocket(target, name) {
  const root = objectOf(target); if (!root) return null;
  const zero = () => new THREE.Vector3();
  if (!name) return { obj: root, offset: zero(), oriented: false };
  const ud = root.userData || {};
  const tryGet = f => { try { return f(); } catch { return null; } };
  let s = ud.build?.socket && tryGet(() => ud.build.socket(name));
  if (s?.isObject3D) return { obj: s, offset: zero(), oriented: !!ud.build.info?.frames?.[name] };
  s = typeof target.socket === 'function' && tryGet(() => target.socket(name));
  if (s?.isObject3D) return { obj: s, offset: zero(), oriented: true };
  for (const table of [ud.sockets, ud.kit?.sockets, target.meta?.sockets]) {
    const v = table?.[name]; if (!v) continue;
    if (v.isObject3D) return { obj: v, offset: zero(), oriented: true };
    return { obj: root, offset: vec(v.pos || v), oriented: false };
  }
  s = typeof target.bone === 'function' && tryGet(() => target.bone(name));
  if (s?.isObject3D) return { obj: s, offset: zero(), oriented: false };
  s = root.getObjectByName(name);
  return s ? { obj: s, offset: zero(), oriented: true } : { obj: root, offset: zero(), oriented: false };
}

export function inScene(o, scene) { for (; o; o = o.parent) { if (o === scene) return true; if (o.visible === false) return 'hidden'; } return false; }

// Seeded stream with helpers.
export function Rand(seed) {
  const r = rng(seed);
  r.range = (a, b) => a + (b - a) * r();
  r.sym = (a = 1) => (r() * 2 - 1) * a;
  r.int = n => Math.min(n - 1, (r() * n) | 0);
  r.pick = a => a[Math.min(a.length - 1, (r() * a.length) | 0)];
  r.val = (v, d = 0) => { if (v == null) v = d; return typeof v === 'number' ? v : v[0] + (v[1] - v[0]) * r(); };
  r.count = n => { const f = Math.floor(n); return f + (r() < n - f ? 1 : 0); };
  r.dir = (o = [0, 0, 0]) => { const z = r() * 2 - 1, a = r() * 6.2831853, s = Math.sqrt(1 - z * z); o[0] = s * Math.cos(a); o[1] = z; o[2] = s * Math.sin(a); return o; };
  // Direction inside a cone of half angle `ang` around unit axis (x,y,z).
  r.cone = (x, y, z, ang, o = [0, 0, 0]) => {
    const c = 1 - r() * (1 - Math.cos(Math.min(ang, Math.PI))), s = Math.sqrt(Math.max(0, 1 - c * c)), a = r() * 6.2831853;
    let tx, ty, tz; if (Math.abs(y) < 0.99) { const l = Math.hypot(z, x); tx = z / l; ty = 0; tz = -x / l; } else { tx = 1; ty = 0; tz = 0; }
    const bx = y * tz - z * ty, by = z * tx - x * tz, bz = x * ty - y * tx, u = Math.cos(a) * s, v = Math.sin(a) * s;
    o[0] = x * c + tx * u + bx * v; o[1] = y * c + ty * u + by * v; o[2] = z * c + tz * u + bz * v; return o;
  };
  return r;
}

// Smooth 1D value noise in -1..1.
const h1 = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export function noise1(x) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return (h1(i) * (1 - u) + h1(i + 1) * u) * 2 - 1; }
export const flicker = (t, s = 0) => noise1(t * 7 + s * 13.1) * 0.55 + noise1(t * 17 + s * 7.7) * 0.3 + noise1(t * 2.3 + s * 3.3) * 0.4;
export const sat = x => (x < 0 ? 0 : x > 1 ? 1 : x);
export const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOut = (t, p = 3) => 1 - (1 - sat(t)) ** p;
