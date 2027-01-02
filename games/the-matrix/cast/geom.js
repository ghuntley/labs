// Small procedural modelling kit producing merged, vertex-coloured geometry.
// With `bevel` set, hard edges of boxes, cylinders and turned profiles are rounded off, and every vertex
// records in aCol.a how close it lies to an exposed edge, where handling wears the finish.
import * as THREE from '../vendor/three.module.min.js';
import { fixNormals } from './kit.js';

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();

export class Model {
  /** o.bevel: largest rounding of hard edges in metres; 0 leaves them sharp. o.wear: share of wear this model takes. */
  constructor(o = {}) { this.P = []; this.N = []; this.C = []; this.M = []; this.I = []; this.stack = [new THREE.Matrix4()]; this.bevel = o.bevel || 0; this.wear = o.wear ?? 1; }
  get top() { return this.stack[this.stack.length - 1]; }
  push(p = [0, 0, 0], r = [0, 0, 0], s = 1) { const m = new THREE.Matrix4().compose(_v.fromArray(p), _q.setFromEuler(_e.set(r[0], r[1], r[2], r[3] || 'XYZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.fromArray(s)); this.stack.push(this.top.clone().multiply(m)); return this; }
  pop() { this.stack.pop(); return this; }
  /** mat: [color, rough=0.5, metal=0, emit=0, coat=0]. edge: constant edge exposure when the geometry brings none. */
  add(g, mat, p = [0, 0, 0], r = [0, 0, 0], s = 1, edge = 0) {
    if (!Array.isArray(mat)) mat = [mat];
    r ||= [0, 0, 0]; p ||= [0, 0, 0];
    _m.compose(_v.fromArray(p), _q.setFromEuler(_e.set(r[0], r[1], r[2], r[3] || 'XYZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.fromArray(s)).premultiply(this.top);
    _n.getNormalMatrix(_m); _c.set(mat[0]);
    const P = g.attributes.position, N = g.attributes.normal, E = g.userData.edge, o = this.P.length / 3, flip = _m.determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m); this.P.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); this.N.push(_v.x, _v.y, _v.z);
      this.C.push(_c.r, _c.g, _c.b, E ? E[i] : edge); this.M.push(mat[1] ?? 0.5, mat[2] ?? 0, mat[3] ?? 0, mat[4] ?? 0);
    }
    const idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
    for (let i = 0; i < idx.length; i += 3) flip ? this.I.push(o + idx[i], o + idx[i + 2], o + idx[i + 1]) : this.I.push(o + idx[i], o + idx[i + 1], o + idx[i + 2]);
    g.dispose(); return this;
  }
  box(w, h, d, mat, p, r, rad = 0) {
    const least = Math.min(w, h, d), small = Math.max(w, h, d) < 0.03;
    if (this.bevel && !rad && least >= 0.0015) return this.add(rbox(w, h, d, Math.min(this.bevel, least * 0.3), 1, !small), mat, p, r);
    return this.add(rad ? rbox(w, h, d, rad, small || !this.bevel && rad < 0.004 ? 1 : 2, !!this.bevel && !small) : new THREE.BoxGeometry(w, h, d), mat, p, r);
  }
  cyl(r0, r1, h, mat, p, r, seg = 16, open = false) {
    const least = Math.min(r0, r1, h / 2);
    if (this.bevel && !open && least >= 0.001) {
      const b = Math.min(this.bevel, least * 0.35), y = h / 2;
      return this.add(turned([[0, -y], [r1, -y], [r0, y], [0, y]], b, seg), mat, p, r);
    }
    return this.add(new THREE.CylinderGeometry(r0, r1, h, seg, 1, open), mat, p, r);
  }
  ball(rad, mat, p, s = 1, seg = 16) { return this.add(new THREE.SphereGeometry(rad, seg, Math.max(6, seg >> 1)), mat, p, [0, 0, 0], s, 0.15); }
  torus(R, t, mat, p, r, arc = Math.PI * 2, seg = 24) { return this.add(new THREE.TorusGeometry(R, t, 8, seg, arc), mat, p, r, 1, 0.3); }
  lathe(prof, mat, p, r, seg = 20) { return this.add(this.bevel ? turned(prof, this.bevel, seg) : new THREE.LatheGeometry(prof.map(a => new THREE.Vector2(a[0], a[1])), seg), mat, p, r); }
  tube(pts, rad, mat, seg = 16, rs = 6, closed = false) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(a => (a.isVector3 ? a : new THREE.Vector3(...a))), closed), seg, rad, rs, closed), mat, 0, 0, 1, 0.2); }
  /** Extrude a 2D outline (x,y) along z, centred. */
  ext(pts, depth, mat, p, r, bevel = 0.001) {
    const sh = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(a => new THREE.Vector2(a[0], a[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, -depth / 2);
    const N = g.attributes.normal; g.userData.edge = Array.from({ length: N.count }, (_, i) => (Math.abs(N.getZ(i)) > 0.98 ? 0 : 0.6));
    return this.add(g, mat, p, r);
  }
  get empty() { return !this.I.length; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.C, 4)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.M, 4));
    // these models have no texture coordinates; u carries the share of wear
    const uv = new Float32Array(this.P.length / 3 * 2); for (let i = 0; i < uv.length; i += 2) uv[i] = this.wear;
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(this.I); fixNormals(g); g.computeBoundingSphere(); return g;
  }
}

