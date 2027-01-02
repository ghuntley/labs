// Geometry for library materials. Every helper returns an indexed BufferGeometry with
//   position, normal, uv (metres), color (linear multiplier), edge, surf.
//
// edge  vec4  metres to the exposed convex edges lying toward -u, +u, -v, +v. FAR where there is none.
//             On round bodies x = -radius, y = 0, and z, w are the distances to the two ends along v.
// surf  vec4  x: deepest relief allowed (m)   y: 1 where relief may clip the silhouette
//             z: occlusion taken away (0 = open)   w: 1 marks geometry that carries these attributes
import * as THREE from '../vendor/three.js';

export const FAR = 1000;
export const MAXRELIEF = 0.12;
export const geoQuality = { bevel: 2, seg: 1 };

const _c = new THREE.Color();
const col3 = c => (c === undefined || c === null ? [1, 1, 1] : Array.isArray(c) ? c : (_c.set(c), [_c.r, _c.g, _c.b]));

class B {
  constructor(o = {}) { this.p = []; this.n = []; this.u = []; this.c = []; this.e = []; this.s = []; this.i = []; this.col = col3(o.color); this.occ = o.ao !== undefined ? 1 - o.ao : 0; this.k = 0; this.ou = o.offset?.[0] || 0; this.ov = o.offset?.[1] || 0; }
  v(x, y, z, nx, ny, nz, u, v, e, lim = MAXRELIEF, clip = 0) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u + this.ou, v + this.ov); this.c.push(this.col[0], this.col[1], this.col[2]);
    this.e.push(e[0], e[1], e[2], e[3]); this.s.push(lim, clip, this.occ, 1); return this.k++;
  }
  t(a, b, c) { this.i.push(a, b, c); }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // quad wound to face along its first normal
  qw(a, b, c, d) {
    const P = this.p, N = this.n;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const f = (uy * vz - uz * vy) * N[a * 3] + (uz * vx - ux * vz) * N[a * 3 + 1] + (ux * vy - uy * vx) * N[a * 3 + 2];
    if (f >= 0) this.q(a, b, c, d); else this.q(a, d, c, b);
  }
  tw(a, b, c) {
    const P = this.p, N = this.n;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const f = (uy * vz - uz * vy) * (N[a * 3] + N[b * 3]) + (uz * vx - ux * vz) * (N[a * 3 + 1] + N[b * 3 + 1]) + (ux * vy - uy * vx) * (N[a * 3 + 2] + N[b * 3 + 2]);
    if (f >= 0) this.t(a, b, c); else this.t(a, c, b);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('edge', new THREE.Float32BufferAttribute(this.e, 4));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.s, 4));
    g.setIndex(this.k > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}
const NONE = [FAR, FAR, FAR, FAR];

