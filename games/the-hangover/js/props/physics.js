// Loose rigid bodies: things that fall, tumble, roll and come to rest on the floors and solids of a place.
import * as THREE from '../../vendor/three.js';
import { PT } from './tuning.js';

const V = () => new THREE.Vector3();
const _r = V(), _n = V(), _v = V(), _t = V(), _a = V(), _b = V(), _p = V(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = V();
const vec = (v, out = V()) => (!v ? out.set(0, 0, 0) : v.isVector3 ? out.copy(v) : out.set(v[0] || 0, v[1] || 0, v[2] || 0));

// bounce, friction and rolling drag by stuff
const FEEL = { glass: [0.3, 0.4, 0.02], metal: [0.35, 0.45, 0.03], wood: [0.3, 0.6, 0.05], plastic: [0.4, 0.5, 0.04], stone: [0.15, 0.7, 0.08], soft: [0.05, 0.9, 0.2], paper: [0.1, 0.7, 0.2], chips: [0.3, 0.5, 0.05], default: [0.3, 0.55, 0.05] };

// Contact points in body space for each shape.
function hull(shape, h) {
  const P = [];
  if (shape === 'ball') return P;
  if (shape === 'cyl') {
    // cylinders stand along Y unless told otherwise
    const ax = h.axis ?? 1, i = (ax + 1) % 3, j = (ax + 2) % 3, e = [h.x, h.y, h.z], r = Math.max(e[i], e[j]);
    for (const s of [-1, 1]) for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, q = [0, 0, 0]; q[ax] = s * e[ax]; q[i] = Math.cos(a) * r; q[j] = Math.sin(a) * r; P.push(new THREE.Vector3(...q)); }
    return P;
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) P.push(new THREE.Vector3(x * h.x, y * h.y, z * h.z));
  return P;
}

export class Physics {
  constructor(R) { this.R = R; this.bodies = []; this.world = null; this.g = null; this.floor = 0; this.acc = 0; this.C = []; }
  setPlace(def, g) { this.clear(true); this.g = g; this.world = g?.world || null; this.floor = def?.floor === undefined ? 0 : def.floor; }

