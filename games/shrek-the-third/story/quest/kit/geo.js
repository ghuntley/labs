// Procedural modelling kit. Gathers triangles for the shared batched material under a transform stack.
// No DOM, so models can be built and measured in node as well as in the browser.
import * as THREE from '../../../vendor/three.module.min.js';
import { rng, fbm2, noise2 } from '../../../core/math.js';
import { MATS, IDS } from './mats.js';

const TAU = Math.PI * 2, OPEN = 1000;
const colCache = new Map(), _c = new THREE.Color();
// sRGB 0..1
export function rgb(c) {
  if (c == null) return null;
  if (Array.isArray(c)) return c;
  let v = colCache.get(c);
  if (!v) { if (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); else { const h = _c.set(c).getHex(); v = [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255]; } colCache.set(c, v); }
  return v;
}
export const shade = (c, k) => { const v = rgb(c); return [Math.min(1, v[0] * k), Math.min(1, v[1] * k), Math.min(1, v[2] * k)]; };
export const mixc = (a, b, t) => { const A = rgb(a), B = rgb(b); return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; };

// Growable typed storage keeps large builds quick.
class Arr {
  constructor(T = Float32Array, n = 4096) { this.T = T; this.a = new T(n); this.n = 0; }
  grow(k) { if (this.n + k > this.a.length) { const b = new this.T(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } }
  out() { return this.a.slice(0, this.n); }
}
class Buf {
  constructor(layer) { this.layer = layer; this.p = new Arr(); this.nr = new Arr(); this.uv = new Arr(); this.c = new Arr(Uint8Array); this.m = new Arr(Uint8Array); this.s = new Arr(); this.e = new Arr(); this.i = new Arr(Uint32Array); this.count = 0; }
}
const b8 = v => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);

