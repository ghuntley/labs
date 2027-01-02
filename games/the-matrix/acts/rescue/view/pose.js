// Hand-shaped poses laid over the animator's output for a few staged moments.
// Everything is in the figure's own frame: +X to its left, +Y up, +Z ahead, metres and radians.
import * as THREE from '../../../vendor/three.module.min.js';
import { REQUIRED, PARENT } from '../../../core/rig.js';

const V3 = (a = [0, 0, 0]) => new THREE.Vector3(a[0], a[1], a[2]);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
const Z = V3([0, 0, 1]);

// Rotation from degrees: pitch (positive tips the top forward), yaw (positive turns left), roll (positive tips right).
export const rot = (pitch = 0, yaw = 0, roll = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * Math.PI / 180, yaw * Math.PI / 180, roll * Math.PI / 180, 'YXZ'));

// Orientation that carries rest axes (along0, side0) onto (along, side).
function aim(along0, side0, along, side, out = new THREE.Quaternion()) {
  const basis = (a, s) => {
    const u = a.clone().normalize(), w = s.clone().addScaledVector(u, -s.dot(u));
    if (w.lengthSq() < 1e-8) w.set(u.y, u.z, u.x).addScaledVector(u, -(u.y * u.x + u.z * u.y + u.x * u.z));
    w.normalize(); return new THREE.Matrix4().makeBasis(u, w, new THREE.Vector3().crossVectors(u, w));
  };
  return out.setFromRotationMatrix(_m.multiplyMatrices(basis(along, side), basis(along0, side0).transpose()));
}

const LIMBS = { armL: ['upperArmL', 'foreArmL', 'handL'], armR: ['upperArmR', 'foreArmR', 'handR'], legL: ['thighL', 'shinL', 'footL'], legR: ['thighR', 'shinR', 'footR'] };

export class Poser {
  constructor(fig) {
    this.fig = fig; this.b = fig.bones; this.k = (fig.height || 1.8) / 1.8;
    this.names = REQUIRED.filter(n => this.b[n]);
    this.was = this.names.map(() => new THREE.Quaternion()); this.hip0 = new THREE.Vector3(); this.held = false;
  }
  get ok() { return this.names.length === REQUIRED.length; }
  // Give the animator back the pose it left.
  restore() {
    if (!this.held) return; this.held = false;
    this.names.forEach((n, i) => this.b[n].quaternion.copy(this.was[i])); this.b.hips.position.copy(this.hip0);
  }
  begin() { this.restore(); this.names.forEach((n, i) => this.was[i].copy(this.b[n].quaternion)); this.hip0.copy(this.b.hips.position); this.held = true; return this; }
  end(w = 1) {
    if (w >= 1) return;
    this.names.forEach((n, i) => this.b[n].quaternion.slerpQuaternions(this.was[i], _q.copy(this.b[n].quaternion), w));
    this.b.hips.position.lerpVectors(this.hip0, _v.copy(this.b.hips.position), w);
  }
  // Root-space rotation and position of a bone.
  q(n, out = new THREE.Quaternion()) { out.copy(this.b[n].quaternion); for (let p = PARENT[n]; p; p = PARENT[p]) out.premultiply(this.b[p].quaternion); return out; }
  at(n, off) {
    const out = off ? V3(off) : new THREE.Vector3();
    for (let c = n; c; c = PARENT[c]) out.applyQuaternion(this.b[c].quaternion).add(this.b[c].position);
    return out;
  }
  set(n, q) { const p = PARENT[n]; if (p) this.b[n].quaternion.copy(this.q(p, _q).invert()).multiply(q); else this.b[n].quaternion.copy(q); return this; }
  // Turn a bone about an axis given in root space.
  turn(n, axis, deg) { return this.set(n, this.q(n).premultiply(new THREE.Quaternion().setFromAxisAngle(Array.isArray(axis) ? V3(axis).normalize() : axis, deg * Math.PI / 180))); }
  // Turn a bone about its own axes.
  bend(n, pitch, yaw, roll) { this.b[n].quaternion.multiply(rot(pitch, yaw, roll)); return this; }
  hips(p, q) { this.b.hips.position.set(p[0], p[1], p[2]); if (q) this.b.hips.quaternion.copy(q); return this; }
  // Point a bone's rest axis `along0` along `dir`, with rest axis `side0` toward `side`.
  point(n, along0, side0, dir, side) { return this.set(n, aim(V3(along0), V3(side0), V3(dir), V3(side))); }