  // o: { vel, spin, mass, bounce, friction, shape: 'box'|'cyl'|'ball', size, center, life, sleep, knock, drag, gravity, onHit, onKnock, breakAt, onBreak, keep, restore, ghost }
  add(obj, o = {}) {
    if (obj?.root && !obj.isObject3D) obj = obj.root;
    if (!obj) return { obj, push() {}, remove() {} };
    const old = this.bodies.find(b => b.obj === obj); if (old) this.remove(old, true);
    if (!obj.parent) this.R.scene.add(obj);
    obj.updateWorldMatrix(true, true);
    const pos = V(), quat = new THREE.Quaternion(), scl = V(); obj.matrixWorld.decompose(pos, quat, scl);

    // measure in the body's own frame
    let c = V(), h = V();
    if (o.size) { h.set(o.size[0] / 2, o.size[1] / 2, o.size[2] / 2); if (o.center) vec(o.center, c); }
    else {
      const inv = new THREE.Matrix4().compose(pos, quat, _s.set(1, 1, 1)).invert(), box = new THREE.Box3(), bb = new THREE.Box3();
      obj.traverse(m => { if (!m.isMesh || m.isSprite || !m.geometry) return; if (!m.visible && m.name !== 'bounds') return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bb.copy(m.geometry.boundingBox).applyMatrix4(_m.multiplyMatrices(inv, m.matrixWorld)); box.union(bb); });
      if (box.isEmpty()) h.set(0.1, 0.1, 0.1); else { box.getCenter(c); box.getSize(h).multiplyScalar(0.5); }
    }
    h.set(Math.max(h.x, 0.01), Math.max(h.y, 0.01), Math.max(h.z, 0.01));
    const u = obj.userData || {}, stuff = o.stuff || u.stuff, F = FEEL[stuff] || FEEL.default;
    let shape = o.shape;
    if (!shape) { const round = Math.abs(h.x - h.z) < 0.15 * Math.max(h.x, h.z); shape = round && (stuff === 'glass' || /bottle|beer|champagne|can|cup|glass/.test(u.item || u.model || '')) ? 'cyl' : 'box'; }
    const vol = 8 * h.x * h.y * h.z, mass = o.mass ?? u.mass ?? Math.min(200, Math.max(0.05, vol * 250));
    const I = shape === 'ball' ? V().setScalar(0.4 * mass * h.x * h.x) : new THREE.Vector3(mass / 3 * (h.y * h.y + h.z * h.z), mass / 3 * (h.x * h.x + h.z * h.z), mass / 3 * (h.x * h.x + h.y * h.y));
    if (shape === 'cyl') h.axis = o.axis ?? 1;
    const b = { obj, o, shape, h, c, off: c.clone().negate(), p: c.clone().applyQuaternion(quat).add(pos), q: quat, scl, v: vec(o.vel), w: vec(o.spin), mass, im: 1 / mass, iI: new THREE.Vector3(1 / I.x, 1 / I.y, 1 / I.z),
      pts: hull(shape, h), rad: shape === 'ball' ? Math.max(h.x, h.y, h.z) : h.length(), bounce: o.bounce ?? F[0], fric: o.friction ?? F[1], roll: F[2], drag: o.drag ?? (stuff === 'paper' ? 1.5 : 0.05), grav: o.gravity ?? 1,
      asleep: !!o.sleep, still: 0, age: 0, life: o.life ?? Infinity, near: [], nearT: 0, home: o.restore ? { p: obj.position.clone(), q: obj.quaternion.clone() } : null, hitT: 0, dirty: true };
    if (o.vel && !o.spin && o.tumble !== false) b.w.set(Math.sin(pos.x * 12.9) * 3, Math.sin(pos.z * 7.1) * 3, Math.cos(pos.x * 3.3 + pos.y) * 3).multiplyScalar(Math.min(1.5, b.v.length() * 0.3));
    b.handle = {
      obj, body: b,
      // push(v, at?) adds velocity in m/s, optionally at a world point to set it spinning.
      push: (v, at) => { this.push(b, vec(v), at && vec(at)); return b.handle; },
      spin: w => { b.w.add(vec(w)); this.wake(b); return b.handle; },
      wake: () => { this.wake(b); return b.handle; },
      get asleep() { return b.asleep; }, get vel() { return b.v; }, get pos() { return b.p; },
      remove: keep => this.remove(b, keep),
    };
    this.bodies.push(b);
    const cap = Math.round(PT.maxBodies * ((this.R.q?.detail ?? 2) < 2 ? 0.5 : 1));
    if (this.bodies.length > cap) { const i = this.bodies.findIndex(x => x.o.own); this.remove(this.bodies[i >= 0 ? i : 0], i < 0); }
    return b.handle;
  }
  wake(b) { b.asleep = false; b.still = 0; }
  push(b, v, at) {
    this.wake(b); b.v.add(v);
    if (at) { _r.subVectors(at, b.p); _t.crossVectors(_r, v).multiplyScalar(b.mass); this.applyI(b, _t, _a); b.w.add(_a); }
    else if (b.o.tumble !== false) b.w.add(_a.set(v.z, 0.3 * v.length(), -v.x).multiplyScalar(0.5 / Math.max(0.1, b.rad)));
  }
  applyI(b, t, out) { _qi.copy(b.q).invert(); return out.copy(t).applyQuaternion(_qi).multiply(b.iI).applyQuaternion(b.q); }
  remove(b, keep) {
    const i = this.bodies.indexOf(b); if (i < 0) return; this.bodies.splice(i, 1);
    if (b.home) { b.obj.position.copy(b.home.p); b.obj.quaternion.copy(b.home.q); }
    else if (!keep) { b.obj.removeFromParent(); if (b.o.own) b.o.own(); }
  }
  clear(all) { for (const b of [...this.bodies]) if (all || !b.o.keep) this.remove(b, !b.o.own); }

