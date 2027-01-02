// Merges placed items into a handful of meshes. Visibility per item is an index rewrite, so
// hiding or culling one costs no extra draw call and works in the shadow pass too.
import * as THREE from '../vendor/three.module.min.js';
import { srgb, toSrgb, clamp } from './util.js';

const b8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
const s8 = v => Math.max(-127, Math.min(127, Math.round(v * 127)));

class Batch {
  constructor(items, geo, mat, name) {
    this.items = items; this.geo = geo; this.dirty = false;
    const total = items.reduce((n, it) => n + it.count, 0);
    const verts = geo.attributes.position.count;
    this.full = geo.index.array;
    this.live = new (verts > 65535 ? Uint32Array : Uint16Array)(total);
    this.live.set(this.full);
    const at = new THREE.BufferAttribute(this.live, 1); at.setUsage(THREE.DynamicDrawUsage);
    geo.setIndex(at);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = name; this.mesh.matrixAutoUpdate = false;
    this.mesh.receiveShadow = true;
    Object.assign(this.mesh.userData, { dress: true, noGI: true, pom: false });
    this.shown = total; this.total = total;
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    for (const it of items) { it.batch = this; it.shown = true; }
  }
  get tris() { return this.shown / 3; }
  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    let n = 0;
    for (const it of this.items) {
      if (!it.shown) continue;
      this.live.set(this.full.subarray(it.start, it.start + it.count), n); n += it.count;
    }
    this.shown = n;
    const at = this.geo.index;
    at.clearUpdateRanges?.(); at.addUpdateRange?.(0, Math.max(n, 3)); at.needsUpdate = true;
    this.geo.setDrawRange(0, n);
    this.mesh.visible = n > 0;
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.items.length = 0; this.full = this.live = null; }
}

export function setShown(it, on) {
  if (it.shown === on || !it.batch) return;
  it.shown = on; it.batch.dirty = true;
}

const thirds = v => Math.round(clamp(v || 0) * 3);

// list: [{src, m, tint, shade, mute, pivot, range}] where src is unpacked kit geometry.
export function kitGeometry(list) {
  let nv = 0, ni = 0;
  for (const it of list) { nv += it.src.n; ni += it.src.idx.length; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), UV = new Float32Array(nv * 2), C = new Uint8Array(nv * 4), S = new Uint8Array(nv * 4), I = new Float32Array(nv * 4);
  const X = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
  let v = 0, x = 0;
  for (const it of list) {
    const s = it.src, m = it.m;
    const tint = it.tint ? srgb(it.tint).map(b8) : null, shade = it.shade || [1, 1, 1];
    const plain = shade[0] === 1 && shade[1] === 1 && shade[2] === 1;
    const piv = it.pivot || [m[12], m[13], m[14]], range = it.range || 0;
    // normals take the inverse transpose; columns are orthogonal, so dividing by squared length does
    const l0 = 1 / (m[0] ** 2 + m[1] ** 2 + m[2] ** 2 || 1), l1 = 1 / (m[4] ** 2 + m[5] ** 2 + m[6] ** 2 || 1), l2 = 1 / (m[8] ** 2 + m[9] ** 2 + m[10] ** 2 || 1);
    const flip = (m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5])) < 0;
    const ao = it.ao ?? 1, mute = thirds(it.mute) * 64;
    for (let i = 0; i < s.n; i++, v++) {
      const px = s.pos[i * 3], py = s.pos[i * 3 + 1], pz = s.pos[i * 3 + 2];
      P[v * 3] = m[0] * px + m[4] * py + m[8] * pz + m[12];
      P[v * 3 + 1] = m[1] * px + m[5] * py + m[9] * pz + m[13];
      P[v * 3 + 2] = m[2] * px + m[6] * py + m[10] * pz + m[14];
      const a = s.nor[i * 3] * l0, b = s.nor[i * 3 + 1] * l1, c = s.nor[i * 3 + 2] * l2;
      const nx = m[0] * a + m[4] * b + m[8] * c, ny = m[1] * a + m[5] * b + m[9] * c, nz = m[2] * a + m[6] * b + m[10] * c;
      const k = 127 / (Math.hypot(nx, ny, nz) || 1);
      N[v * 4] = Math.round(nx * k); N[v * 4 + 1] = Math.round(ny * k); N[v * 4 + 2] = Math.round(nz * k);
      UV[v * 2] = s.uv[i * 2]; UV[v * 2 + 1] = s.uv[i * 2 + 1];
      const o = i * 4, q = v * 4, fl = s.srf[o + 3];
      let r = s.col[o], g = s.col[o + 1], bl = s.col[o + 2];
      if (tint && (fl & 1 || it.tintAll)) { if (fl & 1) { r = tint[0]; g = tint[1]; bl = tint[2]; } else { r = r * tint[0] / 255; g = g * tint[1] / 255; bl = bl * tint[2] / 255; } }
      if (!plain) { r = Math.min(255, r * shade[0]); g = Math.min(255, g * shade[1]); bl = Math.min(255, bl * shade[2]); }
      C[q] = r; C[q + 1] = g; C[q + 2] = bl; C[q + 3] = s.col[o + 3] * ao;
      S[q] = s.srf[o] + mute; S[q + 1] = s.srf[o + 1]; S[q + 2] = s.srf[o + 2]; S[q + 3] = (fl >> 1) * 2;
      I[q] = piv[0]; I[q + 1] = piv[1]; I[q + 2] = piv[2]; I[q + 3] = range;
    }
    const base = v - s.n;
    it.start = x; it.count = s.idx.length;
    for (let i = 0; i < s.idx.length; i += 3) {
      X[x++] = base + s.idx[i];
      if (flip) { X[x++] = base + s.idx[i + 2]; X[x++] = base + s.idx[i + 1]; } else { X[x++] = base + s.idx[i + 1]; X[x++] = base + s.idx[i + 2]; }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setAttribute('drCol', new THREE.BufferAttribute(C, 4, true));
  g.setAttribute('drSurf', new THREE.BufferAttribute(S, 4, true));
  g.setAttribute('drItem', new THREE.BufferAttribute(I, 4));
  g.setIndex(new THREE.BufferAttribute(X, 1));
  return g;
}

