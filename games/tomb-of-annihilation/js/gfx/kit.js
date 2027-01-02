// Models built in Blender by tests/tomb-of-annihilation/art/props.py, landmarks.py and wilds.py, plus static batching.
import * as THREE from './three.js';
import { pack } from './assets.js';
import { material } from './materials.js';
import { WILDS } from '../world.js';

export const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const models = new Map();
// A folded edge can leave a vertex with no normal, which would light as an invalid pixel.
export function mendNormals(P, N, I, one = 1) {
  let bad = null;
  for (let i = 0; i < N.length; i += 3) if (Math.abs(N[i]) + Math.abs(N[i + 1]) + Math.abs(N[i + 2]) < one * 0.3) (bad ||= new Set()).add(i / 3);
  if (!bad) return N;
  const fix = (k, x, y, z) => { const l = Math.hypot(x, y, z) || 1; N[k * 3] = x / l * one; N[k * 3 + 1] = y / l * one; N[k * 3 + 2] = z / l * one; bad.delete(k); };
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i], b = I[i + 1], c = I[i + 2];
    if (!bad.has(a) && !bad.has(b) && !bad.has(c)) continue;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    if (x || y || z) for (const k of [a, b, c]) if (bad.has(k)) fix(k, x, y, z);
  }
  for (const k of bad) fix(k, 0, 1, 0);
  return N;
}

export function loadKit(group) {
  return pack(`kit/${group}.bin`).then(pk => {
    const { pos, nrm, uv, col, tri } = pk.v;
    for (const [name, m] of Object.entries(pk.models)) {
      if (models.has(name)) continue;
      models.set(name, Promise.all(m.g.map(async ([mn, start, cnt]) => {
        const uvq = mn.startsWith('scan') ? 32000 : 128;
        const remap = new Map(), idx = new Uint32Array(cnt);
        for (let i = 0; i < cnt; i++) { const k = tri[start + i]; let j = remap.get(k); if (j === undefined) remap.set(k, j = remap.size); idx[i] = j; }
        const n = remap.size, P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 2), C = new Float32Array(n * 4);
        for (const [k, j] of remap) {
          for (let c = 0; c < 3; c++) { P[j * 3 + c] = pos[k * 3 + c]; N[j * 3 + c] = nrm[k * 3 + c] / 127; C[j * 4 + c] = lin[col[k * 4 + c]]; }
          C[j * 4 + 3] = col[k * 4 + 3] / 255; T[j * 2] = uv[k * 2] / uvq; T[j * 2 + 1] = uv[k * 2 + 1] / uvq;
        }
        mendNormals(P, N, idx);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(T, 2)); geo.setAttribute('color', new THREE.BufferAttribute(C, 4));
        geo.setIndex(new THREE.BufferAttribute(n > 65535 ? idx : Uint16Array.from(idx), 1)); geo.computeBoundingSphere();
        return { name: mn, geo, mat: await material(mn) };
      })).then(parts => ({ name, parts, box: new THREE.Box3(new THREE.Vector3(...m.lo), new THREE.Vector3(...m.hi)), marks: m.marks || {} })));
    }
  });
}
export const KITS = ['nature', 'town', 'tomb', 'arms'];
export async function model(name) {
  if (!models.has(name)) await Promise.all(KITS.map(loadKit));
  // set pieces arrive only when a place needs one
  if (!models.has(name)) await loadKit(WILDS.has(name) ? 'wilds' : 'landmarks');
  if (!models.has(name)) throw new Error('Unknown model ' + name);
  return models.get(name);
}
export async function allModels() { await Promise.all([...KITS, 'landmarks', 'wilds'].map(loadKit)); return Object.fromEntries(await Promise.all([...models].map(async ([k, m]) => [k, await m]))); }

const noShadow = n => n === 'glow' || n === 'glass' || n === 'lamp' || n === 'lava' || n === 'crystal';
export function instance(md, { shadow = true } = {}) {
  const g = new THREE.Group();
  for (const p of md.parts) {
    const mesh = new THREE.Mesh(p.geo, p.mat);
    mesh.castShadow = shadow && !noShadow(p.name); mesh.receiveShadow = p.name !== 'glow' && p.name !== 'leaf';
    g.add(mesh);
  }
  g.userData.model = md;
  return g;
}

// Collects static placements and merges them into one mesh per material.
export class Batch {
  constructor() { this.items = []; this.inst = new Map(); }
  add(md, matrix, tint) { this.items.push({ md, matrix, tint }); }
  many(md, matrix, tint, shadow = true, cell = 0) {
    const k = md.name + (shadow ? '' : '!') + (cell ? Math.floor(matrix.elements[12] / cell) + ',' + Math.floor(matrix.elements[14] / cell) : '');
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
      for (const { geo, matrix, tint } of b.list) {
        const a = geo.attributes, n = a.position.count, e = matrix.elements; nm.getNormalMatrix(matrix); const f = nm.elements;
        const s = Math.hypot(e[0], e[1], e[2]), keepUv = b.p.name === 'leaf' || b.p.name.startsWith('scan');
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
        ov += n; oi += idx.length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4));
      g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, b.p.mat);
      mesh.castShadow = !noShadow(b.p.name); mesh.receiveShadow = b.p.name !== 'glow' && b.p.name !== 'leaf';
      mesh.matrixAutoUpdate = false; mesh.userData.own = true;
      parent.add(mesh); out.push(mesh);
    }
    const white = new THREE.Color(1, 1, 1);
    for (const { md, list, shadow } of this.inst.values()) for (const p of md.parts) {
      const im = new THREE.InstancedMesh(p.geo, p.mat, list.length);
      const tinted = list.some(l => l.tint);
      list.forEach((l, i) => { im.setMatrixAt(i, l.matrix); if (tinted) im.setColorAt(i, l.tint || white); });
      im.castShadow = shadow && !noShadow(p.name); im.receiveShadow = p.name !== 'glow' && p.name !== 'leaf';
      im.computeBoundingSphere(); parent.add(im); out.push(im);
    }
    this.items = []; this.inst.clear();
    return out;
  }
}