  // ------------------------------------------------------------ world queries
  gather(b) {
    const w = this.g?.world || this.world; b.near.length = 0; b.nearT = 0.25;
    if (!w) return;
    const R = b.rad + b.v.length() * 0.3 + 0.2;
    for (const s of w.solids) {
      if (s.soft || s.ghost || Math.abs(s.x - b.p.x) > s.ext + R || Math.abs(s.z - b.p.z) > s.ext + R || s.y0 > b.p.y + R || s.y1 < b.p.y - R - 1) continue;
      if (b.o.ignore && s.tag === b.o.ignore) continue;
      b.near.push(s);
    }
  }
  floorAt(x, z) { const w = this.g?.world || this.world; if (!w) return this.floor ?? -Infinity; return w.heightAt ? w.heightAt(x, z) : w.floor ?? -Infinity; }

  // Deepest contact of a sphere (r may be 0) at point p. Fills _n and returns depth, or 0.
  contact(b, p, r) {
    let best = 0;
    const f = this.floorAt(p.x, p.z);
    if (p.y - r < f) { best = f - (p.y - r); _n.set(0, 1, 0); }
    for (const s of b.near) {
      if (p.y - r > s.y1 || p.y + r < s.y0) continue;
      const dx = p.x - s.x, dz = p.z - s.z; let d, nx = 0, ny = 0, nz = 0;
      if (s.kind === 'post') {
        const l = Math.hypot(dx, dz), side = s.r + r - l; if (side <= 0) continue;
        const top = s.y1 - (p.y - r), bot = p.y + r - s.y0;
        if (top <= side && top <= bot) { d = top; ny = 1; } else if (bot < side && s.y0 > f + 0.05) { d = bot; ny = -1; } else { d = side; nx = l > 1e-6 ? dx / l : 1; nz = l > 1e-6 ? dz / l : 0; }
      } else {
        const x = dx * s.c - dz * s.s, z = dx * s.s + dz * s.c;
        const ox = s.hx + r - Math.abs(x), oz = s.hz + r - Math.abs(z); if (ox <= 0 || oz <= 0) continue;
        const y1 = s.kind === 'ramp' ? s.y0 + (s.y1 - s.y0) * Math.min(1, Math.max(0, z / (2 * s.hz) + 0.5)) : s.y1;
        const top = y1 - (p.y - r), bot = p.y + r - s.y0; if (top <= 0) continue;
        // prefer the top when the body's centre is above it
        if ((top <= ox && top <= oz) || b.p.y > y1) { d = top; ny = 1; }
        else if (bot < ox && bot < oz && bot < top && b.p.y < s.y0) { d = bot; ny = -1; }
        else { let lx = 0, lz = 0; if (ox < oz) { d = ox; lx = Math.sign(x) || 1; } else { d = oz; lz = Math.sign(z) || 1; } nx = lx * s.c + lz * s.s; nz = -lx * s.s + lz * s.c; }
      }
      if (d > best) { best = d; _n.set(nx, ny, nz); }
    }
    return best;
  }

  // ------------------------------------------------------------ stepping
  update(dt) {
    if (!this.bodies.length || dt <= 0) return;
    this.knocks();
    this.acc = Math.min(this.acc + dt, 0.1);
    const h = PT.substepSec;
    for (const b of this.bodies) { b.age += dt; b.nearT -= dt; b.hitT -= dt; if (!b.asleep && b.nearT <= 0) this.gather(b); }
    let n = 0;
    while (this.acc >= h && n++ < 12) { this.acc -= h; for (const b of this.bodies) if (!b.asleep) this.step(b, h); this.pairs(); }
    for (const b of [...this.bodies]) {
      if (b.broken) { this.write(b); b.o.onBreak?.(b.handle); this.remove(b, true); continue; }
      if (b.age > b.life || b.p.y < -200 || !b.obj.parent) { this.remove(b, !b.obj.parent); continue; }
      if (!b.asleep || b.dirty || b.life - b.age < 0.5) this.write(b);
    }
  }