function mesh(P, N, I, E) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setIndex(I); g.userData.edge = E; return g;
}

/** A box with rounded edges. `seg` steps per quarter round. `band` adds a ring inside each face that confines edge wear. */
export function rbox(w, h, d, r, seg = 2, band = true) {
  r = Math.min(r, w / 2, h / 2, d / 2) * 0.999;
  const half = [w / 2 - r, h / 2 - r, d / 2 - r], P = [], N = [], I = [], E = [];
  // wear gathers on the crest of the round; on a broad round it dies out before the flat
  const foot = band ? Math.max(0.15, 0.75 - r * 80) : 0.3;
  const stops = a => { // [side, offset of the core, lean of the normal, edge]
    const s = [], inset = band ? Math.min(Math.max(r, 0.002), 0.006, half[a] * 0.6) : 0, round = [];
    for (let k = seg; k >= 0; k--) round.push([Math.tan((k / seg) * Math.PI / 4), k === seg ? 1 : foot + (1 - foot) * (k / seg) * 0.6]);
    for (const [t, e] of round) s.push([-1, 0, -t, e]);
    if (inset > 1e-4) s.push([-1, inset, 0, 0], [1, -inset, 0, 0]);
    for (const [t, e] of round.reverse()) s.push([1, 0, t, e]);
    return s;
  };
  const S = [0, 1, 2].map(stops);
  for (let a = 0; a < 3; a++) for (const sg of [1, -1]) {
    const b = (a + 1) % 3, c = (a + 2) % 3, o = P.length / 3, nb = S[b].length, nc = S[c].length;
    for (let j = 0; j < nc; j++) for (let i = 0; i < nb; i++) {
      const u = S[b][i], v = S[c][j], n = [0, 0, 0], q = [0, 0, 0];
      n[a] = sg; n[b] = u[2]; n[c] = v[2]; const l = Math.hypot(...n);
      q[a] = sg * half[a]; q[b] = u[0] * half[b] + u[1]; q[c] = v[0] * half[c] + v[1];
      for (let k = 0; k < 3; k++) { P.push(q[k] + (n[k] / l) * r); N.push(n[k] / l); }
      E.push(Math.max(u[3], v[3]));
    }
    for (let j = 0; j < nc - 1; j++) for (let i = 0; i < nb - 1; i++) {
      const p0 = o + j * nb + i, p1 = p0 + 1, p2 = p0 + nb, p3 = p2 + 1;
      if (sg > 0) I.push(p0, p1, p3, p0, p3, p2); else I.push(p0, p3, p1, p0, p2, p3);
    }
  }
  return mesh(P, N, I, E);
}