// Faces of a box: normal, u axis, v axis. v runs up the sides.
const FACES = [
  ['px', [1, 0, 0], [0, 0, -1], [0, 1, 0]], ['nx', [-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  ['py', [0, 1, 0], [1, 0, 0], [0, 0, -1]], ['ny', [0, -1, 0], [1, 0, 0], [0, 0, 1]],
  ['pz', [0, 0, 1], [1, 0, 0], [0, 1, 0]], ['nz', [0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];
const along = (a, h) => Math.abs(a[0]) * h[0] + Math.abs(a[1]) * h[1] + Math.abs(a[2]) * h[2];
const faceName = a => (a[0] ? (a[0] > 0 ? 'px' : 'nx') : a[1] ? (a[1] > 0 ? 'py' : 'ny') : a[2] > 0 ? 'pz' : 'nz');
const ALIAS = { right: 'px', left: 'nx', top: 'py', bottom: 'ny', front: 'pz', back: 'nz', '+x': 'px', '-x': 'nx', '+y': 'py', '-y': 'ny', '+z': 'pz', '-z': 'nz' };
const names = l => new Set((l ? [].concat(l) : []).map(n => ALIAS[n] || n));

// Centred box. o: bevel (m), seg, skip (faces left out), joined (faces whose edges are not exposed),
// inside (faces inward, for rooms), base (origin at the bottom), color, ao, offset [u, v], clip, relief.
export function box(w, h, d, o = {}) {
  const b = new B(o), H = [w / 2, h / 2, d / 2], oy = o.base ? h / 2 : 0;
  const skip = names(o.skip), joined = names(o.joined);
  const thin = Math.min(w, h, d);
  const given = typeof o.bevel === 'number';
  let r = o.inside || o.bevel === false ? 0 : given ? o.bevel : Math.min(0.012, thin * 0.12);
  if (!geoQuality.bevel) r = 0;
  r = Math.max(0, Math.min(r, thin * 0.45));
  const seg = r > 0 ? Math.max(1, o.seg ?? (geoQuality.bevel > 1 && r > 0.008 ? 2 : 1)) : 0;
  const lim = o.relief ?? Math.max(0.0005, Math.min(MAXRELIEF, thin * 0.3));
  const clip = o.inside || o.clip === false || r > 0 ? 0 : 1;
  const cuts = o.cuts || 1;
  for (const [name, N, U, V] of FACES) {
    if (skip.has(name)) continue;
    const hu = along(U, H), hv = along(V, H), hn = along(N, H);
    const ex = [!o.inside && !joined.has(faceName(U.map(x => -x))), !o.inside && !joined.has(faceName(U)), !o.inside && !joined.has(faceName(V.map(x => -x))), !o.inside && !joined.has(faceName(V))];
    // sample positions across the face, including the rounded rim
    const axis = (hh, lo, hi) => {
      const a = [];
      const rl = lo ? r : 0, rh = hi ? r : 0;
      if (rl) for (let i = seg; i >= 1; i--) a.push([-hh + rl, -i / seg]);
      for (let i = 0; i <= cuts; i++) a.push([-hh + rl + (2 * hh - rl - rh) * i / cuts, 0]);
      if (rh) for (let i = 1; i <= seg; i++) a.push([hh - rh, i / seg]);
      return a;
    };
    const A = axis(hu, ex[0], ex[1]), C = axis(hv, ex[2], ex[3]);
    const start = b.k;
    const uo = name === 'px' || name === 'nx' ? 0.37 : name[1] === 'y' ? 0.71 : 0;
    for (const [cv, tv] of C) for (const [cu, tu] of A) {
      // rounded corner: direction on the unit cube corner
      let du = tu, dv = tv, dn = 1;
      if (tu || tv) { const au = Math.tan(tu * Math.PI / 4), av = Math.tan(tv * Math.PI / 4), l = Math.hypot(au, av, 1); du = au / l; dv = av / l; dn = 1 / l; }
      else dn = 0;
      const rr = tu || tv ? r : 0;
      const su = cu + du * rr, sv = cv + dv * rr, sn = tu || tv ? hn - r + dn * r : hn;
      const nu = tu || tv ? du : 0, nv = tu || tv ? dv : 0, nn = tu || tv ? dn : 1, sg = o.inside ? -1 : 1;
      const P3 = [0, 1, 2].map(i => N[i] * sn + U[i] * su + V[i] * sv);
      const N3 = [0, 1, 2].map(i => (N[i] * nn + U[i] * nu + V[i] * nv) * sg);
      // texture runs on over the rim
      const fu = cu + tu * r * 0.785, fv = cv + tv * r * 0.785;
      const e = [ex[0] ? Math.max(0, fu + hu - r * 0.215) : FAR, ex[1] ? Math.max(0, hu - r * 0.215 - fu) : FAR, ex[2] ? Math.max(0, fv + hv - r * 0.215) : FAR, ex[3] ? Math.max(0, hv - r * 0.215 - fv) : FAR];
      b.v(P3[0], P3[1] + oy, P3[2], N3[0], N3[1], N3[2], fu + hu + uo, fv + hv, e, lim, clip);
    }
    for (let j = 0; j < C.length - 1; j++) for (let i = 0; i < A.length - 1; i++) {
      const a = start + j * A.length + i;
      if (o.inside) b.q(a, a + A.length, a + A.length + 1, a + 1); else b.q(a, a + 1, a + A.length + 1, a + A.length);
    }
  }
  return b.build();
}

// Flat rectangle facing +Z (like THREE.PlaneGeometry), or +Y with o.ground.
// o.edges: true or [left, right, bottom, top] marks exposed edges. o.cuts: [nu, nv].
export function plane(w, h, o = {}) {
  const b = new B(o), [nu, nv] = Array.isArray(o.cuts) ? o.cuts : [o.cuts || 1, o.cuts || 1];
  const ex = o.edges === true ? [1, 1, 1, 1] : o.edges || [0, 0, 0, 0];
  const lim = o.relief ?? MAXRELIEF, clip = o.edges && o.clip !== false ? 1 : 0;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const x = w * i / nu, y = h * j / nv, e = [ex[0] ? x : FAR, ex[1] ? w - x : FAR, ex[2] ? y : FAR, ex[3] ? h - y : FAR];
    if (o.ground) b.v(x - w / 2, 0, h / 2 - y, 0, 1, 0, x, y, e, lim, clip); else b.v(x - w / 2, y - h / 2, 0, 0, 0, 1, x, y, e, lim, clip);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; b.q(a, a + 1, a + nu + 2, a + nu + 1); }
  return b.build();
}

const segs = (r, s) => s || Math.max(6, Math.round(Math.min(48, 10 + r * 60) * geoQuality.seg));

// Cylinder about Y, centred (o.base puts the origin at the bottom).
// cylinder(r, h, o) or cylinder(rTop, rBottom, h, o).
export function cylinder(r0, r1, h, o) {
  if (typeof h !== 'number') { o = h; h = r1; r1 = r0; }
  o = o || {};
  const b = new B(o), n = segs(Math.max(r0, r1), o.seg), y0 = o.base ? 0 : -h / 2, y1 = y0 + h;
  const rm = (r0 + r1) / 2, slope = (r1 - r0) / Math.max(h, 1e-6), nl = Math.hypot(1, slope);
  let bev = !geoQuality.bevel || o.bevel === false ? 0 : typeof o.bevel === 'number' ? Math.min(o.bevel, rm * 0.5, h * 0.4) : Math.min(0.008, rm * 0.1, h * 0.2);
  if (o.open || r0 <= 0 || r1 <= 0) bev = 0;
  const lim = o.relief ?? Math.min(MAXRELIEF, Math.min(r0 || r1, r1 || r0) * 0.2);
  const clip = o.clip === false || bev > 0.004 ? 0 : 1;
  const circ = Math.PI * 2 * rm, rows = o.cuts || 1;
  const ring = [];
  if (bev) ring.push([r1 - bev, y0, -0.7, 0]);
  for (let j = 0; j <= rows; j++) { const t = j / rows; ring.push([r1 + (r0 - r1) * t, y0 + bev + (h - 2 * bev) * t, 0, bev + (h - 2 * bev) * t]); }
  if (bev) ring.push([r0 - bev, y1, 0.7, h]);
  for (const [rr, y, tilt, v] of ring) for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let ny = slope / nl + tilt, nr = 1 / nl; const l = Math.hypot(ny, nr); ny /= l; nr /= l;
    const sg = o.inside ? -1 : 1;
    b.v(c * rr, y, -s * rr, c * nr * sg, ny * sg, -s * nr * sg, i / n * circ, v, o.inside ? NONE : [-Math.max(rr, 0.005), 0, v, h - v], lim, o.inside ? 0 : clip);
  }
  for (let j = 0; j < ring.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; if (o.inside) b.q(a, a + n + 1, a + n + 2, a + 1); else b.q(a, a + 1, a + n + 2, a + n + 1); }
  if (!o.open) for (const [rr, y, sg] of [[r0 - bev, y1, 1], [r1 - bev, y0, -1]]) {
    if (rr <= 1e-5 || (sg < 0 && o.noBottom)) continue;
    const cl = Math.min(lim, 0.01);
    const c0 = b.v(0, y, 0, 0, sg, 0, 0, 0, [rr, FAR, FAR, FAR], cl, 0), s0 = b.k;
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a) * rr, z = -Math.sin(a) * rr; b.v(x, y, z, 0, sg, 0, x, -z * sg, [0, FAR, FAR, FAR], cl, 0); }
    for (let i = 0; i < n; i++) b.tw(c0, s0 + i, s0 + i + 1);
  }
  return b.build();
}

