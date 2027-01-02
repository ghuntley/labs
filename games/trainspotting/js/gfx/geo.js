// Decodes packed meshes and merges static instances per material.
import * as THREE from './three.js';

export function decode(d, meta = d) {
  const [lx, ly, lz] = meta.lo, [sx, sy, sz] = meta.sc;
  return meta.g.map(g => {
    const v = d.v, k = g.k, P = v[k + 'p'], N = v[k + 'n'], U = v[k + 'u'], C = v[k + 'c'], B = v[k + 'b'], E = v[k + 'e'], n = P.length / 3;
    const edge = new Float32Array(n * 4);
    if (E) { const es = g.ef ? 1 : 1 / 200; for (let i = 0; i < n * 4; i++) edge[i] = E[i] * es; } else edge.fill(160);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), bake = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = lx + P[i * 3] * sx; pos[i * 3 + 1] = ly + P[i * 3 + 1] * sy; pos[i * 3 + 2] = lz + P[i * 3 + 2] * sz;
      nor[i * 3] = N[i * 3] / 127; nor[i * 3 + 1] = N[i * 3 + 1] / 127; nor[i * 3 + 2] = N[i * 3 + 2] / 127;
      uv[i * 2] = U[i * 2] / g.us; uv[i * 2 + 1] = U[i * 2 + 1] / g.us;
      if (C) for (let j = 0; j < 3; j++) { const c = C[i * 3 + j] / 255; col[i * 3 + j] = c * c * g.cm; } else col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 1;
      if (B) for (let j = 0; j < 4; j++) bake[i * 4 + j] = B[i * 4 + j] / 255; else { bake[i * 4] = 1; bake[i * 4 + 3] = 0.6; }
    }
    return { m: g.m, pos, nor, uv, col, bake, edge, idx: v[k + 'i'] };
  });
}

export function toGeometry(a) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(a.nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(a.col, 3));
  g.setAttribute('bake', new THREE.BufferAttribute(a.bake, 4)); g.setAttribute('edge', new THREE.BufferAttribute(a.edge, 4)); g.setIndex(new THREE.BufferAttribute(a.idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

export class Volume {
  constructor(meta, data) { Object.assign(this, meta); this.data = data; }
  // The volume as textures, with the direction each cell's light mostly comes from, read off its slope.
  textures() {
    if (this.tx) return this.tx;
    const [nx, ny, nz] = this.n, N = nx * ny * nz, D = this.data, st = this.size.map((s, i) => s / (this.n[i] - 1));
    const L = new Float32Array(N); for (let i = 0; i < N; i++) L[i] = (D[i * 2] + D[i * 2 + 1] * 0.8) / 255;
    const at = (x, y, z) => L[(Math.min(nz - 1, Math.max(0, z)) * ny + Math.min(ny - 1, Math.max(0, y))) * nx + Math.min(nx - 1, Math.max(0, x))];
    let G3 = new Float32Array(N * 3);
    for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) {
      const c = L[i] + 0.05;
      G3[i * 3] = (at(x + 1, y, z) - at(x - 1, y, z)) / (2 * st[0]) / c; G3[i * 3 + 1] = (at(x, y + 1, z) - at(x, y - 1, z)) / (2 * st[1]) / c; G3[i * 3 + 2] = (at(x, y, z + 1) - at(x, y, z - 1)) / (2 * st[2]) / c;
    }
    for (let pass = 0; pass < 2; pass++) {
      const O = new Float32Array(N * 3);
      for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) for (let c = 0; c < 3; c++) {
        const g = (a, b, d) => G3[((Math.min(nz - 1, Math.max(0, z + d)) * ny + Math.min(ny - 1, Math.max(0, y + b))) * nx + Math.min(nx - 1, Math.max(0, x + a))) * 3 + c];
        O[i * 3 + c] = (g(0, 0, 0) * 2 + g(1, 0, 0) + g(-1, 0, 0) + g(0, 1, 0) + g(0, -1, 0) + g(0, 0, 1) + g(0, 0, -1)) / 8;
      }
      G3 = O;
    }
    const A = new Uint8Array(N * 4), B = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) {
      A[i * 4] = D[i * 2]; A[i * 4 + 1] = D[i * 2 + 1]; A[i * 4 + 3] = 255;
      let x = G3[i * 3] * 1.6, y = G3[i * 3 + 1] * 1.6 + 0.35, z = G3[i * 3 + 2] * 1.6; const l = Math.hypot(x, y, z); if (l > 1) { x /= l; y /= l; z /= l; }
      B[i * 4] = 128 + x * 127; B[i * 4 + 1] = 128 + y * 127; B[i * 4 + 2] = 128 + z * 127; B[i * 4 + 3] = 255;
    }
    const mk = a => { const t = new THREE.Data3DTexture(a, nx, ny, nz); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    // texel centres sit on the samples
    this.tx = { vol: mk(A), dir: mk(B), lo: this.lo.map((v, i) => v - st[i] / 2), k: st.map((s, i) => 1 / (s * this.n[i])) };
    return this.tx;
  }
  dispose() { if (this.tx) { this.tx.vol.dispose(); this.tx.dir.dispose(); this.tx = null; } }
  sample(x, y, z, out = [0, 0]) {
    const [nx, ny, nz] = this.n, f = (v, i, n) => Math.min(n - 1.001, Math.max(0, (v - this.lo[i]) / this.size[i] * (n - 1)));
    const fx = f(x, 0, nx), fy = f(y, 1, ny), fz = f(z, 2, nz), ix = fx | 0, iy = fy | 0, iz = fz | 0, u = fx - ix, v = fy - iy, w = fz - iz;
    out[0] = out[1] = 0;
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = (c >> 1) & 1, d = c >> 2, k = (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w);
      const o = (((iz + d) * ny + iy + b) * nx + ix + a) * 2;
      out[0] += this.data[o] / 255 * k; out[1] += this.data[o + 1] / 255 * k;
    }
    return out;
  }
}

