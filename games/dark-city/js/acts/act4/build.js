// A modeller for architecture and machinery. Pieces are gathered per material and merged,
// so a whole room costs a few dozen draws. Works with the full renderer and the plain one.
import * as THREE from '../../vendor/three.js';
import * as G from './geo.js';
import * as assets from '../../core/assets.js';
import { rng, clamp, smooth } from '../../core/util.js';
import { pictureCanvas } from '../../view/art.js';

export { THREE, G };
export const TAU = Math.PI * 2, PI = Math.PI, H = Math.PI / 2;
const RELIEF = new Set(['brick', 'brickDark', 'brickPainted', 'stone', 'limestone', 'corrugated', 'paneling', 'rock', 'alienStone', 'alienMetal', 'woodPainted', 'cobble', 'paving', 'roof']);

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
const mat4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));

// Shared caches for one set build.
const shared = new WeakMap();
function store(c) {
  const key = c.kit || c;
  let s = shared.get(key);
  if (!s) { s = { mats: new Map(), geo: new Map(), own: [], users: 0 }; shared.set(key, s); }
  return s;
}

// Material specs: 'brick' | ['plaster', 0x8a8070] | ['plaster', { color, rough }] | { glow, k } | a material.
// A bare number is flat paint: all such colours share one material.
export function material(c, spec) {
  if (spec && spec.isMaterial) return spec;
  const S = store(c), R = c.R, key = typeof spec === 'number' ? 'paint' : JSON.stringify(spec);
  let m = S.mats.get(key);
  if (m) return m;
  const full = !!R.geo;
  if (typeof spec === 'number') {
    m = full ? R.material('matte', { color: 0xffffff, rough: 0.7 }) : R.material('plaster', { color: 0xffffff });
    if (!full) { m = m.clone(); m.vertexColors = true; S.own.push(m); }
  } else if (spec.glow !== undefined) {
    m = R.glow(spec.glow, spec.k ?? 3, { shared: true, ...(spec.o || {}) });
    m.userData.a4glow = true;
  } else {
    const [id, o] = Array.isArray(spec) ? spec : [spec, {}];
    const opt = typeof o === 'number' ? { color: o } : { ...o };
    if (!full) { if (opt.side === 'double') opt.side = THREE.DoubleSide; }
    m = R.material(id, opt);
    if (!full && opt.side !== undefined) m.side = opt.side;
    m.userData.a4id = id;
  }
  S.mats.set(key, m);
  return m;
}
export const glow = (col, k = 3) => ({ glow: col, k });
const FLAT_GLOW = { glow: 0xffffff, k: 1, o: { vertexColors: true } };
// A glow that can be dimmed: mat.dim(0..1).
export function dimmer(c, col, k = 3, o = {}) {
  const m = own(c, c.R.glow(col, k, { unique: true, ...o })), full = m.color.clone(); m.userData.a4glow = true;
  m.dim = v => { m.color.copy(full).multiplyScalar(Math.max(0.004, v)); return m; };
  return m;
}
// A material of one's own, whose emission or colour may be animated.
export function unique(c, id, o = {}) { return own(c, c.R.geo ? c.R.material(id, { ...o, unique: true }) : c.R.material(id, o).clone()); }

export class Model {
  constructor(c, o = {}) {
    this.c = c; this.R = c.R; this.level = c.R.q?.level ?? 2; this.S = store(c);
    G.geoQuality.bevel = this.level >= 2 ? 1 : 0; G.geoQuality.seg = [0.4, 0.55, 0.8, 1, 1.1][this.level] ?? 0.8;
    this.parts = new Map(); this.M = new THREE.Matrix4(); this.stack = []; this.col = null; this.r = rng(o.seed || 7);
    this.cell = o.cell || 0; this.shadow = o.shadow ?? true; this.occ = 0; this.n = 0;
  }
  get lo() { return this.level < 2; }
  get min() { return this.level === 0; }
  // Count scaled to the tier.
  n_(n, floor = 0.35) { return Math.max(1, Math.round(n * [floor * 0.6, 0.55, 1, 1.2, 1.4][this.level])); }
  seg(n) { return Math.max(4, Math.round(n * [0.4, 0.6, 0.85, 1, 1.2][this.level])); }

