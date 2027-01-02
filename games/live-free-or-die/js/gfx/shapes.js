// Turned, cut and grown shapes for the props that sit close to the camera.
import * as THREE from './three.js';
import { merge } from './kit.js';
import { noise } from '../util.js';

const cache = {};
const once = (k, f) => cache[k] || (cache[k] = merge([f()]));

// A solid of revolution about y from [radius, height] pairs, bottom to top.
export const lathe = (k, prof, seg = 32) => once(k, () => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg));

// An outline in xy extruded along z, centred, with bevelled edges.
export function cut(k, pts, depth, bev = 0.01) {
  return once(k, () => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 8 });
    return g.translate(0, 0, -depth / 2);
  });
}

const barkR = (a, y, seed) => 1 + (noise(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5 + y * 2, 3) - 0.5) * 0.12 + (noise(a * 6 + seed, y * 8, 5) - 0.5) * 0.04;

// The bark of a log of radius 1 and height 1 about y. `arc` < 2π leaves a split piece; `flare` widens the foot.
export function log(k, seed = 1, arc = Math.PI * 2, flare = 0) {
  return once(k, () => {
    const n = Math.max(6, Math.round(28 * arc / 6.283)), g = new THREE.CylinderGeometry(1, 1, 1, n, 6, true, 0, arc), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), r = barkR(a, y, seed) * (1 + flare * Math.max(0, -y * 2) ** 3); p.setXYZ(i, x * r, y, z * r); }
    g.computeVertexNormals(); return g;
  });
}
// The sawn end matching log(), facing +y at height 0.
export function logEnd(k, seed = 1, arc = Math.PI * 2, y = 0.5) {
  return once(k, () => {
    const n = Math.max(6, Math.round(28 * arc / 6.283)), pos = [0, 0, 0], nor = [0, 1, 0], uv = [0.5, 0.5], idx = [];
    for (let i = 0; i <= n; i++) { const a = i / n * arc, r = barkR(a > Math.PI ? a - Math.PI * 2 : a, y, seed) * 0.99, x = Math.sin(a) * r, z = Math.cos(a) * r; pos.push(x, 0, z); nor.push(0, 1, 0); uv.push(0.5 + x * 0.48, 0.5 + z * 0.48); if (i) idx.push(0, i, i + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  });
}
// The two split faces of a wedge cut from log().
export function logFaces(k, seed = 1, arc = Math.PI) {
  return once(k, () => {
    const L = [0, arc].map((a, s) => {
      const g = new THREE.PlaneGeometry(1, 1, 1, 6), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, y = p.getY(i), r = u * barkR(a > Math.PI ? a - Math.PI * 2 : a, y, seed) * 0.99; p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r); }
      const n = g.attributes.normal, sg = s ? 1 : -1; for (let i = 0; i < n.count; i++) n.setXYZ(i, Math.cos(a) * sg, 0, -Math.sin(a) * sg);
      return g;
    });
    return merge(L);
  });
}

// A forearm and open hand, palm toward +z, fingers up. Wrist at the origin. `side` puts the thumb on +x or -x.
export function hand(k, side = 1) {
  return once(k, () => {
    const L = [], cap = (r, len, x, y, z, a = 0, sx = 1, sz = 1) => L.push(new THREE.CapsuleGeometry(r, len, 4, 10).scale(sx, 1, sz).rotateZ(a).translate(x * side, y, z));
    L.push(new THREE.LatheGeometry([[0, -0.3], [0.075, -0.3], [0.076, -0.24], [0.066, -0.13], [0.055, -0.02], [0.056, 0.03], [0, 0.04]].map(([r, y]) => new THREE.Vector2(r, y)), 20).scale(1, 1, 0.7));
    cap(0.06, 0.07, 0, 0.1, 0, 0, 1.25, 0.5);
    [[-0.056, 0.1, 0.12], [-0.019, 0.14, 0.04], [0.019, 0.15, -0.03], [0.055, 0.13, -0.1]].forEach(([x, l, a]) => cap(0.017, l, x - Math.sin(a) * l * 0.6, 0.2 + l * 0.5, 0, a * side, 1, 0.9));
    cap(0.021, 0.09, 0.1, 0.1, 0.01, -0.7 * side, 1, 0.9);
    cap(0.035, 0.05, 0.045, 0.07, 0.012, -0.4 * side, 1, 0.6);
    return merge(L);
  });
}
