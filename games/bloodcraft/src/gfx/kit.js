// A small modelling kit. Every model in the Vale is assembled from these
// primitives into one vertex-coloured, optionally skinned, geometry.
import * as THREE from 'three';

const _c = new THREE.Color(), _c2 = new THREE.Color();
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
export const col = (c) => (c && c.isColor ? c : new THREE.Color(c));
export const mix = (a, b, t) => col(a).clone().lerp(col(b), t);
export const shade = (c, k) => col(c).clone().multiplyScalar(k);

export function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), fx), l(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), fx), fy),
    l(l(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), fx), l(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), fx), fy), fz);
}

// Raw primitive: {p:[x,y,z..], n:[..], i:[..], t:[0..1 along length]}
function finish(p, i, t, flat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(i);
  let out = g;
  if (flat) { out = g.toNonIndexed(); if (t) out.userData.t = i.map((k) => t[k]); }
  else out.userData.t = t;
  out.computeVertexNormals();
  return out;
}

const cache = new Map();
const memo = (k, f) => { let g = cache.get(k); if (!g) { g = f(); cache.set(k, g); } return g; };

// Surface of revolution around Y. prof: [[r, y], ...] bottom to top.
export function lathe(prof, seg = 8, o = {}) {
  const p = [], idx = [], t = [];
  const rows = prof.length, arc = o.arc ?? Math.PI * 2, a0 = o.a0 ?? 0;
  for (let j = 0; j < rows; j++) for (let s = 0; s <= seg; s++) {
    const a = a0 + (s / seg) * arc;
    let r = prof[j][0];
    if (o.wob) r *= 1 + o.wob(s % seg, j, a);
    const y = prof[j][1] + (o.jag ? o.jag(s % seg, j, a) : 0);
    p.push(Math.sin(a) * r * (o.sx ?? 1), y, Math.cos(a) * r * (o.sz ?? 1));
    t.push(j / (rows - 1));
  }
  for (let j = 0; j < rows - 1; j++) for (let s = 0; s < seg; s++) {
    const a = j * (seg + 1) + s, b = a + seg + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = finish(p, idx, t, o.flat);
  if (!o.flat && arc >= 6.28) { // weld the seam normals
    const n = g.attributes.normal;
    for (let j = 0; j < rows; j++) {
      const a = j * (seg + 1), b = a + seg;
      _n.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, _n.x, _n.y, _n.z); n.setXYZ(b, _n.x, _n.y, _n.z);
    }
  }
  return g;
}

// Tube swept along points [[x,y,z,r],...].
export function tube(pts, seg = 6, o = {}) {
  let P = pts.map((q) => new THREE.Vector3(q[0], q[1], q[2])), Rr = pts.map((q) => q[3] ?? 0.1);
  if (o.smooth && P.length > 2) {
    const curve = new THREE.CatmullRomCurve3(P), n = (P.length - 1) * o.smooth, R0 = Rr;
    P = curve.getPoints(n);
    Rr = P.map((_, i) => { const f = (i / n) * (R0.length - 1), k = Math.min(R0.length - 2, Math.floor(f)); return R0[k] + (R0[k + 1] - R0[k]) * (f - k); });
  }
  const p = [], idx = [], t = [];
  const tan = new THREE.Vector3(), nor = new THREE.Vector3(), bin = new THREE.Vector3();
  let prev = null;
  for (let j = 0; j < P.length; j++) {
    tan.subVectors(P[Math.min(P.length - 1, j + 1)], P[Math.max(0, j - 1)]).normalize();
    if (!prev) { nor.set(Math.abs(tan.y) < 0.9 ? 0 : 1, Math.abs(tan.y) < 0.9 ? 1 : 0, 0); if (o.up) nor.set(...o.up); }
    else nor.copy(prev);
    nor.addScaledVector(tan, -nor.dot(tan)).normalize();
    prev = nor.clone();
    bin.crossVectors(tan, nor);
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2 + (o.twist || 0), r = Rr[j];
      const cx = Math.cos(a) * r * (o.sx ?? 1), cy = Math.sin(a) * r * (o.sy ?? 1);
      p.push(P[j].x + nor.x * cx + bin.x * cy, P[j].y + nor.y * cx + bin.y * cy, P[j].z + nor.z * cx + bin.z * cy);
      t.push(j / (P.length - 1));
    }
  }
  for (let j = 0; j < P.length - 1; j++) for (let s = 0; s < seg; s++) {
    const a = j * (seg + 1) + s, b = a + seg + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  return finish(p, idx, t, o.flat);
}