  // Two-bone reach. `pole` is the direction the elbow or knee points.
  reach(limb, target, pole) {
    const [a, b, c] = LIMBS[limb], leg = limb[0] === 'l';
    const A = this.at(a), l1 = this.b[b].position.length(), l2 = this.b[c].position.length();
    const T = Array.isArray(target) ? V3(target) : target, d = T.clone().sub(A);
    const len = Math.min((l1 + l2) * 0.999, Math.max(Math.abs(l1 - l2) + 0.01, d.length())); d.normalize();
    const P = V3(pole); P.addScaledVector(d, -P.dot(d)).normalize();
    const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const M = A.clone().addScaledVector(d, x).addScaledVector(P, h), E = A.clone().addScaledVector(d, len);
    const hinge = new THREE.Vector3().crossVectors(d, P).normalize();
    // In the rest pose a knee folds the shin backward and an elbow folds the forearm forward.
    for (const [n, child, dir] of [[a, b, M.clone().sub(A)], [b, c, E.clone().sub(M)]]) {
      const along0 = this.b[child].position.clone().normalize();
      const fold = leg ? V3([0, 0, -1]) : Z;
      const hinge0 = new THREE.Vector3().crossVectors(along0, fold.clone().negate()).normalize();
      this.set(n, aim(along0, hinge0, dir, hinge));
    }
    return E;
  }
  // Hand: fingers toward `dir`, palm facing `palm`.
  hand(s, dir, palm) { return this.point('hand' + s, [s === 'L' ? 1 : -1, 0, 0], [0, -1, 0], dir, palm); }
  // Foot: toes toward `dir`, sole facing `sole`.
  foot(s, dir, sole = [0, -1, 0]) { return this.point('foot' + s, [0, 0, 1], [0, -1, 0], dir, sole); }
  // Face toward `dir` with the crown toward `up`.
  face(n, dir, up) { return this.point(n, [0, 0, 1], [0, 1, 0], dir, up); }
  // Set several bones' own rotations: { bone: [pitch, yaw, roll] }.
  own(map) { for (const n in map) this.b[n].quaternion.copy(rot(...map[n])); return this; }
  // Slide the whole body so that bone `n` lands on `p`.
  anchor(n, p) { const d = (Array.isArray(p) ? V3(p) : p.clone()).sub(this.at(n)); this.b.hips.position.add(d); return this; }
  // Turn neck and head toward a point, `share` of the way.
  gaze(target, share = 1) {
    const T = Array.isArray(target) ? V3(target) : target;
    for (const [n, k] of [['neck', 0.4], ['head', 1]]) {
      const from = this.at('head'), cur = this.q(n), fwd = Z.clone().applyQuaternion(this.q('head'));
      const want = T.clone().sub(from).normalize(), d = new THREE.Quaternion().setFromUnitVectors(fwd, want);
      this.set(n, cur.premultiply(new THREE.Quaternion().slerp(d, k * share)));
    }
    return this;
  }
  // Reach with the palm rather than the wrist.
  grasp(s, palmAt, dir, palm, pole) {
    const d = V3(dir).normalize(), n = V3(palm).normalize(), T = Array.isArray(palmAt) ? V3(palmAt) : palmAt.clone();
    this.reach('arm' + s, T.addScaledVector(d, -0.08 * this.k).addScaledVector(n, -0.025 * this.k), pole);
    return this.hand(s, dir, palm);
  }
  // A point given relative to a bone, `len` metres along `dir` from it.
  off(n, dir, len) { return this.at(n).addScaledVector(V3(dir).normalize(), len); }
  span(limb) { const [, b, c] = LIMBS[limb]; return this.b[b].position.length() + this.b[c].position.length(); }
  // World point into this frame and back.
  toLocal(p) { const r = this.fig.root; r.updateMatrix(); return (Array.isArray(p) ? V3(p) : p.clone()).applyMatrix4(_m.copy(r.matrix).invert()); }
  toWorld(p) { const r = this.fig.root; r.updateMatrix(); return (Array.isArray(p) ? V3(p) : p.clone()).applyMatrix4(r.matrix); }
  // A point on another posed body, in this frame.
  of(O, n, off) { return this.toLocal(O.toWorld(O.at(n, off))); }
}

// Run `shape(poser, dt, actor, ctx, w)` between the animator and the figure's own update, so cloth follows it.
// `shape.weight(dt, actor, ctx)` says how much of it to apply; at 0 the animator's pose stands.
export function overlay(f, shape) {
  const P = new Poser(f.fig); if (!P.ok || !f.an?.update) return null;
  const up = f.an.update; let live = true;
  f.an.update = function (dt, a, ctx) {
    P.restore(); up.call(this, dt, a, ctx);
    if (!live) return;
    const w = shape.weight ? shape.weight(dt, a, ctx) : 1;
    if (w <= 0.001) return;
    P.begin(); shape(P, dt, a, ctx, w); P.end(w);
  };
  return { P, off() { live = false; P.restore(); } };
}
