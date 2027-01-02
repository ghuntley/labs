// Models built in Blender by the scripts in tests/the-dark-forest/art, plus static batching.
import * as THREE from './three.js';
import { pack } from './assets.js';
import { material, defineSurface, surfaceSpec, settings } from './materials.js';
import { withEdges } from './shapes.js';
import { FAR } from './edges.js';
import { MODELS } from '../manifest.js';

export const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const models = new Map();
const FLAT = new Set(['glow', 'lamp', 'pane', 'screen', 'leaf', 'rug', 'panel', 'windows', 'quilt', 'wallpaper', 'curtain', 'cloth2', 'globe', 'clear', 'petal']);

export const kitPath = group => (group.includes('/') ? `${group}.bin` : `kit/${group}.bin`);
// Surfaces whose texture coordinates are their own and must not stretch with scale.
const fixedUv = mn => { const s = surfaceSpec(mn); return mn.startsWith('scan') || (s ? s.kind !== 'tile' && !s.tile : false); };
export const lite = () => settings.level === 'min' || settings.level === 'low' || (settings.mobile && settings.level === 'medium');

export function loadKit(group) {
  return pack(kitPath(group)).then(pk => {
    const { pos, nrm, uv, col, tri } = pk.v;
    for (const [mn, s] of Object.entries(pk.mats || {})) defineSurface(mn, s);
    const more = Object.entries(pk.attrs || {});
    for (const [name, m] of Object.entries(pk.models)) {
      if (models.has(name) || (MODELS[name] && MODELS[name][0] !== group)) continue;
      models.set(name, Promise.all(m.g.map(async ([mn, start, cnt]) => {
        const uvq = pk.uvq ? (fixedUv(mn) ? pk.uvq : 128) : mn.startsWith('scan') ? 32000 : 128;
        const remap = new Map(), idx = new Uint32Array(cnt);
        for (let i = 0; i < cnt; i++) { const k = tri[start + i]; let j = remap.get(k); if (j === undefined) remap.set(k, j = remap.size); idx[i] = j; }
        const n = remap.size, P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 2), C = new Float32Array(n * 4);
        for (const [k, j] of remap) {
          for (let c = 0; c < 3; c++) { P[j * 3 + c] = pos[k * 3 + c]; N[j * 3 + c] = nrm[k * 3 + c] / 127; C[j * 4 + c] = lin[col[k * 4 + c]]; }
          C[j * 4 + 3] = col[k * 4 + 3] / 255; T[j * 2] = uv[k * 2] / uvq; T[j * 2 + 1] = uv[k * 2 + 1] / uvq;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(T, 2)); geo.setAttribute('color', new THREE.BufferAttribute(C, 4));
        for (const [an, sz] of more) { const src = pk.v['x.' + an], A = new Float32Array(n * sz); for (const [k, j] of remap) for (let c = 0; c < sz; c++) A[j * sz + c] = src[k * sz + c]; geo.setAttribute(an, new THREE.BufferAttribute(A, sz)); }
        geo.setIndex(new THREE.BufferAttribute(n > 65535 ? idx : Uint16Array.from(idx), 1)); geo.computeBoundingSphere();
        if (!FLAT.has(mn) && !fixedUv(mn)) withEdges(geo);
        return { name: mn, geo, mat: await material(mn) };
      })).then(parts => ({ name, parts, box: new THREE.Box3(new THREE.Vector3(...m.lo), new THREE.Vector3(...m.hi)), marks: m.marks || {}, meta: m.meta || {}, more })));
    }
  });
}
export async function model(name) {
  // a cheaper stand-in for modest hardware is named in the manifest
  const alt = MODELS[name]?.[7];
  if (alt && lite() && MODELS[alt]) { const md = await model(alt); return md.as?.[name] || ((md.as ||= {})[name] = { ...md, name }); }
  if (!models.has(name) && MODELS[name]) await loadKit(MODELS[name][0]);
  if (!models.has(name)) throw new Error('Unknown model ' + name);
  return models.get(name);
}

const noShadow = n => { const s = surfaceSpec(n); if (s && s.kind !== 'tile') return s.shadow === false || !!s.unlit || s.opacity !== undefined; return n === 'glow' || n === 'glass' || n === 'clear' || n === 'lamp' || n === 'pane' || n === 'rug' || n === 'screen'; };
const noRecv = n => n === 'glow' || (n === 'leaf' && !settings.q?.field) || !!surfaceSpec(n)?.unlit || surfaceSpec(n)?.recv === false;
export function instance(md, { shadow = true } = {}) {
  const g = new THREE.Group();
  for (const p of md.parts) {
    const mesh = new THREE.Mesh(p.geo, p.mat);
    mesh.castShadow = shadow && !noShadow(p.name); mesh.receiveShadow = !noRecv(p.name);
    g.add(mesh);
  }
  g.userData.model = md;
  return g;
}