// Turned profile about Y. points: [[r, y], ...] or Vector2s, from bottom to top.
export function lathe(points, o = {}) {
  const pts = points.map(p => (Array.isArray(p) ? p : [p.x, p.y]));
  const rmax = Math.max(...pts.map(p => p[0])), b = new B(o), n = segs(rmax, o.seg);
  const arc = o.arc ?? Math.PI * 2, crease = Math.cos(o.crease ?? 0.7);
  const sn = [];
  for (let i = 0; i < pts.length - 1; i++) { const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dy) || 1; sn.push([dy / l, -dx / l, l]); }
  const circ = Math.PI * 2 * Math.max(rmax, 0.01) * 0.75;
  let v = 0;
  const lim = o.relief ?? Math.min(MAXRELIEF, rmax * 0.12);
  for (let i = 0; i < sn.length; i++) {
    const s = sn[i]; if (s[2] < 1e-6) continue;
    const sm = (k, other) => { const t = sn[other]; if (t && s[0] * t[0] + s[1] * t[1] > crease) { const x = s[0] + t[0], y = s[1] + t[1], l = Math.hypot(x, y); return [x / l, y / l, 0]; } return [s[0], s[1], t ? 1 : 0]; };
    const A = sm(i, i - 1), C = sm(i, i + 1), start = b.k;
    const flat = Math.abs(s[1]) > 0.8;
    for (const [p, N, vv, k] of [[pts[i], A, v, 0], [pts[i + 1], C, v + s[2], 1]]) for (let j = 0; j <= n; j++) {
      const a = (o.start || 0) + j / n * arc, c = Math.cos(a), z = -Math.sin(a);
      const d0 = A[2] ? k * s[2] : FAR, d1 = C[2] ? (1 - k) * s[2] : FAR;
      if (flat) b.v(c * p[0], p[1], z * p[0], c * N[0], N[1], z * N[0], c * p[0], -z * p[0], [Math.min(d0, d1), FAR, FAR, FAR], Math.min(lim, 0.006), 0);
      else b.v(c * p[0], p[1], z * p[0], c * N[0], N[1], z * N[0], j / n * circ * arc / (Math.PI * 2), vv, [-Math.max(p[0], 0.01), 0, d0, d1], lim, 0);
    }
    for (let j = 0; j < n; j++) { const a = start + j; b.qw(a, a + 1, a + n + 2, a + n + 1); }
    v += s[2];
  }
  return b.build();
}

