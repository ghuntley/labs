import * as THREE from '../three.js';

const C = new THREE.Color();
// Accepts Vector3, [x,y,z] or {x,y,z}.
export function vec(v, out = new THREE.Vector3()) {
  if (!v) return out.set(0, 0, 0);
  return Array.isArray(v) || ArrayBuffer.isView(v) ? out.set(v[0], v[1], v[2]) : out.set(v.x, v.y, v.z);
}
// Linear [r,g,b] stays as given. Hex numbers and CSS strings are read as sRGB.
export function rgb(c, fallback = [1, 1, 1]) {
  if (c == null) return fallback;
  if (Array.isArray(c) || ArrayBuffer.isView(c)) return [c[0], c[1], c[2]];
  if (c.isColor) return [c.r, c.g, c.b];
  C.set(c); return [C.r, C.g, C.b];
}
// A point that may move: position, Object3D, Figure, or a function returning a position.
export function anchor(a) {
  if (!a) return null;
  if (typeof a === 'function') return out => vec(a(out), out);
  const o = a.isObject3D ? a : a.root?.isObject3D ? a.root : null;
  if (o) return out => o.getWorldPosition(out);
  const p = vec(a); return out => out.copy(p);
}
export const objectOf = a => (a?.isObject3D ? a : a?.root?.isObject3D ? a.root : null);
