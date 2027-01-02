// Reads a bake written by tests/blindsight/light/bake.py and samples its irradiance volume.
import * as THREE from '../three.js';

export const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const DEC = Float32Array.from({ length: 256 }, (_, i) => (2 ** (i / 255 * 12) - 1) / 255);
export const decode = (v, s) => DEC[v] * s;
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Planar delta bytes -> interleaved.
export function undelta(src, n, w) {
  const o = new Uint8Array(n * w);
  for (let c = 0; c < w; c++) { let a = 0; for (let i = 0; i < n; i++) { a = (a + src[c * n + i]) & 255; o[i * w + c] = a; } }
  return o;
}
function unsh(pk, name, n, s) {
  const c = undelta(pk.v[name + '.c'], n, 3), d = new Int8Array(undelta(pk.v[name + '.d'], n, 9).buffer), o = new Float32Array(n * 12);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const c0 = DEC[c[i * 3 + k]] * s; o[i * 12 + k] = c0;
    for (let j = 0; j < 3; j++) o[i * 12 + 3 + j * 3 + k] = d[i * 9 + j * 3 + k] / 127 * 2 * c0;
  }
  return o;
}

// Irradiance a key light gives a surface facing it at p, before shadowing. Mirrors analytic() in trace.cpp.
export function keyAt(k, x, y, z, out) {
  let px = k.p[0], py = k.p[1], pz = k.p[2], f;
  const r2 = k.r * k.r, win = d2 => { if (d2 >= r2) return 0; const q = 1 - (d2 / r2) ** 2; return q * q; };
  if (k.t === 3 && k.u) {
    const hl = Math.hypot(k.u[0], k.u[1], k.u[2]);
    if (hl > 1e-4) {
      const ax = k.u[0] / hl, ay = k.u[1] / hl, az = k.u[2] / hl, rx = x - px, ry = y - py, rz = z - pz, s0 = rx * ax + ry * ay + rz * az;
      const qx = rx - ax * s0, qy = ry - ay * s0, qz = rz - az * s0, p2 = qx * qx + qy * qy + qz * qz, sc = Math.max(-hl, Math.min(hl, s0)) - s0;
      const w = win(p2 + sc * sc); if (!w) return 0;
      const h = Math.sqrt(p2 + k.n), a0 = Math.atan((-hl - s0) / h), a1 = Math.atan((hl - s0) / h), s = s0 + h * Math.tan((a0 + a1) / 2);
      f = (a1 - a0) / (h * 2 * hl) * w; px += ax * s; py += ay * s; pz += az * s;
      let dx = px - x, dy = py - y, dz = pz - z; const d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d;
      if (k.f) f *= (1 - k.f) + k.f * Math.max(0, -(dx * k.d[0] + dy * k.d[1] + dz * k.d[2])) * 2;
      out[0] = dx; out[1] = dy; out[2] = dz; out[3] = d; return f;
    }
  }
  let dx = px - x, dy = py - y, dz = pz - z; const d2 = dx * dx + dy * dy + dz * dz, w = win(d2); if (!w) return 0;
  const d = Math.sqrt(d2) || 1e-3; dx /= d; dy /= d; dz /= d; f = w / (d2 + k.n);
  if (k.t === 1) f *= sstep(k.k[0], k.k[1], -(dx * k.d[0] + dy * k.d[1] + dz * k.d[2]));
  else if (k.t === 0 && k.f) f *= 1 - k.f * (1 - sstep(-0.5, 0.6, -(dx * k.d[0] + dy * k.d[1] + dz * k.d[2])));
  else if (k.t === 2) { const c = -(dx * k.d[0] + dy * k.d[1] + dz * k.d[2]); f *= Math.max(0, k.two ? Math.abs(c) : c); }
  out[0] = dx; out[1] = dy; out[2] = dz; out[3] = d; return f;
}

const _o = [0, 0, 0, 0], _acc = new Map();