export function sphere(r, o = {}) {
  const n = o.rows || Math.max(6, Math.round(segs(r, o.seg) / 2)), pts = [];
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; pts.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r]); }
  return lathe(pts, { ...o, crease: 1.2 });
}

const area2 = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const clean = p => { const out = []; for (const q of p) { const v = Array.isArray(q) ? [q[0], q[1]] : [q.x, q.y]; const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - v[0], l[1] - v[1]) > 1e-6) out.push(v); } if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop(); return out; };

// Extrudes an outline in XY along Z, centred on z = 0 (o.base: from 0 to depth).
// shape: [[x, y], ...] or a THREE.Shape. o.holes: [[[x, y], ...]]. o.up lays it flat, extruding along +Y.
export function extrude(shape, depth, o = {}) {
  let outer, holes = (o.holes || []).map(clean);
  if (shape.isShape) { const ex = shape.extractPoints(o.curveSeg || 12); outer = clean(ex.shape); holes = holes.concat(ex.holes.map(clean)); }
  else outer = clean(shape);
  if (area2(outer) < 0) outer.reverse();
  holes = holes.map(h => (area2(h) > 0 ? h.reverse() : h));
  const b = new B(o), z0 = o.base || o.up ? 0 : -depth / 2, z1 = z0 + depth;
  const V2 = p => p.map(q => new THREE.Vector2(q[0], q[1]));
  const tris = THREE.ShapeUtils.triangulateShape(V2(outer), holes.map(V2));
  const all = outer.concat(...holes);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const rect = !holes.length && Math.abs(area2(outer)) > (x1 - x0) * (y1 - y0) * 0.98;
  const lim = o.relief ?? Math.max(0.0005, Math.min(MAXRELIEF, depth * 0.35));
  const clip = o.clip === false ? 0 : 1;
  for (const [z, sg] of [[z1, 1], [z0, -1]]) {
    if (sg < 0 && o.noBack) continue;
    const s = b.k;
    for (const [x, y] of all) {
      const e = rect ? (sg > 0 ? [x - x0, x1 - x, y - y0, y1 - y] : [x1 - x, x - x0, y - y0, y1 - y]) : NONE;
      b.v(x, y, z, 0, 0, sg, x * sg, y, e, rect ? lim : Math.min(lim, 0.01), rect ? clip : 0);
    }
    for (const t of tris) b.tw(s + t[0], s + t[1], s + t[2]);
  }
  const crease = Math.cos(o.crease ?? 0.6);
  for (const loop of [outer, ...holes]) {
    const n = loop.length, N = [], L = [];
    for (let i = 0; i < n; i++) { const p = loop[i], q = loop[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); L.push(l); N.push([(q[1] - p[1]) / l, -(q[0] - p[0]) / l]); }
    let u = 0;
    for (let i = 0; i < n; i++) {
      const p = loop[i], q = loop[(i + 1) % n], c = N[i], a = N[(i + n - 1) % n], d = N[(i + 1) % n];
      const sm = m => { if (c[0] * m[0] + c[1] * m[1] > crease) { const x = c[0] + m[0], y = c[1] + m[1], l = Math.hypot(x, y); return [x / l, y / l]; } return null; };
      const na = sm(a), nd = sm(d);
      // convex corner: the outline turns left
      const ca = !na && a[0] * c[1] - a[1] * c[0] > 0, cd = !nd && c[0] * d[1] - c[1] * d[0] > 0;
      const A = na || c, D = nd || c, l = L[i], sl = Math.max(0.0005, Math.min(lim, l * 0.3 + (na ? 0.01 : 0)));
      const E = (s, t) => [ca ? s : FAR, cd ? l - s : FAR, t, depth - t];
      const k = ca || cd ? clip : 0;
      const i0 = b.v(p[0], p[1], z0, A[0], A[1], 0, u, 0, E(0, 0), sl, k), i1 = b.v(q[0], q[1], z0, D[0], D[1], 0, u + l, 0, E(l, 0), sl, k);
      const i2 = b.v(q[0], q[1], z1, D[0], D[1], 0, u + l, depth, E(l, depth), sl, k), i3 = b.v(p[0], p[1], z1, A[0], A[1], 0, u, depth, E(0, depth), sl, k);
      b.qw(i0, i1, i2, i3);
      u += l;
    }
  }
  const g = b.build();
  if (o.up) { g.rotateX(-Math.PI / 2); g.computeBoundingBox(); g.computeBoundingSphere(); }
  return g;
}

