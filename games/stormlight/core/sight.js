// What stands in the way of a camera. Triangles of the built world are
// rasterised into a grid of small cells, a patch at a time as patches are asked about.

export const SOLID = 1, LEAF = 2;

export class Sight {
  /** Covers x in ±hx, z in ±hz and y from y0 up `h` metres. */
  constructor(hx, hz, { cell = 0.2, y0 = 0.3, h = 6.4, patch = 20 } = {}) {
    this.cell = cell; this.inv = 1 / cell; this.y0 = y0; this.P = patch;
    this.px = Math.ceil((hx * 2) / (cell * patch)); this.pz = Math.ceil((hz * 2) / (cell * patch));
    this.nx = this.px * patch; this.nz = this.pz * patch; this.ny = Math.round(h / cell);
    this.x0 = (-this.nx * cell) / 2; this.z0 = (-this.nz * cell) / 2; this.y1 = y0 + this.ny * cell;
    this.src = []; this.bins = Array.from({ length: this.px * this.pz }, () => []); this.cells = new Array(this.px * this.pz).fill(null);
  }
  /** Adds triangles. `m` is an optional column-major 4x4 matrix. */
  add(pos, idx, m, kind = SOLID) {
    const n = idx ? idx.length : pos.length / 3, s = this.src.length; this.src.push({ pos, idx, m, kind });
    const span = this.cell * this.P, x1 = -this.x0, z1 = -this.z0, v = new Float64Array(9);
    for (let i = 0; i < n; i += 3) {
      tri(pos, idx, m, i, v);
      const ax = Math.min(v[0], v[3], v[6]), bx = Math.max(v[0], v[3], v[6]), az = Math.min(v[2], v[5], v[8]), bz = Math.max(v[2], v[5], v[8]);
      if (bx < this.x0 || ax > x1 || bz < this.z0 || az > z1) continue;
      if (Math.max(v[1], v[4], v[7]) < this.y0 || Math.min(v[1], v[4], v[7]) > this.y1) continue;
      const i0 = Math.max(0, Math.floor((ax - this.x0) / span)), i1 = Math.min(this.px - 1, Math.floor((bx - this.x0) / span));
      const k0 = Math.max(0, Math.floor((az - this.z0) / span)), k1 = Math.min(this.pz - 1, Math.floor((bz - this.z0) / span));
      for (let k = k0; k <= k1; k++) for (let j = i0; j <= i1; j++) this.bins[k * this.px + j].push(s, i);
    }
  }
  fill(q) {
    const P = this.P, C = new Uint8Array(P * P * this.ny), bin = this.bins[q], v = new Float64Array(9), inv = this.inv;
    const ox = (q % this.px) * P, oz = Math.floor(q / this.px) * P;
    const mark = (x, y, z, kind) => {
      const i = Math.floor((x - this.x0) * inv) - ox, j = Math.floor((y - this.y0) * inv), k = Math.floor((z - this.z0) * inv) - oz;
      if (i >= 0 && i < P && k >= 0 && k < P && j >= 0 && j < this.ny) C[(j * P + k) * P + i] |= kind;
    };
    const lo = [this.x0 + ox * this.cell, this.y0, this.z0 + oz * this.cell], hi = [lo[0] + P * this.cell, this.y1, lo[2] + P * this.cell];
    for (let b = 0; b < bin.length; b += 2) {
      const S = this.src[bin[b]]; tri(S.pos, S.idx, S.m, bin[b + 1], v);
      const ux = v[3] - v[0], uy = v[4] - v[1], uz = v[5] - v[2], wx = v[6] - v[0], wy = v[7] - v[1], wz = v[8] - v[2];
      const step = this.cell * (S.kind === LEAF ? 1.2 : 0.6);
      const nu = Math.ceil(Math.hypot(ux, uy, uz) / step), nw = Math.ceil(Math.hypot(wx, wy, wz) / step), nd = Math.ceil(Math.hypot(wx - ux, wy - uy, wz - uz) / step);
      const N = Math.max(1, nu, nw, nd);
      if (N > 24) { this.big(v, lo, hi, S.kind, mark); continue; }
      for (let a = 0; a <= N; a++) for (let c = 0; c <= N - a; c++) { const s = a / N, t = c / N; mark(v[0] + ux * s + wx * t, v[1] + uy * s + wy * t, v[2] + uz * s + wz * t, S.kind); }
    }
    this.bins[q] = null; return (this.cells[q] = C);
  }
  /** Large faces are filled cell by cell over the part inside the patch. */
  big(v, lo, hi, kind, mark) {
    const ux = v[3] - v[0], uy = v[4] - v[1], uz = v[5] - v[2], wx = v[6] - v[0], wy = v[7] - v[1], wz = v[8] - v[2];
    const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx], an = n.map(Math.abs);
    const A = an[0] > an[1] ? (an[0] > an[2] ? 0 : 2) : an[1] > an[2] ? 1 : 2; if (an[A] < 1e-9) return;
    const B = (A + 1) % 3, C = (A + 2) % 3, st = this.cell * 0.5;
    const b0 = Math.max(lo[B], Math.min(v[B], v[3 + B], v[6 + B])), b1 = Math.min(hi[B], Math.max(v[B], v[3 + B], v[6 + B]));
    const c0 = Math.max(lo[C], Math.min(v[C], v[3 + C], v[6 + C])), c1 = Math.min(hi[C], Math.max(v[C], v[3 + C], v[6 + C]));
    const e1b = v[3 + B] - v[B], e1c = v[3 + C] - v[C], e2b = v[6 + B] - v[B], e2c = v[6 + C] - v[C], det = e1b * e2c - e1c * e2b, p = [0, 0, 0];
    const eps = -0.02;
    for (let b = b0; b <= b1 + st * 0.5; b += st) for (let c = c0; c <= c1 + st * 0.5; c += st) {
      const db = Math.min(b, b1) - v[B], dc = Math.min(c, c1) - v[C], s = (db * e2c - dc * e2b) / det, t = (e1b * dc - e1c * db) / det;
      if (s < eps || t < eps || s + t > 1 - eps) continue;
      p[0] = v[0] + ux * s + wx * t; p[1] = v[1] + uy * s + wy * t; p[2] = v[2] + uz * s + wz * t; mark(p[0], p[1], p[2], kind);
    }
  }
  at(x, y, z) {
    const i = Math.floor((x - this.x0) * this.inv), j = Math.floor((y - this.y0) * this.inv), k = Math.floor((z - this.z0) * this.inv);
    if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return 0;
    const P = this.P, a = (i / P) | 0, b = (k / P) | 0, q = b * this.px + a, C = this.cells[q] || this.fill(q);
    return C[(j * P + (k - b * P)) * P + (i - a * P)];
  }
  /** Distance from `o` along unit `d` to the first cell matching `mask`, or `max`. */
  cast(o, d, max, mask = SOLID, from = 0) {
    const st = this.cell * 0.5;
    for (let t = from; t < max; t += st) if (this.at(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t) & mask) return t;
    return max;
  }
  /** How many cells within `r` of a point are filled. */
  crowd(x, y, z, r, mask = SOLID | LEAF) {
    let n = 0; const k = Math.max(1, Math.round(r * this.inv)), c = this.cell;
    for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) for (let l = -k; l <= k; l++) if (i * i + j * j + l * l <= k * k + 0.5 && this.at(x + i * c, y + j * c, z + l * c) & mask) n++;
    return n;
  }
  /** Whether a column of standing height is clear. */
  open(x, z, r = 0.35, y0 = 0.5, y1 = 1.8) {
    for (let y = y0; y <= y1; y += this.cell) for (let i = 0; i < 5; i++) {
      const a = i * 1.5708, d = i === 4 ? 0 : r; if (this.at(x + Math.cos(a) * d, y, z + Math.sin(a) * d) & SOLID) return false;
    }
    return true;
  }
}

function tri(pos, idx, m, i, v) {
  for (let k = 0; k < 3; k++) {
    const j = (idx ? idx[i + k] : i + k) * 3, x = pos[j], y = pos[j + 1], z = pos[j + 2];
    if (m) { v[k * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]; v[k * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; v[k * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; }
    else { v[k * 3] = x; v[k * 3 + 1] = y; v[k * 3 + 2] = z; }
  }
}