export class Geo {
  constructor(o = {}) {
    this.bufs = new Map(); this.m = new THREE.Matrix4(); this.stack = [];
    this.r = rng(o.seed || 7); this.lod = o.lod ?? 1; // 0..1 detail
    this.vary = null; this.jit = 0; this.warp = null; this.ao = null; this.wind = 0; this.glow = null; this.flags = 0; this.layer = null;
    this.uvK = 1; this.uvRot = false; this.sub = o.sub || 0; this.carve = o.carve ?? true; this.occ = 0;
    this.curv = 0; this.wear = 0; this.edge = null; this.lights = [];
    this.use(o.mat || 'stone');
  }
  // ------------------------------------------------------------ state
  // use('stone') | use('paint', '#3060a0') | use('paint:#3060a0')
  use(mat, color) {
    if (mat.includes(':')) [mat, color] = mat.split(':');
    const d = MATS[mat]; if (!d) throw new Error('unknown material ' + mat);
    this.matName = mat; this.def = d; this.color = color ? rgb(color) : d.col || null; this.bind();
    return this;
  }
  bind() { const L = this.layer && this.def.layer === 'solid' ? this.layer : this.def.layer; let b = this.bufs.get(L); if (!b) this.bufs.set(L, b = new Buf(L)); this.b = b; }
  col(c, k = 1) { const v = rgb(c) || this.def.mean; this.color = k === 1 ? v : shade(v, k); return this; }
  // Run fn with temporarily changed state.
  with(o, fn) {
    const K = ['vary', 'jit', 'warp', 'ao', 'wind', 'uvK', 'uvRot', 'sub', 'glow', 'flags', 'layer', 'carve', 'occ', 'lod'], s = K.map(k => this[k]), m0 = this.matName, c0 = this.color;
    for (const k of K) if (o[k] !== undefined) this[k] = o[k];
    if (o.mat) this.use(o.mat, o.col); else { if (o.col) this.col(o.col); this.bind(); }
    fn(this);
    K.forEach((k, i) => { this[k] = s[i]; }); this.use(m0); this.color = c0;
    return this;
  }
  is(mat, fn) { return this.with({ mat }, fn); }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    this.stack.push(this.m.clone());
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    const sc = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, sc));
    return this;
  }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z, ry, fn, s = 1) { if (typeof ry === 'function') { fn = ry; ry = 0; } this.push(x, y, z, ry, s); fn(this); return this.pop(); }
  rot(rx, ry, rz, fn) { this.push(0, 0, 0, ry, 1, rx, rz); fn(this); return this.pop(); }
  // Local point -> world.
  w(x, y, z) { const e = this.m.elements; return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; }
  // Record a light at a local point; the scene turns these into real lights.
  light(x, y, z, o = {}) { this.lights.push({ ...o, pos: this.w(x, y, z), ...(o.at ? { at: this.w(...o.at) } : {}) }); return this; }
  // Place fn so that local +Y runs from a to b. fn(length).
  along(a, b, fn, roll = 0) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll));
    this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1)));
    fn(L, this); return this.pop();
  }
  seg(n, min = 3) { return Math.max(min, Math.round(n * (0.4 + 0.6 * this.lod))); }
  get fine() { return this.lod >= 0.6; }

  // Begin a piece: per-piece colour and uv variation.
  piece() {
    const d = this.def, v = this.vary ?? d.vary;
    let c = this.color;
    if (v) { c = c || d.mean; const k = 1 + (this.r() - 0.5) * 2 * v, h = (this.r() - 0.5) * v * 0.5; this.pc = [b8(c[0] * k * (1 + h)), b8(c[1] * k), b8(c[2] * k * (1 - h)), 255]; }
    else this.pc = c ? [b8(c[0]), b8(c[1]), b8(c[2]), 255] : [255, 255, 255, 0];
    this.uo = this.r() * 7; this.vo = this.r() * 7;
    this.k = 1 / ((d.scale || 1) * this.uvK);
    this.pm = [d.i, b8((this.glow ?? d.glow) / 8), 0, d.flags | this.flags];
    return this;
  }
  vert(x, y, z, nx, ny, nz, u, v, ck = 1) {
    const e = this.m.elements, b = this.b;
    let X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
    let NX = e[0] * nx + e[4] * ny + e[8] * nz, NY = e[1] * nx + e[5] * ny + e[9] * nz, NZ = e[2] * nx + e[6] * ny + e[10] * nz;
    const l = Math.sqrt(NX * NX + NY * NY + NZ * NZ) || 1; NX /= l; NY /= l; NZ /= l;
    if (this.warp) { const w = this.warp(X, Y, Z); X = w[0]; Y = w[1]; Z = w[2]; }
    let A = b.p; A.grow(3); A.a[A.n++] = X; A.a[A.n++] = Y; A.a[A.n++] = Z;
    A = b.nr; A.grow(3); A.a[A.n++] = NX; A.a[A.n++] = NY; A.a[A.n++] = NZ;
    A = b.uv; A.grow(2);
    if (this.rawUv) { A.a[A.n++] = u; A.a[A.n++] = v; } else if (this.uvRot) { A.a[A.n++] = (v + this.vo) * this.k; A.a[A.n++] = (u + this.uo) * this.k; } else { A.a[A.n++] = (u + this.uo) * this.k; A.a[A.n++] = (v + this.vo) * this.k; }
    let k = ck; if (this.ao) k *= this.ao(X, Y, Z, NX, NY, NZ);
    const c = this.pc, m = this.pm;
    A = b.c; A.grow(4); A.a[A.n++] = c[0]; A.a[A.n++] = c[1]; A.a[A.n++] = c[2]; A.a[A.n++] = c[3];
    const wd = typeof this.wind === 'function' ? this.wind(x, y, z) : this.wind;
    A = b.m; A.grow(4); A.a[A.n++] = m[0]; A.a[A.n++] = m[1]; A.a[A.n++] = b8(wd / 2); A.a[A.n++] = m[3];
    A = b.s; A.grow(4); A.a[A.n++] = this.curv; A.a[A.n++] = this.wear; A.a[A.n++] = Math.min(0.95, Math.max(0, 1 - k) + this.occ); A.a[A.n++] = this.edge ? this.edge[4] : 0;
    A = b.e; A.grow(4); const E = this.edge;
    if (E) { A.a[A.n++] = E[0]; A.a[A.n++] = E[1]; A.a[A.n++] = E[2]; A.a[A.n++] = E[3]; } else { A.a[A.n++] = OPEN; A.a[A.n++] = OPEN; A.a[A.n++] = OPEN; A.a[A.n++] = OPEN; }
    return b.count++;
  }
  tri(a, b, c) { const I = this.b.i; I.grow(3); I.a[I.n++] = a; I.a[I.n++] = b; I.a[I.n++] = c; }
  quadI(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // Should the long axis (u when longU) follow the texture grain?
  swapFor(longU) { const g = this.def.grain; return g ? (g === 'u') !== longU : false; }

  // Flat quad a,b,c,d counter-clockwise seen from the front. uv from edge lengths.
  // o.edges: 1 carve, 2 wear only. o.open: bitmask of edges that are not convex (1 bottom, 2 top, 4 left, 8 right)
  quad(a, b, c, d, o = {}) {
    if (!o.keep) this.piece();
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const lu = Math.hypot(ux, uy, uz), lv = Math.hypot(vx, vy, vz), sub = o.sub ?? this.sub;
    const su = sub ? Math.max(1, Math.min(32, Math.round(lu / sub))) : 1, sv = sub ? Math.max(1, Math.min(32, Math.round(lv / sub))) : 1;
    const base = this.b.count, uv = o.uv, sw = !uv && this.swapFor(o.grainV ? false : lu >= lv), op = o.open || 0;
    for (let j = 0; j <= sv; j++) for (let i = 0; i <= su; i++) {
      const s = i / su, t = j / sv;
      const x = (a[0] + ux * s) * (1 - t) + (d[0] + (c[0] - d[0]) * s) * t, y = (a[1] + uy * s) * (1 - t) + (d[1] + (c[1] - d[1]) * s) * t, z = (a[2] + uz * s) * (1 - t) + (d[2] + (c[2] - d[2]) * s) * t;
      const ck = o.ck ? o.ck[0] + (o.ck[1] - o.ck[0]) * t : 1;
      if (o.edges) this.edge = [op & 4 ? OPEN : s * lu, op & 8 ? OPEN : (1 - s) * lu, op & 1 ? OPEN : t * lv, op & 2 ? OPEN : (1 - t) * lv, o.edges];
      if (uv) this.vert(x, y, z, nx, ny, nz, uv[0] + (uv[2] - uv[0]) * s, uv[1] + (uv[3] - uv[1]) * t, ck);
      else if (sw) this.vert(x, y, z, nx, ny, nz, t * lv, s * lu, ck);
      else this.vert(x, y, z, nx, ny, nz, s * lu, t * lv, ck);
    }
    this.edge = null;
    for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const q = base + j * (su + 1) + i; this.quadI(q, q + 1, q + su + 2, q + su + 1); }
    return this;
  }
  face(pts, o = {}) { // flat convex polygon
    if (!o.keep) this.piece();
    const [a, b, c] = pts; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const n = new THREE.Vector3(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize();
    const t = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(n).normalize(), bt = n.clone().cross(t);
    const i0 = this.b.count;
    for (const p of pts) this.vert(p[0], p[1], p[2], n.x, n.y, n.z, p[0] * t.x + p[1] * t.y + p[2] * t.z, p[0] * bt.x + p[1] * bt.y + p[2] * bt.z, o.ck ?? 1);
    for (let i = 1; i < pts.length - 1; i++) this.tri(i0, i0 + i, i0 + i + 1);
    return this;
  }

  // ------------------------------------------------------------ boxes
  // Box standing on y (base centre). o: {bev, ry, rx, rz, skip:'btnesw', taper, center, lo, hi, ground}
  box(w, h, d, x = 0, y = 0, z = 0, o = {}) {
    if (typeof o === 'number') o = { ry: o };
    const moved = o.ry || o.rx || o.rz;
    if (moved) { this.push(x, y, z, o.ry || 0, 1, o.rx || 0, o.rz || 0); x = y = z = 0; }
    const cy = o.center ? y : y + h / 2, mn = Math.min(w, h, d), mx = Math.max(w, h, d);
    // Relief carves the outline of stone and timber, so those stay sharp.
    const carve = this.def.carve && this.carve && o.bev === undefined && mn > 0.12 && this.lod >= 0.3;
    let bev = carve ? 0 : o.bev ?? Math.min(this.def.bev, mn * 0.2);
    if (this.lod < 0.3 || (mx < 0.25 && this.lod < 0.8) || mn < 0.015) bev = 0;
    this.piece();
    const hx = w / 2, hy = h / 2, hz = d / 2, skip = o.skip || '';
    const tp = o.taper ?? 1, tpz = o.taperZ ?? tp;
    const J = o.jit ?? this.jit, jit = J ? Array.from({ length: 8 }, () => [(this.r() - .5) * J, (this.r() - .5) * J, (this.r() - .5) * J]) : null;
    const P = (px, py, pz) => {
      if (tp !== 1 || tpz !== 1) { const t = (py + hy) / h; px *= 1 + (tp - 1) * t; pz *= 1 + (tpz - 1) * t; }
      if (jit) { const j = jit[(px > 0 ? 1 : 0) + (py > 0 ? 2 : 0) + (pz > 0 ? 4 : 0)]; px += j[0]; py += j[1]; pz += j[2]; }
      return [x + px, cy + py, z + pz];
    };
    const b = bev, X = hx - b, Y = hy - b, Z = hz - b, sub = o.sub ?? this.sub;
    const lo = o.lo ?? 1, hi = o.hi ?? 1, edges = b > 0 ? 0 : carve ? 1 : 2, grounded = skip.includes('b') || o.ground;
    const F = (key, a, bb, c, dd, side = true) => { if (!skip.includes(key)) this.quad(P(...a), P(...bb), P(...c), P(...dd), { keep: true, sub, ck: lo !== 1 || hi !== 1 ? (side ? [lo, hi] : key === 't' ? [hi, hi] : [lo, lo]) : null, grainV: o.grainV, edges, open: side && grounded ? 1 : 0 }); };
    F('s', [-X, -Y, hz], [X, -Y, hz], [X, Y, hz], [-X, Y, hz]);
    F('n', [X, -Y, -hz], [-X, -Y, -hz], [-X, Y, -hz], [X, Y, -hz]);
    F('e', [hx, -Y, Z], [hx, -Y, -Z], [hx, Y, -Z], [hx, Y, Z]);
    F('w', [-hx, -Y, -Z], [-hx, -Y, Z], [-hx, Y, Z], [-hx, Y, -Z]);
    F('t', [-X, hy, Z], [X, hy, Z], [X, hy, -Z], [-X, hy, -Z], false);
    F('b', [-X, -hy, -Z], [X, -hy, -Z], [X, -hy, Z], [-X, -hy, Z], false);
    if (b > 0) {
      this.wear = 1;
      const V = (p, n, u, v) => { const q = P(...p); return this.vert(q[0], q[1], q[2], n[0], n[1], n[2], u, v, p[1] > 0 ? hi : lo); };
      const E = (a1, b1, n1, a2, b2, n2, L) => { const i = V(a1, n1, 0, 0); V(b1, n1, L, 0); V(b2, n2, L, b); V(a2, n2, 0, b); this.quadI(i, i + 1, i + 2, i + 3); };
      const S = [0, 0, 1], Nn = [0, 0, -1], Ea = [1, 0, 0], W = [-1, 0, 0], T = [0, 1, 0], B = [0, -1, 0];
      const nb = skip.includes('b');
      E([-X, Y, hz], [X, Y, hz], S, [-X, hy, Z], [X, hy, Z], T, w);
      E([X, Y, -hz], [-X, Y, -hz], Nn, [X, hy, -Z], [-X, hy, -Z], T, w);
      E([hx, Y, Z], [hx, Y, -Z], Ea, [X, hy, Z], [X, hy, -Z], T, d);
      E([-hx, Y, -Z], [-hx, Y, Z], W, [-X, hy, -Z], [-X, hy, Z], T, d);
      if (!nb) {
        E([X, -Y, hz], [-X, -Y, hz], S, [X, -hy, Z], [-X, -hy, Z], B, w);
        E([-X, -Y, -hz], [X, -Y, -hz], Nn, [-X, -hy, -Z], [X, -hy, -Z], B, w);
        E([hx, -Y, -Z], [hx, -Y, Z], Ea, [X, -hy, -Z], [X, -hy, Z], B, d);
        E([-hx, -Y, Z], [-hx, -Y, -Z], W, [-X, -hy, Z], [-X, -hy, -Z], B, d);
      }
      E([X, -Y, hz], [X, Y, hz], S, [hx, -Y, Z], [hx, Y, Z], Ea, h);
      E([hx, -Y, -Z], [hx, Y, -Z], Ea, [X, -Y, -hz], [X, Y, -hz], Nn, h);
      E([-X, -Y, -hz], [-X, Y, -hz], Nn, [-hx, -Y, -Z], [-hx, Y, -Z], W, h);
      E([-hx, -Y, Z], [-hx, Y, Z], W, [-X, -Y, hz], [-X, Y, hz], S, h);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        if (nb && sy < 0) continue;
        const i = V([sx * hx, sy * Y, sz * Z], [sx, 0, 0], 0, 0); V([sx * X, sy * hy, sz * Z], [0, sy, 0], b, 0); V([sx * X, sy * Y, sz * hz], [0, 0, sz], 0, b);
        if (sx * sy * sz > 0) this.tri(i, i + 1, i + 2); else this.tri(i, i + 2, i + 1);
      }
      this.wear = 0;
    }
    if (moved) this.pop();
    return this;
  }
  // Box from min/max corners.
  span(x0, y0, z0, x1, y1, z1, o) { return this.box(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, o); }
  // Beam of section w x d from a to b.
  beam(a, b, w, d = w, o = {}) { return this.along(a, b, L => this.box(w, L, d, 0, 0, 0, { grainV: true, ...o }), o.roll || 0); }

  // ------------------------------------------------------------ surfaces of revolution
  // profile: [[r, y], ...] bottom to top. o: {seg, a0, a1, flat, sharp (angle), sx, sz, wob, ck}
  lathe(prof, x = 0, y = 0, z = 0, o = {}) {
    if (!o.keep) this.piece();
    const n = this.seg(o.seg || 16, o.min || 5), a0 = o.a0 || 0, a1 = o.a1 ?? TAU, sx = o.sx || 1, sz = o.sz || 1;
    const sharp = Math.cos(o.sharp ?? 0.9), m = prof.length;
    const sn = []; for (let i = 0; i < m - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; sn.push([dy / l, -dr / l, l]); }
    let rmax = 0; for (const p of prof) rmax = Math.max(rmax, p[0]);
    const circ = o.circ || Math.max(0.3, rmax * (a1 - a0)), grain = this.swapFor(!!o.around);
    const y0 = prof[0][1], y1 = prof[m - 1][1] || 1;
    const wob = o.wob;
    let vAcc = 0;
    const ring = (i, nr, ny) => {
      const base = this.b.count, [r, py] = prof[i]; this.curv = r > 0.01 && Math.abs(nr) > 0.5 ? 1 / r : 0;
      const ck = (o.ck ? o.ck[0] + (o.ck[1] - o.ck[0]) * ((py - y0) / ((y1 - y0) || 1)) : 1) * (prof[i][2] ?? 1);
      for (let j = 0; j <= n; j++) {
        const a = a0 + (a1 - a0) * j / n, s = Math.sin(a), c = Math.cos(a);
        let rr = r; if (wob) rr *= 1 + wob(a, py, i, j % n);
        const u = circ * j / n;
        if (grain) this.vert(x + s * rr * sx, y + py, z + c * rr * sz, s * nr / sx, ny, c * nr / sz, vAcc, u, ck);
        else this.vert(x + s * rr * sx, y + py, z + c * rr * sz, s * nr / sx, ny, c * nr / sz, u, vAcc, ck);
      }
      return base;
    };
    const nrm = (i, side) => { // normal at profile point i for segment side
      const A = sn[i - 1], B = sn[i], own = side ? B : A, oth = side ? A : B;
      if (o.flat || !oth) return own;
      if (A[0] * B[0] + A[1] * B[1] < sharp) return own;
      const nx = A[0] + B[0], ny = A[1] + B[1], l = Math.hypot(nx, ny) || 1; return [nx / l, ny / l];
    };
    let prev = -1;
    for (let i = 0; i < m - 1; i++) {
      if (sn[i][2] < 1e-6) { prev = -1; continue; }
      const n0 = nrm(i, 1), n1 = nrm(i + 1, 0);
      const smoothPrev = prev >= 0 && !o.flat && sn[i - 1][0] * sn[i][0] + sn[i - 1][1] * sn[i][1] >= sharp;
      const r0 = smoothPrev ? prev : ring(i, n0[0], n0[1]); vAcc += sn[i][2];
      const r1 = ring(i + 1, n1[0], n1[1]);
      for (let j = 0; j < n; j++) {
        if (prof[i][0] > 1e-5) this.tri(r0 + j, r0 + j + 1, r1 + j + 1);
        if (prof[i + 1][0] > 1e-5) this.tri(r0 + j, r1 + j + 1, r1 + j);
      }
      prev = r1;
    }
    this.curv = 0;
    return this;
  }
  cyl(r, h, x = 0, y = 0, z = 0, o = {}) {
    if (typeof o === 'number') o = { r2: o };
    const r2 = o.r2 ?? r, b = Math.min(o.bev ?? (this.lod < 0.3 || this.def.carve ? 0 : 0.02), h * 0.2, Math.max(r, r2) * 0.2);
    const p = [];
    if (o.bottom) p.push([0, 0]);
    if (b > 0 && o.bottom) p.push([r - b, 0], [r, b]); else p.push([r, 0]);
    if (o.rows) for (let i = 1; i < o.rows; i++) { const t = i / o.rows; p.push([r + (r2 - r) * t, h * t]); }
    if (o.open) p.push([r2, h]);
    else if (r2 <= 1e-4) p.push([0, h]);
    else if (b > 0) p.push([r2, h - b], [Math.max(0, r2 - b), h], [0, h]); else p.push([r2, h], [0, h]);
    return this.lathe(p, x, y, z, { seg: o.seg || Math.max(8, Math.min(28, Math.round(r * 24))), ...o });
  }
  cone(r, h, x, y, z, o = {}) { return this.lathe([[r, 0], [0, h]], x, y, z, { seg: 12, ...o }); }
  ball(r, x = 0, y = 0, z = 0, o = {}) {
    if (typeof o === 'number') o = { sy: o };
    const rows = this.seg(o.rows || Math.max(5, Math.min(12, Math.round(r * 14))), 4), sy = o.sy || 1, p = [], t0 = o.half ? 0 : -Math.PI / 2;
    for (let i = 0; i <= rows; i++) { const t = t0 + (Math.PI / 2 - t0) * i / rows; p.push([Math.max(0, Math.cos(t) * r) * (i === rows || (i === 0 && !o.half) ? 0 : 1), Math.sin(t) * r * sy]); }
    return this.lathe(p, x, y, z, { seg: o.seg || rows * 1.6, sharp: 3, ...o });
  }
  torus(R, r, x = 0, y = 0, z = 0, o = {}) {
    const k = this.seg(o.tube || 8, 4), p = [];
    for (let i = 0; i <= k; i++) { const t = -Math.PI / 2 + TAU * i / k; p.push([R + Math.cos(t) * r, Math.sin(t) * r * (o.sy || 1)]); }
    return this.lathe(p, x, y, z, { seg: o.seg || 20, sharp: 3, ...o });
  }
  // Lumpy rock or foliage blob.
  blob(r, x, y, z, o = {}) {
    const s = o.seed ?? this.r() * 100, amp = o.amp ?? 0.25, f = o.f || 1.3, det = o.det ?? (this.lod < 0.4 ? 1 : r > 1.5 ? 3 : 2);
    const g = new THREE.IcosahedronGeometry(1, det), pos = g.attributes.position, sx = o.sx || 1, sy = o.sy || 1, sz = o.sz || 1;
    this.piece();
    const map = new Map(), idx = [], base = this.b.count, P = [];
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i), key = `${vx.toFixed(3)},${vy.toFixed(3)},${vz.toFixed(3)}`;
      let k = map.get(key);
      if (k === undefined) {
        const nz = fbm2(vx * f + s + vz * 0.7, vy * f + vz * f * 0.8 - s, 3, 5) * 2;
        let rr = 1 + nz * amp; if (o.facet) rr = Math.round(rr * o.facet) / o.facet * 0.5 + rr * 0.5;
        let py = vy * rr * sy; if (o.floor !== undefined && py < o.floor) py = o.floor + (py - o.floor) * 0.2;
        k = P.length; map.set(key, k); P.push([vx * rr * sx, py, vz * rr * sz, vx, vy, vz]);
      }
      idx.push(k);
    }
    const N = P.map(() => [0, 0, 0]);
    for (let i = 0; i < idx.length; i += 3) {
      const a = P[idx[i]], b = P[idx[i + 1]], c = P[idx[i + 2]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (let j = 0; j < 3; j++) { const q = N[idx[i + j]]; q[0] += n[0]; q[1] += n[1]; q[2] += n[2]; }
    }
    const lo = o.lo ?? 0.6;
    if (o.flat) {
      for (let i = 0; i < idx.length; i += 3) {
        const a = P[idx[i]], b = P[idx[i + 1]], c = P[idx[i + 2]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], i0 = this.b.count;
        for (const q of [a, b, c]) this.vert(x + q[0] * r, y + q[1] * r, z + q[2] * r, n[0], n[1], n[2], (q[0] + q[2] * 0.6) * r, (q[1] + q[2] * 0.5) * r, lo + (1 - lo) * (q[4] * 0.5 + 0.5));
        this.tri(i0, i0 + 1, i0 + 2);
      }
    } else {
      P.forEach((q, i) => { const n = N[i], sm = o.soft || 0; this.vert(x + q[0] * r, y + q[1] * r, z + q[2] * r, n[0] + q[3] * sm, n[1] + q[4] * sm, n[2] + q[5] * sm, (q[0] + q[2] * 0.6) * r, (q[1] + q[2] * 0.5) * r, lo + (1 - lo) * (q[4] * 0.5 + 0.5)); });
      for (let i = 0; i < idx.length; i += 3) this.tri(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
    }
    g.dispose();
    return this;
  }

  // ------------------------------------------------------------ sweeps and grids
  // Parametric grid fn(u,v)->[x,y,z,(ck)]. Front face is where u x v points.
  grid(nu, nv, fn, o = {}) {
    if (!o.keep) this.piece();
    const P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv, i, j));
    const at = (i, j) => P[Math.max(0, Math.min(nv, j)) * (nu + 1) + (o.wrap ? (i + nu) % nu : Math.max(0, Math.min(nu, i)))];
    // cumulative lengths
    const U = [0], Vv = [0], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const mj = nv >> 1, mi = nu >> 1;
    for (let i = 1; i <= nu; i++) U.push(U[i - 1] + d(at(i, mj), at(i - 1, mj)));
    for (let j = 1; j <= nv; j++) Vv.push(Vv[j - 1] + d(at(mi, j), at(mi, j - 1)));
    const base = this.b.count, fl = o.flip ? -1 : 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = P[j * (nu + 1) + i], a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), e = at(i, j + 1);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = e[0] - c[0], vy = e[1] - c[1], vz = e[2] - c[2];
      let nx = (uy * vz - uz * vy) * fl, ny = (uz * vx - ux * vz) * fl, nz = (ux * vy - uy * vx) * fl;
      if (o.n) [nx, ny, nz] = o.n(i / nu, j / nv, p);
      const u = o.uv01 ? i / nu : o.swap ? Vv[j] : U[i], v = o.uv01 ? j / nv : o.swap ? U[i] : Vv[j];
      if (p[4]) { const q = p[4]; this.pc = [b8(q[0]), b8(q[1]), b8(q[2]), 255]; }
      this.vert(p[0], p[1], p[2], nx, ny, nz, u, v, p[3] ?? 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (o.skip && o.skip((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      const q = base + j * (nu + 1) + i;
      if (o.flip) this.quadI(q, q + nu + 1, q + nu + 2, q + 1); else this.quadI(q, q + 1, q + nu + 2, q + nu + 1);
    }
    return this;
  }
  // Tube along points. r number or fn(t). o: {seg, smooth, cap, n}
  tube(pts, r = 0.05, o = {}) {
    let P = pts;
    if (o.smooth !== false && pts.length > 2) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), !!o.closed, 'catmullrom', o.tension ?? 0.5); const n = this.seg(o.n || Math.min(64, pts.length * 5), pts.length); P = c.getSpacedPoints(n).map(v => [v.x, v.y, v.z]); }
    const n = o.seg ? Math.max(3, this.seg(o.seg, 3)) : (typeof r === 'number' && r < 0.04 ? 4 : this.seg(8, 4));
    if (!o.keep) this.piece();
    const R = typeof r === 'function' ? r : () => r, m = P.length, base = this.b.count;
    let T = [], L = [0];
    for (let i = 0; i < m; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(m - 1, i + 1)]; T.push(new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()); if (i) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2])); }
    let N = Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); N.cross(T[0]).normalize();
    const circ = Math.max(0.1, R(0) * TAU), frames = [], sw = this.swapFor(true);
    for (let i = 0; i < m; i++) {
      N.addScaledVector(T[i], -N.dot(T[i])).normalize(); const Bn = new THREE.Vector3().crossVectors(T[i], N); frames.push([N.clone(), Bn]);
      const t = i / (m - 1), rr = R(t), ck = o.ck ? o.ck(t) : 1; this.curv = rr > 0.01 ? 1 / rr : 0;
      for (let j = 0; j <= n; j++) {
        const a = j / n * TAU + (o.twist || 0) * t, c = Math.cos(a), s = Math.sin(a) * (o.flat || 1), w = o.wob ? 1 + o.wob(a, t) : 1;
        const nx = N.x * c + Bn.x * s, ny = N.y * c + Bn.y * s, nz = N.z * c + Bn.z * s;
        this.vert(P[i][0] + nx * rr * w, P[i][1] + ny * rr * w, P[i][2] + nz * rr * w, nx, ny, nz, sw ? circ * j / n : L[i], sw ? L[i] : circ * j / n, ck);
      }
    }
    this.curv = 0;
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const q = base + i * (n + 1) + j; this.quadI(q, q + 1, q + n + 2, q + n + 1); }
    if (o.cap) for (const [i, sg] of [[0, -1], [m - 1, 1]]) {
      const rr = R(i / (m - 1)); if (rr < 1e-4) continue; const [A, Bn] = frames[i], t = T[i], c0 = this.vert(P[i][0], P[i][1], P[i][2], t.x * sg, t.y * sg, t.z * sg, 0, 0);
      for (let j = 0; j <= n; j++) { const a = j / n * TAU, c = Math.cos(a) * rr, s = Math.sin(a) * rr * (o.flat || 1); this.vert(P[i][0] + A.x * c + Bn.x * s, P[i][1] + A.y * c + Bn.y * s, P[i][2] + A.z * c + Bn.z * s, t.x * sg, t.y * sg, t.z * sg, c, s); }
      for (let j = 0; j < n; j++) sg > 0 ? this.tri(c0, c0 + 1 + j, c0 + 2 + j) : this.tri(c0, c0 + 2 + j, c0 + 1 + j);
    }
    return this;
  }
  // Sagging rope between two points.
  rope(a, b, r = 0.025, sag = 0.3, o = {}) {
    const n = o.n || 8, pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
    return this.tube(pts, r, { smooth: false, seg: 4, ...o });
  }
  // Sweep a 2D profile [[out, up], ...] (bottom to top on the outside) along a horizontal path [[x,z],...].
  // Travelling toward +X the outside faces +Z. For a closed footprint list corners as (-x,+z) (+x,+z) (+x,-z) (-x,-z).
  sweep(prof, path, y = 0, o = {}) {
    this.piece();
    const closed = !!o.closed, m = path.length, dirs = [];
    for (let i = 0; i < m; i++) {
      const a = path[closed ? (i - 1 + m) % m : Math.max(0, i - 1)], b = path[i], c = path[closed ? (i + 1) % m : Math.min(m - 1, i + 1)];
      let d1 = [b[0] - a[0], b[1] - a[1]], d2 = [c[0] - b[0], c[1] - b[1]];
      const l1 = Math.hypot(...d1), l2 = Math.hypot(...d2); if (l1 < 1e-6) d1 = d2; else d1 = [d1[0] / l1, d1[1] / l1]; if (l2 < 1e-6) d2 = d1; else d2 = [d2[0] / l2, d2[1] / l2];
      if (l1 < 1e-6) d1 = d2;
      let nx = -(d1[1] + d2[1]), nz = d1[0] + d2[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const k = 1 / Math.max(0.4, nx * -d1[1] + nz * d1[0]);
      dirs.push([nx, nz, k]);
    }
    const segs = closed ? m : m - 1; let u = 0;
    for (let i = 0; i < segs; i++) {
      const i2 = (i + 1) % m, A = path[i], B = path[i2], L = Math.hypot(B[0] - A[0], B[1] - A[1]); let v = 0;
      const ya = (A[2] || 0) + y, yb = (B[2] || 0) + y;
      for (let j = 0; j < prof.length - 1; j++) {
        const p = prof[j], q = prof[j + 1], dl = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, on = (q[1] - p[1]) / dl, oy = -(q[0] - p[0]) / dl;
        const pt = (C, D, pp, yy) => [C[0] + D[0] * pp[0] * D[2], yy + pp[1], C[1] + D[1] * pp[0] * D[2]];
        let n1 = [dirs[i][0], dirs[i][1]], n2 = [dirs[i2][0], dirs[i2][1]];
        if (!o.smooth) { n1 = n2 = [-(B[1] - A[1]) / L, (B[0] - A[0]) / L]; }
        const i0 = this.vert(...pt(A, dirs[i], p, ya), n1[0] * on, oy, n1[1] * on, u, v, p[2] ?? 1);
        this.vert(...pt(B, dirs[i2], p, yb), n2[0] * on, oy, n2[1] * on, u + L, v, p[2] ?? 1);
        this.vert(...pt(B, dirs[i2], q, yb), n2[0] * on, oy, n2[1] * on, u + L, v + dl, q[2] ?? 1);
        this.vert(...pt(A, dirs[i], q, ya), n1[0] * on, oy, n1[1] * on, u, v + dl, q[2] ?? 1);
        this.quadI(i0, i0 + 1, i0 + 2, i0 + 3); v += dl;
      }
      u += L;
    }
    return this;
  }

  // ------------------------------------------------------------ extrusions
  // Extrude a 2D outline [[x,y],...] in the XY plane along Z, centred on z (or from z with o.front).
  // o: {holes, bev, smooth}
  extrude(outline, depth, x = 0, y = 0, z = 0, o = {}) {
    this.piece();
    let pts = outline.map(p => new THREE.Vector2(p[0], p[1]));
    if (pts.length > 1 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-6) pts.pop();
    if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
    const holes = (o.holes || []).map(h => { let q = h.map(p => new THREE.Vector2(p[0], p[1])); if (q[0].distanceTo(q[q.length - 1]) < 1e-6) q.pop(); if (!THREE.ShapeUtils.isClockWise(q)) q.reverse(); return q; });
    let bev = o.bev ?? Math.min(this.def.bev, depth * 0.25, 0.03); if (this.lod < 0.3) bev = 0;
    const z0 = o.front ? z - depth : z - depth / 2, z1 = z0 + depth;
    const inset = (loop, d) => loop.map((p, i) => {
      const a = loop[(i - 1 + loop.length) % loop.length], b = loop[(i + 1) % loop.length];
      const e1 = new THREE.Vector2(p.x - a.x, p.y - a.y).normalize(), e2 = new THREE.Vector2(b.x - p.x, b.y - p.y).normalize();
      const n1 = new THREE.Vector2(-e1.y, e1.x), n2 = new THREE.Vector2(-e2.y, e2.x), n = n1.clone().add(n2); if (n.lengthSq() < 1e-8) n.copy(n1); n.normalize();
      const k = 1 / Math.max(0.5, n.dot(n1)); return new THREE.Vector2(p.x + n.x * d * k, p.y + n.y * d * k);
    });
    const capO = bev ? inset(pts, bev) : pts, capH = bev ? holes.map(h => inset(h, bev)) : holes;
    const tris = THREE.ShapeUtils.triangulateShape(capO.map(p => p.clone()), capH.map(h => h.map(p => p.clone())));
    const all = capO.concat(...capH), grainV = this.swapFor(!o.grainV);
    const cap = (zz, s) => {
      const i0 = this.b.count;
      for (const p of all) this.vert(x + p.x, y + p.y, zz, 0, 0, s, grainV ? p.y : p.x, grainV ? p.x : p.y, o.ck ?? 1);
      for (const t of tris) {
        const A = all[t[0]], B = all[t[1]], C = all[t[2]], ccw = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0;
        (ccw === s > 0) ? this.tri(i0 + t[0], i0 + t[1], i0 + t[2]) : this.tri(i0 + t[0], i0 + t[2], i0 + t[1]);
      }
    };
    if (!o.noFront) cap(z1, 1); if (!o.noBack) cap(z0, -1);
    const ek = 1, sideK = o.side ?? 1;
    const sides = (loop, inner) => {
      const m = loop.length, en = []; let u = 0;
      for (let i = 0; i < m; i++) { const a = loop[i], b = loop[(i + 1) % m], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; en.push([(b.y - a.y) / l, -(b.x - a.x) / l, l]); }
      const vn = (i, e) => { if (o.smooth === false) return en[e]; const A = en[(i - 1 + m) % m], B = en[i]; if (A[0] * B[0] + A[1] * B[1] < 0.75) return en[e]; const nx = A[0] + B[0], ny = A[1] + B[1], l = Math.hypot(nx, ny) || 1; return [nx / l, ny / l]; };
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m, a = loop[i], b = loop[j], na = vn(i, i), nb = vn(j, i), l = en[i][2];
        const za = z0 + bev, zb = z1 - bev;
        let q = this.vert(x + a.x, y + a.y, za, na[0], na[1], 0, u, 0, sideK); this.vert(x + b.x, y + b.y, za, nb[0], nb[1], 0, u + l, 0, sideK); this.vert(x + b.x, y + b.y, zb, nb[0], nb[1], 0, u + l, depth, sideK); this.vert(x + a.x, y + a.y, zb, na[0], na[1], 0, u, depth, sideK);
        this.quadI(q, q + 1, q + 2, q + 3);
        if (bev) {
          const c = inner[i], d = inner[j]; this.wear = 1;
          q = this.vert(x + a.x, y + a.y, zb, na[0], na[1], 0.3, u, 0, ek); this.vert(x + b.x, y + b.y, zb, nb[0], nb[1], 0.3, u + l, 0, ek); this.vert(x + d.x, y + d.y, z1, nb[0] * 0.3, nb[1] * 0.3, 1, u + l, bev, ek); this.vert(x + c.x, y + c.y, z1, na[0] * 0.3, na[1] * 0.3, 1, u, bev, ek);
          this.quadI(q, q + 1, q + 2, q + 3);
          if (!o.noBack) { q = this.vert(x + c.x, y + c.y, z0, na[0] * 0.3, na[1] * 0.3, -1, u, 0, ek); this.vert(x + d.x, y + d.y, z0, nb[0] * 0.3, nb[1] * 0.3, -1, u + l, 0, ek); this.vert(x + b.x, y + b.y, za, nb[0], nb[1], -0.3, u + l, bev, ek); this.vert(x + a.x, y + a.y, za, na[0], na[1], -0.3, u, bev, ek); this.quadI(q, q + 1, q + 2, q + 3); }
          this.wear = 0;
        }
        u += l;
      }
    };
    sides(pts, capO); holes.forEach((h, i) => sides(h, capH[i]));
    return this;
  }
  // Extrude a footprint [[x,z],...] upward from y by h.
  slab(outline, h, y = 0, o = {}) { this.push(0, y + h / 2, 0, 0, 1, Math.PI / 2, 0); this.extrude(outline, h, 0, 0, 0, o); return this.pop(); }
  // Flat polygon in XY facing +Z.
  poly(outline, x = 0, y = 0, z = 0, o = {}) {
    this.piece(); const pts = outline.map(p => new THREE.Vector2(p[0], p[1])), holes = (o.holes || []).map(h => h.map(p => new THREE.Vector2(p[0], p[1])));
    const tris = THREE.ShapeUtils.triangulateShape(pts, holes), all = pts.concat(...holes), i0 = this.b.count;
    for (const p of all) this.vert(x + p.x, y + p.y, z, 0, 0, 1, p.x, p.y, o.ck ?? 1);
    for (const t of tris) { const A = all[t[0]], B = all[t[1]], C = all[t[2]]; ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0) ? this.tri(i0 + t[0], i0 + t[1], i0 + t[2]) : this.tri(i0 + t[0], i0 + t[2], i0 + t[1]); }
    return this;
  }
  // Append a THREE.BufferGeometry with the current material. Vertex colours, if any, darken as occlusion.
  add(g, o = {}) {
    this.piece(); const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, c = g.attributes.color, i0 = this.b.count, k = o.uvScale || 1;
    const vc = o.vc && c?.itemSize === 4, pc = this.pc;
    for (let i = 0; i < p.count; i++) {
      if (vc) this.pc = [b8(c.getX(i)), b8(c.getY(i)), b8(c.getZ(i)), 255];
      this.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), uv ? uv.getX(i) * k : p.getX(i), uv ? (o.flipV ? -uv.getY(i) : uv.getY(i)) * k : p.getY(i), vc ? c.getW(i) : c ? c.getX(i) : 1);
    }
    this.pc = pc;
    if (g.index) for (let i = 0; i < g.index.count; i++) { const I = this.b.i; I.grow(1); I.a[I.n++] = i0 + g.index.getX(i); } else for (let i = 0; i < p.count; i++) { const I = this.b.i; I.grow(1); I.a[I.n++] = i0 + i; }
    return this;
  }
  // Stamp another Geo under the current transform. recolor: {materialId: colour}
  stamp(g, o = {}) {
    const e = this.m.elements, sc = Math.hypot(e[0], e[1], e[2]);
    const rc = {}; for (const k in o.recolor || {}) rc[MATS[k].i] = rgb(o.recolor[k]).map(b8);
    for (const [name, s] of g.bufs) {
      let b = this.bufs.get(name); if (!b) this.bufs.set(name, b = new Buf(name)); const i0 = b.count;
      b.p.grow(s.count * 3); b.nr.grow(s.count * 3); b.uv.grow(s.count * 2); b.c.grow(s.count * 4); b.m.grow(s.count * 4); b.s.grow(s.count * 4); b.e.grow(s.count * 4); b.i.grow(s.i.n);
      for (let i = 0; i < s.count; i++) {
        const q = i * 3, x = s.p.a[q], y = s.p.a[q + 1], z = s.p.a[q + 2], nx = s.nr.a[q], ny = s.nr.a[q + 1], nz = s.nr.a[q + 2];
        b.p.a[b.p.n++] = e[0] * x + e[4] * y + e[8] * z + e[12]; b.p.a[b.p.n++] = e[1] * x + e[5] * y + e[9] * z + e[13]; b.p.a[b.p.n++] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const NX = e[0] * nx + e[4] * ny + e[8] * nz, NY = e[1] * nx + e[5] * ny + e[9] * nz, NZ = e[2] * nx + e[6] * ny + e[10] * nz, l = Math.hypot(NX, NY, NZ) || 1;
        b.nr.a[b.nr.n++] = NX / l; b.nr.a[b.nr.n++] = NY / l; b.nr.a[b.nr.n++] = NZ / l;
        const r = rc[s.m.a[i * 4]];
        if (r) { b.c.a[b.c.n++] = r[0]; b.c.a[b.c.n++] = r[1]; b.c.a[b.c.n++] = r[2]; b.c.a[b.c.n++] = 255; } else for (let j = 0; j < 4; j++) b.c.a[b.c.n++] = s.c.a[i * 4 + j];
        b.s.a[b.s.n++] = s.s.a[i * 4] / sc; b.s.a[b.s.n++] = s.s.a[i * 4 + 1]; b.s.a[b.s.n++] = s.s.a[i * 4 + 2]; b.s.a[b.s.n++] = s.s.a[i * 4 + 3];
        for (let j = 0; j < 4; j++) { const v = s.e.a[i * 4 + j]; b.e.a[b.e.n++] = v >= OPEN ? OPEN : v * sc; }
      }
      b.uv.a.set(s.uv.a.subarray(0, s.uv.n), b.uv.n); b.uv.n += s.uv.n; b.m.a.set(s.m.a.subarray(0, s.m.n), b.m.n); b.m.n += s.m.n;
      for (let i = 0; i < s.i.n; i++) b.i.a[b.i.n++] = i0 + s.i.a[i];
      b.count += s.count;
    }
    for (const l of g.lights) this.lights.push({ ...l, pos: this.w(...l.pos), ...(l.at ? { at: this.w(...l.at) } : {}) });
    return this;
  }
  put(g, x, y, z, ry = 0, s = 1, o) { this.push(x, y, z, ry, s); this.stamp(g, o); return this.pop(); }
  get tris() { let n = 0; for (const b of this.bufs.values()) n += b.i.n / 3; return n; }
  // Square metres of each surface in use.
  areas(into = new Map(), k = 1) {
    const sum = new Float64Array(IDS.length);
    for (const b of this.bufs.values()) {
      const P = b.p.a, I = b.i.a, M = b.m.a;
      for (let t = 0; t < b.i.n; t += 3) {
        const a = I[t] * 3, c = I[t + 1] * 3, d = I[t + 2] * 3, ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
        sum[M[I[t] * 4]] += 1e-6 + 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      }
    }
    sum.forEach((v, i) => { if (v) into.set(IDS[i], (into.get(IDS[i]) || 0) + v * k); });
    return into;
  }
  // Surfaces in use, largest first.
  get ids() { return [...this.areas()].sort((a, b) => b[1] - a[1]).map(e => e[0]); }

  // Bake large-scale ambient occlusion into the vertices with a coarse voxel grid.
  // o: {cell, reach, k, ground: y | fn(x,z), bounds:[x0,y0,z0,x1,y1,z1]}
  bakeAO(o = {}) {
    const bufs = [...this.bufs.values()].filter(b => b.layer === 'solid' || b.layer === 'two' || b.layer === 'see');
    if (!bufs.length) return this;
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    if (o.bounds) { lo = o.bounds.slice(0, 3); hi = o.bounds.slice(3); }
    else for (const b of bufs) for (let i = 0; i < b.p.n; i++) { const v = b.p.a[i], a = i % 3; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    let cell = o.cell || 0.4; const ext = [0, 1, 2].map(a => hi[a] - lo[a]);
    while ((ext[0] / cell) * (ext[1] / cell) * (ext[2] / cell) > (o.max || 1.5e6)) cell *= 1.15;
    const nx = Math.ceil(ext[0] / cell) + 4, ny = Math.ceil(ext[1] / cell) + 4, nz = Math.ceil(ext[2] / cell) + 4, ox = lo[0] - cell * 2, oy = lo[1] - cell * 2, oz = lo[2] - cell * 2;
    const G = new Float32Array(nx * ny * nz), inv = 1 / cell;
    const mark = (x, y, z) => { const i = ((x - ox) * inv) | 0, j = ((y - oy) * inv) | 0, k = ((z - oz) * inv) | 0; if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) G[(k * ny + j) * nx + i] = 1; };
    for (const b of bufs) {
      const P = b.p.a, I = b.i.a;
      for (let t = 0; t < b.i.n; t += 3) {
        const a = I[t] * 3, c = I[t + 1] * 3, d = I[t + 2] * 3;
        const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
        const n = Math.min(200, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) * inv * 1.5));
        if (n <= 1) { mark(P[a], P[a + 1], P[a + 2]); continue; }
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const s = i / n, r = j / n; mark(P[a] + ux * s + vx * r, P[a + 1] + uy * s + vy * r, P[a + 2] + uz * s + vz * r); }
      }
    }
    if (o.ground !== undefined) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const gy = typeof o.ground === 'function' ? o.ground(ox + (i + .5) * cell, oz + (k + .5) * cell) : o.ground; const top = Math.min(ny - 1, Math.floor((gy - oy) * inv - 0.5)); for (let j = Math.max(0, top - 3); j <= top; j++) G[(k * ny + j) * nx + i] = 1; }
    // soften
    const H = new Float32Array(G.length), st = [1, nx, nx * ny], dim = [nx, ny, nz];
    let src = G, dst = H;
    for (let a = 0; a < 3; a++) { const s = st[a]; for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) { let q = (k * ny + j) * nx + 1; for (let i = 1; i < nx - 1; i++, q++) dst[q] = (src[q - s] + src[q] * 2 + src[q + s]) * 0.25; } [src, dst] = [dst, src]; }
    void dim;
    const F = src;
    const at = (x, y, z) => {
      const fx = (x - ox) * inv - .5, fy = (y - oy) * inv - .5, fz = (z - oz) * inv - .5, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
      if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return 0;
      const u = fx - i, v = fy - j, w = fz - k, q = (k * ny + j) * nx + i, s = nx * ny;
      return ((F[q] * (1 - u) + F[q + 1] * u) * (1 - v) + (F[q + nx] * (1 - u) + F[q + nx + 1] * u) * v) * (1 - w) + ((F[q + s] * (1 - u) + F[q + s + 1] * u) * (1 - v) + (F[q + s + nx] * (1 - u) + F[q + s + nx + 1] * u) * v) * w;
    };
    const K = o.k ?? 0.9, R = (o.reach || 1.6) , steps = [1.6 * cell, Math.max(2.6 * cell, R * 0.5), Math.max(4 * cell, R)];
    const cache = new Map();
    for (const b of bufs) for (let i = 0; i < b.count; i++) {
      const q = i * 3, x = b.p.a[q], y = b.p.a[q + 1], z = b.p.a[q + 2], a = b.nr.a[q], c = b.nr.a[q + 1], d = b.nr.a[q + 2];
      const key = ((Math.round(x * 8) * 73856093) ^ (Math.round(y * 8) * 19349663) ^ (Math.round(z * 8) * 83492791) ^ (Math.round(a * 3 + 3) * 49 + Math.round(c * 3 + 3) * 7 + Math.round(d * 3 + 3))) | 0;
      let occ = cache.get(key);
      if (occ === undefined) {
        // tangent frame
        let tx = -d, ty = 0, tz = a; if (Math.abs(c) > 0.9) { tx = 1; ty = 0; tz = 0; } const tl = Math.hypot(tx, ty, tz); tx /= tl; tz /= tl;
        const bx = c * tz - d * ty, by = d * tx - a * tz, bz = a * ty - c * tx;
        occ = 0; let wsum = 0;
        for (let s = 0; s < 3; s++) {
          const L = steps[s], w = 1 / (1 + s * 0.6), px = x + a * L, py = y + c * L, pz = z + d * L, r = L * 0.8;
          const v = at(px, py, pz) * 0.4 + 0.15 * (at(px + tx * r - a * L * .3, py + ty * r - c * L * .3, pz + tz * r - d * L * .3) + at(px - tx * r - a * L * .3, py - ty * r - c * L * .3, pz - tz * r - d * L * .3) + at(px + bx * r - a * L * .3, py + by * r - c * L * .3, pz + bz * r - d * L * .3) + at(px - bx * r - a * L * .3, py - by * r - c * L * .3, pz - bz * r - d * L * .3));
          occ += v * w; wsum += w;
        }
        occ = Math.min(o.maxOcc ?? 0.6, occ / wsum * K * 1.6); cache.set(key, occ);
      }
      b.s.a[i * 4 + 2] = Math.min(0.95, 1 - (1 - b.s.a[i * 4 + 2]) * (1 - occ));
    }
    return this;
  }

  // -> [{layer, geometry, windy}] ; chunk splits big builds into square cells for culling.
  geometries(o = {}) {
    const out = [];
    for (const b of this.bufs.values()) {
      if (!b.i.n) continue;
      const P = b.p.out(), N = b.nr.out(), UV = b.uv.out(), C = b.c.out(), M = b.m.out(), S = b.s.out(), E = b.e.out(), I = b.i.out();
      let windy = false; for (let i = 2; i < M.length; i += 4) if (M[i]) { windy = true; break; }
      const attrs = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), uv: new THREE.BufferAttribute(UV, 2), s3c: new THREE.BufferAttribute(C, 4, true), s3m: new THREE.BufferAttribute(M, 4, true), s3s: new THREE.BufferAttribute(S, 4), s3e: new THREE.BufferAttribute(E, 4) };
      const make = idx => {
        const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, attrs[k]);
        g.setIndex(new THREE.BufferAttribute(b.count > 65535 ? idx : Uint16Array.from(idx), 1));
        const box = new THREE.Box3(); for (let i = 0; i < idx.length; i++) { const q = idx[i] * 3; box.expandByPoint(_v.set(P[q], P[q + 1], P[q + 2])); }
        g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        out.push({ layer: b.layer, geometry: g, windy, M, C });
      };
      if (o.chunk && I.length > 30000) {
        const cells = new Map();
        for (let t = 0; t < I.length; t += 3) { const q = I[t] * 3, key = Math.floor(P[q] / o.chunk) + ',' + Math.floor(P[q + 2] / o.chunk); let l = cells.get(key); if (!l) cells.set(key, l = []); l.push(I[t], I[t + 1], I[t + 2]); }
        for (const l of cells.values()) make(Uint32Array.from(l));
      } else make(I);
    }
    return out;
  }
}
const _v = new THREE.Vector3();
// Translate surface indices for the shared kit. fold[i] = {c, glow, k} dresses vertices whose surface borrows another's.
export function remap(M, C, index, fold) {
  for (let i = 0; i < M.length; i += 4) {
    const f = fold?.[M[i]];
    if (f) {
      if (!C[i + 3]) { C[i] = f.c[0]; C[i + 1] = f.c[1]; C[i + 2] = f.c[2]; C[i + 3] = 255; }
      if (f.glow) M[i + 1] = Math.min(255, M[i + 1] + f.glow);
      if (f.k) { C[i] *= f.k; C[i + 1] *= f.k; C[i + 2] *= f.k; }
    }
    M[i] = index[M[i]];
  }
}
export { IDS };