// Tube along a path of [x, y, z] points.
export function tube(path, r, o = {}) {
  const pts = path.map(p => (p.isVector3 ? p : new THREE.Vector3(...p)));
  const curve = o.straight ? new THREE.CurvePath() : new THREE.CatmullRomCurve3(pts, !!o.closed, 'centripetal');
  if (o.straight) for (let i = 0; i < pts.length - 1; i++) curve.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
  const len = curve.getLength(), n = o.seg || Math.max(5, Math.round(10 * geoQuality.seg)), m = o.cuts || Math.max(2, Math.ceil(len / (o.step || 0.15)));
  const F = curve.computeFrenetFrames(m, !!o.closed), b = new B(o), P = new THREE.Vector3();
  for (let i = 0; i <= m; i++) {
    curve.getPointAt(Math.min(1, i / m), P); const N = F.normals[i], Bn = F.binormals[i];
    for (let j = 0; j <= n; j++) {
      const a = j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = N.x * c + Bn.x * s, y = N.y * c + Bn.y * s, z = N.z * c + Bn.z * s;
      b.v(P.x + x * r, P.y + y * r, P.z + z * r, x, y, z, j / n * Math.PI * 2 * r, i / m * len, [-r, 0, FAR, FAR], r * 0.15, 0);
    }
  }
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; b.qw(a, a + 1, a + n + 2, a + n + 1); }
  return b.build();
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n3 = new THREE.Matrix3();
function matrixOf(t) {
  if (!t) return null;
  if (t.isMatrix4) return t;
  if (t.isObject3D) { t.updateMatrix(); return t.matrix; }
  const s = t.scale ?? 1, r = t.rot || [0, t.yaw || 0, 0];
  return _m.compose(_p.set(...(t.pos || [0, 0, 0])), _q.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ')), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s));
}

// Moves a geometry in place: place(g, { pos, rot | yaw, scale }) or place(g, matrix).
export function place(g, t) { const m = matrixOf(t); if (m) { g.applyMatrix4(m); g.computeBoundingBox(); g.computeBoundingSphere(); } return g; }

// Gives any geometry the attributes library materials read. o.uv: 'keep' | 'box' (project in metres).
export const plain = g => dequant(g);
export function prepare(src, o = {}) {
  let g = src;
  if (o.clone || g.attributes.position.isInterleavedBufferAttribute || g.attributes.position.normalized || !(g.attributes.position.array instanceof Float32Array)) g = dequant(g);
  if (!g.attributes.normal) g.computeVertexNormals();
  const sc = o.scale || 1;
  if (o.uv === 'box' || !g.attributes.uv) g = boxUV(g, sc, o.offset);
  const cnt = g.attributes.position.count;
  if (!g.index) { const I = cnt > 65535 ? new Uint32Array(cnt) : new Uint16Array(cnt); for (let i = 0; i < cnt; i++) I[i] = i; g.setIndex(new THREE.BufferAttribute(I, 1)); }
  if (!g.attributes.color || o.color !== undefined) {
    const c = col3(o.color), old = g.attributes.color, a = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { a[i * 3] = c[0] * (old ? old.getX(i) : 1); a[i * 3 + 1] = c[1] * (old ? old.getY(i) : 1); a[i * 3 + 2] = c[2] * (old ? old.getZ(i) : 1); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  if (!g.attributes.edge) analyse(g, sc, o);
  return g;
}

function dequant(src) {
  const g = new THREE.BufferGeometry();
  for (const k in src.attributes) {
    const a = src.attributes[k];
    if (k === 'skinIndex') { g.setAttribute(k, a); continue; }
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) out[i * a.itemSize + j] = a.getComponent(i, j);
    g.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize));
  }
  if (src.index) g.setIndex(new THREE.BufferAttribute(src.index.array.slice(), 1));
  g.groups = src.groups.map(x => ({ ...x })); g.morphAttributes = src.morphAttributes; g.morphTargetsRelative = src.morphTargetsRelative; g.userData = { ...src.userData };
  return g;
}

// Projects metre UVs along the dominant axis of each triangle, splitting vertices where faces turn.
function boxUV(g, sc, off = [0, 0]) {
  const src = g.index ? g.toNonIndexed() : g;
  const P = src.attributes.position, N = src.attributes.normal, uv = new Float32Array(P.count * 2);
  for (let i = 0; i + 2 < P.count; i += 3) {
    const ax = P.getX(i), ay = P.getY(i), az = P.getZ(i);
    const ux = P.getX(i + 1) - ax, uy = P.getY(i + 1) - ay, uz = P.getZ(i + 1) - az, vx = P.getX(i + 2) - ax, vy = P.getY(i + 2) - ay, vz = P.getZ(i + 2) - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * N.getX(i) + ny * N.getY(i) + nz * N.getZ(i) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const X = Math.abs(nx), Y = Math.abs(ny), Z = Math.abs(nz);
    for (let k = 0; k < 3; k++) {
      const x = P.getX(i + k) * sc, y = P.getY(i + k) * sc, z = P.getZ(i + k) * sc; let u, v;
      if (Y >= X && Y >= Z) { u = x; v = ny > 0 ? -z : z; } else if (X >= Z) { u = nx > 0 ? -z : z; v = y; } else { u = nz > 0 ? x : -x; v = y; }
      uv[(i + k) * 2] = u + off[0]; uv[(i + k) * 2 + 1] = v + off[1];
    }
  }
  src.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  src.deleteAttribute('tangent'); src.deleteAttribute('edge'); src.deleteAttribute('surf');
  return src;
}