  // ---- frames
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { this.stack.push(this.M); this.M = this.M.clone().multiply(mat4(x, y, z, rx, ry, rz, ...(Array.isArray(s) ? s : [s]))); return this; }
  pop() { this.M = this.stack.pop(); return this; }
  at(x, y, z, ry, fn, rx = 0, rz = 0, s = 1) { this.push(x, y, z, ry, rx, rz, s); fn(this); return this.pop(); }
  // A frame on a wall: local x runs along the wall, y up, z out into the room.
  wall(x, z, yaw, fn, y = 0) { return this.at(x, y, z, yaw, fn); }
  tint(col, fn) { const p = this.col; this.col = typeof col === 'number' && col <= 4 ? [col, col, col] : col; fn(this); this.col = p; return this; }
  shade(occ, fn) { const p = this.occ; this.occ = occ; fn(this); this.occ = p; return this; }
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.M).toArray(); }

  add(spec, g, M, col) {
    let m = material(this.c, spec);
    const W = M ? new THREE.Matrix4().multiplyMatrices(this.M, M) : this.M.clone();
    let cc = col ?? this.col;
    const mul = c => { const t = cc === null || cc === undefined ? [1, 1, 1] : Array.isArray(cc) ? cc : new THREE.Color(cc).toArray(); cc = [c.r * t[0], c.g * t[1], c.b * t[2]]; };
    if (typeof spec === 'number') mul(_c.set(spec));
    // On the lowest tier surfaces are flat colour, so they all share one material.
    if (this.level === 0 && this.R.geo && !spec?.isMaterial && !m.transparent && !m.map) {
      if (m.isMeshLambertMaterial && !m.emissive.getHex()) { mul(m.color); m = material(this.c, m.side === THREE.FrontSide ? 0xffffff : ['matte', { color: 0xffffff, side: 'double' }]); }
      else if (m.isMeshBasicMaterial && !spec.o) { cc = [m.color.r, m.color.g, m.color.b]; m = material(this.c, FLAT_GLOW); }
    }
    let k = m.uuid;
    if (this.cell) k += `|${Math.floor(W.elements[12] / this.cell)},${Math.floor(W.elements[14] / this.cell)}`;
    if (!this.shadow && this.level > 0) k += '|n';
    let e = this.parts.get(k); if (!e) this.parts.set(k, (e = { m, list: [], shadow: this.shadow }));
    if (this.occ) { g = g.clone(); const s = g.attributes.surf; if (s) for (let i = 0; i < s.count; i++) s.setZ(i, this.occ); }
    e.list.push([g, W, cc ?? undefined]); this.n++;
    return this;
  }
  cached(key, make) { let g = this.S.geo.get(key); if (!g) { g = make(); this.S.geo.set(key, g); } return g; }
  noShadow(fn) { const p = this.shadow; this.shadow = false; fn(this); this.shadow = p; return this; }

  // ---- primitives. box: centred. b: standing on y.
  boxG(spec, w, h, d, o) {
    const id = Array.isArray(spec) ? spec[0] : spec, thin = Math.min(w, h, d);
    let bev = o.bevel;
    if (bev === undefined) bev = RELIEF.has(id) || thin < 0.012 || spec?.glow !== undefined || o.flat ? 0 : Math.min(0.01, thin * 0.15);
    const q = v => Math.round(v * 2000) / 2000;
    const key = `b${q(w)},${q(h)},${q(d)},${q(bev || 0)},${o.skip || ''},${o.inside ? 1 : 0},${o.joined || ''}`;
    return this.cached(key, () => G.box(w, h, d, { bevel: bev || 0, skip: o.skip, inside: o.inside, joined: o.joined, clip: o.clip }));
  }
  box(spec, w, h, d, x = 0, y = 0, z = 0, o = {}) {
    if (w <= 0 || h <= 0 || d <= 0) return this;
    return this.add(spec, this.boxG(spec, w, h, d, o), mat4(x, y, z, o.rx || 0, o.ry || o.yaw || 0, o.rz || 0), o.col);
  }
  b(spec, w, h, d, x = 0, y = 0, z = 0, o = {}) { return this.box(spec, w, h, d, x, y + h / 2, z, o); }
  // Box between two corners.
  span(spec, x0, y0, z0, x1, y1, z1, o) { return this.box(spec, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o); }
  // Upright cylinder standing on y. o.r2 top radius, o.axis 'x' | 'z' lays it down (then centred).
  cyl(spec, r, h, x = 0, y = 0, z = 0, o = {}) {
    const r2 = o.r2 ?? r, seg = o.seg ? this.seg(o.seg) : 0;
    const g = this.cached(`c${r},${r2},${h},${seg},${o.open ? 1 : 0},${o.inside ? 1 : 0}`, () => G.cylinder(r2, r, h, { seg: seg || undefined, open: o.open, inside: o.inside, bevel: o.bevel ?? (r < 0.06 ? false : undefined) }));
    if (o.axis === 'x') return this.add(spec, g, mat4(x, y, z, 0, 0, -H), o.col);
    if (o.axis === 'z') return this.add(spec, g, mat4(x, y, z, H, 0, 0), o.col);
    return this.add(spec, g, mat4(x, y + h / 2, z, o.rx || 0, o.ry || 0, o.rz || 0), o.col);
  }
  ball(spec, r, x, y, z, o = {}) {
    const g = this.cached(`s${r},${o.seg || 0}`, () => G.sphere(r, { seg: o.seg ? this.seg(o.seg) : undefined }));
    const s = o.s || [1, 1, 1];
    return this.add(spec, g, mat4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, s[0], s[1], s[2]), o.col);
  }
  lathe(spec, pts, x = 0, y = 0, z = 0, o = {}) {
    const g = G.lathe(pts, { seg: this.seg(o.seg || 20), arc: o.arc, start: o.start, crease: o.crease });
    return this.add(spec, g, mat4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0), o.col);
  }
  // Outline in XY extruded along Z about z.
  ext(spec, pts, depth, x = 0, y = 0, z = 0, o = {}) {
    const g = G.extrude(pts, depth, { holes: o.holes, base: o.base, up: o.up, noBack: o.noBack, crease: o.crease });
    return this.add(spec, g, mat4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0), o.col);
  }
  tube(spec, path, r, o = {}) { return this.add(spec, G.tube(path, r, { seg: this.seg(o.seg || 8), straight: o.straight, closed: o.closed, step: o.step || (this.lo ? 0.5 : 0.25), cuts: o.cuts }), null, o.col); }
  // A rod or beam from a to b.
  rod(spec, a, b, r, o = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); if (L < 1e-4) return this;
    const Lq = Math.round(L * 500) / 500, seg = this.seg(o.seg || 8);
    const g = o.w ? this.boxG(spec, o.w, Lq, o.d || o.w, o) : this.cached(`r${r},${Lq},${seg}`, () => G.cylinder(r, Lq, { seg, bevel: false, open: o.open }));
    const q = new THREE.Quaternion().setFromUnitVectors(_up, d.normalize());
    if (o.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(_up, o.roll));
    return this.add(spec, g, new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(1, 1, 1)), o.col);
  }
  beam(spec, a, b, w, d = w, o = {}) { return this.rod(spec, a, b, 0, { ...o, w, d }); }
  // Torus lying in XY (facing +z); o.flat lays it in XZ.
  ring(spec, R, r, x, y, z, o = {}) {
    const g = this.cached(`t${R},${r},${o.arc || 0},${o.seg || 0}`, () => {
      const n = this.seg(o.seg || 32), arc = o.arc || TAU, pts = [];
      const full = arc >= TAU - 1e-3;
      for (let i = 0; i <= (full ? n - 1 : n); i++) { const a = (o.a0 || 0) + i / n * arc; pts.push([Math.cos(a) * R, Math.sin(a) * R, 0]); }
      return G.tube(pts, r, { closed: full, seg: this.seg(o.sides || 8), cuts: n });
    });
    return this.add(spec, g, mat4(x, y, z, o.flat ? H : o.rx || 0, o.ry || 0, o.rz || 0), o.col);
  }
  // Flat quad facing +z, or up with o.ground.
  quad(spec, w, h, x, y, z, o = {}) { return this.add(spec, G.plane(w, h, { ground: o.ground, edges: o.edges }), mat4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0), o.col); }
  // Arbitrary grid surface: fn(u, v) -> [x, y, z]. Faces toward the side given by (du x dv).
  grid(spec, nu, nv, fn, o = {}) {
    const P = [], U = [], I = [], C = [];
    const su = o.su || 1, sv = o.sv || 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); P.push(p[0], p[1], p[2]); U.push(i / nu * su, j / nv * sv); if (o.color) { const c = o.color(i / nu, j / nv, p); C.push(c[0], c[1], c[2]); } }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; if (o.flip) I.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); else I.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    if (o.color) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    return this.add(spec, G.prepare(g, { edges: false, relief: o.relief ?? 0.01 }), null, o.col);
  }
  // Sweeps a profile [[out, up], ...] along a path of [x, z] points at height y. `out` points to the right of travel... see below.
  // Travelling along +x, `out` is +z. The profile runs from bottom to top.
  sweep(spec, prof, path, y = 0, o = {}) {
    const n = path.length, P = [], N = [], U = [], I = [];
    const dir = i => { const a = path[i], b = path[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const mit = path.map((p, i) => {
      const a = i > 0 ? dir(i - 1) : o.closed ? dir(n - 2) : dir(0), b = i < n - 1 ? dir(i) : o.closed ? dir(0) : dir(n - 2);
      let mx = -(a[1] + b[1]), mz = a[0] + b[0]; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
      const k = 1 / Math.max(0.4, mx * -a[1] + mz * a[0]); return [mx * k, mz * k];
    });
    let v = 0;
    for (let s = 0; s < prof.length - 1; s++) {
      const [o0, h0] = prof[s], [o1, h1] = prof[s + 1], l = Math.hypot(o1 - o0, h1 - h0); if (l < 1e-6) continue;
      const no = (h1 - h0) / l, nh = -(o1 - o0) / l; let u = 0;
      for (let i = 0; i < n - 1; i++) {
        const d = dir(i), L = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]), base = P.length / 3;
        for (const [k, uu] of [[i, u], [i + 1, u + L]]) for (const [oo, hh, vv] of [[o0, h0, v], [o1, h1, v + l]]) {
          P.push(path[k][0] + mit[k][0] * oo, y + hh, path[k][1] + mit[k][1] * oo); N.push(-d[1] * no, nh, d[0] * no); U.push(uu, vv);
        }
        I.push(base, base + 2, base + 3, base, base + 3, base + 1); u += L;
      }
      v += l;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    return this.add(spec, G.prepare(g, { edges: false, relief: 0.004 }), null, o.col);
  }
  // A moulding along local x from x0 to x1, standing out toward +z.
  mould(spec, prof, x0, x1, y = 0, z = 0, o = {}) {
    this.sweep(spec, prof, [[x0, z], [x1, z]], y, o);
    if (o.caps !== false && !this.min) { const pts = [[0, prof[0][1]], ...prof, [0, prof[prof.length - 1][1]]]; for (const x of [x0, x1]) this.ext(spec, pts, 0.004, x, y, z, { ry: -H }); }
    return this;
  }
  // A pipe run with rounded elbows.
  pipe(spec, pts, r, o = {}) {
    const bend = o.bend ?? r * 2.2, out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = new THREE.Vector3(...pts[i - 1]), b = new THREE.Vector3(...pts[i]), c = new THREE.Vector3(...pts[i + 1]);
      const d0 = a.clone().sub(b), d1 = c.clone().sub(b), k = Math.min(bend, d0.length() / 2, d1.length() / 2);
      const p0 = b.clone().addScaledVector(d0.normalize(), k), p1 = b.clone().addScaledVector(d1.normalize(), k);
      for (let j = 0; j <= 4; j++) { const t = j / 4; out.push(p0.clone().lerp(b, t).lerp(b.clone().lerp(p1, t), t).toArray()); }
    }
    out.push(pts[pts.length - 1]);
    // resample so that long runs stay straight
    const path = [out[0]];
    for (let i = 1; i < out.length; i++) { const a = out[i - 1], b = out[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.ceil(L / 0.6); for (let j = 1; j <= n; j++) path.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n, a[2] + (b[2] - a[2]) * j / n]); }
    this.tube(spec, path, r, { seg: o.seg || 10, step: this.lo ? 0.8 : 0.35, col: o.col });
    if (o.flange && !this.min) for (let i = 0; i < pts.length - 1; i++) {
      const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1]), L = a.distanceTo(b), n = Math.floor(L / o.flange), d = b.clone().sub(a).normalize();
      for (let j = 0; j <= n; j++) { const t = (j + 0.5) / (n + 1), p = a.clone().lerp(b, t); this.rod(o.flangeMat || spec, p.clone().addScaledVector(d, -r * 0.4).toArray(), p.clone().addScaledVector(d, r * 0.4).toArray(), r * 1.35, { seg: 10 }); }
    }
    return this;
  }
  // A sagging cable.
  cable(spec, a, b, sag = 0.3, r = 0.012, n = 10) {
    const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
    return this.tube(spec, pts, r, { seg: 5, cuts: n * 2 });
  }

  build(parent = this.c.root) {
    const grp = new THREE.Group(), sh = (this.R.q?.shadows ?? 0) > 0;
    for (const { m, list, shadow } of this.parts.values()) {
      const g = G.merge(list);
      if (!this.R.geo) { g.deleteAttribute('edge'); g.deleteAttribute('surf'); }
      const me = new THREE.Mesh(g, m);
      const lit = !m.userData.a4glow && !m.transparent;
      me.castShadow = sh && lit && shadow; me.receiveShadow = sh && !m.userData.a4glow;
      me.userData.own = true; grp.add(me);
    }
    this.parts.clear();
    if (parent) parent.add(grp);
    return grp;
  }
}

