// Procedural modelling kit. Every part is baked into one indexed geometry
// carrying colour, surface (glow, gloss, metal) and an animation channel.
import * as THREE from 'three';

export const CH = { none: 0, armR: 1, armL: 2, spin: 3, bob: 4, cloth: 5, sway: 6, orbit: 7, head: 8, flap: 9, wheel: 10, thrust: 11 };
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();
const cache = new Map();
const cached = (k, f) => { let g = cache.get(k); if (!g) { g = f(); cache.set(k, g); } return g; };

// Primitive format: { p: [], n: [], i: [] }
function fromThree(g, flat = false) {
  if (flat) { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('normal'); g.computeVertexNormals(); }
  const p = Array.from(g.attributes.position.array), n = Array.from(g.attributes.normal.array);
  const i = g.index ? Array.from(g.index.array) : Array.from({ length: p.length / 3 }, (_, k) => k);
  return { p, n, i };
}
function flatTris(P) {
  const n = [], i = [];
  for (let k = 0; k < P.length; k += 9) {
    const ax = P[k + 3] - P[k], ay = P[k + 4] - P[k + 1], az = P[k + 5] - P[k + 2], bx = P[k + 6] - P[k], by = P[k + 7] - P[k + 1], bz = P[k + 8] - P[k + 2];
    let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    n.push(x, y, z, x, y, z, x, y, z); i.push(k / 3, k / 3 + 1, k / 3 + 2);
  }
  return { p: P, n, i };
}

