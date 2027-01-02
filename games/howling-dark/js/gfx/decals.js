// Decals: one merged mesh of marks laid over the floors and walls of a place.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch } from './materials.js';
import { DECALS } from '../dressing.js';

let shared = null;
function decalMaterial() {
  return shared ||= Promise.all([tex('tex/decals.webp', { repeat: false }), tex('tex/decals_n.webp', { srgb: false, repeat: false })]).then(([map, normalMap]) => {
    const mat = new THREE.MeshStandardMaterial({ map, normalMap, vertexColors: true, roughness: 1, metalness: 0, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    patch(mat, 'decal', {
      alpha: true,
      // gilding in the fourteenth cell is metal
      metal: 'vec2 cell = floor(vec2(vMapUv.x, 1. - vMapUv.y) * 4.); metalnessFactor = cell.x == 1. && cell.y == 3. ? .8 : 0.;',
      color: 'diffuseColor.a *= 1. - smoothstep(45., 80., length(vViewPosition));',
    });
    mat.forceSinglePass = true;
    return mat;
  }).catch(e => { shared = null; throw e; });
}

export async function decals(list, height) {
  if (!list.length) return null;
  const mat = await decalMaterial();
  const P = [], N = [], T = [], C = [], I = [];
  const c = new THREE.Color();
  for (const d of list) {
    const i = DECALS.indexOf(d.kind), u0 = (i % 4) / 4, v0 = 1 - (Math.floor(i / 4) + 1) / 4, pad = 0.004;
    const n = d.drape ? Math.min(10, Math.ceil(d.size / 0.6)) : 1, base = P.length / 3;
    const co = Math.cos(d.ry), si = Math.sin(d.ry), cs = Math.cos(d.spin || 0), sn = Math.sin(d.spin || 0);
    c.set(d.tint ?? 0xffffff);
    for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) {
      const a = (k / n - 0.5) * d.size, b = (j / n - 0.5) * d.size;
      if (d.wall) {
        const x = a * cs - b * sn, y = a * sn + b * cs;
        P.push(d.x + x * co + si * 0.012, d.y + y, d.z - x * si + co * 0.012); N.push(si, 0, co);
      } else {
        // the top of the cell points away along -z before turning
        const x = d.x + a * co - b * si, z = d.z - a * si - b * co;
        P.push(x, (d.drape ? height(x, z) + 0.04 : d.y + 0.008), z);
        if (d.drape) { const gx = height(x - 0.5, z) - height(x + 0.5, z), gz = height(x, z - 0.5) - height(x, z + 0.5), l = Math.hypot(gx, 1, gz); N.push(gx / l, 1 / l, gz / l); } else N.push(0, 1, 0);
      }
      T.push(u0 + pad + (k / n) * (0.25 - 2 * pad), v0 + pad + (j / n) * (0.25 - 2 * pad));
      C.push(c.r, c.g, c.b, d.a);
    }
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const q = base + j * (n + 1) + k; I.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.userData.own = true; mesh.matrixAutoUpdate = false;
  return mesh;
}