// Draws a model into the set. fn(m, c) may return hooks { update, set, dispose } or a promise of them.
export function model(k, fn, o = {}) {
  return k.draw(async c => {
    const S = store(c); S.users++;
    const m = new Model(c, o);
    let hooks;
    try { hooks = await fn(m, c); } catch (e) { console.warn('act4 model', e?.stack || e); }
    const g = m.build(c.root);
    if (o.at) g.position.set(...o.at);
    if (o.far && o.cell) { // chunks beyond sight are not drawn
      const up = hooks?.update, cp = new THREE.Vector3();
      for (const me of g.children) { me.geometry.computeBoundingSphere(); }
      hooks = { ...hooks, update(dt, t) { up?.(dt, t); c.R.camera.getWorldPosition(cp); for (const me of g.children) { const s = me.geometry.boundingSphere; me.visible = s.center.distanceTo(cp) - s.radius < o.far; } } };
    }
    if (o.yaw) g.rotation.y = o.yaw;
    hooks = hooks || {};
    return { ...hooks, dispose() { hooks.dispose?.(); if (--S.users <= 0) { for (const x of S.own) x.dispose?.(); S.own.length = 0; S.mats.clear(); S.geo.clear(); shared.delete(c.kit || c); } } };
  });
}
// A separate moving part built with its own modeller.
export function part(m, fn, x = 0, y = 0, z = 0, parent) {
  const s = new Model(m.c, { seed: m.r() * 1e6 | 0 }); fn(s);
  const g = s.build(parent || m.c.root); g.position.set(x, y, z); return g;
}

