// Merges the lit pieces of a set into a few batches per compartment, so that a ship of hundreds of parts costs few draw calls.
import * as THREE from '../three.js';

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _c = new THREE.Color();

// The index ranges of one geometry, by the material that draws them.
function ranges(mesh) {
  const g = mesh.geometry, mats = [].concat(mesh.material);
  if (!Array.isArray(mesh.material)) {
    const total = g.index ? g.index.count : g.attributes.position.count, s = g.drawRange.start;
    return [{ mat: mats[0], start: s, count: Math.min(g.drawRange.count, total - s) }];
  }
  const out = new Map();
  for (const q of g.groups) { const m = mats[q.materialIndex]; if (!m || m.visible === false) continue; if (!out.has(m)) out.set(m, { mat: m, list: [] }); out.get(m).list.push(q); }
  return [...out.values()];
}

export function batch(h, zoneOf) {
  const bins = new Map(), zones = {}, drop = [];
  for (const pc of h.pieces) {
    const { mesh, p } = pc;
    if (p.tag || !mesh.geometry.index || !mesh.geometry.attributes.mask) continue;
    const mats = [].concat(mesh.material);
    if (!mats.every(m => m.userData.ship)) continue;
    const zone = zoneOf(pc); if (mesh.matrixAutoUpdate) mesh.updateMatrix();
    const inst = mesh.isInstancedMesh ? mesh.count : 1;
    for (const r of ranges(mesh)) {
      const key = zone + '|' + r.mat.uuid;
      if (!bins.has(key)) bins.set(key, { zone, mat: r.mat, items: [], sig: Object.keys(mesh.geometry.attributes).sort().join() });
      const b = bins.get(key);
      for (let i = 0; i < inst; i++) {
        let M = mesh.matrix, tint = p.tint;
        if (mesh.isInstancedMesh) { M = new THREE.Matrix4(); mesh.getMatrixAt(i, M); }
        b.items.push({ g: mesh.geometry, list: r.list || [r], M, tint });
      }
    }
    drop.push(mesh);
  }
  const made = [];
  for (const b of bins.values()) {
    const names = b.sig.split(','), g0 = b.items[0].g;
    // count
    let nv = 0, ni = 0;
    for (const it of b.items) {
      const I = it.g.index.array, map = new Int32Array(it.g.attributes.position.count).fill(-1); it.map = map; it.used = [];
      for (const r of it.list) for (let i = r.start; i < r.start + r.count; i++) { const v = I[i]; if (map[v] < 0) { map[v] = nv + it.used.length; it.used.push(v); } ni++; }
      it.base = nv; nv += it.used.length;
    }
    if (!ni) continue;
    const out = {};
    for (const n of names) { const a = g0.attributes[n]; out[n] = { arr: new a.array.constructor(nv * a.itemSize), k: a.itemSize, norm: a.normalized }; }
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let o = 0;
    for (const it of b.items) {
      const A = it.g.attributes, e = it.M.elements, id = it.M.equals(_m.identity());
      _n.getNormalMatrix(it.M); const f = _n.elements;
      for (const n of names) {
        const src = A[n]?.array, { arr, k } = out[n]; if (!src) continue;
        let w = it.base * k;
        for (const v of it.used) { for (let c = 0; c < k; c++) arr[w++] = src[v * k + c]; }
      }
      const P = out.position.arr, N = out.normal.arr, C = out.color?.arr, K = out.mask?.arr;
      const ns = out.normal.norm ? 127 : 1;
      if (it.tint) _c.setRGB(...it.tint);
      for (let j = it.base; j < it.base + it.used.length; j++) {
        if (!id) {
          const x = P[j * 3], y = P[j * 3 + 1], z = P[j * 3 + 2];
          P[j * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[j * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[j * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          _v.set(N[j * 3], N[j * 3 + 1], N[j * 3 + 2]); const a = _v.x, bb = _v.y, c = _v.z;
          _v.set(f[0] * a + f[3] * bb + f[6] * c, f[1] * a + f[4] * bb + f[7] * c, f[2] * a + f[5] * bb + f[8] * c).normalize().multiplyScalar(ns);
          N[j * 3] = _v.x; N[j * 3 + 1] = _v.y; N[j * 3 + 2] = _v.z;
        }
        if (it.tint && C && K) { const mode = K[j * 4] >> 6; if (mode === 0 || mode === 3) { C[j * 4] *= _c.r; C[j * 4 + 1] *= _c.g; C[j * 4 + 2] *= _c.b; } }
      }
      const I = it.g.index.array, flip = it.M.determinant() < 0;
      for (const r of it.list) for (let i = r.start; i < r.start + r.count; i += 3) { idx[o++] = it.map[I[i]]; idx[o++] = it.map[I[i + (flip ? 2 : 1)]]; idx[o++] = it.map[I[i + (flip ? 1 : 2)]]; }
    }
    const g = new THREE.BufferGeometry();
    for (const n of names) g.setAttribute(n, new THREE.BufferAttribute(out[n].arr, out[n].k, out[n].norm));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, b.mat); mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.castShadow = false;
    const kind = b.mat.userData.ship; if (kind === 'd') mesh.renderOrder = 2; if (kind === 'g') mesh.renderOrder = 5;
    if (!zones[b.zone]) { zones[b.zone] = new THREE.Group(); zones[b.zone].name = b.zone; h.root.add(zones[b.zone]); }
    zones[b.zone].add(mesh); made.push(mesh);
  }
  for (const m of drop) { m.removeFromParent(); m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); }
  return { zones, made };
}