// Lathe with crease-aware normals. prof: [[r, y], ...] bottom to top.
export function lathe(prof, seg = 16, a0 = 0, a1 = Math.PI * 2) {
  const p = [], n = [], idx = [];
  const sn = [];
  for (let k = 0; k < prof.length - 1; k++) {
    const dr = prof[k + 1][0] - prof[k][0], dy = prof[k + 1][1] - prof[k][1], l = Math.hypot(dr, dy) || 1;
    sn.push([dy / l, -dr / l]);
  }
  const mix = (a, b) => { if (!b) return a; const d = a[0] * b[0] + a[1] * b[1]; if (d < 0.72) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  for (let k = 0; k < prof.length - 1; k++) {
    const A = prof[k], B = prof[k + 1];
    if (A[0] === B[0] && A[1] === B[1]) continue;
    const na = mix(sn[k], sn[k - 1]), nb = mix(sn[k], sn[k + 1]);
    const base = p.length / 3;
    for (let s = 0; s <= seg; s++) {
      const t = a0 + (a1 - a0) * s / seg, c = Math.cos(t), z = Math.sin(t);
      p.push(A[0] * c, A[1], A[0] * z, B[0] * c, B[1], B[0] * z);
      n.push(na[0] * c, na[1], na[0] * z, nb[0] * c, nb[1], nb[0] * z);
    }
    for (let s = 0; s < seg; s++) { const v = base + s * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  }
  return { p, n, i: idx };
}
// Smooth a profile through Catmull-Rom.
export function curve(pts, sub = 3) {
  const out = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[Math.max(0, k - 1)], b = pts[k], c = pts[k + 1], d = pts[Math.min(pts.length - 1, k + 2)];
    for (let s = 0; s < sub; s++) {
      const t = s / sub, t2 = t * t, t3 = t2 * t;
      const f = j => 0.5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3);
      out.push([Math.max(0, f(0)), f(1)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function bevelBox(w, h, d, b) {
  b = Math.min(b, w / 2.05, h / 2.05, d / 2.05);
  const X = w / 2, Y = h / 2, Z = d / 2, x = X - b, y = Y - b, z = Z - b, P = [];
  const tri = (a, c, e) => {
    // orient outward
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * (a[0] + c[0] + e[0]) + ny * (a[1] + c[1] + e[1]) + nz * (a[2] + c[2] + e[2]) < 0) P.push(...a, ...e, ...c); else P.push(...a, ...c, ...e);
  };
  const quad = (a, c, e, f) => { tri(a, c, e); tri(a, e, f); };
  for (const s of [1, -1]) {
    quad([s * X, -y, -z], [s * X, y, -z], [s * X, y, z], [s * X, -y, z]);
    quad([-x, s * Y, -z], [x, s * Y, -z], [x, s * Y, z], [-x, s * Y, z]);
    quad([-x, -y, s * Z], [x, -y, s * Z], [x, y, s * Z], [-x, y, s * Z]);
    for (const t of [1, -1]) {
      quad([s * X, t * y, -z], [s * x, t * Y, -z], [s * x, t * Y, z], [s * X, t * y, z]);
      quad([s * X, -y, t * z], [s * x, -y, t * Z], [s * x, y, t * Z], [s * X, y, t * z]);
      quad([-x, s * Y, t * z], [-x, s * y, t * Z], [x, s * y, t * Z], [x, s * Y, t * z]);
      for (const u of [1, -1]) tri([s * X, t * y, u * z], [s * x, t * Y, u * z], [s * x, t * y, u * Z]);
    }
  }
  return flatTris(P);
}

// Tube swept through points with per-point radius (rx, rz).
function loft(rings, seg = 10, cap = true) {
  // rings: [{c:[x,y,z], u:[..], v:[..], ru, rv}]
  const p = [], idx = [];
  for (const r of rings) for (let s = 0; s < seg; s++) {
    const t = s / seg * Math.PI * 2, a = Math.cos(t) * r.ru, b = Math.sin(t) * r.rv;
    p.push(r.c[0] + r.u[0] * a + r.v[0] * b, r.c[1] + r.u[1] * a + r.v[1] * b, r.c[2] + r.u[2] * a + r.v[2] * b);
  }
  for (let k = 0; k < rings.length - 1; k++) for (let s = 0; s < seg; s++) {
    const a = k * seg + s, b = k * seg + (s + 1) % seg, c = a + seg, d = b + seg;
    idx.push(a, b, c, b, d, c);
  }
  if (cap) {
    const r0 = rings[0], r1 = rings[rings.length - 1], i0 = p.length / 3;
    p.push(...r0.c, ...r1.c);
    const last = (rings.length - 1) * seg;
    for (let s = 0; s < seg; s++) { idx.push(i0, (s + 1) % seg, s); idx.push(i0 + 1, last + s, last + (s + 1) % seg); }
  }
  // fix winding using first quad
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const r = rings[0], A = new THREE.Vector3(p[0], p[1], p[2]), B = new THREE.Vector3(p[3], p[4], p[5]), C = new THREE.Vector3(p[seg * 3], p[seg * 3 + 1], p[seg * 3 + 2]);
  const nn = B.clone().sub(A).cross(C.clone().sub(A));
  if (nn.dot(A.clone().sub(new THREE.Vector3(...r.c))) < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
  g.setIndex(idx); g.computeVertexNormals();
  return fromThree(g);
}

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Kit {
  constructor(detail = 1) {
    this.P = []; this.N = []; this.C = []; this.S = []; this.A = []; this.I = [];
    this.stack = [new THREE.Matrix4()]; this.detail = detail;
    this.surf = [0, 0.2, 0]; this.ch = [0, 0, 0, 0]; this.shade = null; this.useAnim = true;
  }
  get M() { return this.stack[this.stack.length - 1]; }
  seg(n) { return this.detail >= 1 ? n : Math.max(5, Math.round(n * this.detail)); }
  mat(gloss = 0.2, metal = 0, glow = 0) { this.surf = [glow, gloss, metal]; return this; }
  glow(g = 1.5) { this.surf = [g, 0, 0]; return this; }
  anim(ch, x = 0, y = 0, z = 0) {
    if (!ch) { this.ch = [0, 0, 0, 0]; return this; }
    _v.set(x, y, z).applyMatrix4(this.M); this.ch = [typeof ch === 'number' ? ch : CH[ch], _v.x, _v.y, _v.z]; return this;
  }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1, sy = s, sz = s) {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(s, sy, sz));
    this.stack.push(this.M.clone().multiply(_m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  add(g, col, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)).premultiply(this.M);
    _n.getNormalMatrix(_m);
    if (Array.isArray(col)) _c.setRGB(col[0], col[1], col[2]); else _c.set(col);
    const base = this.P.length / 3, cr = _c.r, cg = _c.g, cb = _c.b;
    const e = _m.elements, ne = _n.elements, P = g.p, N = g.n, tint = g.t;
    for (let k = 0; k < P.length; k += 3) {
      const px = P[k], py = P[k + 1], pz = P[k + 2];
      const wx = e[0] * px + e[4] * py + e[8] * pz + e[12], wy = e[1] * px + e[5] * py + e[9] * pz + e[13], wz = e[2] * px + e[6] * py + e[10] * pz + e[14];
      this.P.push(wx, wy, wz);
      const nx = N[k], ny = N[k + 1], nz = N[k + 2];
      let a = ne[0] * nx + ne[3] * ny + ne[6] * nz, b = ne[1] * nx + ne[4] * ny + ne[7] * nz, c = ne[2] * nx + ne[5] * ny + ne[8] * nz;
      const l = Math.hypot(a, b, c) || 1;
      this.N.push(a / l, b / l, c / l);
      let f = tint ? tint[k / 3] : 1;
      if (this.shade && !this.surf[0]) f *= this.shade(wx, wy, wz, b / l);
      this.C.push(cr * f, cg * f, cb * f);
      this.S.push(this.surf[0], this.surf[1], this.surf[2]);
      if (this.useAnim) this.A.push(this.ch[0], this.ch[1], this.ch[2], this.ch[3]);
    }
    const flip = _m.determinant() < 0;
    for (let k = 0; k < g.i.length; k += 3) {
      if (flip) this.I.push(base + g.i[k], base + g.i[k + 2], base + g.i[k + 1]); else this.I.push(base + g.i[k], base + g.i[k + 1], base + g.i[k + 2]);
    }
    return this;
  }
  // Append another kit's output under the current transform.
  merge(o, tintK = 1) {
    const base = this.P.length / 3, e = this.M.elements; _n.getNormalMatrix(this.M); const ne = _n.elements;
    for (let k = 0; k < o.P.length; k += 3) {
      const px = o.P[k], py = o.P[k + 1], pz = o.P[k + 2];
      this.P.push(e[0] * px + e[4] * py + e[8] * pz + e[12], e[1] * px + e[5] * py + e[9] * pz + e[13], e[2] * px + e[6] * py + e[10] * pz + e[14]);
      const nx = o.N[k], ny = o.N[k + 1], nz = o.N[k + 2];
      const a = ne[0] * nx + ne[3] * ny + ne[6] * nz, b = ne[1] * nx + ne[4] * ny + ne[7] * nz, c = ne[2] * nx + ne[5] * ny + ne[8] * nz, l = Math.hypot(a, b, c) || 1;
      this.N.push(a / l, b / l, c / l);
      const g = o.S[k] > 0 ? 1 : tintK;
      this.C.push(o.C[k] * g, o.C[k + 1] * g, o.C[k + 2] * g);
      this.S.push(o.S[k], o.S[k + 1], o.S[k + 2]);
    }
    if (this.useAnim) for (let k = 0; k < o.A.length; k += 4) {
      const px = o.A[k + 1], py = o.A[k + 2], pz = o.A[k + 3];
      this.A.push(o.A[k], e[0] * px + e[4] * py + e[8] * pz + e[12], e[1] * px + e[5] * py + e[9] * pz + e[13], e[2] * px + e[6] * py + e[10] * pz + e[14]);
    }
    for (let k = 0; k < o.I.length; k++) this.I.push(base + o.I[k]);
    return this;
  }

  lathe(prof, col, seg = 18, x = 0, y = 0, z = 0, s = 1) { return this.add(lathe(prof, this.seg(seg)), col, x, y, z, s, s, s); }
  box(w, h, d, x, y, z, col, b = 0, ry = 0, rx = 0, rz = 0) {
    if (b > 0 && this.detail >= 0.8) return this.add(cached(`b${w},${h},${d},${b}`, () => bevelBox(w, h, d, b)), col, x, y, z, 1, 1, 1, rx, ry, rz);
    return this.add(cached('box', () => fromThree(new THREE.BoxGeometry(1, 1, 1))), col, x, y, z, w, h, d, rx, ry, rz);
  }
  // box sitting on y
  slab(w, h, d, x, y, z, col, b = 0, ry = 0) { return this.box(w, h, d, x, y + h / 2, z, col, b, ry); }
  cyl(rt, rb, h, x, y, z, col, seg = 12, rx = 0, ry = 0, rz = 0) {
    seg = this.seg(seg); const r = +(rt / rb).toFixed(3);
    return this.add(cached(`c${r},${seg}`, () => lathe(r > 0 ? [[0, 0], [1, 0], [r, 1], [0, 1]] : [[0, 0], [1, 0], [0, 1]], seg)), col, x, y, z, rb, h, rb, rx, ry, rz);
  }
  ball(r, x, y, z, col, sx = 1, sy = 1, sz = 1, seg = 12, rx = 0, ry = 0, rz = 0) {
    seg = this.seg(seg);
    return this.add(cached(`s${seg}`, () => fromThree(new THREE.SphereGeometry(1, seg, Math.max(4, Math.round(seg * 0.65))))), col, x, y, z, r * sx, r * sy, r * sz, rx, ry, rz);
  }
  gem(r, x, y, z, col, sy = 1.4, ry = 0, rx = 0, rz = 0) {
    return this.add(cached('gem', () => fromThree(new THREE.OctahedronGeometry(1, 0), true)), col, x, y, z, r, r * sy, r, rx, ry, rz);
  }
  rock(r, x, y, z, col, seed = 0, sx = 1, sy = 1, sz = 1, ry = 0, det = 1) {
    const g = cached(`r${seed % 6},${det}`, () => {
      const geo = new THREE.IcosahedronGeometry(1, det), R = rng(seed * 31 + 7), pos = geo.attributes.position, map = new Map();
      for (let i = 0; i < pos.count; i++) {
        _v.fromBufferAttribute(pos, i); const k = `${_v.x.toFixed(3)},${_v.y.toFixed(3)},${_v.z.toFixed(3)}`;
        if (!map.has(k)) map.set(k, 0.78 + R() * 0.4);
        _v.multiplyScalar(map.get(k)); pos.setXYZ(i, _v.x, _v.y, _v.z);
      }
      return fromThree(geo, true);
    });
    return this.add(g, col, x, y, z, r * sx, r * sy, r * sz, 0, ry, 0);
  }
  // soft lumpy blob for foliage
  blob(r, x, y, z, col, seed = 0, sx = 1, sy = 1, sz = 1, det = 1) {
    if (this.detail < 0.8) det = Math.max(0, det - 1);
    const g = cached(`f${seed % 5},${det}`, () => {
      let geo = new THREE.IcosahedronGeometry(1, det); geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
      const pos = geo.attributes.position, map = new Map(), P = [], I = [], T = [];
      for (let i = 0; i < pos.count; i++) {
        _v.fromBufferAttribute(pos, i); const k = `${_v.x.toFixed(3)},${_v.y.toFixed(3)},${_v.z.toFixed(3)}`;
        if (!map.has(k)) {
          map.set(k, P.length / 3);
          const f = 1 + 0.16 * Math.sin(_v.x * 4 + seed) * Math.sin(_v.y * 5 + seed * 2) + 0.1 * Math.sin(_v.z * 6 + seed * 3);
          P.push(_v.x * f, _v.y * f, _v.z * f); T.push((0.5 + 0.65 * (_v.y * 0.5 + 0.5)) * (0.9 + 0.2 * Math.sin(_v.x * 9 + _v.z * 7 + seed)));
        }
        I.push(map.get(k));
      }
      geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
      const o = fromThree(geo); o.t = T;
      // soften normals toward spherical
      for (let i = 0; i < P.length; i += 3) { const l = Math.hypot(P[i], P[i + 1], P[i + 2]); for (let j = 0; j < 3; j++) o.n[i + j] = o.n[i + j] * 0.4 + P[i + j] / l * 0.6; }
      return o;
    });
    return this.add(g, col, x, y, z, r * sx, r * sy, r * sz, 0, seed, 0);
  }
  torus(R, r, x, y, z, col, rx = Math.PI / 2, ry = 0, rz = 0, seg = 20, arc = Math.PI * 2) {
    seg = this.seg(seg); const k = +(r / R).toFixed(3);
    return this.add(cached(`t${k},${seg},${arc}`, () => fromThree(new THREE.TorusGeometry(1, k, 6, seg, arc))), col, x, y, z, R, R, R, rx, ry, rz);
  }
  // Extruded 2D outline in the XY plane, thickness along Z, centred.
  extrude(pts, depth, col, x = 0, y = 0, z = 0, bevel = 0.02, rx = 0, ry = 0, rz = 0, s = 1) {
    const key = 'x' + pts.join(';') + depth + bevel + (this.detail < 0.8);
    const g = cached(key, () => {
      const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
      const bv = this.detail < 0.8 ? 0 : bevel;
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bv > 0, bevelSize: bv, bevelThickness: bv, bevelSegments: 1, curveSegments: 4 });
      geo.translate(0, 0, -depth / 2);
      return fromThree(geo);
    });
    return this.add(g, col, x, y, z, s, s, s, rx, ry, rz);
  }
  // Sweep an elliptical section along a path in the XY plane: [[x,y,ru,rv],...]
  sweep(path, col, seg = 10, x = 0, y = 0, z = 0) {
    const rings = path.map((q, k) => {
      const a = path[Math.max(0, k - 1)], b = path[Math.min(path.length - 1, k + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      return { c: [q[0], q[1], 0], u: [-ty, tx, 0], v: [0, 0, 1], ru: q[2], rv: q[3] ?? q[2] };
    });
    return this.add(loft(rings, this.seg(seg)), col, x, y, z);
  }
  // A hanging cloth sheet curving around the Y axis. Faces -X side by default (behind).
  cape(r0, r1, y0, y1, arc, col, rows = 6, cols = 18, mid = Math.PI, wave = 0.04, trim = null) {
    cols = Math.max(12, cols * 2 > 24 ? 24 : Math.max(cols, 18));
    const folds = Math.max(3, Math.round(arc * 2));
    const sheet = (v0, v1, nr, lift, sides) => {
      const p = [], n = [], i = [], t = [];
      for (let side = 0; side < sides; side++) {
        const base = p.length / 3;
        for (let a = 0; a <= nr; a++) for (let b = 0; b <= cols; b++) {
          const v = v0 + (v1 - v0) * a / nr, u = b / cols, span = arc * (1.15 - v * 0.3), ang = mid + (u - 0.5) * span;
          const ph = u * Math.PI * 2 * folds, amp = wave * (0.25 + v * 0.75);
          const fold = Math.sin(ph) * amp, slope = Math.cos(ph) * amp * Math.PI * 2 * folds / span;
          const r = r0 + (r1 - r0) * Math.pow(v, 1.15) + fold - side * 0.012 + lift;
          const yy = y0 + (y1 - y0) * v + Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.14 * v;
          p.push(Math.cos(ang) * r - v * v * 0.06, yy, Math.sin(ang) * r);
          const s = side ? -1 : 1, na = ang - Math.atan2(slope, r) * 0.8;
          n.push(Math.cos(na) * s, 0.3 * s, Math.sin(na) * s);
          t.push((1 - v * 0.3) * (side ? 0.55 : 1) * (0.82 + 0.25 * Math.sin(ph)));
        }
        for (let a = 0; a < nr; a++) for (let b = 0; b < cols; b++) {
          const k = base + a * (cols + 1) + b, k2 = k + cols + 1;
          if (side) i.push(k, k2, k + 1, k + 1, k2, k2 + 1); else i.push(k, k + 1, k2, k + 1, k2 + 1, k2);
        }
      }
      return { p, n, i, t };
    };
    this.add(sheet(0, 1, rows, 0, 2), col);
    if (trim) { const keep = this.surf; this.mat(0.7, 0.8); this.add(sheet(0.9, 0.97, 1, 0.008, 1), trim); this.surf = keep; }
    return this;
  }
  // flat double-sided quad strip etc.
  raw(P, col, x = 0, y = 0, z = 0) { return this.add(flatTris(P), col, x, y, z); }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.S, 3));
    if (this.useAnim) g.setAttribute('anim', new THREE.Float32BufferAttribute(this.A, 4));
    g.setIndex(this.P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}
