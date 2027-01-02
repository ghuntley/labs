// A small forward/inverse kinematics solver for creature skeletons. Every bone rests unrotated,
// so a bone's model-space rotation is simply the product of the rotations above it.
import * as THREE from '../../vendor/three.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
// 0 -> 1 -> 0 envelope over [a, d] with ramps ending at b and starting at c.
export const env = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
// Smooth value noise in -1..1.
export function wob(t, s = 0) { return Math.sin(t * 1.13 + s * 12.9) * 0.5 + Math.sin(t * 2.31 + s * 78.2) * 0.3 + Math.sin(t * 0.57 + s * 37.7) * 0.4; }
export function rnd(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

// Piecewise eased curve through [[t, v], ...].
export function keys(K, t) {
  if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const [t0, a] = K[i - 1], [t1, b] = K[i]; return mix(a, b, smooth(t0, t1, t)); }
  return K[K.length - 1][1];
}

export class Rig {
  constructor(root) {
    this.bones = []; this.by = {};
    root.traverse(o => {
      if (!o.isBone) return;
      const b = { name: o.name, o, i: this.bones.length, p: o.parent?.isBone ? this.by[o.parent.name] : null, rest: o.position.clone(), at: new THREE.Vector3(), q: new THREE.Quaternion(), wq: new THREE.Quaternion(), wp: new THREE.Vector3(), off: new THREE.Vector3() };
      b.at.copy(b.rest); if (b.p) b.at.add(b.p.at);
      this.bones.push(b); this.by[b.name] = b;
    });
  }
  get(n) { return this.by[n]; }
  reset() { for (const b of this.bones) { b.q.identity(); b.off.set(0, 0, 0); } }
  // Local rotation: pitch (+x tips the nose down), yaw (+y turns toward +X), roll.
  rot(n, x = 0, y = 0, z = 0) { const b = typeof n === 'string' ? this.by[n] : n; if (b) b.q.setFromEuler(_e.set(x, y, z, 'YXZ')); return b; }
  add(n, x = 0, y = 0, z = 0) { const b = typeof n === 'string' ? this.by[n] : n; if (b) b.q.multiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ'))); return b; }
  move(n, x, y, z) { const b = this.by[n]; if (b) b.off.set(x, y, z); return b; }
  fk(b) {
    _v.copy(b.rest).add(b.off);
    if (b.p) { b.wp.copy(_v).applyQuaternion(b.p.wq).add(b.p.wp); b.wq.multiplyQuaternions(b.p.wq, b.q); }
    else { b.wp.copy(_v); b.wq.copy(b.q); }
    return b;
  }
  solve() { for (const b of this.bones) this.fk(b); }
  // Sets a bone's model-space rotation.
  world(b, wq) { if (b.p) b.q.copy(b.p.wq).invert().multiply(wq); else b.q.copy(wq); return this.fk(b); }
  // Turns bone b so that the direction to its child (rest vector) points along dir, keeping twist near `ref`.
  aim(b, restDir, dir, ref) {
    _q2.setFromUnitVectors(_a.copy(restDir).applyQuaternion(ref).normalize(), _b.copy(dir).normalize());
    return this.world(b, _c2.copy(ref).premultiply(_q2));
  }
  apply() { for (const b of this.bones) { b.o.quaternion.copy(b.q); b.o.position.copy(b.rest).add(b.off); } }
}
const _c2 = new THREE.Quaternion();

// Rotation taking rest frame (d0, n0) onto frame (d1, n1).
export function frameRot(out, d0, n0, d1, n1) {
  basis(_m1, d0, n0); basis(_m2, d1, n1);
  _m1.transpose(); _m2.multiply(_m1);
  return out.setFromRotationMatrix(_m2);
}
function basis(m, d, n) {
  _c.copy(d).normalize(); _d.crossVectors(_c, n); if (_d.lengthSq() < 1e-8) _d.set(1, 0, 0).cross(_c); _d.normalize();
  _w.crossVectors(_d, _c); m.makeBasis(_w, _c, _d);
}

// Two-bone limb. `pole` is the direction the middle joint bends toward.
export class Limb {
  constructor(rig, a, b, c, bend) {
    this.rig = rig; this.a = rig.get(a); this.b = rig.get(b); this.c = rig.get(c);
    this.d0 = this.b.rest.clone(); this.d1 = this.c.rest.clone(); this.l0 = this.d0.length(); this.l1 = this.d1.length();
    this.axis = this.c.at.clone().sub(this.a.at).normalize();
    this.n0 = new THREE.Vector3().crossVectors(this.axis, bend).normalize();
    this.q = new THREE.Quaternion(); this.k = new THREE.Vector3(); this.t = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.n = new THREE.Vector3(); this.e = new THREE.Vector3();
  }
  get reach() { return this.l0 + this.l1; }
  solve(target, pole) {
    const { rig, a, b, l0, l1 } = this; rig.fk(a);
    const S = a.wp, dir = this.dir.subVectors(target, S); let d = dir.length();
    dir.divideScalar(d || 1);
    d = clamp(d, Math.abs(l0 - l1) + 1e-3, (l0 + l1) * 0.999);
    const x = (l0 * l0 - l1 * l1 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l0 * l0 - x * x));
    const e = this.e.copy(pole).addScaledVector(dir, -pole.dot(dir)); if (e.lengthSq() < 1e-8) e.set(0, 0, 1); e.normalize();
    this.k.copy(S).addScaledVector(dir, x).addScaledVector(e, h); this.t.copy(S).addScaledVector(dir, d);
    this.n.crossVectors(dir, e).normalize();
    rig.world(a, frameRot(this.q, this.d0, this.n0, _u.subVectors(this.k, S), this.n));
    rig.world(b, frameRot(this.q, this.d1, this.n0, _u.subVectors(this.t, this.k), this.n));
    return this.t;
  }
}
const _u = new THREE.Vector3();

// A flat set of named control values that clips write and the mixer blends.
export class Controls {
  constructor(defaults) { this.names = Object.keys(defaults); this.idx = {}; this.def = new Float32Array(this.names.length); this.names.forEach((n, i) => { this.idx[n] = i; this.def[i] = defaults[n]; }); }
  make() { return new Float32Array(this.def); }
  // An object view for authoring: c.jaw = 0.5
  view(arr) { const o = { arr }; for (const n of this.names) { const i = this.idx[n]; Object.defineProperty(o, n, { get: () => arr[i], set: v => { arr[i] = v; }, enumerable: true }); } o.set = p => { for (const k in p) { const i = this.idx[k]; if (i === undefined) throw new Error('no control ' + k); arr[i] = p[k]; } return o; }; o.toward = (p, k) => { for (const n in p) { const i = this.idx[n]; arr[i] += (p[n] - arr[i]) * k; } return o; }; o.clear = () => { arr.set(this.def); return o; }; return o; }
}
export function blend(out, a, b, k) { for (let i = 0; i < out.length; i++) out[i] = a[i] + (b[i] - a[i]) * k; return out; }