// Finds convex edges of flat rectangular faces and the curvature of round ones on arbitrary geometry.
function analyse(g, sc, o) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index.array, n = P.count;
  const E = new Float32Array(n * 4).fill(FAR), S = new Float32Array(n * 4);
  const lim0 = o.relief ?? 0.02;
  for (let i = 0; i < n; i++) { S[i * 4] = lim0; S[i * 4 + 2] = o.ao !== undefined ? 1 - o.ao : 0; S[i * 4 + 3] = 1; }
  g.setAttribute('edge', new THREE.BufferAttribute(E, 4)); g.setAttribute('surf', new THREE.BufferAttribute(S, 4));
  if (o.edges === false || I.length > 90000) return;
  // group triangles into flat islands sharing position and normal
  const key = new Map(), weld = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = `${Math.round(P.getX(i) * 2000)},${Math.round(P.getY(i) * 2000)},${Math.round(P.getZ(i) * 2000)}`; let w = key.get(k); if (w === undefined) key.set(k, (w = key.size)); weld[i] = w; }
  const T = I.length / 3, fn = new Float32Array(T * 3), fa = new Float32Array(T);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), f = new THREE.Vector3();
  const par = new Int32Array(T).map((_, i) => i), find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  const edges = new Map();
  const curved = new Uint8Array(T);
  for (let t = 0; t < T; t++) {
    const i0 = I[t * 3], i1 = I[t * 3 + 1], i2 = I[t * 3 + 2];
    a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1); c.fromBufferAttribute(P, i2);
    e1.subVectors(b, a); e2.subVectors(c, a); f.crossVectors(e1, e2); const l = f.length(); fa[t] = l / 2; if (l > 0) f.divideScalar(l);
    f.toArray(fn, t * 3);
    const d = f.x * N.getX(i0) + f.y * N.getY(i0) + f.z * N.getZ(i0), d1 = f.x * N.getX(i1) + f.y * N.getY(i1) + f.z * N.getZ(i1);
    if (d < 0.995 || d1 < 0.995) {
      curved[t] = 1;
      // curvature from the turn of the normals across the triangle
      for (const [p, q] of [[i0, i1], [i1, i2], [i2, i0]]) {
        const dx = P.getX(q) - P.getX(p), dy = P.getY(q) - P.getY(p), dz = P.getZ(q) - P.getZ(p), L2 = dx * dx + dy * dy + dz * dz;
        if (L2 < 1e-10) continue;
        const k = ((N.getX(q) - N.getX(p)) * dx + (N.getY(q) - N.getY(p)) * dy + (N.getZ(q) - N.getZ(p)) * dz) / L2;
        if (k > 0.2) { const R = sc / k; for (const v of [i0, i1, i2]) if (E[v * 4] >= 0 || -E[v * 4] > R) { E[v * 4] = -Math.max(R, 0.01); E[v * 4 + 1] = 0; S[v * 4] = Math.min(lim0, R * 0.15); } }
      }
    }
    for (let k = 0; k < 3; k++) {
      const w0 = weld[I[t * 3 + k]], w1 = weld[I[t * 3 + (k + 1) % 3]], id = w0 < w1 ? w0 * 4194304 + w1 : w1 * 4194304 + w0;
      const other = edges.get(id);
      if (other === undefined) edges.set(id, t * 3 + k);
      else if (other >= 0) {
        edges.set(id, [other, t * 3 + k]);
      }
    }
  }
  const links = [];
  for (const v of edges.values()) if (Array.isArray(v)) {
    const t0 = (v[0] / 3) | 0, t1 = (v[1] / 3) | 0, d = fn[t0 * 3] * fn[t1 * 3] + fn[t0 * 3 + 1] * fn[t1 * 3 + 1] + fn[t0 * 3 + 2] * fn[t1 * 3 + 2];
    if (d > 0.999 && !curved[t0] && !curved[t1]) par[find(t0)] = find(t1); else links.push([v[0], v[1], d]);
  }
  const isl = new Map();
  for (let t = 0; t < T; t++) if (!curved[t] && fa[t] > 1e-10) { const r = find(t); let s = isl.get(r); if (!s) isl.set(r, (s = { t: [], area: 0, best: t, cv: [] })); s.t.push(t); s.area += fa[t]; if (fa[t] > fa[s.best]) s.best = t; }
  for (const [e0, e1_, d] of links) {
    if (d > 0.8) continue;
    for (const [me, ot] of [[e0, e1_], [e1_, e0]]) {
      const t0 = (me / 3) | 0, t1 = (ot / 3) | 0, s = isl.get(find(t0)); if (!s || curved[t0]) continue;
      const p = I[me], q = I[t0 * 3 + ((me % 3) + 1) % 3], opp = I[t1 * 3 + ((ot % 3) + 2) % 3];
      a.fromBufferAttribute(P, p); b.fromBufferAttribute(P, opp).sub(a);
      if (b.x * fn[t0 * 3] + b.y * fn[t0 * 3 + 1] + b.z * fn[t0 * 3 + 2] < -1e-5) s.cv.push([p, q]);
    }
  }
  const Tg = new THREE.Vector3(), Bt = new THREE.Vector3(), Nn = new THREE.Vector3();
  for (const s of isl.values()) {
    if (!s.cv.length) continue;
    const t = s.best, i0 = I[t * 3], i1 = I[t * 3 + 1], i2 = I[t * 3 + 2];
    a.fromBufferAttribute(P, i0); e1.fromBufferAttribute(P, i1).sub(a); e2.fromBufferAttribute(P, i2).sub(a);
    const du1 = U.getX(i1) - U.getX(i0), dv1 = U.getY(i1) - U.getY(i0), du2 = U.getX(i2) - U.getX(i0), dv2 = U.getY(i2) - U.getY(i0), det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-12) continue;
    Nn.fromArray(fn, t * 3);
    Tg.copy(e1).multiplyScalar(dv2 / det).addScaledVector(e2, -dv1 / det).normalize();
    Bt.copy(e2).multiplyScalar(du1 / det).addScaledVector(e1, -du2 / det).normalize();
    const vs = new Set(); for (const tt of s.t) for (let k = 0; k < 3; k++) vs.add(I[tt * 3 + k]);
    let s0 = 1e9, s1 = -1e9, r0 = 1e9, r1 = -1e9;
    const st = v => { c.fromBufferAttribute(P, v).sub(a); return [c.dot(Tg), c.dot(Bt)]; };
    for (const v of vs) { const [x, y] = st(v); s0 = Math.min(s0, x); s1 = Math.max(s1, x); r0 = Math.min(r0, y); r1 = Math.max(r1, y); }
    const w = s1 - s0, h = r1 - r0; if (w * h <= 0 || s.area < w * h * 0.95) continue;
    const len = [0, 0, 0, 0], tol = Math.max(w, h) * 0.01;
    for (const [p, q] of s.cv) {
      const [x0, y0] = st(p), [x1, y1] = st(q), l = Math.hypot(x1 - x0, y1 - y0);
      if (Math.abs(x0 - s0) < tol && Math.abs(x1 - s0) < tol) len[0] += l; else if (Math.abs(x0 - s1) < tol && Math.abs(x1 - s1) < tol) len[1] += l;
      else if (Math.abs(y0 - r0) < tol && Math.abs(y1 - r0) < tol) len[2] += l; else if (Math.abs(y0 - r1) < tol && Math.abs(y1 - r1) < tol) len[3] += l;
    }
    const on = [len[0] > h * 0.8, len[1] > h * 0.8, len[2] > w * 0.8, len[3] > w * 0.8];
    const lim = Math.max(0.0005, Math.min(o.relief ?? MAXRELIEF, Math.min(w, h) * sc * 0.25));
    for (const v of vs) {
      const [x, y] = st(v);
      E[v * 4] = on[0] ? (x - s0) * sc : FAR; E[v * 4 + 1] = on[1] ? (s1 - x) * sc : FAR; E[v * 4 + 2] = on[2] ? (y - r0) * sc : FAR; E[v * 4 + 3] = on[3] ? (r1 - y) * sc : FAR;
      S[v * 4] = lim; S[v * 4 + 1] = o.clip === false ? 0 : 1;
    }
  }
}

