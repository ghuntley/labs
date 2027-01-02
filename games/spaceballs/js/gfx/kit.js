// Models built in Blender by tests/spaceballs/art.
import * as THREE from './three.js';
import { pack } from '../app/assets.js';
import { material, measured, tierKey } from './materials.js';
import { LIB, canon, baseOf } from './library.js';
import { measure } from './relief.js';
import { undelta, interleave } from '../core/pack.js';

const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const models = new Map();

export function model(name) {
  if (!models.has(name)) {
    const job = (async () => {
      const pk = await pack(`${name}.bin`), m = pk.meta;
      const parts = await Promise.all(m.g.map(async g => {
        const q = undelta(pk.i16(g.p), 3, Uint16Array), pos = new Float32Array(q.length);
        for (let i = 0; i < q.length; i++) pos[i] = m.lo[i % 3] + q[i] / 65535 * m.ext[i % 3];
        const nr = interleave(pk.i8(g.nr), 3), nrm = Float32Array.from(nr, v => v / 127);
        // the Blender kit lays out surfaces it does not know at 2 m a repeat
        const name = canon(g.m), uk = LIB[name]?.tile ? 2 / LIB[name].tile : 1;
        const uv = Float32Array.from(undelta(pk.i16(g.uv), 2), v => v / 256 * uk);
        const c = interleave(pk.u8(g.c), 4), col = new Float32Array(c.length);
        for (let i = 0; i < c.length; i++) col[i] = (i & 3) === 3 ? c[i] / 255 : lin[c[i]];
        const dflt = baseOf(name);
        if (dflt !== undefined && c.every((v, i) => (i & 3) === 3 || v === 255)) { const t = new THREE.Color(dflt); for (let i = 0; i < c.length; i += 4) { col[i] = t.r; col[i + 1] = t.g; col[i + 2] = t.b; } }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
        geo.setIndex(new THREE.BufferAttribute(g.big ? pk.u32(g.i) : undelta(pk.i16(g.i), 1, Uint16Array), 1));
        geo.computeBoundingSphere(); geo.computeBoundingBox();
        return { name: g.m, geo, mat: null };
      }));
      const box = new THREE.Box3(new THREE.Vector3(...m.lo), new THREE.Vector3(...m.lo).add(new THREE.Vector3(...m.ext)));
      return { name, parts, marks: m.marks, box };
    })();
    job.catch(() => models.delete(name));
    models.set(name, job);
  }
  return models.get(name).then(dress);
}
// Give a model the surfaces of the current quality.
async function dress(md) {
  const k = tierKey();
  if (md.tier === k) return md;
  await Promise.all(md.parts.map(async p => {
    if (measured(p.name) && !p.geo.attributes.aEdge) attach(p.geo);
    p.mat = await material(p.name);
  }));
  md.tier = k;
  return md;
}

// Edge distances and curvature for the surface shader.
export function attach(geo, m) {
  m ||= measure(geo.attributes.position.array, geo.attributes.normal.array, geo.attributes.uv.array, geo.index.array);
  geo.setAttribute('aEdge', new THREE.BufferAttribute(m.edge, 4)); geo.setAttribute('aSurf', new THREE.BufferAttribute(m.surf, 4));
  return geo;
}

const LIT = new Set(['glow', 'glass', 'glassClear', 'light', 'neon', 'blink', 'screen', 'holo']);
export const noShadow = n => LIT.has(canon(n));
export function instance(md, { shadow = true } = {}) {
  const g = new THREE.Group();
  for (const p of md.parts) {
    const mesh = new THREE.Mesh(p.geo, p.mat);
    mesh.castShadow = shadow && !noShadow(p.name); mesh.receiveShadow = !noShadow(p.name) && p.name !== 'leaf';
    g.add(mesh);
  }
  g.userData.model = md;
  return g;
}

