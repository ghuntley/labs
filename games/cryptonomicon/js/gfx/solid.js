// A coarse occupancy grid of a set's static geometry, so that cameras can tell what is in the way.
import * as THREE from './three.js';

const _m = new THREE.Matrix4(), AROUND = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 0], [-1, -1, 0], [0, 1, 1], [0, -1, -1], [1, 0, 1], [-1, 0, -1]];
export class Solid {
  constructor(S, root) {
    const B = S.bounds, pad = S.indoor ? 0.5 : 8, span = Math.max(B.x1 - B.x0, B.z1 - B.z0) + pad * 2;
    const c = this.c = Math.max(0.25, span / 220);
    this.x0 = B.x0 - pad; this.z0 = B.z0 - pad;
    let lo = 0, hi = 0;
    if (S.land) for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const h = S.height(B.x0 + (B.x1 - B.x0) * i / 8, B.z0 + (B.z1 - B.z0) * j / 8); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    this.y0 = lo - 0.5; const top = S.indoor ? Math.min(S.ceil || 6, 14) + 0.3 : hi + 8;
    this.nx = Math.ceil((B.x1 + pad - this.x0) / c); this.nz = Math.ceil((B.z1 + pad - this.z0) / c); this.ny = Math.min(96, Math.ceil((top - this.y0) / c));
    this.g = new Uint8Array(this.nx * this.ny * this.nz);
    for (const m of root.children) if (m.isMesh && !m.material.transparent) this.mesh(m.geometry, null);
    S.root.traverse(o => {
      if (!o.isInstancedMesh || !o.userData.solid) return;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, _m); this.mesh(o.geometry, _m.elements); }
    });
  }
  mark(x, y, z) {
    const i = ((x - this.x0) / this.c) | 0, j = ((y - this.y0) / this.c) | 0, k = ((z - this.z0) / this.c) | 0;
    if (x < this.x0 || y < this.y0 || z < this.z0 || i >= this.nx || j >= this.ny || k >= this.nz) return;
    this.g[(j * this.nz + k) * this.nx + i] = 1;
  }
  mesh(G, e) {
    const P = G.attributes.position.array, I = G.index ? G.index.array : null, n = I ? I.length : P.length / 3, v = new Float32Array(9), st = this.c * 0.7;
    const x1 = this.x0 + this.nx * this.c, y1 = this.y0 + this.ny * this.c, z1 = this.z0 + this.nz * this.c;
    for (let t = 0; t < n; t += 3) {
      for (let q = 0; q < 3; q++) {
        const o = (I ? I[t + q] : t + q) * 3, x = P[o], y = P[o + 1], z = P[o + 2];
        if (e) { v[q * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; v[q * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; v[q * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
        else { v[q * 3] = x; v[q * 3 + 1] = y; v[q * 3 + 2] = z; }
      }
      if (Math.max(v[0], v[3], v[6]) < this.x0 || Math.min(v[0], v[3], v[6]) > x1 || Math.max(v[1], v[4], v[7]) < this.y0 || Math.min(v[1], v[4], v[7]) > y1 || Math.max(v[2], v[5], v[8]) < this.z0 || Math.min(v[2], v[5], v[8]) > z1) continue;
      const ax = v[3] - v[0], ay = v[4] - v[1], az = v[5] - v[2], bx = v[6] - v[0], by = v[7] - v[1], bz = v[8] - v[2];
      const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz);
      if (la < st && lb < st) { this.mark(v[0] + (ax + bx) / 3, v[1] + (ay + by) / 3, v[2] + (az + bz) / 3); continue; }
      const na = Math.min(400, Math.ceil(la / st)), nb = Math.min(400, Math.ceil(lb / st));
      for (let i = 0; i <= na; i++) { const u = i / na, m = Math.ceil(nb * (1 - u)); for (let j = 0; j <= m; j++) { const w = m ? j / m * (1 - u) : 0; this.mark(v[0] + ax * u + bx * w, v[1] + ay * u + by * w, v[2] + az * u + bz * w); } }
    }
  }
  at(x, y, z) {
    if (x < this.x0 || y < this.y0 || z < this.z0) return false;
    const i = ((x - this.x0) / this.c) | 0, j = ((y - this.y0) / this.c) | 0, k = ((z - this.z0) / this.c) | 0;
    return i < this.nx && j < this.ny && k < this.nz && this.g[(j * this.nz + k) * this.nx + i] === 1;
  }
  // something broad enough to block a view, unlike a wire or a hanging bulb
  bulk(x, y, z) {
    if (!this.at(x, y, z)) return false;
    const c = this.c * 1.5; let n = 0;
    for (const [a, b, d] of AROUND) if (this.at(x + a * c, y + b * c, z + d * c) && ++n >= 3) return true;
    return false;
  }
  // distance along a ray before it meets something
  cast(o, d, max, from = 0.5, fine = false) {
    for (let t = from; t < max; t += this.c * 0.6) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (fine ? this.at(x, y, z) : this.bulk(x, y, z)) return t; }
    return max;
  }
}