  write(b) {
    b.dirty = false; const o = b.obj;
    _p.copy(b.off).applyQuaternion(b.q).add(b.p);
    if (!o.parent.isScene) {
      _m.copy(o.parent.matrixWorld).invert(); o.position.copy(_p).applyMatrix4(_m); o.parent.getWorldQuaternion(_q); o.quaternion.copy(_q.invert()).multiply(b.q);
    } else { o.position.copy(_p); o.quaternion.copy(b.q); }
    if (b.life - b.age < 0.5 && b.o.own) o.scale.copy(b.scl).multiplyScalar(Math.max(0.01, (b.life - b.age) / 0.5));
  }

  step(b, h) {
    b.v.y -= PT.gravity * b.grav * h;
    const dr = Math.exp(-b.drag * h); b.v.multiplyScalar(dr); b.w.multiplyScalar(Math.exp(-(0.3 + b.drag) * h));
    b.p.addScaledVector(b.v, h);
    const wl = b.w.length(); if (wl > 1e-6) { if (wl > 40) b.w.multiplyScalar(40 / wl); b.q.premultiply(_q.setFromAxisAngle(_a.copy(b.w).normalize(), Math.min(wl, 40) * h)).normalize(); }

    // gather contacts
    const C = this.C; let nc = 0;
    const add = (pt, d) => { const c = C[nc] ||= { r: V(), n: V(), d: 0, j: 0, jt: V(), vn: 0, k: 0 }; nc++; c.r.subVectors(pt, b.p); c.n.copy(_n); c.d = d; c.j = 0; c.jt.set(0, 0, 0); };
    if (b.shape === 'ball') { const d = this.contact(b, b.p, b.rad); if (d > 0) add(_p.copy(b.p).addScaledVector(_n, -b.rad), d); }
    else for (const q of b.pts) { _p.copy(q).applyQuaternion(b.q).add(b.p); const d = this.contact(b, _p, 0); if (d > 0) add(_p, d); }

    if (nc) {
      let hardest = 0;
      for (let i = 0; i < nc; i++) {
        const c = C[i];
        _v.crossVectors(b.w, c.r).add(b.v); c.vn = _v.dot(c.n); hardest = Math.max(hardest, -c.vn);
        _t.crossVectors(c.r, c.n); this.applyI(b, _t, _a); c.k = b.im + _t.crossVectors(_a, c.r).dot(c.n);
        c.target = c.vn < -0.8 ? -c.vn * b.bounce : 0;
      }
      for (let it = 0; it < 6; it++) for (let i = 0; i < nc; i++) {
        const c = C[i];
        _v.crossVectors(b.w, c.r).add(b.v);
        let j = (c.target - _v.dot(c.n)) / c.k; const j0 = c.j; c.j = Math.max(0, j0 + j); j = c.j - j0;
        if (j) this.impulse(b, c.r, _b.copy(c.n).multiplyScalar(j));
        // friction
        _v.crossVectors(b.w, c.r).add(b.v); _v.addScaledVector(c.n, -_v.dot(c.n)); const sp = _v.length();
        if (sp > 1e-5) {
          _v.divideScalar(sp); _t.crossVectors(c.r, _v); this.applyI(b, _t, _a); const kt = b.im + _t.crossVectors(_a, c.r).dot(_v);
          _t.copy(c.jt).addScaledVector(_v, -sp / kt); const lim = b.fric * c.j; if (_t.length() > lim) _t.setLength(lim);
          _b.subVectors(_t, c.jt); c.jt.copy(_t); this.impulse(b, c.r, _b);
        }
      }
      // push out along the deepest contact per direction
      _s.set(0, 0, 0);
      for (let i = 0; i < nc; i++) { const c = C[i]; const done = _s.dot(c.n); const need = Math.min(c.d, 0.2) - 0.002 - Math.max(0, done); if (need > 0) _s.addScaledVector(c.n, need); }
      b.p.addScaledVector(_s, 0.8);
      const rr = Math.exp(-(b.shape === 'box' ? 1.5 : b.roll * 20) * h); b.w.multiplyScalar(rr); if (b.shape !== 'box') b.v.multiplyScalar(Math.exp(-b.roll * 6 * h));
      if (hardest > 1 && b.hitT <= 0) { b.hitT = 0.1; b.o.onHit?.(hardest, b.handle); if (b.o.breakAt && hardest > b.o.breakAt) { b.broken = true; b.asleep = true; return; } }
    }
    // rest
    if (nc && b.v.lengthSq() < PT.sleepSpeed ** 2 * 2 && b.w.lengthSq() < 0.3) { b.still += h; if (b.still > PT.sleepAfterSec) { b.asleep = true; b.v.set(0, 0, 0); b.w.set(0, 0, 0); b.dirty = true; } }
    else if (b.v.lengthSq() > 0.05) b.still = 0;
  }
  impulse(b, r, J) { b.v.addScaledVector(J, b.im); _t.crossVectors(r, J); this.applyI(b, _t, _a); b.w.add(_a); }