export function kitBatch(list, mat, name, depth) {
  const b = new Batch(list, kitGeometry(list), mat, name);
  if (depth) { b.mesh.castShadow = true; b.mesh.customDepthMaterial = depth; }
  return b;
}

const KIND = { over: 0, stain: 1, gloss: 2 };

// list: [{d, mesh:{pos, nor, uv, alpha}, t, hand, tint, opacity, base, sink, range}]
export function decalGeometry(list) {
  let nv = 0; for (const it of list) nv += it.mesh.pos.length / 3;
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), UV = new Float32Array(nv * 2), T = new Int8Array(nv * 4);
  const C = new Uint8Array(nv * 4), A = new Float32Array(nv * 4), B = new Uint8Array(nv * 4);
  const X = new (nv > 65535 ? Uint32Array : Uint16Array)(nv);
  let v = 0;
  for (const it of list) {
    const d = it.d, M = it.mesh, n = M.pos.length / 3, [u0, v0, u1, v1] = d.uv;
    const tint = srgb(it.tint).map(b8), op = clamp(it.opacity ?? 1);
    const base = (it.base || [0.2, 0.2, 0.2]).map(c => b8(toSrgb(clamp(c))));
    const kind = KIND[d.mode] || 0, par = kind === 0 ? (it.metal ?? d.metal ?? 0) : kind === 2 ? (it.gloss ?? d.gloss ?? 0.8) : 0;
    const relief = d.relief ? 1 : kind === 1 ? 0.5 : 0, code = kind + (kind === 0 ? thirds(it.mute) * 4 : 0);
    it.start = v; it.count = n;
    for (let i = 0; i < n; i++, v++) {
      for (let k = 0; k < 3; k++) { P[v * 3 + k] = M.pos[i * 3 + k]; N[v * 4 + k] = s8(M.nor[i * 3 + k]); T[v * 4 + k] = s8(it.hand < 0 ? -it.t[k] : it.t[k]); }
      T[v * 4 + 3] = it.hand < 0 ? -127 : 127;
      UV[v * 2] = u0 + (u1 - u0) * M.uv[i * 2]; UV[v * 2 + 1] = v1 + (v0 - v1) * M.uv[i * 2 + 1];
      C[v * 4] = tint[0]; C[v * 4 + 1] = tint[1]; C[v * 4 + 2] = tint[2]; C[v * 4 + 3] = b8(op * (M.alpha ? M.alpha[i] : 1));
      A[v * 4] = code; A[v * 4 + 1] = par; A[v * 4 + 2] = relief; A[v * 4 + 3] = it.sink || 0;
      B[v * 4] = base[0]; B[v * 4 + 1] = base[1]; B[v * 4 + 2] = base[2]; B[v * 4 + 3] = Math.min(255, Math.round(it.range || 0));
      X[v] = v;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setAttribute('drTan', new THREE.BufferAttribute(T, 4, true));
  g.setAttribute('drCol', new THREE.BufferAttribute(C, 4, true));
  g.setAttribute('drPar', new THREE.BufferAttribute(A, 4));
  g.setAttribute('drBase', new THREE.BufferAttribute(B, 4, true));
  g.setIndex(new THREE.BufferAttribute(X, 1));
  return g;
}

export function decalBatch(list, mat, name, order = 0) {
  const b = new Batch(list, decalGeometry(list), mat, name);
  b.mesh.renderOrder = order; b.mesh.castShadow = false;
  b.mesh.raycast = () => {};
  return b;
}