export class Volume {
  constructor(pk) {
    const V = this.V = pk.volume, [nx, ny, nz] = V.dims, n = this.n = nx * ny * nz;
    this.ind = unsh(pk, 'vi', n, V.i); this.dir = unsh(pk, 'vd', n, V.d);
    this.sun = pk.v.vs || null; this.grp = pk.v.vg || null; this.keys = pk.keys || []; this.ki = pk.v.ki; this.kv = pk.v.kv;
    this.cell = Math.max(...V.step); this.idx = new Int32Array(8); this.w = new Float32Array(8);
    this.tex = null; this.gains = [1, 1, 1];
    this.vis = pk.v.vv ? undelta(pk.v.vv, n, 4) : null; this.slabs = this.vis ? 6 : 4;
  }
  locate(x, y, z) {
    const { min, step, dims } = this.V;
    const f = (v, i) => Math.min(dims[i] - 1.0001, Math.max(0, (v - min[i]) / step[i]));
    const fx = f(x, 0), fy = f(y, 1), fz = f(z, 2), ix = fx | 0, iy = fy | 0, iz = fz | 0, tx = fx - ix, ty = fy - iy, tz = fz - iz;
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = (c >> 1) & 1, e = c >> 2;
      this.idx[c] = ((iz + e) * dims[1] + iy + b) * dims[0] + ix + a; this.w[c] = (a ? tx : 1 - tx) * (b ? ty : 1 - ty) * (e ? tz : 1 - tz);
    }
  }
  groupK(i) { const g = this.grp; return g ? Math.max(0, 1 + (g[i * 3] * (this.gains[0] - 1) + g[i * 3 + 1] * (this.gains[1] - 1) + g[i * 3 + 2] * (this.gains[2] - 1)) / 255) : 1; }
  // Fills ind and dir (12 each) and returns sun visibility.
  at(x, y, z, ind, dir) {
    this.locate(x, y, z); ind.fill(0); dir.fill(0); let sun = 0;
    for (let c = 0; c < 8; c++) {
      const i = this.idx[c], w = this.w[c]; if (w <= 0) continue; const k = w * this.groupK(i), o = i * 12;
      for (let j = 0; j < 12; j++) { ind[j] += this.ind[o + j] * k; dir[j] += this.dir[o + j] * k; }
      if (this.sun) sun += this.sun[i] / 255 * w;
    }
    return this.sun ? sun : 1;
  }
  // The strongest lights reaching the last located point: [{ i, dir, col, l, d }]
  keysAt(x, y, z, max = 4) {
    if (!this.ki) return [];
    _acc.clear();
    for (let c = 0; c < 8; c++) {
      const i = this.idx[c], w = this.w[c]; if (w <= 0) continue;
      for (let s = 0; s < 4; s++) { const v = this.kv[s * this.n + i]; if (!v) continue; const k = this.ki[s * this.n + i]; _acc.set(k, (_acc.get(k) || 0) + v / 255 * w); }
    }
    const out = [];
    for (const [i, v] of _acc) {
      const k = this.keys[i], f = keyAt(k, x, y, z, _o) * v * (k.g !== undefined ? this.gains[k.g] : 1); if (f <= 0) continue;
      const col = [k.c[0] * f, k.c[1] * f, k.c[2] * f], l = lum(col[0], col[1], col[2]);
      if (l > 1e-4) out.push({ i, dir: [_o[0], _o[1], _o[2]], col, l, d: _o[3], w: l * (k.w || 1), size: Math.sqrt(k.n) });
    }
    out.sort((a, b) => b.w - a.w);
    if (out.length > max) { const cut = out[max].w; for (const q of out) { const t = Math.min(1, (q.w - cut) / (cut * 0.5 + 1e-6)); q.fade = t; } out.length = max; }
    return out;
  }
  // One 3D texture holding the four bands of irradiance, stacked along z.
  // Hybrid places keep bounced light in rgb, the strength of direct light in alpha, then its colour and four visibility channels.
  texture() {
    const [nx, ny, nz] = this.V.dims, n = this.n;
    if (!this.tex) {
      this.data = new Uint16Array(n * 4 * this.slabs); const t = this.tex = new THREE.Data3DTexture(this.data, nx, ny, nz * this.slabs);
      t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1;
      this.fill();
    }
    return this.tex;
  }
  fill() {
    const H = THREE.DataUtils.toHalfFloat, d = this.data, n = this.n, I = this.ind, D = this.dir;
    for (let i = 0; i < n; i++) {
      const k = this.groupK(i);
      if (this.vis) {
        const l0 = lum(D[i * 12], D[i * 12 + 1], D[i * 12 + 2]);
        for (let b = 0; b < 4; b++) {
          const o = (b * n + i) * 4, s = i * 12 + b * 3;
          d[o] = H(I[s] * k); d[o + 1] = H(I[s + 1] * k); d[o + 2] = H(I[s + 2] * k); d[o + 3] = H(lum(D[s], D[s + 1], D[s + 2]) * k);
        }
        let o = (4 * n + i) * 4; const q = 1 / Math.max(l0, 1e-4);
        d[o] = H(Math.min(4, D[i * 12] * q)); d[o + 1] = H(Math.min(4, D[i * 12 + 1] * q)); d[o + 2] = H(Math.min(4, D[i * 12 + 2] * q)); d[o + 3] = 0;
        o = (5 * n + i) * 4; for (let c = 0; c < 4; c++) d[o + c] = H(this.vis[i * 4 + c] / 255);
        continue;
      }
      for (let b = 0; b < 4; b++) {
        const o = (b * n + i) * 4, s = i * 12 + b * 3;
        d[o] = H((I[s] + D[s]) * k); d[o + 1] = H((I[s + 1] + D[s + 1]) * k); d[o + 2] = H((I[s + 2] + D[s + 2]) * k);
        d[o + 3] = b ? 0 : H(this.sun ? this.sun[i] / 255 : 1);
      }
    }
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex?.dispose(); }
}

