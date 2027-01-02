// Marks laid over walls and floors, all drawn in one call from a shared atlas.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch, settings } from './materials.js';
import { DECALS } from './baked.js';

export const loadDecals = () => Promise.all([tex('tex/decals.webp', { repeat: false }), settings.detail ? tex('tex/decals_n.webp', { srgb: false, repeat: false }) : null]);

export function decalMesh(list, [map, nmap], height) {
  if (!list.length) return null;
  const P = [], N = [], T = [], C = [], I = [];
  const n = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3(), p = new THREE.Vector3();
  for (const d of list) {
    const i = DECALS.names.indexOf(d.k); if (i < 0) continue;
    const u0 = (i % DECALS.cols) / DECALS.cols, v1 = 1 - Math.floor(i / DECALS.cols) / DECALS.rows, du = 1 / DECALS.cols, dv = 1 / DECALS.rows;
    n.fromArray(d.n); up.fromArray(d.up).applyAxisAngle(n, d.spin || 0); right.crossVectors(up, n);
    const seg = d.ground ? 6 : 1, o = P.length / 3;
    for (let y = 0; y <= seg; y++) for (let x = 0; x <= seg; x++) {
      const s = x / seg, t = y / seg;
      p.set(d.x, d.y, d.z).addScaledVector(right, (s - 0.5) * d.size).addScaledVector(up, (t - 0.5) * d.size);
      if (d.ground) {
        const e = 0.4, hx = height(p.x + e, p.z) - height(p.x - e, p.z), hz = height(p.x, p.z + e) - height(p.x, p.z - e), l = Math.hypot(hx, 2 * e, hz);
        p.y = height(p.x, p.z) + 0.03; N.push(-hx / l, 2 * e / l, -hz / l);
      } else N.push(n.x, n.y, n.z);
      P.push(p.x, p.y, p.z); T.push(u0 + (d.flip ? 1 - s : s) * du, v1 - (1 - t) * dv); C.push(1, 1, 1, d.a);
    }
    for (let y = 0; y < seg; y++) for (let x = 0; x < seg; x++) { const k = o + y * (seg + 1) + x; I.push(k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const mat = patch(new THREE.MeshStandardMaterial({ map, normalMap: nmap, vertexColors: true, transparent: true, depthWrite: false, roughness: nmap ? 1 : 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'decal', {
    rim: false, alpha: true, color: 'if (diffuseColor.a < .01) discard;' });
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 1; m.userData.own = m.userData.ownMat = true; m.matrixAutoUpdate = false;
  return m;
}
