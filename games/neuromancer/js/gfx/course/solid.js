// Builds the geometry of data constructs. Every face knows its own extent in metres, so that
// the shader can draw edges, bevels and circuitry at a constant scale.
import * as THREE from '../three.js';

export class Solid {
  constructor() { this.P = []; this.N = []; this.F = []; this.A = []; this.I = []; this.n = 0; this.ao = 1; this.em = 0; this.id = 0; this.M = null; this.stack = []; }
  // Run f under a transform.
  at(x, y, z, ry, f, rx = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
    const old = this.M; this.M = old ? old.clone().multiply(m) : m; f(this); this.M = old; return this;
  }
  set(ao = 1, em = 0, id = this.id) { this.ao = ao; this.em = em; this.id = id; return this; }
  v(p, n, u, w, W, H, ao = this.ao) {
    if (this.M) { _p.set(p[0], p[1], p[2]).applyMatrix4(this.M); _n.set(n[0], n[1], n[2]).transformDirection(this.M); this.P.push(_p.x, _p.y, _p.z); this.N.push(_n.x, _n.y, _n.z); }
    else { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); }
    this.F.push(u, w, W, H); this.A.push(ao, this.em, this.id); return this.n++;
  }
  // Quad a-b-c-d counter-clockwise seen from the front; a->b is u, a->d is v.
  quad(a, b, c, d, ao0 = this.ao, ao1 = this.ao, open = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; const n = [nx / l, ny / l, nz / l];
    let W = Math.hypot(ux, uy, uz), H = Math.hypot(vx, vy, vz), o = 0;
    if (open) { o = 1000; }
    const i = this.v(a, n, o, o, W + 2 * o, H + 2 * o, ao0); this.v(b, n, W + o, o, W + 2 * o, H + 2 * o, ao0); this.v(c, n, W + o, H + o, W + 2 * o, H + 2 * o, ao1); this.v(d, n, o, H + o, W + 2 * o, H + 2 * o, ao1);
    this.I.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  tri(a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1, n = [nx / l, ny / l, nz / l];
    const W = Math.hypot(ux, uy, uz), H = l / (W || 1);
    // barycentric-like coordinates folded so that all three sides read as edges
    const i = this.v(a, n, 0, 0, W, -H); this.v(b, n, 1, 0, W, -H); this.v(c, n, 0, 1, W, -H); this.I.push(i, i + 1, i + 2); return this;
  }
  // Box standing on y, centred in x and z. skip: any of 'b' bottom, 't' top.
  box(x, y, z, w, h, d, skip = 'b', ao0 = this.ao, ao1 = this.ao) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], ao0, ao1); this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], ao0, ao1);
    this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], ao0, ao1); this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], ao0, ao1);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], ao1, ao1);
    if (!skip.includes('b')) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], ao0, ao0);
    return this;
  }
  // Tapered prism: n sides from radius r0 at y to r1 at y+h.
  prism(x, y, z, r0, r1, h, n = 6, a0 = 0, cap = true, ao0 = this.ao, ao1 = this.ao, sz = 1) {
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * 6.283185, b = a0 + (i + 1) / n * 6.283185;
      const p = (t, r, yy) => [x + Math.sin(t) * r, yy, z + Math.cos(t) * r * sz];
      if (r1 < 1e-3) this.tri(p(a, r0, y), p(b, r0, y), [x, y + h, z]);
      else if (r0 < 1e-3) this.tri(p(b, r1, y + h), p(a, r1, y + h), [x, y, z]);
      else this.quad(p(a, r0, y), p(b, r0, y), p(b, r1, y + h), p(a, r1, y + h), ao0, ao1);
      if (cap && r1 >= 1e-3) { const e = this.em; this.tri([x, y + h, z], p(a, r1, y + h), p(b, r1, y + h)); this.em = e; }
    }
    return this;
  }
  // Smooth surface of revolution from [(r, y)].
  lathe(prof, n = 24, x = 0, y = 0, z = 0, a0 = 0, a1 = 6.283185) {
    const base = this.n; let L = 0; const acc = [0]; for (let j = 1; j < prof.length; j++) acc.push(L += Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]));
    const R = Math.max(...prof.map(p => p[0])), W = R * (a1 - a0);
    for (let j = 0; j < prof.length; j++) {
      const p0 = prof[Math.max(0, j - 1)], p1 = prof[Math.min(prof.length - 1, j + 1)]; let dr = p1[0] - p0[0], dy = p1[1] - p0[1]; const l = Math.hypot(dr, dy) || 1; dr /= l; dy /= l;
      for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n, s = Math.sin(t), c = Math.cos(t); this.v([x + s * prof[j][0], y + prof[j][1], z + c * prof[j][0]], [s * dy, -dr, c * dy], 1000 + W * i / n, acc[j] + (a1 - a0 > 6.28 ? 1000 : 0), W + 2000, L + (a1 - a0 > 6.28 ? 2000 : 0)); }
    }
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + n + 1; this.I.push(a, a + 1, b + 1, a, b + 1, b); }
    return this;
  }
  ball(x, y, z, r, n = 24, m = 16) { const p = []; for (let j = 0; j <= m; j++) { const t = -Math.PI / 2 + Math.PI * j / m; p.push([Math.max(0, Math.cos(t) * r), Math.sin(t) * r]); } return this.lathe(p, n, x, y, z); }
  // Sweep a rectangular section along a path in the xy plane (an arch), depth along z.
  sweep(path, w, d, closed = false) {
    const n = path.length; let L = 0; const tot = path.reduce((s, p, i) => i ? s + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0, 0);
    const ring = i => { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const k = path[i][2] ?? 1, nx = -ty * w / 2 * k, ny = tx * w / 2 * k, [x, y] = path[i], h = d / 2 * k;
      return { c: [[x + nx, y + ny, h], [x - nx, y - ny, h], [x - nx, y - ny, -h], [x + nx, y + ny, -h]], n: [[0, 0, 1], [-(-ty), -tx, 0], [0, 0, -1], [-ty, tx, 0]] }; };
    const rings = path.map((_, i) => ring(i)), acc = [0]; for (let i = 1; i < n; i++) acc.push(L += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    for (let s = 0; s < 4; s++) {
      const base = this.n, W = s % 2 ? d : w;
      for (let i = 0; i < n; i++) { const R = rings[i]; this.v(R.c[s], R.n[s], 0, acc[i], W, tot); this.v(R.c[(s + 1) % 4], R.n[s], W, acc[i], W, tot); }
      for (let i = 0; i < n - 1; i++) { const a = base + i * 2; this.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    return this;
  }
  // Flat-shaded copy of any three.js geometry.
  geo(g, m) {
    const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, v = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < p.count; i += 3) { for (let k = 0; k < 3; k++) { v[k].fromBufferAttribute(p, i + k); if (m) v[k].applyMatrix4(m); } this.tri(v[0].toArray(), v[1].toArray(), v[2].toArray()); }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('aF', new THREE.Float32BufferAttribute(this.F, 4)); g.setAttribute('aA', new THREE.Float32BufferAttribute(this.A, 3));
    g.setIndex(this.I); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
const _p = new THREE.Vector3(), _n = new THREE.Vector3();