// ---------------------------------------------------------------- helpers for moving things
export const own = (c, x) => { store(c).own.push(x); return x; };
export function mesh(c, g, spec, x = 0, y = 0, z = 0, parent = c.root) {
  const m = material(c, spec), me = new THREE.Mesh(g, m); me.position.set(x, y, z);
  me.castShadow = me.receiveShadow = (c.R.q?.shadows ?? 0) > 0 && !m.transparent && !m.userData.a4glow;
  me.userData.own = true; parent.add(me); return me;
}
export function light(c, o) {
  const spec = { ...o };
  if (!c.R.geo) { if (spec.through && !spec.target) { spec.target = spec.through; spec.type = 'spot'; spec.pos = spec.through; spec.intensity = (spec.intensity || 100) * 0.1; } }
  const h = c.R.light({ parent: c.root, ...spec }) || { set() {}, remove() {}, obj: new THREE.Object3D() };
  c.stage?.later?.(() => h.remove());
  return h;
}
export function shaft(c, o) { const h = c.R.shaft?.({ parent: c.root, ...o }) || { set() {}, remove() {} }; c.stage?.later?.(() => h.remove?.()); return h; }
export function emit(c, kind, o) { let h; try { h = c.fx?.emit?.(kind, o); } catch { h = null; } h ||= { set() {}, stop() {} }; c.stage?.later?.(() => h.stop?.()); return h; }
export function burst(c, name, o) { try { c.fx?.burst?.(name, o); } catch { /* effects are optional */ } }
export const motion = c => c.R.settings?.motion ?? 1;
export const flashK = c => c.R.settings?.flash ?? 1;

