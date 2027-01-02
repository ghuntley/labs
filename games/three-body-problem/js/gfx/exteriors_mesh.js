// A growable triangle soup with one extra vec4 per vertex, used for plants, terrain and modelled landmarks.
import * as THREE from './three.js';

export class Soup {
  constructor(extra = 'aX') { this.p = []; this.n = []; this.u = []; this.c = []; this.x = []; this.i = []; this.k = 0; this.extra = extra; }
  v(x, y, z, nx, ny, nz, u, v, r, g, b, a0 = 0, a1 = 0, a2 = 0, a3 = 0) {
    const l = Math.hypot(nx, ny, nz) || 1;
    this.p.push(x, y, z); this.n.push(nx / l, ny / l, nz / l); this.u.push(u, v); this.c.push(r, g, b); this.x.push(a0, a1, a2, a3);
    return this.k++;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // Append another soup, turned by ry about y, scaled and moved.
  stamp(s, x, y, z, ry = 0, sc = 1, sy = sc, tint = null, xf = null) {
    const co = Math.cos(ry), si = Math.sin(ry), base = this.k, P = s.p, N = s.n, C = s.c, X = s.x;
    const tr = tint ? tint[0] : 1, tg = tint ? tint[1] : 1, tb = tint ? tint[2] : 1;
    for (let i = 0; i < s.k; i++) {
      const j = i * 3, px = P[j] * sc, pz = P[j + 2] * sc;
      this.p.push(x + px * co + pz * si, y + P[j + 1] * sy, z - px * si + pz * co);
      this.n.push(N[j] * co + N[j + 2] * si, N[j + 1], -N[j] * si + N[j + 2] * co);
      this.u.push(s.u[i * 2], s.u[i * 2 + 1]);
      this.c.push(C[j] * tr, C[j + 1] * tg, C[j + 2] * tb);
      const q = i * 4;
      if (xf) xf(this.x, X[q], X[q + 1], X[q + 2], X[q + 3]); else this.x.push(X[q], X[q + 1], X[q + 2], X[q + 3]);
    }
    for (let i = 0; i < s.i.length; i++) this.i.push(base + s.i[i]);
    this.k += s.k;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.extra) g.setAttribute(this.extra, new THREE.Float32BufferAttribute(this.x, 4));
    g.setIndex(this.k > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  mesh(mat, { name = '', cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(this.geo(), mat); m.name = name; m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}

// A tapered tube along a polyline. rad(t) gives the radius; col(t, a) the colour; tile is metres per texture repeat.
export function tube(s, pts, rad, { n = 6, tile = 1.5, col = () => [1, 1, 1], ext = () => [0, 0, 0, 0], bump = null, cap = false, around = 0 } = {}) {
  const L = pts.length, base = s.k; let len = 0; const acc = [0];
  for (let i = 1; i < L; i++) { len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); acc.push(len); }
  const r0 = rad(0), reps = around || Math.max(1, Math.round(r0 * 6.283 / tile)), vs = around || r0 * 6.283 / tile > 0.7 ? reps / (r0 * 6.283) : 1 / tile;
  let ux = 1, uy = 0, uz = 0;
  for (let i = 0; i < L; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(L - 1, i + 1)], p = pts[i], t = acc[i] / (len || 1);
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    if (i === 0 && Math.abs(tx) > 0.9) { ux = 0; uz = 1; }
    const d = ux * tx + uy * ty + uz * tz; ux -= tx * d; uy -= ty * d; uz -= tz * d; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const wx = ty * uz - tz * uy, wy = tz * ux - tx * uz, wz = tx * uy - ty * ux, r = rad(t), e = ext(t, p);
    for (let j = 0; j <= n; j++) {
      const an = j / n * 6.2832, c = Math.cos(an), sn = Math.sin(an), nx = ux * c + wx * sn, ny = uy * c + wy * sn, nz = uz * c + wz * sn;
      const rr = bump ? r * bump(t, an, acc[i]) : r, cc = col(t, an, p);
      s.v(p[0] + nx * rr, p[1] + ny * rr, p[2] + nz * rr, nx, ny, nz, j / n * reps, -acc[i] * vs, cc[0], cc[1], cc[2], e[0], e[1], e[2], e[3]);
    }
    if (i) for (let j = 0; j < n; j++) { const q = base + (i - 1) * (n + 1) + j; s.quad(q, q + 1, q + n + 2, q + n + 1); }
  }
  if (cap) {
    const p = pts[L - 1], a = pts[L - 2], cc = col(1, 0, p), e = ext(1, p), c = s.v(p[0], p[1], p[2], p[0] - a[0], p[1] - a[1], p[2] - a[2], 0.5, 0.5, cc[0], cc[1], cc[2], e[0], e[1], e[2], e[3]);
    const q = base + (L - 1) * (n + 1); for (let j = 0; j < n; j++) s.tri(q + j, q + j + 1, c);
  }
}