// Collects static placements and merges them into one mesh per material.
export class Batch {
  constructor() { this.items = []; this.inst = new Map(); }
  add(md, matrix, tint) { this.items.push({ md, matrix, tint }); }
  many(md, matrix, tint, shadow = true) {
    const k = md.name + (shadow ? '' : '!');
    if (!this.inst.has(k)) this.inst.set(k, { md, list: [], shadow });
    this.inst.get(k).list.push({ matrix, tint });
  }
  build(parent, cell = 80) {
    const buckets = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const it of this.items) {
      v.setFromMatrixPosition(it.matrix);
      const ck = `${Math.floor(v.x / cell)},${Math.floor(v.z / cell)}`;
      for (const p of it.md.parts) {
        const k = p.name + ck;
        if (!buckets.has(k)) buckets.set(k, { p, list: [], nv: 0, ni: 0 });
        const b = buckets.get(k); b.list.push({ geo: p.geo, ...it }); b.nv += p.geo.attributes.position.count; b.ni += p.geo.index.count;
      }
    }
    const out = [];
    for (const b of buckets.values()) {
      const P = new Float32Array(b.nv * 3), N = new Float32Array(b.nv * 3), T = new Float32Array(b.nv * 2), C = new Float32Array(b.nv * 4);
      const I = b.nv > 65535 ? new Uint32Array(b.ni) : new Uint16Array(b.ni);
      let ov = 0, oi = 0;
      const Ed = b.list.every(l => l.geo.attributes.aEdge) ? new Float32Array(b.nv * 4) : null, Sf = Ed && new Float32Array(b.nv * 4);
      for (const { geo, matrix, tint } of b.list) {
        const a = geo.attributes, n = a.position.count, e = matrix.elements; nm.getNormalMatrix(matrix); const f = nm.elements;
        const s = Math.hypot(e[0], e[1], e[2]), keepUv = b.p.name === 'leaf';
        for (let i = 0; i < n; i++) {
          const x = a.position.array[i * 3], y = a.position.array[i * 3 + 1], z = a.position.array[i * 3 + 2], o = (ov + i) * 3;
          P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          const nx = a.normal.array[i * 3], ny = a.normal.array[i * 3 + 1], nz = a.normal.array[i * 3 + 2];
          const X = f[0] * nx + f[3] * ny + f[6] * nz, Y = f[1] * nx + f[4] * ny + f[7] * nz, Z = f[2] * nx + f[5] * ny + f[8] * nz, l = 1 / (Math.hypot(X, Y, Z) || 1);
          N[o] = X * l; N[o + 1] = Y * l; N[o + 2] = Z * l;
          const k = keepUv ? 1 : s;
          T[(ov + i) * 2] = a.uv.array[i * 2] * k; T[(ov + i) * 2 + 1] = a.uv.array[i * 2 + 1] * k;
          const c = (ov + i) * 4, ca = a.color.array;
          C[c] = ca[i * 4] * (tint ? tint.r : 1); C[c + 1] = ca[i * 4 + 1] * (tint ? tint.g : 1); C[c + 2] = ca[i * 4 + 2] * (tint ? tint.b : 1); C[c + 3] = ca[i * 4 + 3];
        }
        const flip = matrix.determinant() < 0, idx = geo.index.array;
        for (let i = 0; i < idx.length; i += 3) { I[oi + i] = idx[i] + ov; I[oi + i + 1] = idx[i + (flip ? 2 : 1)] + ov; I[oi + i + 2] = idx[i + (flip ? 1 : 2)] + ov; }
        if (Ed) {
          const e = a.aEdge.array, f4 = a.aSurf.array;
          for (let i = 0; i < n * 4; i++) Ed[ov * 4 + i] = e[i] * s;
          for (let i = 0; i < n * 4; i += 4) { const o = ov * 4 + i; Sf[o] = f4[i] / s; Sf[o + 1] = f4[i + 1] / s; Sf[o + 2] = f4[i + 2] * s; Sf[o + 3] = f4[i + 3] * s; }
        }
        ov += n; oi += idx.length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4));
      g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
      if (Ed) attach(g, { edge: Ed, surf: Sf });
      const mesh = new THREE.Mesh(g, b.p.mat);
      mesh.castShadow = !noShadow(b.p.name); mesh.receiveShadow = !noShadow(b.p.name) && b.p.name !== 'leaf';
      mesh.matrixAutoUpdate = false; mesh.userData.own = true; mesh.userData.surf = b.p.name;
      parent.add(mesh); out.push(mesh);
    }
    const white = new THREE.Color(1, 1, 1);
    for (const { md, list, shadow } of this.inst.values()) for (const p of md.parts) {
      const im = new THREE.InstancedMesh(p.geo, p.mat, list.length);
      const tinted = list.some(l => l.tint);
      list.forEach((l, i) => { im.setMatrixAt(i, l.matrix); if (tinted) im.setColorAt(i, l.tint || white); });
      im.castShadow = shadow && !noShadow(p.name); im.receiveShadow = !noShadow(p.name) && p.name !== 'leaf';
      im.computeBoundingSphere(); parent.add(im); out.push(im);
    }
    this.items = []; this.inst.clear();
    return out;
  }
}