// Staggered progress of piece i of n.
export const stag = (v, i, n, spread = 0.6) => clamp((v - (n > 1 ? i / (n - 1) : 0) * spread) / (1 - spread), 0, 1);
export const ease = smooth;
export const backOut = t => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
// Heavy machinery: moves in steps with a settle.
export const ratchet = (t, n = 4) => { const x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)); return (i + smooth((x - i) * 1.6)) / n; };

// ---------------------------------------------------------------- pictures
export async function image(c, name, o = {}) {
  const max = (c.R.q?.level ?? 2) < 2 ? 768 : 2048;
  try { const t = await assets.texture(`act4/${name}.webp`, { max: Math.min(max, o.max || max), repeat: !!o.repeat }); own(c, { dispose: () => assets.release(t) }); return t; }
  catch (e) { console.warn('act4', e.message); return canvasTex(c, pictureCanvas(o.fallback || 'painting', o.aspect || 1.5, 3, 512)); }
}
export function canvasTex(c, cv, o = {}) {
  const t = new THREE.CanvasTexture(cv); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return own(c, t);
}
export function paint(c, w, h, fn, o = {}) {
  const k = (c.R.q?.level ?? 2) < 2 ? 0.5 : 1, cv = document.createElement('canvas'); cv.width = Math.max(4, Math.round(w * k)); cv.height = Math.max(4, Math.round(h * k));
  const x = cv.getContext('2d'); x.scale(k, k); fn(x, w, h, rng(o.seed || 5));
  return canvasTex(c, cv, o);
}
// A lit picture material. lit: self-illumination.
export function picMat(c, map, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide, color: o.color ?? 0xffffff });
  if (o.lit) { m.emissive.set(0xffffff); m.emissiveMap = map; m.emissiveIntensity = o.lit; }
  if (o.alpha) { m.alphaTest = o.alpha === true ? 0.5 : o.alpha; }
  if (o.clear) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; }
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
  m.userData.finish = { kind: o.kind || 'none', ...(o.finish || {}) };
  return own(c, m);
}
export function basic(c, o) { const m = new THREE.MeshBasicMaterial(o); return own(c, m); }
export function std(c, o, finish) { const m = new THREE.MeshStandardMaterial(o); m.userData.finish = finish || { kind: 'none' }; return own(c, m); }
// Flat picture with 0..1 UVs (or a crop [u, v, w, h]).
export function card(w, h, crop = [0, 0, 1, 1], nx = 1, ny = 1) {
  const g = new THREE.PlaneGeometry(w, h, nx, ny), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, crop[0] + uv.getX(i) * crop[2], crop[1] + uv.getY(i) * crop[3]);
  return g;
}
// Polygon in XY carrying UVs mapped from rect [x0, y0, w, h].
export function shapeCard(pts, rect, holes = []) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
  const g = new THREE.ShapeGeometry(s), P = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) - rect[0]) / rect[2], (P.getY(i) - rect[1]) / rect[3]);
  return g;
}
// Soft round glow sprite texture.
export function softTex(c) {
  const S = store(c);
  return S.soft ||= paint(c, 128, 128, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
}
export function halo(c, col, size, x, y, z, k = 0.5, parent = c.root) {
  const m = own(c, new THREE.SpriteMaterial({ map: softTex(c), color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: k, fog: false }));
  const s = new THREE.Sprite(m); s.scale.set(size, size, 1); s.position.set(x, y, z); parent.add(s); return s;
}

// Cheap value noise for shaping terrain and ragged edges.
export function noise2(seed = 1) {
  const h = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const f = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
  f.fbm = (x, y, o = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += f(x, y) * a; t += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; } return s / t; };
  return f;
}