// Collects static placements and merges them into one mesh per material.
export class Batch {
  constructor() { this.items = []; this.inst = new Map(); }
  add(md, matrix, tint) { if (md.more?.length) this.many(md, matrix, tint); else this.items.push({ md, matrix, tint }); }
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
      const P = new Float32Array(b.nv * 3), N = new Float32Array(b.nv * 3), T = new Float32Array(b.nv * 2), C = new Float32Array(b.nv * 4), Ed = new Float32Array(b.nv * 4).fill(FAR);
      const I = b.nv > 65535 ? new Uint32Array(b.ni) : new Uint16Array(b.ni);
      let ov = 0, oi = 0;
      for (const { geo, matrix, tint } of b.list) {
        const a = geo.attributes, n = a.position.count, e = matrix.elements; nm.getNormalMatrix(matrix); const f = nm.elements;
        const s = Math.hypot(e[0], e[1], e[2]), keepUv = b.p.name === 'leaf' || b.p.name === 'rug' || b.p.name === 'chalk' || b.p.name === 'pane' || b.p.name === 'screen' || fixedUv(b.p.name);
        for (let i = 0; i < n; i++) {
          const x = a.position.array[i * 3], y = a.position.array[i * 3 + 1], z = a.position.array[i * 3 + 2], o = (ov + i) * 3;
          P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          const nx = a.normal.array[i * 3], ny = a.normal.array[i * 3 + 1], nz = a.normal.array[i * 3 + 2];
          const X = f[0] * nx + f[3] * ny + f[6] * nz, Y = f[1] * nx + f[4] * ny + f[7] * nz, Z = f[2] * nx + f[5] * ny + f[8] * nz, l = 1 / (Math.hypot(X, Y, Z) || 1);
          N[o] = X * l; N[o + 1] = Y * l; N[o + 2] = Z * l;
          const k = keepUv ? 1 : s;
          T[(ov + i) * 2] = a.uv.array[i * 2] * k; T[(ov + i) * 2 + 1] = a.uv.array[i * 2 + 1] * k;
          if (a.edge) for (let q = 0; q < 4; q++) { const d = a.edge.array[i * 4 + q]; Ed[(ov + i) * 4 + q] = d < FAR ? Math.min(FAR - 1, d * s) : d; }
          const c = (ov + i) * 4, ca = a.color.array;
          C[c] = ca[i * 4] * (tint ? tint.r : 1); C[c + 1] = ca[i * 4 + 1] * (tint ? tint.g : 1); C[c + 2] = ca[i * 4 + 2] * (tint ? tint.b : 1); C[c + 3] = ca[i * 4 + 3];
        }
        const flip = matrix.determinant() < 0, idx = geo.index.array;
        for (let i = 0; i < idx.length; i += 3) { I[oi + i] = idx[i] + ov; I[oi + i + 1] = idx[i + (flip ? 2 : 1)] + ov; I[oi + i + 2] = idx[i + (flip ? 1 : 2)] + ov; }
        ov += n; oi += idx.length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4)); g.setAttribute('edge', new THREE.BufferAttribute(Ed, 4));
      g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, b.p.mat);
      mesh.castShadow = !noShadow(b.p.name); mesh.receiveShadow = !noRecv(b.p.name); mesh.userData.surf = b.p.name;
      mesh.matrixAutoUpdate = false; mesh.userData.own = true;
      parent.add(mesh); out.push(mesh);
    }
    const white = new THREE.Color(1, 1, 1);
    for (const { md, list, shadow } of this.inst.values()) for (const p of md.parts) {
      const im = new THREE.InstancedMesh(p.geo, p.mat, list.length);
      const tinted = list.some(l => l.tint);
      list.forEach((l, i) => { im.setMatrixAt(i, l.matrix); if (tinted) im.setColorAt(i, l.tint || white); });
      im.castShadow = shadow && !noShadow(p.name); im.receiveShadow = !noRecv(p.name); im.userData.surf = p.name; im.userData.model = md.name;
      im.computeBoundingSphere(); parent.add(im); out.push(im);
    }
    this.items = []; this.inst.clear();
    return out;
  }
}