const _v = new THREE.Vector3(), _n = new THREE.Matrix3(), _c = new THREE.Color();
export class Batch {
  constructor() { this.parts = new Map(); }
  // `ranges`, when given, is filled with [material, first index, count] of what was added.
  add(groups, matrix, { vol, tint, key = '', ranges } = {}) {
    let sc = 1; if (matrix) { _n.getNormalMatrix(matrix); sc = _v.setFromMatrixScale(matrix).x; }
    if (tint) _c.set(tint);
    const L = [0, 0];
    for (const g of groups) {
      let a = g;
      if (matrix) {
        const n = g.pos.length / 3;
        a = { m: g.m, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: g.uv, col: tint ? new Float32Array(n * 3) : g.col, bake: vol ? new Float32Array(n * 4) : g.bake, idx: g.idx,
          edge: sc === 1 ? g.edge : g.edge.map(e => (e >= 150 ? e : e * sc)) };
        for (let i = 0; i < n; i++) {
          _v.fromArray(g.pos, i * 3).applyMatrix4(matrix).toArray(a.pos, i * 3);
          _v.fromArray(g.nor, i * 3).applyMatrix3(_n).normalize().toArray(a.nor, i * 3);
          if (tint) { a.col[i * 3] = g.col[i * 3] * _c.r; a.col[i * 3 + 1] = g.col[i * 3 + 1] * _c.g; a.col[i * 3 + 2] = g.col[i * 3 + 2] * _c.b; }
          if (vol) {
            vol.sample(a.pos[i * 3] + a.nor[i * 3] * 0.2, a.pos[i * 3 + 1] + a.nor[i * 3 + 1] * 0.2, a.pos[i * 3 + 2] + a.nor[i * 3 + 2] * 0.2, L);
            const ao = g.bake[i * 4], hemi = 0.75 + 0.25 * a.nor[i * 3 + 1];
            a.bake[i * 4] = ao; a.bake[i * 4 + 1] = Math.max(0.002, L[0] * ao * hemi); a.bake[i * 4 + 2] = L[1] * ao * hemi; a.bake[i * 4 + 3] = g.bake[i * 4 + 3];
          }
        }
      }
      const k = g.m + '|' + key;
      if (!this.parts.has(k)) this.parts.set(k, []);
      if (ranges) { const L = this.parts.get(k); let at = 0; for (const q of L) at += q.idx.length; ranges.push([g.m, at, a.idx.length]); }
      this.parts.get(k).push(a);
    }
  }
  build() {
    const out = [];
    for (const [k, list] of this.parts) {
      let nv = 0, ni = 0; for (const a of list) { nv += a.pos.length / 3; ni += a.idx.length; }
      const o = { pos: new Float32Array(nv * 3), nor: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), col: new Float32Array(nv * 3), bake: new Float32Array(nv * 4), edge: new Float32Array(nv * 4), idx: nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni) };
      let v = 0, i = 0;
      for (const a of list) {
        o.pos.set(a.pos, v * 3); o.nor.set(a.nor, v * 3); o.uv.set(a.uv, v * 2); o.col.set(a.col, v * 3); o.bake.set(a.bake, v * 4); o.edge.set(a.edge, v * 4);
        for (let j = 0; j < a.idx.length; j++) o.idx[i + j] = a.idx[j] + v;
        v += a.pos.length / 3; i += a.idx.length;
      }
      out.push({ m: k.split('|')[0], g: toGeometry(o) });
    }
    this.parts.clear();
    return out;
  }
}
