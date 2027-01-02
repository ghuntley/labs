// Models built in Blender by tests/howling-dark/art.
import * as THREE from './three.js';
import { pack } from './assets.js';
import { material, settings } from './materials.js';
import { kitParts } from '../pack.js';
import { FINISH, SEAMS, KIT_SEAMS, shaped, SOLIDLESS } from '../surfaces.js';
import { analyse } from '../relief.js';

const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const models = new Map();
export const forget = () => models.clear();

// Geometry carrying what relief.js learned about its edges and curves.
export function formGeometry(p, F) {
  const pick = (a, n) => { if (!F) return a; const o = new Float32Array(F.src.length * n); for (let i = 0; i < F.src.length; i++) for (let k = 0; k < n; k++) o[i * n + k] = a[F.src[i] * n + k]; return o; };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pick(p.pos, 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(pick(p.nrm, 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(pick(p.uv, 2), 2));
  geo.setAttribute('color', new THREE.BufferAttribute(pick(p.color, 4), 4));
  if (F) { geo.setAttribute('aClip', new THREE.BufferAttribute(F.clip, 4)); geo.setAttribute('aForm', new THREE.BufferAttribute(F.form, 4)); }
  geo.setIndex(new THREE.BufferAttribute(F ? F.idx : p.idx, 1));
  return geo;
}

export function model(name) {
  if (!models.has(name)) {
    const job = (async () => {
      const pk = await pack(`kit/${name}.bin`), m = pk.meta;
      const raw = kitParts(pk), size = Math.max(...m.ext);
      for (const p of raw) {
        // finishes repeat at their own scale, finer on handheld things and coarser on ships
        const fin = FINISH[p.name];
        if (fin) { const k = 2 / (fin[4] * (p.name === 'flesh' ? 1 : Math.min(40, Math.max(0.35, size / 4)))); for (let i = 0; i < p.uv.length; i++) p.uv[i] *= k; }
        p.color = Float32Array.from(p.col, (c, i) => ((i & 3) === 3 ? c / 255 : lin[c]));
        p.want = shaped(p.name); p.lumpy = p.name === 'rock' || p.name === 'cliff';
        if (KIT_SEAMS.has(p.name) && size > 3) { const k = Math.max(1, size / 30); p.seam = [SEAMS[p.name][0] * k, SEAMS[p.name][1] * k]; }
      }
      const solid = raw.filter(p => !SOLIDLESS.has(p.name));
      if (settings.form && solid.some(p => p.want)) analyse(solid, { ground: m.lo[1] > -1 }).forEach((F, i) => { solid[i].F = F; });
      const parts = await Promise.all(raw.map(async p => {
        const geo = formGeometry(p, p.F);
        geo.computeBoundingSphere(); geo.computeBoundingBox();
        return { name: p.name, geo, mat: await material(p.name) };
      }));
      const box = new THREE.Box3(new THREE.Vector3(...m.lo), new THREE.Vector3(...m.lo).add(new THREE.Vector3(...m.ext)));
      return { name, parts, marks: m.marks, box };
    })();
    job.catch(() => models.delete(name));
    models.set(name, job);
  }
  return models.get(name);
}

const noShadow = n => n === 'glow' || n === 'glass';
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
      const formed = b.list.some(l => l.geo.attributes.aForm), K = formed ? new Float32Array(b.nv * 4).fill(1000) : null, F = formed ? new Float32Array(b.nv * 4) : null;
      let ov = 0, oi = 0;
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
        if (formed && a.aForm) {
          const ka = a.aClip.array, fa = a.aForm.array;
          for (let i = 0; i < n * 4; i += 4) {
            const o = ov * 4 + i;
            for (let j = 0; j < 4; j++) K[o + j] = Math.min(1000, ka[i + j] * s);
            const ks = fa[i + 3] > 63.5 ? 1 : s; F[o] = fa[i] / ks; F[o + 1] = fa[i + 1] / ks; F[o + 2] = fa[i + 2] * s; F[o + 3] = fa[i + 3];
          }
        }
        const flip = matrix.determinant() < 0, idx = geo.index.array;
        for (let i = 0; i < idx.length; i += 3) { I[oi + i] = idx[i] + ov; I[oi + i + 1] = idx[i + (flip ? 2 : 1)] + ov; I[oi + i + 2] = idx[i + (flip ? 1 : 2)] + ov; }
        ov += n; oi += idx.length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4));
      if (formed) { g.setAttribute('aClip', new THREE.BufferAttribute(K, 4)); g.setAttribute('aForm', new THREE.BufferAttribute(F, 4)); }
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