/** A profile of [radius, y] points turned about Y, with its outward corners rounded by up to `b`. */
export function turned(prof, b, seg = 20) {
  const n = prof.length, dir = [], len = [];
  for (let i = 0; i < n - 1; i++) { const x = prof[i + 1][0] - prof[i][0], y = prof[i + 1][1] - prof[i][1], l = Math.hypot(x, y) || 1e-9; dir.push([x / l, y / l]); len.push(l); }
  const nrm = d => [d[1], -d[0]]; // outward for a profile running up the outside
  const rows = [], row = (x, y, nn, e) => rows.push([Math.max(0, x), y, nn[0], nn[1], e]);
  // how each corner is treated
  const cut = new Array(n).fill(0), sharp = new Array(n).fill(false);
  for (let i = 1; i < n - 1; i++) {
    const d0 = dir[i - 1], d1 = dir[i], turn = d0[0] * d1[1] - d0[1] * d1[0], cos = d0[0] * d1[0] + d0[1] * d1[1];
    if (turn > 0.6 && prof[i][0] > 1e-5) cut[i] = Math.min(b, len[i - 1] * 0.3, len[i] * 0.3);
    else if (cos < 0.6) sharp[i] = true;
  }
  const smoothN = i => { const a = nrm(dir[Math.max(0, i - 1)]), c = nrm(dir[Math.min(n - 2, i + 1)]), x = a[0] + c[0], y = a[1] + c[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  for (let i = 0; i < n - 1; i++) {
    const d = dir[i], nn = nrm(d), [x0, y0] = prof[i], [x1, y1] = prof[i + 1], c0 = cut[i], c1 = cut[i + 1];
    const free = len[i] - c0 - c1, inset = free > 0.006 ? Math.min(Math.max(b * 2, 0.002), free * 0.3) : 0;
    const at = (t, e, m = nn) => row(x0 + d[0] * t, y0 + d[1] * t, m, e);
    const flat0 = c0 > 0 || sharp[i], flat1 = c1 > 0 || sharp[i + 1];
    at(c0, c0 > 0 ? (inset ? 0.7 : 0.3) : 0, flat0 ? nn : smoothN(i));
    if (c0 > 0 && inset > 3e-4) at(c0 + inset, 0);
    if (c1 > 0 && inset > 3e-4) at(len[i] - c1 - inset, 0);
    at(len[i] - c1, c1 > 0 ? (inset ? 0.7 : 0.3) : 0, flat1 ? nn : smoothN(i + 1));
    if (c1 > 0) { // the middle of the round
      const m = smoothN(i + 1), e = dir[i + 1], k = 0.25 * c1;
      row(x1 - d[0] * k + e[0] * k, y1 - d[1] * k + e[1] * k, m, 1);
    }
  }
  const P = [], N = [], I = [], E = [], R = rows.length;
  for (let s = 0; s <= seg; s++) {
    const a = (s / seg) * Math.PI * 2, sn = Math.sin(a), cs = Math.cos(a);
    for (const [r, y, nr, ny, e] of rows) { P.push(r * sn, y, r * cs); N.push(nr * sn, ny, nr * cs); E.push(e); }
  }
  for (let s = 0; s < seg; s++) for (let j = 0; j < R - 1; j++) {
    const p = rows[j], q = rows[j + 1]; if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 1e-9) continue;
    const a0 = s * R + j, a1 = a0 + R; I.push(a0, a1, a0 + 1, a1, a1 + 1, a0 + 1);
  }
  return mesh(P, N, I, E);
}

/** Raw grid surface helper: fn(u,v)->[x,y,z]. */
export function surface(nu, nv, fn, closed = false) {
  const P = [], I = [], UV = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...fn(i / nu, j / nv)); UV.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
