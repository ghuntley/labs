// Geometry builder. 24-byte vertices: position, normal, colour, material.
import { MAT, FINISH } from './materials.js';
export { MAT };

const hexCache = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = hexCache.get(c);
  if (!v) { const n = parseInt(c.length === 4 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1), 16); v = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; hexCache.set(c, v); }
  return v;
}
export const mixc = (a, b, t) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const scalec = (a, s) => { a = rgb(a); return [Math.min(255, a[0] * s), Math.min(255, a[1] * s), Math.min(255, a[2] * s)]; };

export class Mesh {
  constructor(cap = 4096) { this.alloc(cap); this.n = 0; this.idx = []; this.stack = []; this.m = null; this.col = [255, 255, 255]; this.mat = 0; this.em = 0; this.aux = 0; this.bone = 0; this.ao = 1; this.aoFn = null; }
  alloc(cap) {
    const buf = new ArrayBuffer(cap * 24);
    if (this.buf) new Uint8Array(buf).set(new Uint8Array(this.buf));
    if (this.uv) { const u = new Float32Array(cap * 2); u.set(this.uv); this.uv = u; }
    this.buf = buf; this.cap = cap; this.f = new Float32Array(buf); this.i8 = new Int8Array(buf); this.u8 = new Uint8Array(buf);
  }
  set(col, mat = 0, em = 0, aux = 0) { this.col = rgb(col); this.mat = mat; this.em = em; this.aux = aux; return this; }
  // transforms: 3x4 row-major [r00 r01 r02 tx, ...]
  push(m) { this.stack.push(this.m); this.m = this.m ? mul34(this.m, m) : m; return this; }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z, ry = 0, s = 1, rz = 0, rx = 0) { return this.push(xf(x, y, z, ry, rz, rx, s)); }

  v(x, y, z, nx, ny, nz, shade = 1) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const m = this.m;
    if (m) {
      const X = m[0] * x + m[1] * y + m[2] * z + m[3], Y = m[4] * x + m[5] * y + m[6] * z + m[7], Z = m[8] * x + m[9] * y + m[10] * z + m[11];
      let A = m[0] * nx + m[1] * ny + m[2] * nz, B = m[4] * nx + m[5] * ny + m[6] * nz, C = m[8] * nx + m[9] * ny + m[10] * nz;
      const l = Math.hypot(A, B, C) || 1; nx = A / l; ny = B / l; nz = C / l; x = X; y = Y; z = Z;
    }
    const i = this.n, f = i * 6, o = i * 24;
    this.f[f] = x; this.f[f + 1] = y; this.f[f + 2] = z;
    this.i8[o + 12] = nx * 127; this.i8[o + 13] = ny * 127; this.i8[o + 14] = nz * 127; this.i8[o + 15] = this.bake ? Math.min(127, this.bake(x, y, z, nx, ny, nz) * 40) : 0;
    const c = this.col;
    this.u8[o + 16] = c[0]; this.u8[o + 17] = c[1]; this.u8[o + 18] = c[2];
    let ao = this.ao * shade; if (this.aoFn) ao *= this.aoFn(x, y, z, nx, ny, nz);
    this.u8[o + 19] = Math.max(0, Math.min(255, ao * 255));
    this.u8[o + 20] = this.mat; this.u8[o + 21] = Math.min(255, this.em * 50); this.u8[o + 22] = this.aux; this.u8[o + 23] = this.bone;
    return this.n++;
  }
  // vertex with explicit texture coordinates
  vt(x, y, z, nx, ny, nz, u, v, shade = 1) {
    const i = this.v(x, y, z, nx, ny, nz, shade);
    if (!this.uv) this.uv = new Float32Array(this.cap * 2);
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = v; return i;
  }
  // textured quad; r = [u0, v0, u1, v1] with v0 at the top
  card(a, b, c, d, r, n, sh) {
    if (!n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; }
    const i = this.vt(a[0], a[1], a[2], n[0], n[1], n[2], r[0], r[3], sh ? sh[0] : 1);
    this.vt(b[0], b[1], b[2], n[0], n[1], n[2], r[2], r[3], sh ? sh[1] : 1); this.vt(c[0], c[1], c[2], n[0], n[1], n[2], r[2], r[1], sh ? sh[2] : 1); this.vt(d[0], d[1], d[2], n[0], n[1], n[2], r[0], r[1], sh ? sh[3] : 1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    if (this.rec) this.rec.face(this, i, 4, i, i + 1, i + 2, i + 3);
    return this;
  }
  // quad with explicit texture coordinates in metres (v up), for aligned facades
  face(a, b, c, d, u0, v0, u1, v1, n, sh) { return this.card(a, b, c, d, [u0, v1, u1, v0], n, sh); }
  // four walls of a box with aligned facades; `cell` snaps each wall to whole bays
  walls(x0, y0, z0, x1, y1, z1, cell = 3, tile = 12, off = 0, skip = '', lo = 1, vcell = cell) {
    const s = lo === 1 ? null : [lo, lo, 1, 1], H = Math.max(1, Math.round((y1 - y0) / vcell)) * vcell, o = off * cell;
    const W = w => Math.max(1, Math.round(w / cell)) * cell, wx = W(x1 - x0), wz = W(z1 - z0);
    const rec = this.rec ? this.rec.solid(this, x0, y0, z0, x1, y1, z1) : null;
    if (!skip.includes('f')) this.face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], o, 0, o + wx, H, [0, 0, 1], s);
    if (!skip.includes('b')) this.face([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], o + cell, 0, o + cell + wx, H, [0, 0, -1], s);
    if (!skip.includes('r')) this.face([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], o + 2 * cell, 0, o + 2 * cell + wz, H, [1, 0, 0], s);
    if (!skip.includes('l')) this.face([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], o + 3 * cell, 0, o + 3 * cell + wz, H, [-1, 0, 0], s);
    if (rec) this.rec.close();
    return this;
  }
  // a window pane with its own room behind it; corners counter-clockwise from bottom left
  pane(a, b, c, d, n) {
    const w = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 10) * 2, h = Math.round(Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) * 10) * 2;
    return this.card(a, b, c, d, [w, h + 1, w + 1, h], n);
  }
  paneF(x0, y0, x1, y1, z) { return this.pane([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1]); }
  // box with chamfered edges, so silhouettes and highlights catch like real joinery
  bevel(x0, y0, z0, x1, y1, z1, e = 0.03, skip = '') {
    e = Math.min(e, (x1 - x0) / 2.01, (y1 - y0) / 2.01, (z1 - z0) / 2.01);
    if (e < 0.004 || Mesh.flat || (this.rec && FINISH[this.mat].cut)) return this.box(x0, y0, z0, x1, y1, z1, skip); // deep relief carves its own edges
    const rec = this.rec ? this.rec.solid(this, x0, y0, z0, x1, y1, z1, e) : null;
    const lo = [x0, y0, z0], hi = [x1, y1, z1], names = [['l', 'r'], ['d', 't'], ['b', 'f']];
    const P = (ax, s, u, su, v, sv, inset) => { const p = [0, 0, 0]; p[ax] = s > 0 ? hi[ax] : lo[ax]; p[u] = su > 0 ? hi[u] - inset : lo[u] + inset; p[v] = sv > 0 ? hi[v] - inset : lo[v] + inset; return p; };
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      if (skip.includes(names[ax][s > 0 ? 1 : 0])) continue;
      const u = (ax + 1) % 3, v = (ax + 2) % 3, n = [0, 0, 0]; n[ax] = s;
      const q = [P(ax, s, u, -1, v, -1, e), P(ax, s, u, 1, v, -1, e), P(ax, s, u, 1, v, 1, e), P(ax, s, u, -1, v, 1, e)];
      if (s < 0) q.reverse();
      this.quad(q[0], q[1], q[2], q[3], n);
    }
    for (let ax = 0; ax < 3; ax++) { // edges running along ax
      const u = (ax + 1) % 3, v = (ax + 2) % 3;
      for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        if (skip.includes(names[u][su > 0 ? 1 : 0]) || skip.includes(names[v][sv > 0 ? 1 : 0])) continue;
        const A = (t, onU) => { const p = [0, 0, 0]; p[ax] = t > 0 ? hi[ax] - e : lo[ax] + e; p[u] = su > 0 ? hi[u] - (onU ? 0 : e) : lo[u] + (onU ? 0 : e); p[v] = sv > 0 ? hi[v] - (onU ? e : 0) : lo[v] + (onU ? e : 0); return p; };
        const nu = [0, 0, 0], nv = [0, 0, 0]; nu[u] = su * 0.92; nu[v] = sv * 0.39; nv[v] = sv * 0.92; nv[u] = su * 0.39;
        const a = A(-1, 1), b = A(-1, 0), c = A(1, 0), d = A(1, 1);
        const i = this.v(...a, ...nu); this.v(...b, ...nv); this.v(...c, ...nv); this.v(...d, ...nu);
        if (su * sv > 0) this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); else this.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
      }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      if (skip.includes(sx > 0 ? 'r' : 'l') || skip.includes(sy > 0 ? 't' : 'd') || skip.includes(sz > 0 ? 'f' : 'b')) continue;
      const X = sx > 0 ? x1 : x0, Y = sy > 0 ? y1 : y0, Z = sz > 0 ? z1 : z0, n = [sx * 0.577, sy * 0.577, sz * 0.577];
      const a = [X, Y - sy * e, Z - sz * e], b = [X - sx * e, Y, Z - sz * e], c = [X - sx * e, Y - sy * e, Z];
      if (sx * sy * sz > 0) this.tri(a, b, c, n); else this.tri(a, c, b, n);
    }
    if (rec) this.rec.close();
    return this;
  }
  // smooth tube through points
  tube(pts, r0, r1 = r0, seg = 6) {
    const base = this.n, n = pts.length;
    let px = 0, py = 0, pz = 1, run = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      if (i === 0 && Math.abs(tz) > 0.9) { px = 1; pz = 0; }
      let ux = ty * pz - tz * py, uy = tz * px - tx * pz, uz = tx * py - ty * px; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      px = uy * tz - uz * ty; py = uz * tx - ux * tz; pz = ux * ty - uy * tx;
      const r = r0 + (r1 - r0) * (i / (n - 1));
      for (let j = 0; j <= seg; j++) { const t = (j / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = ux * c + px * s, ny = uy * c + py * s, nz = uz * c + pz * s; this.v(pts[i][0] + nx * r, pts[i][1] + ny * r, pts[i][2] + nz * r, nx, ny, nz); }
      if (i) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      if (this.rec) this.rec.round(this, base + i * (seg + 1), seg + 1, r, tx, ty, tz, j => [1 - j / seg, run, (r0 + r1) / 2]);
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + seg + 1; this.idx.push(a, b + 1, a + 1, a, b, b + 1); }
    return this;
  }
  // append another mesh under the current transform
  add(o) {
    const base = this.n, keep = [this.col, this.mat, this.em, this.aux, this.bone];
    for (let i = 0; i < o.n; i++) {
      const f = i * 6, q = i * 24;
      this.col = [o.u8[q + 16], o.u8[q + 17], o.u8[q + 18]]; this.mat = o.u8[q + 20]; this.em = o.u8[q + 21] / 50; this.aux = o.u8[q + 22]; this.bone = o.u8[q + 23];
      const k = this.v(o.f[f], o.f[f + 1], o.f[f + 2], o.i8[q + 12] / 127, o.i8[q + 13] / 127, o.i8[q + 14] / 127, o.u8[q + 19] / 255);
      this.i8[k * 24 + 15] = o.i8[q + 15];
      if (o.uv) { if (!this.uv) this.uv = new Float32Array(this.cap * 2); this.uv[k * 2] = o.uv[i * 2]; this.uv[k * 2 + 1] = o.uv[i * 2 + 1]; }
    }
    for (const i of o.idx) this.idx.push(base + i);
    [this.col, this.mat, this.em, this.aux, this.bone] = keep;
    return this;
  }
  // quad a b c d counter-clockwise seen from the front
  quad(a, b, c, d, n, sh) {
    if (!n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; }
    const i = this.v(a[0], a[1], a[2], n[0], n[1], n[2], sh ? sh[0] : 1);
    this.v(b[0], b[1], b[2], n[0], n[1], n[2], sh ? sh[1] : 1); this.v(c[0], c[1], c[2], n[0], n[1], n[2], sh ? sh[2] : 1); this.v(d[0], d[1], d[2], n[0], n[1], n[2], sh ? sh[3] : 1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    if (this.rec) this.rec.face(this, i, 4, i, i + 1, i + 2, i + 3);
  }
  tri(a, b, c, n) {
    if (!n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; }
    const i = this.v(a[0], a[1], a[2], n[0], n[1], n[2]); this.v(b[0], b[1], b[2], n[0], n[1], n[2]); this.v(c[0], c[1], c[2], n[0], n[1], n[2]);
    this.idx.push(i, i + 1, i + 2);
    if (this.rec) this.rec.face(this, i, 3, i, i + 1, i + 2, -1);
  }
  // axis box. skip: string of faces to omit (f b l r t d). lo = shade at the bottom edge.
  box(x0, y0, z0, x1, y1, z1, skip = '', lo = 1) {
    const s = lo === 1 ? null : [lo, lo, 1, 1], rec = this.rec ? this.rec.solid(this, x0, y0, z0, x1, y1, z1) : null;
    if (!skip.includes('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], s);
    if (!skip.includes('b')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], s);
    if (!skip.includes('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], s);
    if (!skip.includes('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], s);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
    if (!skip.includes('d')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], lo === 1 ? null : [lo, lo, lo, lo]);
    if (rec) this.rec.close();
    return this;
  }
  // centred box
  cbox(x, y, z, w, h, d, skip) { return this.box(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, skip); }
  // front-facing rectangle
  rect(x0, y0, x1, y1, z, sh) { this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], sh); return this; }
  top(x0, z0, x1, z1, y, sh) { this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], sh); return this; }
  // subdivided front rect so baked AO has somewhere to live
  grid(x0, y0, x1, y1, z, step = 2) {
    const nx = Math.max(1, Math.ceil((x1 - x0) / step)), ny = Math.max(1, Math.ceil((y1 - y0) / step)), base = this.n;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) this.v(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, z, 0, 0, 1);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i; this.idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
    if (this.rec) this.rec.face(this, base, this.n - base, base, base + nx, base + (ny + 1) * (nx + 1) - 1, base + ny * (nx + 1));
    return this;
  }
  // subdivided quad from origin o along edges u and v (u x v faces out)
  patch(o, u, v, step = 1, uv) {
    const lu = Math.hypot(...u), lv = Math.hypot(...v), nu = Math.max(1, Math.ceil(lu / step)), nv = Math.max(1, Math.ceil(lv / step)), base = this.n;
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu, b = j / nv, k = this.v(o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b, n[0], n[1], n[2]);
      if (uv) { if (!this.uv) this.uv = new Float32Array(this.cap * 2); this.uv[k * 2] = uv[0] + (uv[2] - uv[0]) * a; this.uv[k * 2 + 1] = uv[1] + (uv[3] - uv[1]) * b; }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i; this.idx.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); }
    if (this.rec) this.rec.face(this, base, this.n - base, base, base + nu, base + (nv + 1) * (nu + 1) - 1, base + nv * (nu + 1));
    return this;
  }
  // vertical (y-axis) tapered cylinder / prism
  cyl(x, y0, z, r0, r1, h, seg = 8, caps = true, flat = false, sz = 1) {
    const sl = (r0 - r1) / h;
    if (flat) {
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
        const p = (t, r, y) => [x + Math.cos(t) * r, y, z - Math.sin(t) * r * sz];
        if (r1 > 0) this.quad(p(a, r0, y0), p(b, r0, y0), p(b, r1, y0 + h), p(a, r1, y0 + h)); else this.tri(p(a, r0, y0), p(b, r0, y0), [x, y0 + h, z]);
      }
    } else {
      const base = this.n, l = Math.hypot(1, sl);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = -Math.sin(a);
        this.v(x + c * r0, y0, z + s * r0 * sz, c / l, sl / l, s / l); this.v(x + c * r1, y0 + h, z + s * r1 * sz, c / l, sl / l, s / l);
      }
      for (let i = 0; i < seg; i++) { const k = base + i * 2; this.idx.push(k, k + 2, k + 3, k, k + 3, k + 1); }
      if (this.rec && r1 > 0) this.rec.round(this, base, this.n - base, (r0 + r1) / 2, 0, 1, 0, j => [(j >> 1) / seg, y0 + (j & 1) * h, (r0 + r1) / 2]);
    }
    if (caps) {
      if (r1 > 0) { const c = this.v(x, y0 + h, z, 0, 1, 0); for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; this.v(x + Math.cos(a) * r1, y0 + h, z - Math.sin(a) * r1 * sz, 0, 1, 0); } for (let i = 0; i < seg; i++) this.idx.push(c, c + 1 + i, c + 2 + i); }
      if (caps === 2 && r0 > 0) { const c = this.v(x, y0, z, 0, -1, 0); for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; this.v(x + Math.cos(a) * r0, y0, z - Math.sin(a) * r0 * sz, 0, -1, 0); } for (let i = 0; i < seg; i++) this.idx.push(c, c + 2 + i, c + 1 + i); }
    }
    return this;
  }
  ball(x, y, z, rx, ry = rx, rz = rx, seg = 8, rings = 6, flat = false) {
    const P = (i, j) => { const a = (i / seg) * Math.PI * 2, b = (j / rings) * Math.PI - Math.PI / 2; return [Math.cos(b) * Math.cos(a), Math.sin(b), -Math.cos(b) * Math.sin(a)]; };
    if (flat) {
      for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
        const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)].map(p => [x + p[0] * rx, y + p[1] * ry, z + p[2] * rz]);
        if (j === 0) this.tri(q[0], q[2], q[3]); else if (j === rings - 1) this.tri(q[0], q[1], q[2]); else this.quad(...q);
      }
      return this;
    }
    const base = this.n;
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const p = P(i, j); this.v(x + p[0] * rx, y + p[1] * ry, z + p[2] * rz, p[0], p[1], p[2]); }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i; this.idx.push(a, a + 1, a + seg + 2, a, a + seg + 2, a + seg + 1); }
    if (this.rec) this.rec.round(this, base, this.n - base, Math.min(rx, ry, rz), 0, 0, 0);
    return this;
  }
  // extrude a convex-ish CCW polygon in xy from z0 to z1
  prism(pts, z0, z1, caps = true) {
    const n = pts.length;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; this.quad([a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]); }
    if (caps) for (let i = 1; i < n - 1; i++) {
      this.tri([pts[0][0], pts[0][1], z1], [pts[i][0], pts[i][1], z1], [pts[i + 1][0], pts[i + 1][1], z1], [0, 0, 1]);
      if (caps !== 'f') this.tri([pts[0][0], pts[0][1], z0], [pts[i + 1][0], pts[i + 1][1], z0], [pts[i][0], pts[i][1], z0], [0, 0, -1]);
    }
    return this;
  }
  // a beam between two points with square section
  beam(a, b, w, d = w) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1;
    const y = [dx / L, dy / L, dz / L];
    let r = Math.abs(y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let x = [y[1] * r[2] - y[2] * r[1], y[2] * r[0] - y[0] * r[2], y[0] * r[1] - y[1] * r[0]]; const xl = Math.hypot(...x); x = x.map(v => v / xl);
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    this.push([x[0], y[0], z[0], a[0], x[1], y[1], z[1], a[1], x[2], y[2], z[2], a[2]]);
    this.box(-w / 2, 0, -d / 2, w / 2, L, d / 2);
    return this.pop();
  }
  // lathe around y: profile [[r, y], ...] bottom to top
  lathe(x, y, z, prof, seg = 10, sz = 1) {
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1];
      const base = this.n;
      const nrm = j => { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(prof.length - 1, j + 1)]; const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
      const n0 = nrm(k), n1 = nrm(k + 1);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = -Math.sin(a);
        this.v(x + c * r0, y + y0, z + s * r0 * sz, c * n0[0], n0[1], s * n0[0]);
        this.v(x + c * r1, y + y1, z + s * r1 * sz, c * n1[0], n1[1], s * n1[0]);
      }
      for (let i = 0; i < seg; i++) { const q = base + i * 2; this.idx.push(q, q + 2, q + 3, q, q + 3, q + 1); }
      if (this.rec && y1 - y0 > Math.abs(r1 - r0)) this.rec.round(this, base, this.n - base, (r0 + r1) / 2, 0, 1, 0, j => [(j >> 1) / seg, y + (j & 1 ? y1 : y0), Math.max(...prof.map(q => q[0])) * 0.8]);
    }
    return this;
  }
}