  // Bodies shove each other apart as spheres.
  pairs() {
    const B = this.bodies;
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j]; if ((a.asleep && b.asleep) || a.o.ghost || b.o.ghost) continue;
      const ra = a.shape === 'ball' ? a.rad : (a.h.x + a.h.y + a.h.z) / 3, rb = b.shape === 'ball' ? b.rad : (b.h.x + b.h.y + b.h.z) / 3, R = ra + rb;
      _n.subVectors(b.p, a.p); const d2 = _n.lengthSq(); if (d2 >= R * R || d2 < 1e-10) continue;
      const d = Math.sqrt(d2); _n.divideScalar(d);
      const rel = _v.subVectors(b.v, a.v).dot(_n), tot = a.im + b.im;
      if (rel < -0.5) { this.wake(a); this.wake(b); }
      const ia = a.asleep ? 0 : a.im, ib = b.asleep ? 0 : b.im, t2 = ia + ib || tot;
      a.p.addScaledVector(_n, -(R - d) * ia / t2); b.p.addScaledVector(_n, (R - d) * ib / t2);
      if (rel < 0) { const k = -(1 + Math.min(a.bounce, b.bounce)) * rel / t2; a.v.addScaledVector(_n, -k * ia); b.v.addScaledVector(_n, k * ib); }
    }
  }

  // People and cars walking into knockable bodies set them moving.
  knocks() {
    const g = this.g; if (!g) return;
    for (const b of this.bodies) {
      if (!b.o.knock) continue;
      const test = (e, r, sp, hgt) => {
        if (sp < 0.3 || b.p.y > e.pos[1] + hgt || b.p.y < e.pos[1] - 0.5) return;
        const dx = b.p.x - e.pos[0], dz = b.p.z - e.pos[2], d = Math.hypot(dx, dz), R = r + Math.max(b.h.x, b.h.z);
        if (d > R) return;
        const k = Math.min(12, sp * 1.2) / (1 + b.mass / 30);
        _v.set(dx / (d || 1), 0, dz / (d || 1));
        if (b.v.dot(_v) > k * 0.7) return;
        this.push(b, _b.set(_v.x * k, Math.min(3, k * 0.25), _v.z * k), _p.set(b.p.x, b.p.y + b.h.y * 0.5, b.p.z));
        b.o.onKnock?.(e, b.handle);
      };
      for (const a of g.actors?.values() || []) if (a.visible && !a.ride) test(a, a.radius || 0.3, a.speed || 0, a.height || 1.8);
      for (const t of g.things?.values() || []) if (t.vehicle && t.visible && Math.abs(t.speed) > 0.5) test(t, t.size[0] * 0.6 + t.size[2] * 0.25, Math.abs(t.speed), t.size[1]);
    }
  }
}