export function blob(detail = 1, amp = 0.2, seed = 0, freq = 1.6, flat = false) {
  return memo(`b${detail},${amp},${seed},${freq},${flat}`, () => {
    let g = new THREE.IcosahedronGeometry(1, detail);
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i);
      const k = 1 + (noise3(_v.x * freq + seed * 7.1, _v.y * freq + seed * 3.3, _v.z * freq) - 0.5) * 2 * amp;
      pos.setXYZ(i, _v.x * k, _v.y * k, _v.z * k);
    }
    if (!flat) g = weld(g);
    g.computeVertexNormals();
    return g;
  });
}
function weld(g) {
  const pos = g.attributes.position, map = new Map(), p = [], idx = [];
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    let n = map.get(k);
    if (n === undefined) { n = p.length / 3; map.set(k, n); p.push(pos.getX(i), pos.getY(i), pos.getZ(i)); }
    idx.push(n);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setIndex(idx);
  return o;
}
export const sphere = (w = 10, h = 7) => memo(`s${w},${h}`, () => new THREE.SphereGeometry(1, w, h));
export const box = () => memo('box', () => new THREE.BoxGeometry(1, 1, 1));
// Chamfered box: catches a highlight on its edges like hand-painted trim.
export function bevel(w, h, d, b = 0.06, taper = 1) {
  return memo(`v${w},${h},${d},${b},${taper}`, () => {
    const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b;
    s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x * taper, y); s.lineTo(-x * taper, y); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 1 });
    g.translate(0, 0, -(d - 2 * b) / 2);
    return g;
  });
}
// Extruded silhouette in XY, centred on Z.
export function slab(pts, depth, b = 0) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  return g;
}
export const cyl = (rt, rb, h, seg = 8, open = false) => memo(`c${rt},${rb},${h},${seg},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
export const cone = (r, h, seg = 6) => memo(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0));
export const torus = (r, t, a = Math.PI * 2, rs = 6, ts = 16) => memo(`t${r},${t},${a},${rs},${ts}`, () => new THREE.TorusGeometry(r, t, rs, ts, a));
export const octa = () => memo('octa', () => new THREE.OctahedronGeometry(1, 0));
// Double-sided-free cloth sheet hanging from y=0 down to -h.
export function sheet(w0, w1, h, nx = 4, ny = 4, curve = 0, rag = 0) {
  const p = [], idx = [], t = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx - 0.5, v = j / ny, w = w0 + (w1 - w0) * v;
    const r = j === ny && rag ? (i % 2 ? rag : 0) : 0;
    p.push(u * w, -v * h + r, -curve * (1 - 4 * u * u) + Math.sin(i * 2.1) * (0.02 + 0.07 * v) * w);
    t.push(v);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  return finish(p, idx, t);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

export class Kit {
  constructor(skinned = false) {
    this.P = []; this.N = []; this.C = []; this.X = []; this.I = []; this.B = []; this.W = [];
    this.skinned = skinned; this.stack = [new THREE.Matrix4()]; this.bone = 0; this.bones = []; this.glow = 0; this.sway = 0;
  }
  get m() { return this.stack[this.stack.length - 1]; }
  get count() { return this.P.length / 3; }
  defBone(name, parent, x, y, z) { this.bones.push({ name, parent, x, y, z }); return this.bones.length - 1; }
  on(name) { this.bone = typeof name === 'number' ? name : this.bones.findIndex((b) => b.name === name); if (this.bone < 0) throw new Error('bone ' + name); return this; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s));
    this.stack.push(this.m.clone().multiply(_m)); return this;
  }
  pop() { this.stack.pop(); return this; }

  // o: {at, rot, s, c, c2 (top colour), glow, sway, jit, grad:[y0,y1], skin}
  add(g, c, o = {}) {
    const at = o.at || [0, 0, 0], r = o.rot || [0, 0, 0], s = o.s ?? 1;
    _m.compose(_p.set(at[0], at[1], at[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2], o.order || 'XYZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.set(s[0], s[1], s[2]));
    const local = _m.clone();
    const M = this.m.clone().multiply(local);
    _nm.getNormalMatrix(M);
    const pos = g.attributes.position, nor = g.attributes.normal, base = this.count;
    const c1 = col(c).clone(), c2 = o.c2 !== undefined ? col(o.c2).clone() : null;
    let y0 = Infinity, y1 = -Infinity;
    const flip = M.determinant() < 0;
    const tmp = [];
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(local);
      tmp.push(_v.x, _v.y, _v.z);
      if (_v.y < y0) y0 = _v.y; if (_v.y > y1) y1 = _v.y;
    }
    if (o.grad) [y0, y1] = o.grad;
    const glow = o.glow ?? this.glow, sway = o.sway ?? 0, T = g.userData.t;
    for (let i = 0; i < pos.count; i++) {
      const lx = tmp[i * 3], ly = tmp[i * 3 + 1], lz = tmp[i * 3 + 2];
      _v.set(lx, ly, lz).applyMatrix4(this.m);
      _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize();
      if (o.up) _n.lerp(_p.set(0, 1, 0), o.up).normalize();
      if (o.radial) { _p.set(lx - o.radial[0], ly - o.radial[1], lz - o.radial[2]).normalize().transformDirection(this.m); _n.lerp(_p, o.radial[3] ?? 0.7).normalize(); }
      this.P.push(_v.x, _v.y, _v.z); this.N.push(_n.x, _n.y, _n.z);
      const f = o.along && T ? T[i] : (ly - y0) / Math.max(1e-5, y1 - y0);
      _c.copy(c1); if (c2) _c.lerp(c2, Math.min(1, Math.max(0, f)));
      if (o.jit) _c.multiplyScalar(1 + (hash3(Math.round(_v.x * 9), Math.round(_v.y * 9), Math.round(_v.z * 9)) - 0.5) * o.jit);
      if (o.fn) o.fn(_c, lx, ly, lz, _n);
      this.C.push(_c.r, _c.g, _c.b);
      this.X.push(glow, sway ? sway * (o.along && T ? T[i] : Math.min(1, Math.max(0, f))) : 0);
      if (this.skinned) {
        if (o.skin) { const [a, b, w] = o.skin(lx, ly, lz, T ? T[i] : f); this.B.push(a, b, 0, 0); this.W.push(1 - w, w, 0, 0); }
        else { this.B.push(this.bone, 0, 0, 0); this.W.push(1, 0, 0, 0); }
      }
    }
    const idx = g.index ? g.index.array : null, n = idx ? idx.length : pos.count;
    // Back faces get their own vertices so that their normals face outward.
    const back = base + pos.count;
    if (o.two) {
      const dup = (arr, w, k = 1) => { for (let i = 0; i < pos.count * w; i++) arr.push(arr[base * w + i] * k); };
      dup(this.P, 3); dup(this.N, 3, -1); dup(this.C, 3); dup(this.X, 2);
      if (this.skinned) { dup(this.B, 4); dup(this.W, 4); }
    }
    for (let i = 0; i < n; i += 3) {
      const a = idx ? idx[i] : i, b = idx ? idx[i + 1] : i + 1, d = idx ? idx[i + 2] : i + 2;
      if (flip) this.I.push(base + a, base + d, base + b); else this.I.push(base + a, base + b, base + d);
      if (o.two) { if (flip) this.I.push(back + a, back + b, back + d); else this.I.push(back + a, back + d, back + b); }
    }
    return this;
  }
  // Mirror helper: run fn for both sides with s = ±1.
  both(fn) { fn(1); fn(-1); return this; }
  bi(name) { return this.bones.findIndex((b) => b.name === name); }

  // Append a prebuilt kit (static batching).
  merge(k, m, tint) {
    const base = this.count; _nm.getNormalMatrix(m);
    for (let i = 0; i < k.P.length; i += 3) {
      _v.set(k.P[i], k.P[i + 1], k.P[i + 2]).applyMatrix4(m); this.P.push(_v.x, _v.y, _v.z);
      _n.set(k.N[i], k.N[i + 1], k.N[i + 2]).applyMatrix3(_nm); this.N.push(_n.x, _n.y, _n.z);
      if (tint) this.C.push(k.C[i] * tint.r, k.C[i + 1] * tint.g, k.C[i + 2] * tint.b); else this.C.push(k.C[i], k.C[i + 1], k.C[i + 2]);
    }
    for (let i = 0; i < k.X.length; i++) this.X.push(k.X[i]);
    for (let i = 0; i < k.I.length; i++) this.I.push(base + k.I[i]);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('fx', new THREE.Float32BufferAttribute(this.X, 2));
    if (this.skinned) {
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.B, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.W, 4));
    }
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