// Many soft glows in one draw: [[x, y, z, size, color, k], ...]. They swell in fog like lamps do.
export function glows(c, list, o = {}) {
  const n = list.length, P = new Float32Array(n * 12), C = new Float32Array(n * 16), Q = new Float32Array(n * 8), I = [], col = new THREE.Color();
  list.forEach(([x, y, z, s, cc = 0xffc880, k = 1], i) => {
    col.set(cc);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], j) => { const v = i * 4 + j; P.set([x, y, z], v * 3); Q.set([a, b], v * 2); C.set([col.r * k, col.g * k, col.b * k, s], v * 4); });
    I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4)); g.setAttribute('aQ', new THREE.BufferAttribute(Q, 2)); g.setIndex(I);
  const m = own(c, new THREE.ShaderMaterial({ uniforms: { uK: { value: o.k ?? 1 }, uFog: { value: o.fog ?? 0.01 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec4 aC; attribute vec2 aQ; uniform float uFog; varying vec2 vQ; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = -mv.z; mv.xy += aQ * aC.w; mv.z += min(aC.w, 1.0) * 0.5; vQ = aQ; vC = aC.rgb * exp(-d * uFog); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uK; varying vec2 vQ; varying vec3 vC; void main(){ float r = length(vQ); float a = max(1.0 - r, 0.0); a = a * a * a * 0.6 + exp(-r * 9.0) * 1.5; gl_FragColor = vec4(vC * a * uK, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.userData.own = true; me.renderOrder = 5; (o.parent || c.root).add(me);
  return me;
}
// Instanced copies of one geometry. Returns { mesh, put(i, x, y, z, rx, ry, rz, sx, sy, sz), done() }.
export function many(c, g, spec, n, o = {}) {
  const im = new THREE.InstancedMesh(g, material(c, spec), n), O = new THREE.Object3D();
  im.userData.own = true; im.frustumCulled = false; im.castShadow = im.receiveShadow = (c.R.q?.shadows ?? 0) > 0 && o.shadow !== false;
  (o.parent || c.root).add(im);
  return { mesh: im, put(i, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) { O.position.set(x, y, z); O.rotation.set(rx, ry, rz); O.scale.set(sx, sy, sz); O.updateMatrix(); im.setMatrixAt(i, O.matrix); },
    tint(i, v) { im.setColorAt(i, _c.setScalar(v)); }, done() { im.instanceMatrix.needsUpdate = true; } };
}
