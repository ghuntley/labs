// Builds merged static geometry for a set, bucketed by material and chunk.
import * as THREE from './three.js';
import { surf, glow, facade, tileOf, SURF, reliefOf } from './mats.js';
import { FAR, Solids, obb, exposure, facesOf, emitBox } from './edges.js';
import { NOREFL } from './renderer.js';

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export const col = c => (c?.isColor ? c : _c.set(c ?? 0xffffff));

class Bucket {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.e = []; this.f = []; this.k = 0; }
  // Fills in edge and form data for vertices that carry none.
  pad(depth = 1, radius = -1) { while (this.f.length < this.k * 2) { this.e.push(FAR, FAR, FAR, FAR); this.f.push(depth, radius); } }
  geo(fuv, form) {
    const g = new THREE.BufferGeometry();
    if (form) { this.pad(); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(this.e, 4)); g.setAttribute('aForm', new THREE.Float32BufferAttribute(this.f, 2)); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute(fuv ? 'fuv' : 'uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.k > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

const prim = {};
// Texture scale for a wrapped cylinder: a whole number of tiles around it, the same density along it.
function wrap(mat, r, h, mid) { const t = tileOf(mat), q = r * 6.283 / t, n = q < 0.7 ? q : Math.round(q); return { uvk: n * t, uvv: h * n * t / (r * 6.283), round: mid }; }
const cached = (k, f) => prim[k] ||= f();

export class Kit {
  constructor({ chunk = 160 } = {}) {
    this.b = new Map(); this.chunk = chunk; this.stack = [new THREE.Matrix4()]; this.lights = [];
    this.solids = []; this.need = new Set(); this.custom = {}; this.seed = 1; this.ground = false;
    this.boxes = []; this.slabs = []; this.sheets = []; this.rounds = []; this.lands = []; this.bevel = 1; this.carve = 0;
  }
  get M() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.setScalar(s));
    this.stack.push(this.M.clone().multiply(_m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  at(x, y, z, ry, fn, s = 1) { this.push(x, y, z, ry, s); fn(this); this.pop(); return this; }
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.M); }

  bucket(mat) {
    let key = mat;
    if (typeof mat === 'number') key = 'glow' + mat;
    else if (this.ground) key = mat + ':g';
    if (SURF[mat]) this.need.add(mat);
    if (this.dry) { const b = this.dryB ||= new Bucket(); b.p.length = b.n.length = b.u.length = b.c.length = b.i.length = 0; b.k = 0; return b; }
    const e = this.M.elements, cx = Math.floor((this.cx ?? e[12]) / this.chunk), cz = Math.floor((this.cz ?? e[14]) / this.chunk);
    const id = key + '|' + cx + '|' + cz;
    let b = this.b.get(id); if (!b) { b = new Bucket(); b.key = key; b.mat = mat; b.g = this.ground; this.b.set(id, b); }
    return b;
  }

  // Emit one vertex in local space.
  vert(b, x, y, z, nx, ny, nz, u, v, c, shade = 1) {
    const e = this.M.elements, n = this._n.elements;
    const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
    b.p.push(wx, wy, wz);
    let ax = n[0] * nx + n[3] * ny + n[6] * nz, ay = n[1] * nx + n[4] * ny + n[7] * nz, az = n[2] * nx + n[5] * ny + n[8] * nz;
    const l = Math.hypot(ax, ay, az) || 1; b.n.push(ax / l, ay / l, az / l);
    b.u.push(u, v);
    b.c.push(c.r * shade, c.g * shade, c.b * shade);
    return b.k++;
  }
  begin(mat, x, z, c) {
    _v.set(x, 0, z).applyMatrix4(this.M); this.cx = _v.x; this.cz = _v.z;
    const b = this.bucket(mat); b.glow = typeof mat === 'number';
    this._n = _n.getNormalMatrix(this.M);
    this._c = (this._cc ||= new THREE.Color()).copy(col(c));
    return b;
  }

  // Quad from four corners (counter-clockwise seen from the front). uv in metres.
  quad(mat, c, a, b2, c2, d, uv, shade) {
    const b = this.begin(mat, a[0], a[2], c);
    this._quad(b, mat, a, b2, c2, d, uv, shade);
    if (!this.dry && !this.quiet) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = b.k - 4; i < b.k; i++) for (let j = 0; j < 3; j++) { const v = b.p[i * 3 + j]; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; } this.sheets.push({ lo, hi, mat }); }
    return this;
  }
  _quad(b, mat, a, p1, p2, p3, uv, shade) {
    const ux = p1[0] - a[0], uy = p1[1] - a[1], uz = p1[2] - a[2], vx = p3[0] - a[0], vy = p3[1] - a[1], vz = p3[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (!uv) { const t = tileOf(mat), w = Math.hypot(ux, uy, uz) / t, h = Math.hypot(vx, vy, vz) / t, o = (a[0] * 0.37 + a[2] * 0.11) % 1; uv = [o, 0, o + w, 0, o + w, -h, o, -h]; }
    const i = b.k, P = [a, p1, p2, p3];
    for (let k = 0; k < 4; k++) this.vert(b, P[k][0], P[k][1], P[k][2], nx, ny, nz, uv[k * 2], uv[k * 2 + 1], this._c, shade ? shade[k] : 1);
    b.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  // Box with its base centre at x,y,z. o: {ry, top, skip:'b' bottom etc, taper}
  box(mat, c, x, y, z, w, h, d, o) {
    if (o?.ry || o?.rx || o?.rz) { this.push(x, y, z, o.ry || 0, 1, o.rx || 0, o.rz || 0); this.box(mat, c, 0, 0, 0, w, h, d, { ...o, ry: 0, rx: 0, rz: 0 }); this.pop(); return this; }
    if (!this.dry && this.bevel && typeof mat === 'string' && !mat.startsWith('fac') && !this.custom[mat] && !o?.taper && !o?.taperZ && !o?.raw && w > 0 && h > 0 && d > 0 && (o?.skip ?? '').length < 4) {
      // finished in build(), once every neighbour is known
      if (SURF[mat]) this.need.add(mat); if (SURF[o?.top]) this.need.add(o.top);
      const sk = o?.skip ?? (y <= 0.01 ? 'b' : '');
      this.boxes.push(obb(this.M.elements, x, y + h / 2, z, w / 2, h / 2, d / 2, { mat, col: col(c).clone(), top: o?.top, topC: o?.top ? col(o.topC ?? c).clone() : null, has: facesOf(sk), at: [x, y, z], g: this.ground, o }));
      if (o?.solid) this.solid(x, z, w, d, 0, h);
      return this;
    }
    if (!this.dry && this.bevel && typeof mat === 'string' && w > 0 && h > 0 && d > 0 && (o?.skip ?? '').length < 4) this.slabs.push(obb(this.M.elements, x, y + h / 2, z, w / 2, h / 2, d / 2, { mat }));
    const b = this.begin(mat, x, z, c), t = tileOf(mat);
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    const tp = o?.taper || 0, tx0 = x0 + tp, tx1 = x1 - tp, tz0 = z0 + (o?.taperZ ?? tp), tz1 = z1 - (o?.taperZ ?? tp);
    const fac = typeof mat === 'string' && mat.startsWith('fac');
    const s = fac ? 1 : t, off = fac ? (this.seed++ % 50) * 4096 : (x * 0.13 + z * 0.29) % 1;
    const sg = fac ? 1 : -1;
    const uv = (len, k = 0) => [off + k, y / s * sg, off + k + len / s, y / s * sg, off + k + len / s, y1 / s * sg, off + k, y1 / s * sg];
    const sk = o?.skip ?? (y <= 0.01 ? 'b' : '');
    if (!sk.includes('f')) this._quad(b, mat, [x0, y, z1], [x1, y, z1], [tx1, y1, tz1], [tx0, y1, tz1], uv(w));
    if (!sk.includes('k')) this._quad(b, mat, [x1, y, z0], [x0, y, z0], [tx0, y1, tz0], [tx1, y1, tz0], uv(w, fac ? 400 : 0));
    if (!sk.includes('r')) this._quad(b, mat, [x1, y, z1], [x1, y, z0], [tx1, y1, tz0], [tx1, y1, tz1], uv(d, fac ? 800 : 0));
    if (!sk.includes('l')) this._quad(b, mat, [x0, y, z0], [x0, y, z1], [tx0, y1, tz1], [tx0, y1, tz0], uv(d, fac ? 1200 : 0));
    const tuv = [tx0 / t, tz1 / t, tx1 / t, tz1 / t, tx1 / t, tz0 / t, tx0 / t, tz0 / t];
    if (!sk.includes('t')) {
      if (fac || o?.top) { const tm = o?.top || 'concrete'; const tb = this.begin(tm, x, z, o?.topC ?? (fac ? 0x555555 : c)); tb.glow = typeof tm === 'number'; this._quad(tb, tm, [tx0, y1, tz1], [tx1, y1, tz1], [tx1, y1, tz0], [tx0, y1, tz0], tuv); this.begin(mat, x, z, c); }
      else this._quad(b, mat, [tx0, y1, tz1], [tx1, y1, tz1], [tx1, y1, tz0], [tx0, y1, tz0], tuv);
    }
    if (!sk.includes('b')) this._quad(b, mat, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], tuv, [0.6, 0.6, 0.6, 0.6]);
    if (o?.solid) this.solid(x, z, w, d, 0, h);
    return this;
  }
  // Flat ground rectangle.
  floor(mat, c, x, y, z, w, d, seg = 0) {
    const was = this.ground; this.ground = y === 0 || this.ground;
    if (!this.dry && typeof mat === 'string') this.slabs.push(obb(this.M.elements, x, y - 0.05, z, w / 2, 0.05, d / 2, { mat, col: col(c).clone(), slab: 1, y: this.world(x, y, z).y }));
    const t = tileOf(mat), n = seg || Math.max(1, Math.ceil(Math.max(w, d) / 80));
    const nx = Math.max(1, Math.round(n * w / Math.max(w, d))), nz = Math.max(1, Math.round(n * d / Math.max(w, d)));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x0 = x - w / 2 + w * i / nx, x1 = x0 + w / nx, z0 = z - d / 2 + d * j / nz, z1 = z0 + d / nz;
      const b = this.begin(mat, (x0 + x1) / 2, (z0 + z1) / 2, c);
      this._quad(b, mat, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [x0 / t, z1 / t, x1 / t, z1 / t, x1 / t, z0 / t, x0 / t, z0 / t]);
    }
    this.ground = was; return this;
  }
  ceil(mat, c, x, y, z, w, d) { const t = tileOf(mat); this.quiet = true;
    if (!this.dry && typeof mat === 'string') this.slabs.push(obb(this.M.elements, x, y + 0.05, z, w / 2, 0.05, d / 2, { mat, slab: -1 }));
    this.quad(mat, c, [x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2], [0, 0, w / t, 0, w / t, d / t, 0, d / t]); this.quiet = false; return this; }
  // Vertical panel centred at x,z facing +z rotated by ry.
  panel(mat, c, x, y, z, w, h, ry = 0, uv) {
    this.push(x, y, z, ry);
    this.quad(mat, c, [-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], uv);
    return this.pop();
  }

  // Any three.js geometry.
  geo(mat, c, g, x = 0, y = 0, z = 0, { ry = 0, rx = 0, rz = 0, s = 1, sx = s, sy = s, sz = s, uvk = 1, keepUv = false, round = 0, uvv = 0 } = {}) {
    if (this.dry) return this;
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
    this.stack.push(this.M.clone().multiply(_m));
    const b = this.begin(mat, 0, 0, c), P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, C = g.attributes.color, base = b.k;
    const t = keepUv ? 1 : tileOf(mat) / uvk, tv = uvv ? -tileOf(mat) / uvv : t, cc = new THREE.Color();
    if (round) b.pad();
    for (let i = 0; i < P.count; i++) {
      cc.copy(this._c); if (C) { cc.r *= C.getX(i); cc.g *= C.getY(i); cc.b *= C.getZ(i); }
      const cap = uvv && Math.abs(N.getY(i)) > 0.9;
      this.vert(b, P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), T ? T.getX(i) / t : 0, T ? T.getY(i) / (cap ? t : tv) : 0, cc);
      if (round) { b.e.push(FAR, FAR, FAR, FAR); b.f.push(round * 0.25, cap ? 0 : round); }
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) b.i.push(base + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) b.i.push(base + i);
    return this.pop();
  }
  cyl(mat, c, x, y, z, r, h, o = {}) {
    let n = o.n || (r > 3 ? 24 : r > 0.5 ? 14 : 8); const k = o.r2 === undefined ? 1 : +(o.r2 / r).toFixed(2);
    const tex = !!SURF[mat];
    if (tex && !this.lo && r > 0.1) n = Math.max(n, r > 1 ? 28 : 14);
    const g = cached(`c${n}_${k}_${o.open ? 1 : 0}`, () => new THREE.CylinderGeometry(k, 1, 1, n, 1, !!o.open).translate(0, 0.5, 0));
    if (tex && !this.dry && !o.rx && !o.rz) { const p = this.world(x, y, z); this.rounds.push({ x: p.x, y: p.y, z: p.z, r, h }); }
    return this.geo(mat, c, g, x, y, z, { ...o, sx: r, sy: h, sz: r, ...(tex ? wrap(mat, r, h, (r + (o.r2 ?? r)) / 2) : { uvk: Math.max(1, r * 6.28) }) });
  }
  ball(mat, c, x, y, z, r, o = {}) {
    const tex = !!SURF[mat]; let n = o.n || (r > 4 ? 24 : r > 0.6 ? 14 : 8); if (tex && !this.lo && r > 0.1) n = Math.max(n, 18);
    const g = cached('s' + n + (o.half ? 'h' : ''), () => new THREE.SphereGeometry(1, n, Math.max(4, n >> 1), 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI));
    return this.geo(mat, c, g, x, y, z, { uvk: r * 6, ...(tex ? { uvv: r * 3, round: r } : {}), ...o, sx: (o.sx || 1) * r, sy: (o.sy || 1) * r, sz: (o.sz || 1) * r });
  }
  // Cylinder between two points.
  rod(mat, c, a, b, r, n = 6) {
    if (this.dry) return this;
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    const tex = !!SURF[mat]; if (tex && !this.lo && r > 0.1) n = Math.max(n, 10);
    if (!tex && L > 1.5 && typeof mat === 'string') { const A = this.world(...a).toArray(), B = this.world(...b).toArray(); this.sheets.push({ lo: A.map((v, i) => Math.min(v, B[i]) - r), hi: A.map((v, i) => Math.max(v, B[i]) + r), mat, rod: true }); }
    const g = cached(`c${n}_1_1`, () => new THREE.CylinderGeometry(1, 1, 1, n, 1, true).translate(0, 0.5, 0));
    _q.setFromUnitVectors(_v.set(0, 1, 0), d.normalize());
    _m.compose(_p.set(...a), _q, _s.set(r, L, r));
    this.stack.push(this.M.clone().multiply(_m)); this.geo(mat, c, g, 0, 0, 0, tex ? wrap(mat, r, L, r) : undefined); return this.pop();
  }
  // Gable roof along x.
  gable(mat, c, x, y, z, w, h, d, wall = mat, wc = c, o = 0.3) {
    const x0 = x - w / 2 - o, x1 = x + w / 2 + o, z0 = z - d / 2 - o, z1 = z + d / 2 + o;
    this.quad(mat, c, [x0, y, z1], [x1, y, z1], [x1, y + h, z], [x0, y + h, z]);
    this.quad(mat, c, [x1, y, z0], [x0, y, z0], [x0, y + h, z], [x1, y + h, z]);
    this.quad('matte', 0x333333, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
    if (!this.dry && !this.lo && o > 0) {
      // ridge capping, fascia boards and barge boards give the roof an edge
      const L = Math.hypot(h, d / 2 + o), pitch = Math.atan2(h, d / 2 + o);
      this.box(mat, c, x, y + h - 0.06, z, x1 - x0 + 0.04, 0.14, 0.3, { skip: 'b' });
      for (const s of [1, -1]) {
        this.box('satin', 0xcfcac0, x, y - 0.16, z + s * (d / 2 + o), x1 - x0, 0.18, 0.04, { skip: '' });
        for (const e of [x0, x1]) this.box('satin', 0xcfcac0, e, y + h / 2 - 0.1, z + s * (d / 4 + o / 2), 0.05, 0.16, L, { rx: s * pitch, skip: '' });
      }
    }
    const b = this.begin(wall, x, z, wc), t = tileOf(wall);
    for (const s of [1, -1]) {
      const X = x + s * w / 2, i = b.k;
      this.vert(b, X, y, z + s * d / 2, s, 0, 0, 0, 0, this._c); this.vert(b, X, y, z - s * d / 2, s, 0, 0, d / t, 0, this._c); this.vert(b, X, y + h, z, s, 0, 0, d / t / 2, -h / t, this._c);
      b.i.push(i, i + 1, i + 2);
    }
    return this;
  }
  hip(mat, c, x, y, z, w, h, d, inset = d / 2) { return this.box(mat, c, x, y, z, w, h, d, { taper: Math.min(inset, w / 2 - 0.01), taperZ: Math.min(inset, d / 2 - 0.01), skip: 't' }); }

  light(x, y, z, c, r = 12, k = 1, o = {}) { const p = this.world(x, y, z); const L = { x: p.x, y: p.y, z: p.z, c: new THREE.Color(c), r, k, ...o }; this.lights.push(L); return L; }
  solid(x, z, w, d, ry = 0, h = 3) {
    const p = this.world(x, 0, z), e = this.M.elements, a = Math.atan2(e[8], e[10]) + ry, s = Math.hypot(e[0], e[2]);
    this.solids.push({ x: p.x, z: p.z, hw: w / 2 * s, hd: d / 2 * s, a, h }); return this;
  }

  // Everything solid this kit holds, for finding free edges and free space.
  occupancy() {
    if (this.occ) return this.occ;
    const S = this.occ = new Solids();
    for (const s of this.boxes) S.add(s); for (const s of this.slabs) S.add(s);
    return S;
  }
  landAt(x, z) { for (const l of this.lands) if (Math.abs(x - l.x) < l.r && Math.abs(z - l.z) < l.r) return l.fn(x, z); return -Infinity; }
  finishBoxes() {
    if (!this.boxes.length) return;
    const S = this.occupancy(), ground = this.lands.length ? (x, z) => this.landAt(x, z) : null, was = this.ground;
    for (const s of this.boxes) {
      const dims = s.h.map(v => v * 2).sort((a, b) => a - b), [thin, mid, long] = dims;
      const open = thin < 0.012 || long < 0.08 || s.o?.flat ? new Uint8Array(12) : exposure(s, S, ground);
      s.open = open;
      const depth = reliefOf(s.mat), limit = thin * 0.3;
      // deep relief carves its own outline; everything else gets a rounded arris
      const carved = this.carve && Math.min(depth, limit) >= this.carve;
      let bev = 0;
      if (!carved && this.bevel > 1 && s.mat !== 'glass' && s.mat !== 'mirror' && !s.o?.sharp) bev = Math.min(thin * 0.2, Math.max(0.004, Math.min(0.022, mid * 0.03)) * (long > 30 ? 3 : 1) * (this.unit || 1));
      if (bev < 0.0025) bev = 0;
      this.ground = s.g;
      const [x, y, z] = s.at, off = (x * 0.13 + z * 0.29) % 1;
      const main = this.bucketAt(s.mat, s.c); main.pad();
      const top = s.top ? this.bucketAt(s.top, s.c) : main; top.pad();
      const uvOf = (f, p) => {
        const t = tileOf(f === 2 && s.top ? s.top : s.mat), X = x + p[0], Y = y + s.h[1] + p[1], Z = z + p[2];
        switch (f) {
          case 0: return [off + (s.h[2] - p[2]) / t, -Y / t];
          case 1: return [off + (s.h[2] + p[2]) / t, -Y / t];
          case 4: return [off + (s.h[0] + p[0]) / t, -Y / t];
          case 5: return [off + (s.h[0] - p[0]) / t, -Y / t];
          default: return [X / t, Z / t];
        }
      };
      // the tops of broad boxes are floors, decks and roads: a negative form marks them as walked on
      const deck = Math.min(s.h[0], s.h[2]) > 0.9 * (this.unit || 1) || s.o?.deck ? -1 : 0;
      emitBox(s, open, bev, uvOf, (f, vs) => {
        const b = f === 2 ? top : main, c = f === 2 && s.top ? s.topC : s.col, sh = f === 3 ? 0.6 : 1, i = b.k;
        for (const v of vs) { b.p.push(v.p[0], v.p[1], v.p[2]); b.n.push(v.n[0], v.n[1], v.n[2]); b.u.push(v.uv[0], v.uv[1]); b.c.push(c.r * sh, c.g * sh, c.b * sh); b.e.push(v.edge[0], v.edge[1], v.edge[2], v.edge[3]); b.f.push(limit, f === 2 ? deck : 0); b.k++; }
        b.i.push(i, i + 1, i + 2); if (vs.length > 3) b.i.push(i, i + 2, i + 3);
      });
    }
    this.ground = was; this.built = this.boxes; this.boxes = [];
  }
  bucketAt(mat, c) { this.cx = c[0]; this.cz = c[2]; const b = this.bucket(mat); b.glow = typeof mat === 'number'; return b; }

  build(group = new THREE.Group(), { shadow = true } = {}) {
    this.finishBoxes();
    for (const b of this.b.values()) {
      if (!b.k) continue;
      let m, fuv = false, form = false;
      if (typeof b.mat === 'number') m = glow(b.mat);
      else if (this.custom[b.mat]) m = this.custom[b.mat];
      else if (b.mat.startsWith('fac')) { m = facade(+b.mat[3]); fuv = true; }
      else { m = surf(b.mat, b.g); form = true; }
      const mesh = new THREE.Mesh(b.geo(fuv, form), m); mesh.name = b.key;
      mesh.receiveShadow = !b.glow; mesh.castShadow = shadow && !b.glow && !b.g && !m.userData.noShadow;
      if (b.g) mesh.layers.set(NOREFL);
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    this.b.clear();
    return group;
  }
}

export function disposeTree(o) {
  o.traverse(n => {
    if (n.geometry && !n.geometry.userData.shared) n.geometry.dispose();
    const ms = Array.isArray(n.material) ? n.material : n.material ? [n.material] : [];
    for (const m of ms) if (!m.userData.shared) { if (m.userData.own) m.map?.dispose(); m.dispose(); }
    if (n.isInstancedMesh) n.dispose();
  });
  o.removeFromParent();
}