// Decodes the reflection atlas into linear half floats.
export function probeTexture(img, P) {
  const w = img.width, h = img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); const src = x.getImageData(0, 0, w, h).data;
  const lut = Uint16Array.from(DEC, v => THREE.DataUtils.toHalfFloat(Math.min(6e4, v * P.scale))), d = new Uint16Array(w * h * 4);
  for (let i = 0; i < d.length; i += 4) { d[i] = lut[src[i]]; d[i + 1] = lut[src[i + 1]]; d[i + 2] = lut[src[i + 2]]; d[i + 3] = 15360; }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  const L = [[0, 0, P.w, P.w / 2]]; let y = 0;
  for (let i = 1; i < 5; i++) { const lw = P.w >> i; L.push([P.w, y, lw, lw / 2]); y += lw / 2; }
  return { t, w, h, rects: L.map(([a, b, cw, ch]) => [a / w, b / h, cw / w, ch / h]), band: P.w / 2 / h };
}

// Which light sample each vertex reads: zigzag varint-free deltas in three byte planes.
export function unindex(src) {
  const n = src.length / 3, o = new Int32Array(n); let a = 0;
  for (let i = 0; i < n; i++) { const z = src[i] | (src[n + i] << 8) | (src[2 * n + i] << 16); a += (z >>> 1) ^ -(z & 1); o[i] = a; }
  return o;
}

// Spreads clustered samples over the vertices of a mesh and eases the steps between clusters along its edges.
export function spread(src, w, ix, at, n, index, passes = 2) {
  let A = new Float32Array(n * w), B = new Float32Array(n * w); const C = new Float32Array(n);
  for (let j = 0; j < n; j++) { const o = ix[at + j] * w; for (let c = 0; c < w; c++) A[j * w + c] = src[o + c]; }
  if (!index) return A;
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < n; j++) { C[j] = 2; for (let c = 0; c < w; c++) B[j * w + c] = A[j * w + c] * 2; }
    for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = index[t + e], b = index[t + (e + 1) % 3]; C[a]++;
      for (let c = 0; c < w; c++) B[a * w + c] += A[b * w + c];
    }
    for (let j = 0; j < n; j++) { const k = 1 / C[j]; for (let c = 0; c < w; c++) B[j * w + c] *= k; }
    [A, B] = [B, A];
  }
  return A;
}
