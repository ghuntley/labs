// Procedural modelling kit. Parts bake into one non-indexed geometry with
// colour, surface (team, glow, metal) and a rigid animation channel.
// Models face +X with +Y up.
import * as THREE from 'three';

export const ANIM = { none: 0, legA: 1, legB: 2, arm: 3, spin: 4, bob: 5, cloth: 6, recoil: 7, armB: 8, flapA: 9, flapB: 10, orbit: 11 };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3(), _c = new THREE.Color();
const cache = new Map();
export const TEAM = 'team', TEAM2 = 'team2';

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function geo(key, make) {
  let g = cache.get(key);
  if (!g) { g = make(); if (g.index) g = g.toNonIndexed(); if (!g.attributes.normal) g.computeVertexNormals(); cache.set(key, g); }
  return g;
}
function fromTris(P) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  return g;
}
// Chamfered box, centred.
function bevel(w, h, d, b) {
  b = Math.min(b, w / 2.1, h / 2.1, d / 2.1);
  return geo(`bv${w},${h},${d},${b}`, () => {
    const X = w / 2, Y = h / 2, Z = d / 2, x = X - b, y = Y - b, z = Z - b, P = [];
    const quad = (a, bb, c, dd) => P.push(...a, ...bb, ...c, ...a, ...c, ...dd);
    quad([X, -y, z], [X, -y, -z], [X, y, -z], [X, y, z]); quad([-X, -y, -z], [-X, -y, z], [-X, y, z], [-X, y, -z]);
    quad([-x, Y, z], [x, Y, z], [x, Y, -z], [-x, Y, -z]); quad([-x, -Y, -z], [x, -Y, -z], [x, -Y, z], [-x, -Y, z]);
    quad([-x, -y, Z], [x, -y, Z], [x, y, Z], [-x, y, Z]); quad([x, -y, -Z], [-x, -y, -Z], [-x, y, -Z], [x, y, -Z]);
    for (const sx of [1, -1]) for (const sy of [1, -1]) {
      const f = sx * sy > 0 ? quad : (a, bb, c, dd) => quad(dd, c, bb, a);
      f([sx * X, sy * y, z], [sx * X, sy * y, -z], [sx * x, sy * Y, -z], [sx * x, sy * Y, z]);
    }
    for (const sx of [1, -1]) for (const sz of [1, -1]) {
      const f = sx * sz > 0 ? quad : (a, bb, c, dd) => quad(dd, c, bb, a);
      f([sx * X, -y, sz * z], [sx * X, y, sz * z], [sx * x, y, sz * Z], [sx * x, -y, sz * Z]);
    }
    for (const sy of [1, -1]) for (const sz of [1, -1]) {
      const f = sy * sz > 0 ? quad : (a, bb, c, dd) => quad(dd, c, bb, a);
      f([-x, sy * y, sz * Z], [x, sy * y, sz * Z], [x, sy * Y, sz * z], [-x, sy * Y, sz * z]);
    }
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
      const a = [sx * X, sy * y, sz * z], bb = [sx * x, sy * Y, sz * z], c = [sx * x, sy * y, sz * Z];
      if (sx * sy * sz > 0) P.push(...a, ...bb, ...c); else P.push(...a, ...c, ...bb);
    }
    return fromTris(P);
  });
}
function flatGeo(g) { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('normal'); o.computeVertexNormals(); return o; }

export class Kit {
  constructor(detail = 1) {
    this.p = []; this.n = []; this.c = []; this.s = []; this.a = [];
    this.stack = [new THREE.Matrix4()];
    this.surf = [0, 0]; this.ch = [0, 0, 0, 0];
    this.detail = detail; this.ao = 0; this.grad = null;
  }
  get M() { return this.stack[this.stack.length - 1]; }
  seg(n) { return this.detail < 1 ? Math.max(4, Math.round(n * 0.6)) : n; }
  matte() { this.surf = [0, 0]; return this; }
  metal(k = 0.8) { this.surf = [0, k]; return this; }
  glow(k = 1.6) { this.surf = [k, 0]; return this; }
  // Animation channel with a pivot in current local space.
  anim(name, x = 0, y = 0, z = 0) {
    if (!name) { this.ch = [0, 0, 0, 0]; return this; }
    _v.set(x, y, z).applyMatrix4(this.M);
    this.ch = [ANIM[name], _v.x, _v.y, _v.z];
    return this;
  }
  still() { this.ch = [0, 0, 0, 0]; return this; }
  at(x, y, z, ry = 0, rz = 0, rx = 0, s = 1) {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YZX')), _s.set(s, s, s));
    this.stack.push(this.M.clone().multiply(_m));
    return this;
  }
  end() { this.stack.pop(); return this; }
  both(fn) { fn(1); fn(-1); return this; }