export function xf(x, y, z, ry = 0, rz = 0, rx = 0, s = 1, sy = s, sz = s) {
  // R = Ry * Rz * Rx
  const cy = Math.cos(ry), sy_ = Math.sin(ry), cz = Math.cos(rz), sz_ = Math.sin(rz), cx = Math.cos(rx), sx = Math.sin(rx);
  // Rz*Rx
  const a = [cz, -sz_ * cx, sz_ * sx, sz_, cz * cx, -cz * sx, 0, sx, cx];
  const r = [cy * a[0] + sy_ * a[6], cy * a[1] + sy_ * a[7], cy * a[2] + sy_ * a[8], a[3], a[4], a[5], -sy_ * a[0] + cy * a[6], -sy_ * a[1] + cy * a[7], -sy_ * a[2] + cy * a[8]];
  return [r[0] * s, r[1] * sy, r[2] * sz, x, r[3] * s, r[4] * sy, r[5] * sz, y, r[6] * s, r[7] * sy, r[8] * sz, z];
}
export function mul34(a, b, o = new Array(12)) {
  for (let i = 0; i < 12; i += 4) {
    o[i] = a[i] * b[0] + a[i + 1] * b[4] + a[i + 2] * b[8];
    o[i + 1] = a[i] * b[1] + a[i + 1] * b[5] + a[i + 2] * b[9];
    o[i + 2] = a[i] * b[2] + a[i + 1] * b[6] + a[i + 2] * b[10];
    o[i + 3] = a[i] * b[3] + a[i + 1] * b[7] + a[i + 2] * b[11] + a[i + 3];
  }
  return o;
}
