// CPU-side mesh building helpers used for characters and scenery.


export class SkinBuilder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.col = []; this.mat = []; this.j = []; this.w = []; this.e = []; this.idx = []; this.count = 0; }
  /** v: {p,n,uv,c,col,mat,rough,ao,aux,j,w,e} */
  vert(p, n, o) {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]);
    const uv = o.uv || Z2; this.uv.push(uv[0], uv[1]);
    const c = o.c || p; this.c.push(c[0], c[1], c[2]);
    const col = o.col || W3; this.col.push(col[0], col[1], col[2]);
    this.mat.push(o.mat ?? 2, o.rough ?? 0.6, o.ao ?? 1, o.aux ?? 0);
    const j = o.j || [o.bone ?? 0, 0, 0, 0], w = o.w || W1; this.j.push(j[0], j[1], j[2], j[3]); this.w.push(w[0], w[1], w[2], w[3]);
    const e = o.e || Z6; for (let i = 0; i < 6; i++) this.e.push(e[i]);
    return this.count++;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  /** Append a grid surface. fn(u,v) -> {p, ...}; rows along v, cols along u. */
  grid(nu, nv, fn, o = {}) {
    const base = this.count, pts = [];
    for (let y = 0; y <= nv; y++) for (let x = 0; x <= nu; x++) pts.push(fn(x / nu, y / nv));
    const at = (x, y) => pts[Math.min(nv, Math.max(0, y)) * (nu + 1) + (o.wrap ? (x + nu) % nu : Math.min(nu, Math.max(0, x)))].p;
    for (let y = 0; y <= nv; y++) for (let x = 0; x <= nu; x++) {
      const q = pts[y * (nu + 1) + x];
      let n = q.n;
      if (!n) {
        const a = at(x - 1, y), b = at(x + 1, y), c = at(x, y - 1), d = at(x, y + 1);
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
        n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        let l = Math.hypot(...n);
        if (l < 1e-12) { const c2 = at(x, y === 0 ? 1 : y - 1), m = at(x + (nu >> 1), y === 0 ? 1 : y - 1); n = y === 0 ? [q.p[0] - (c2[0] + m[0]) / 2, q.p[1] - (c2[1] + m[1]) / 2, q.p[2] - (c2[2] + m[2]) / 2] : [q.p[0] - (c2[0] + m[0]) / 2, q.p[1] - (c2[1] + m[1]) / 2, q.p[2] - (c2[2] + m[2]) / 2]; l = Math.hypot(...n) || 1; if (o.flip) l = -l; }
        const s = (o.flip ? -1 : 1) / l; n = [n[0] * s, n[1] * s, n[2] * s];
      }
      this.vert(q.p, n, { ...o, uv: q.uv || [x / nu, y / nv], ...q });
    }
    for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) {
      const a = base + y * (nu + 1) + x, b = a + 1, c = a + nu + 1, d = c + 1;
      if (o.flip) this.quad(a, c, d, b); else this.quad(a, b, d, c);
    }
    return base;
  }
  build() {
    const n = this.count;
    return { count: n, pos: new Float32Array(this.p), nrm: new Float32Array(this.n), uv: new Float32Array(this.uv), canon: new Float32Array(this.c),
      col: new Float32Array(this.col), mat: new Float32Array(this.mat), joints: new Uint8Array(this.j), weights: new Float32Array(this.w), expr: new Float32Array(this.e),
      index: n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx) };
  }
}
const Z2 = [0, 0], W3 = [1, 1, 1], W1 = [1, 0, 0, 0], Z6 = [0, 0, 0, 0, 0, 0];

export function computeNormals(pos, idx, n = pos.length / 3) {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    out[a] += x; out[a + 1] += y; out[a + 2] += z; out[b] += x; out[b + 1] += y; out[b + 2] += z; out[c] += x; out[c + 1] += y; out[c + 2] += z;
  }
  for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]); if (l > 1e-20) { out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; } else out[i + 1] = 1; }
  return out;
}

/** Catmull-Rom through points. */
export function spline(pts, t) {
  const n = pts.length - 1, f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), u = f - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
  return [0, 1, 2].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u));
}