// Merges geometries. Each item: geometry, [geometry, transform], { geo, pos, rot, yaw, scale, matrix, color } or a Mesh.
export function merge(list) {
  const parts = []; let nv = 0, ni = 0;
  for (const it of list) {
    if (!it) continue;
    let g, m = null, color;
    if (it.isBufferGeometry) g = it;
    else if (Array.isArray(it)) { g = it[0]; m = matrixOf(it[1]); color = it[2]; }
    else if (it.isMesh) { g = it.geometry; m = matrixOf(it); }
    else { g = it.geo || it.geometry || it.g; m = matrixOf(it.matrix || it); color = it.color; }
    if (!g) continue;
    if (!g.attributes.surf || !g.attributes.color || !g.index) g = prepare(g, { clone: true });
    parts.push({ g, m: m && m.clone(), c: color !== undefined ? col3(color) : null });
    nv += g.attributes.position.count; ni += g.index.count;
  }
  const O = { position: [new Float32Array(nv * 3), 3], normal: [new Float32Array(nv * 3), 3], uv: [new Float32Array(nv * 2), 2], color: [new Float32Array(nv * 3), 3], edge: [new Float32Array(nv * 4), 4], surf: [new Float32Array(nv * 4), 4] };
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, i = 0;
  for (const { g, m, c } of parts) {
    const n = g.attributes.position.count;
    for (const k in O) {
      const a = g.attributes[k], [dst, s] = O[k];
      if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && a.itemSize === s) dst.set(a.array.subarray(0, n * s), v * s);
      else for (let j = 0; j < n; j++) for (let q = 0; q < s; q++) dst[(v + j) * s + q] = q < a.itemSize ? a.getComponent(j, q) : 1;
    }
    const P = O.position[0], N = O.normal[0], C = O.color[0], E = O.edge[0];
    let flip = false;
    if (m) {
      _n3.getNormalMatrix(m); flip = m.determinant() < 0;
      const sc = _s.setFromMatrixScale(m), k = (sc.x + sc.y + sc.z) / 3;
      for (let j = v; j < v + n; j++) {
        _p.fromArray(P, j * 3).applyMatrix4(m).toArray(P, j * 3);
        _p.fromArray(N, j * 3).applyMatrix3(_n3).normalize().toArray(N, j * 3);
        if (Math.abs(k - 1) > 1e-3) for (let q = 0; q < 4; q++) if (E[j * 4 + q] < FAR) E[j * 4 + q] *= k;
      }
    }
    if (c) for (let j = v; j < v + n; j++) { C[j * 3] *= c[0]; C[j * 3 + 1] *= c[1]; C[j * 3 + 2] *= c[2]; }
    const I = g.index.array;
    for (let j = 0; j < I.length; j += 3) { idx[i++] = I[j] + v; idx[i++] = I[j + (flip ? 2 : 1)] + v; idx[i++] = I[j + (flip ? 1 : 2)] + v; }
    v += n;
  }
  const g = new THREE.BufferGeometry();
  for (const k in O) g.setAttribute(k, new THREE.BufferAttribute(O[k][0], O[k][1]));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

