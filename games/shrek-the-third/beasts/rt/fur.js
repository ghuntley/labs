// Shell fur: the furred triangles of a model drawn again as a stack of offset layers in one instanced call.
import * as THREE from '../../vendor/three.module.min.js';
import { KIND, ss, rng } from '../build/geo.js';
import { castMaterial } from './material.js';
import { reduce } from '../build/lod.js';

const FURRY = new Set([KIND.fur, KIND.tabby, KIND.spots]);
let strands = null;

// Tileable strand map: R = strand height, G = tint.
export function strandTexture() {
  if (strands) return strands;
  const N = 128, cells = 32, d = new Uint8Array(N * N * 4), r = rng(77), S = [];
  for (let i = 0; i < cells * cells; i++) S.push([0.25 + r() * 0.5, 0.25 + r() * 0.5, 0.45 + r() * 0.55, r()]);
  const px = N / cells;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / px, y = (j + 0.5) / px, ci = Math.floor(x), cj = Math.floor(y); let best = 0, tint = 0.5;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const s = S[((cj + b + cells) % cells) * cells + ((ci + a + cells) % cells)];
      const dist = Math.hypot(ci + a + s[0] - x, cj + b + s[1] - y), h = s[2] * (1 - dist / 0.95);
      if (h > best) { best = h; tint = s[3]; }
    }
    const o = (j * N + i) * 4; d[o] = best * 255; d[o + 1] = tint * 255; d[o + 2] = 0; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (strands = t);
}

// Per-vertex fur length (0..1) and the triangles that carry fur.
export function furData(m) {
  const nv = m.pos.length / 3, L = new Float32Array(nv), face = m.info.face || {}, eyes = face.eyes || [], mo = face.mouth, len = m.info.furLen;
  const head = m.bones.findIndex(b => b.name === 'head');
  const onHead = m.bones.map((b, i) => { for (let k = i; k >= 0; k = m.bones[k].parent) if (k === head) return true; return false; });
  const thin = m.bones.map(b => /^(ear|lid|fingers|index|thumb|hand|toe|foot|frontFoot|backFoot)/.test(b.name) ? 0.45 : /^tail/.test(b.name) ? 1.3 : 1);
  const ok = m.mats.map(t => (FURRY.has(t.k) && t.fur > 0 ? t.fur : 0));
  for (let i = 0; i < nv; i++) {
    let k = ok[m.surf[i * 4]]; if (!k) continue;
    const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], b = m.si[i * 4];
    k *= thin[b] ?? 1;
    if (onHead[b]) {
      k *= 0.7;
      for (const e of eyes) k *= ss(e.r * 1.3, e.r * 2.6 + len * 2, Math.hypot(x - e.c[0], y - e.c[1], z - e.c[2]));
      if (mo) { const w = Math.max(mo.w || 0.01, len * 2); k *= 0.15 + 0.85 * ss(w * 0.8, w * 2.2 + len * 2, Math.hypot((x - mo.c[0]) * 0.8, (y - mo.c[1]) * 1.4, z - mo.c[2])); }
    }
    k *= 0.4 + 0.6 * ss(0.3, 0.8, m.color[i * 4 + 3] / 255); // shorter in creases
    L[i] = k;
  }
  const idx = [];
  for (let t = 0; t < m.index.length; t += 3) { const a = m.index[t], b = m.index[t + 1], c = m.index[t + 2]; if (ok[m.surf[a * 4]] && L[a] + L[b] + L[c] > 0.3) idx.push(a, b, c); }
  // shells are soft, so a lighter copy of the surface carries them
  let I = new m.index.constructor(idx);
  const cap = HERO.test(m.info.id) ? 10500 : 4500; if (I.length > cap) I = reduce({ ...m, index: I }, Math.max(0.3, cap / I.length), { min: 1200 });
  return { L, idx: I };
}

export function shellsFor(R) { const d = R?.q?.detail ?? 3; return d >= 4 ? 12 : d >= 3 ? 8 : d >= 2 ? 5 : 0; }

const HERO = /^(puss|donkey|wolf)$/;
const count = (R, m) => { const n = shellsFor(R); return n && !HERO.test(m.info.id) ? Math.max(4, Math.round(n * 0.6)) : n; };
export function prepareFur(R, m) {
  const n = count(R, m);
  if (!n || !m.info.furLen) return null;
  if (m.furGeo === undefined) {
    const { L, idx } = furData(m);
    if (!idx.length) m.furGeo = null;
    else {
      const g = new THREE.InstancedBufferGeometry();
      for (const k in m.geo.attributes) g.setAttribute(k, m.geo.attributes[k]);
      g.setAttribute('aFur', new THREE.BufferAttribute(L, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.instanceCount = n; g.boundingSphere = m.geo.boundingSphere; g.boundingBox = m.geo.boundingBox;
      m.furGeo = g;
    }
  }
  return m.furGeo;
}

export function addFur(fig) {
  const m = fig.model, n = count(fig.sys.R, m);
  if (!prepareFur(fig.sys.R, m)) return null;
  const len = m.info.furLen;
  const U = { ...fig.U, uFur: { value: new THREE.Vector4(len, n, 1 / (Math.max(Math.min(len, m.info.height * 0.015), m.info.height * 0.006) * 0.4 * 32), m.info.costume === 'frizz' ? 0 : 0.5) }, uStrand: { value: strandTexture() } };
  const mat = castMaterial(fig.sys.R, U, { fur: true }); mat.name = 'cast-fur';
  const mesh = new THREE.SkinnedMesh(m.furGeo, mat); mesh.name = 'fur';
  mesh.bind(fig.skel, fig.mesh.bindMatrix); mesh.boundingSphere = fig.mesh.boundingSphere;
  mesh.castShadow = false; mesh.receiveShadow = true; mesh.renderOrder = 1;
  fig.mesh.add(mesh);
  return { mesh, U, len };
}