  add(g, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const m = _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YZX')), _s.set(sx, sy, sz)).premultiply(this.M);
    _n.getNormalMatrix(m);
    let team = 0;
    if (color === TEAM) { team = 1; _c.setRGB(1, 1, 1); } else if (color === TEAM2) { team = 1; _c.setRGB(0.55, 0.55, 0.55); } else _c.set(color);
    const pos = g.attributes.position, nor = g.attributes.normal;
    const flip = sx * sy * sz < 0;
    for (let i = 0; i < pos.count; i++) {
      const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i;
      _v.fromBufferAttribute(pos, j).applyMatrix4(m);
      this.p.push(_v.x, _v.y, _v.z);
      let k = 1;
      if (this.ao && !this.surf[0]) k = 0.6 + 0.4 * Math.min(1, Math.max(0, _v.y / this.ao));
      this.c.push(_c.r * k, _c.g * k, _c.b * k);
      _v.fromBufferAttribute(nor, j).applyMatrix3(_n).normalize();
      this.n.push(_v.x, _v.y, _v.z);
      this.s.push(team, this.surf[0], this.surf[1]);
      this.a.push(this.ch[0], this.ch[1], this.ch[2], this.ch[3]);
    }
    return this;
  }
  // box by base centre
  box(w, h, d, x, y, z, col, b = 0, ry = 0) {
    if (b && this.detail >= 1) return this.add(bevel(w, h, d, b), col, x, y + h / 2, z, 1, 1, 1, 0, ry);
    return this.add(geo('box', () => new THREE.BoxGeometry(1, 1, 1)), col, x, y + h / 2, z, w, h, d, 0, ry);
  }
  // centred, rotated box
  cbox(w, h, d, x, y, z, col, rz = 0, ry = 0, rx = 0, b = 0) {
    if (b && this.detail >= 1) return this.add(bevel(w, h, d, b), col, x, y, z, 1, 1, 1, rx, ry, rz);
    return this.add(geo('box', () => new THREE.BoxGeometry(1, 1, 1)), col, x, y, z, w, h, d, rx, ry, rz);
  }
  cyl(rt, rb, h, x, y, z, col, seg = 10, flat = false) {
    seg = this.seg(seg);
    const r = +(rt / Math.max(rb, 1e-3)).toFixed(2);
    const g = rb < 1e-3 ? geo(`cu${seg}${flat}`, () => { const c = new THREE.CylinderGeometry(1, 0, 1, seg); return flat ? flatGeo(c) : c; })
      : geo(`c${r},${seg},${flat}`, () => { const c = new THREE.CylinderGeometry(r, 1, 1, seg); return flat ? flatGeo(c) : c; });
    const s = rb < 1e-3 ? rt : rb;
    return this.add(g, col, x, y + h / 2, z, s, h, s);
  }
  cone(r, h, x, y, z, col, seg = 8, flat = true) { return this.cyl(0, r, h, x, y, z, col, seg, flat); }
  // centred cylinder along axis
  tube(r, len, x, y, z, col, axis = 'x', seg = 8, r2 = r) {
    seg = this.seg(seg);
    const q = +(r2 / r).toFixed(2);
    const g = geo(`c${q},${seg},false`, () => new THREE.CylinderGeometry(q, 1, 1, seg));
    return this.add(g, col, x, y, z, r, len, r, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? -Math.PI / 2 : 0);
  }
  ball(r, x, y, z, col, sx = 1, sy = 1, sz = 1, det = 1) {
    const d = this.detail < 1 ? 0 : det;
    const g = geo(`s${d}`, () => new THREE.SphereGeometry(1, [7, 10, 16][d], [5, 7, 10][d]));
    return this.add(g, col, x, y, z, r * sx, r * sy, r * sz);
  }
  dome(r, x, y, z, col, sy = 1, seg = 12) {
    seg = this.seg(seg);
    const g = geo(`d${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(3, seg >> 2), 0, Math.PI * 2, 0, Math.PI / 2));
    return this.add(g, col, x, y, z, r, r * sy, r);
  }
  gem(r, x, y, z, col, sx = 1, sy = 1, sz = 1, ry = 0, rz = 0) {
    return this.add(geo('gem', () => flatGeo(new THREE.OctahedronGeometry(1, 0))), col, x, y, z, r * sx, r * sy, r * sz, 0, ry, rz);
  }
  ico(r, x, y, z, col, sx = 1, sy = 1, sz = 1, det = 0, ry = 0) {
    return this.add(geo(`i${det}`, () => flatGeo(new THREE.IcosahedronGeometry(1, det))), col, x, y, z, r * sx, r * sy, r * sz, 0, ry, 0);
  }
  rock(r, x, y, z, col, sx = 1, sy = 1, sz = 1, seed = 0) {
    const g = geo(`r${seed % 5}`, () => {
      const g = new THREE.IcosahedronGeometry(1, seed % 2), R = rng(seed * 31 + 7), p = g.attributes.position, seen = new Map();
      for (let i = 0; i < p.count; i++) {
        const k = p.getX(i).toFixed(2) + p.getY(i).toFixed(2) + p.getZ(i).toFixed(2);
        if (!seen.has(k)) seen.set(k, 0.75 + R() * 0.4);
        const s = seen.get(k); p.setXYZ(i, p.getX(i) * s, Math.max(-0.5, p.getY(i) * s), p.getZ(i) * s);
      }
      return flatGeo(g);
    });
    return this.add(g, col, x, y, z, r * sx, r * sy, r * sz, 0, seed * 1.3, 0);
  }
  ring(r, t, x, y, z, col, axis = 'y', seg = 16, arc = Math.PI * 2) {
    seg = this.seg(seg);
    const q = +(t / r).toFixed(2);
    const g = geo(`t${q},${seg},${arc}`, () => new THREE.TorusGeometry(1, q, 5, seg, arc));
    return this.add(g, col, x, y, z, r, r, r, axis === 'y' ? Math.PI / 2 : 0, axis === 'x' ? Math.PI / 2 : 0, 0);
  }
  lathe(pts, x, y, z, col, seg = 12, flat = false) {
    seg = this.seg(seg);
    const g = geo(`l${pts.join(';')},${seg},${flat}`, () => { const l = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg); return flat ? flatGeo(l) : l; });
    return this.add(g, col, x, y, z);
  }
  // strut between two points
  beam(a, b, r, col, r2 = r, seg = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    if (len < 1e-5) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    this.stack.push(this.M.clone().multiply(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1))));
    const k = +(r2 / r).toFixed(2); seg = this.seg(seg);
    this.add(geo(`c${k},${seg},false`, () => new THREE.CylinderGeometry(k, 1, 1, seg)), col, 0, 0, 0, r, len, r);
    return this.end();
  }
  limb(pts, r, col, r2 = r) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = r + (r2 - r) * i / (pts.length - 1), b = r + (r2 - r) * (i + 1) / (pts.length - 1);
      this.beam(pts[i], pts[i + 1], a, col, Math.max(0.005, b));
      if (i > 0 && this.detail >= 1) this.ball(a, ...pts[i], col, 1, 1, 1, 0);
    }
    return this;
  }
  // Extruded side profile [[x,y],...] across z.
  slab(pts, depth, x, y, z, col, ry = 0, rx = 0, rz = 0) {
    const g = geo(`e${pts.join(';')},${depth}`, () => {
      const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
      const e = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 });
      e.translate(0, 0, -depth / 2); return e;
    });
    return this.add(g, col, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  // Flat top-down outline [[x,z],...] extruded upward.
  plate(pts, h, x, y, z, col, ry = 0) {
    const g = geo(`p${pts.join(';')},${h}`, () => {
      const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, -b)));
      const e = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 4 });
      e.rotateX(-Math.PI / 2); return e;
    });
    return this.add(g, col, x, y, z, 1, 1, 1, 0, ry, 0);
  }
  // Hull lofted along x: sections [x, halfWidth, yBottom, yTop]
  hull(secs, col, x = 0, y = 0, z = 0) {
    const g = geo(`h${secs.join(';')}`, () => {
      const ringOf = ([sx, w, b, t]) => { const m = b + (t - b) * 0.45; return [[sx, t, 0], [sx, t, w], [sx, m, w * 0.92], [sx, b, w * 0.4], [sx, b, -w * 0.4], [sx, m, -w * 0.92], [sx, t, -w]]; };
      const R = secs.map(ringOf), P = [], n = 7;
      for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) {
        const a = R[i][k], b = R[i][(k + 1) % n], c = R[i + 1][k], d = R[i + 1][(k + 1) % n];
        P.push(...a, ...b, ...c, ...b, ...d, ...c);
      }
      for (const [ri, f] of [[0, 0], [R.length - 1, 1]]) for (let k = 1; k < n - 1; k++) {
        const r = R[ri]; if (f) P.push(...r[0], ...r[k], ...r[k + 1]); else P.push(...r[0], ...r[k + 1], ...r[k]);
      }
      return fromTris(P);
    });
    return this.add(g, col, x, y, z);
  }
  // Double-sided curved sheet (sails, leaves, capes). fn(u,v) -> [x,y,z]
  sheet(nu, nv, fn, col) {
    const P = [];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = fn(i / nu, j / nv), b = fn((i + 1) / nu, j / nv), c = fn(i / nu, (j + 1) / nv), d = fn((i + 1) / nu, (j + 1) / nv);
      P.push(...a, ...b, ...c, ...b, ...d, ...c, ...a, ...c, ...b, ...b, ...c, ...d);
    }
    return this.add(fromTris(P), col);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.s, 3));
    g.setAttribute('anim', new THREE.Float32BufferAttribute(this.a, 4));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}