// Collects pieces per material and turns them into a few meshes.
export function batch(R) {
  const parts = new Map();
  const api = {
    add(mat, g, t, color) {
      const m = typeof mat === 'string' ? R.material(mat) : mat;
      if (!parts.has(m)) parts.set(m, []);
      const M = matrixOf(t);
      parts.get(m).push([g, M && M.clone(), color]);
      return api;
    },
    box(mat, w, h, d, x, y, z, o = {}) { return api.add(mat, box(w, h, d, { ...o, bevel: R.bevelFor ? R.bevelFor(mat, o.bevel) : o.bevel }), { pos: [x, y, z], rot: o.rot, yaw: o.yaw }); },
    build(parent) {
      const grp = new THREE.Group();
      for (const [m, l] of parts) { const me = R.mesh(merge(l), m); me.userData.own = true; grp.add(me); }
      parts.clear();
      if (parent) parent.add(grp);
      return grp;
    },
  };
  return api;
}

// Merges geometries of any layout, keeping every attribute. Each item: [geometry, matrix].
export function mergeAny(list) {
  const first = list[0][0], names = Object.keys(first.attributes);
  let nv = 0, ni = 0;
  for (const [g] of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const O = {};
  for (const k of names) { const s = first.attributes[k].itemSize; O[k] = [new Float32Array(nv * s), s]; }
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, i = 0;
  for (const [g, m] of list) {
    const n = g.attributes.position.count, flip = m.determinant() < 0;
    _n3.getNormalMatrix(m);
    for (const k of names) {
      const a = g.attributes[k], [dst, s] = O[k];
      if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute) dst.set(a.array.subarray(0, n * s), v * s);
      else for (let j = 0; j < n; j++) for (let q = 0; q < s; q++) dst[(v + j) * s + q] = a.getComponent(j, q);
      if (k === 'position') for (let j = v; j < v + n; j++) _p.fromArray(dst, j * 3).applyMatrix4(m).toArray(dst, j * 3);
      else if (k === 'normal') for (let j = v; j < v + n; j++) _p.fromArray(dst, j * 3).applyMatrix3(_n3).normalize().toArray(dst, j * 3);
      else if (k === 'tangent') for (let j = v; j < v + n; j++) { _p.fromArray(dst, j * s).transformDirection(m).toArray(dst, j * s); if (flip && s === 4) dst[j * s + 3] *= -1; }
    }
    const I = g.index?.array;
    for (let j = 0, c = I ? I.length : n; j + 2 < c; j += 3) {
      const a = I ? I[j] : j, b = I ? I[j + 1] : j + 1, d = I ? I[j + 2] : j + 2;
      idx[i++] = a + v; idx[i++] = (flip ? d : b) + v; idx[i++] = (flip ? b : d) + v;
    }
    v += n;
  }
  const g = new THREE.BufferGeometry();
  for (const k of names) g.setAttribute(k, new THREE.BufferAttribute(O[k][0], O[k][1]));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