// ------------------------------------------------------------ 2D outlines
export const rect = (w, h, x = 0, y = 0) => [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]];
export const circle = (r, n = 16, x = 0, y = 0, sy = 1) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * r, y + Math.sin(i / n * TAU) * r * sy]);
export function rrect(w, h, r, x = 0, y = 0, n = 3) {
  const o = [], C = [[w / 2 - r, r, -Math.PI / 2], [w / 2 - r, h - r, 0], [-w / 2 + r, h - r, Math.PI / 2], [-w / 2 + r, r, Math.PI]];
  for (const [cx, cy, a] of C) for (let i = 0; i <= n; i++) o.push([x + cx + Math.cos(a + i / n * Math.PI / 2) * r, y + cy + Math.sin(a + i / n * Math.PI / 2) * r]);
  return o;
}
// Arch opening outline: width w, total height h. kind 'round' | 'pointed' | 'flat'. Returns points from bottom right, over the top, to bottom left.
export function archCurve(w, h, kind = 'round', n = 10, x = 0, y = 0) {
  const o = [], r = w / 2;
  if (kind === 'pointed' || kind === 'ogee') {
    const R = w * (kind === 'ogee' ? 0.9 : 0.85), rise = Math.sqrt(R * R - (R - r) ** 2), k = Math.min(1, h / rise), sp = h - rise * k, amax = Math.acos((R - r) / R);
    for (let i = 0; i <= n; i++) { const a = amax * i / n; o.push([x + r - R + Math.cos(a) * R, y + sp + Math.sin(a) * R * k]); }
    for (let i = n - 1; i >= 0; i--) { const a = amax * i / n; o.push([x - (r - R + Math.cos(a) * R), y + sp + Math.sin(a) * R * k]); }
  } else {
    const rise = Math.min(h, kind === 'flat' ? r * 0.45 : r), sp = h - rise;
    for (let i = 0; i <= n * 2; i++) { const a = Math.PI * i / (n * 2); o.push([x + Math.cos(a) * r, y + sp + Math.sin(a) * rise]); }
  }
  return o;
}
export const arch = (w, h, kind = 'round', x = 0, y = 0, n = 8) => [[x + w / 2, y], ...archCurve(w, h, kind, n, x, y), [x - w / 2, y]];
// Wall outline with an arched doorway cut from the bottom.
export function archWall(W, H, w, h, kind = 'round', ax = 0, n = 8) { return [[-W / 2, 0], [ax - w / 2, 0], ...archCurve(w, h, kind, n, ax, 0).reverse(), [ax + w / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]]; }
// Band following an arch (moulding).
export function archBand(w, h, t, kind = 'round', legs = true, n = 8) {
  const inner = archCurve(w, h, kind, n), outer = archCurve(w + 2 * t, h + t, kind, n);
  // keep springing aligned for round arches
  if (kind === 'round' || kind === 'flat') { const sp = inner[0][1], rise = h - sp + t; for (let i = 0; i < outer.length; i++) { const a = Math.PI * i / (outer.length - 1); outer[i] = [Math.cos(a) * (w / 2 + t), sp + Math.sin(a) * rise]; } }
  else { const sp = inner[0][1]; for (let i = 0; i < outer.length; i++) { const p = inner[i], a = inner[Math.max(0, i - 1)], b = inner[Math.min(inner.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; outer[i] = [p[0] + dy / l * t, p[1] - dx / l * t]; } outer[0] = [w / 2 + t, sp]; outer[outer.length - 1] = [-w / 2 - t, sp]; }
  return legs ? [[w / 2 + t, 0], ...outer, [-w / 2 - t, 0], [-w / 2, 0], ...inner.slice().reverse(), [w / 2, 0]] : [...outer, ...inner.slice().reverse()];
}
export const star = (r, r2, n = 5, x = 0, y = 0) => Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI / 2 + i / n * Math.PI, q = i % 2 ? r2 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });
export const shield = (w, h) => { const o = [[-w / 2, h], [-w / 2, h * 0.5]]; for (let i = 1; i <= 6; i++) { const t = i / 6; o.push([-w / 2 * (1 - t * t), h * 0.5 * (1 - t)]); } for (let i = 5; i >= 0; i--) { const t = i / 6; o.push([w / 2 * (1 - t * t), h * 0.5 * (1 - t)]); } o.push([w / 2, h]); return o; };
// Storybook lean and bulge for a building around (cx, cz).
export const lean = (cx, cz, h, lx = 0, lz = 0, bulge = 0, wob = 0) => (x, y, z) => { const t = Math.max(0, y) / h, b = 1 + bulge * Math.sin(Math.min(1, t) * Math.PI); return [cx + (x - cx) * b + lx * t * t + (wob ? noise2(y * 0.3, z * 0.2, 3) * wob : 0), y, cz + (z - cz) * b + lz * t * t]; };
