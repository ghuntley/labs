// Decals: paint, stencils, grime and damage laid over surfaces. All of a place's decals share one draw.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch, loadShared } from './materials.js';
import { DECALS } from '../world.js';

let mat;
export function decalMaterial() {
  return mat ||= Promise.all([tex('tex/decals.webp', { repeat: false }), loadShared()]).then(([map]) => {
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    patch(m, 'decal', {
      vhead: '\nattribute float alpha; varying float vAl;', vbegin: 'vAl = alpha;', fhead: 'varying float vAl;',
      color: 'diffuseColor.a *= vAl; if (diffuseColor.a < .01) discard;',
      rough: 'roughnessFactor = .55 + .4*texture2D(uGrime, vW.xz*.8+vW.y*.6).r;',
    });
    return m;
  });
}

// list: [{ k, x, y, z, w, h, ry, floor, spin, tint, a }]
export function decalMesh(list, material, height) {
  const P = [], N = [], T = [], C = [], A = [], I = [], c = new THREE.Color(), v = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Euler(), q = new THREE.Quaternion();
  for (const d of list) {
    const i = DECALS.indexOf(d.k); if (i < 0) continue;
    const u0 = (i % 4) / 4, v0 = 1 - (Math.floor(i / 4) + 1) / 4, o = P.length / 3, seg = d.floor && height ? 4 : 1;
    if (Array.isArray(d.tint)) c.setRGB(...d.tint); else c.set(d.tint ?? 0xffffff);
    if (d.floor) e.set(-Math.PI / 2, d.spin || 0, 0, 'YXZ'); else e.set(0, d.ry || 0, d.spin || 0, 'YXZ');
    q.setFromEuler(e); n.set(0, 0, 1).applyQuaternion(q);
    for (let j = 0; j <= seg; j++) for (let k = 0; k <= seg; k++) {
      v.set((k / seg - 0.5) * d.w, (j / seg - 0.5) * d.h, 0).applyQuaternion(q);
      const x = d.x + v.x, z = d.z + v.z, y = d.floor && height ? height(x, z) + 0.04 : d.y + v.y;
      P.push(x + n.x * 0.006, y + n.y * 0.006, z + n.z * 0.006); N.push(n.x, n.y, n.z); T.push(u0 + k / seg / 4, v0 + j / seg / 4); C.push(c.r, c.g, c.b); A.push(d.a ?? 1);
    }
    for (let j = 0; j < seg; j++) for (let k = 0; k < seg; k++) { const a = o + j * (seg + 1) + k; I.push(a, a + 1, a + seg + 2, a, a + seg + 2, a + seg + 1); }
  }
  if (!I.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('alpha', new THREE.Float32BufferAttribute(A, 1));
  g.setIndex(I);
  const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.renderOrder = 1; m.userData.own = true;
  return m;
}
