// A private copy of a figure's skeleton in model space, with forward and inverse kinematics.
import * as THREE from '../../../../../games/shrek-2/vendor/three.module.min.js';
import { RIGS } from '../../../../../games/shrek-2/core/rig.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const Q = () => new THREE.Quaternion();
export const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _e = new THREE.Euler();
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), q1 = Q(), q2 = Q();

// Rotation from pitch (+ forward), yaw (+ left), roll (+ toward the left).
export function euler(out, pitch, yaw, roll) { return out.setFromEuler(_e.set(pitch, yaw, -roll, 'YXZ')); }

// Basis whose first axis is `a` and whose second is `b` made perpendicular.
function basis(m, a, b) {
  t3.copy(a).normalize(); t4.crossVectors(t3, b);
  if (t4.lengthSq() < 1e-10) { t4.set(t3.y, t3.z, t3.x).cross(t3); if (t4.lengthSq() < 1e-10) t4.set(0, 0, 1).cross(t3); }
  t4.normalize(); t5.crossVectors(t4, t3);
  return m.makeBasis(t3, t5, t4);
}
// Rotation taking the frame (a0, b0) onto (a1, b1).
export function align(out, a0, b0, a1, b1) {
  basis(_m, a0, b0); basis(_m2, a1, b1);
  _m.transpose(); _m2.multiply(_m);
  return out.setFromRotationMatrix(_m2);
}

export class Skel {
  constructor(fig) {
    const R = RIGS[fig.rig]; this.fig = fig; this.list = []; this.j = {};
    for (const n of R.bones) {
      const bone = fig.bones[n]; if (!bone) continue;
      let p = R.parent[n]; while (p && !this.j[p]) p = R.parent[p];
      // Follow the real hierarchy when it differs from the standard one.
      let up = bone.parent; while (up && !this.j[up.name]) up = up.parent;
      const parent = up ? this.j[up.name] : p ? this.j[p] : null;
      const off = (fig.rest?.[n] || bone.position).clone();
      const j = { n, bone, parent, off, rest: parent ? parent.rest.clone().add(off) : off.clone(), p: V(), q: Q(), l: Q(), i: this.list.length };
      this.list.push(j); this.j[n] = j;
    }
  }
  has(n) { return !!this.j[n]; }
  // Place a joint from its local rotation.
  fk(j) {
    if (j.parent) { j.p.copy(j.off).applyQuaternion(j.parent.q).add(j.parent.p); j.q.multiplyQuaternions(j.parent.q, j.l); }
    else j.q.copy(j.l);
    return j;
  }
  // Give a joint a model-space rotation.
  set(j, q) {
    if (j.parent) { j.p.copy(j.off).applyQuaternion(j.parent.q).add(j.parent.p); j.q.copy(q); j.l.copy(j.parent.q).invert().multiply(q); }
    else { j.q.copy(q); j.l.copy(q); }
    return j;
  }
  place(j) { j.p.copy(j.off).applyQuaternion(j.parent.q).add(j.parent.p); return j.p; }
  write() {
    for (const j of this.list) { if (j.skip) continue; j.bone.quaternion.copy(j.l); }
    const r = this.list[0]; r.bone.position.copy(r.p);
  }
}

// Two-bone chain. `hinge` is the rest axis about which the lower bone bends (positive bends further).
export class Limb {
  constructor(S, a, b, c, hinge) {
    this.S = S; this.a = S.j[a]; this.b = S.j[b]; this.c = S.j[c];
    this.d1 = this.b.off.clone(); this.l1 = this.d1.length(); this.d1.normalize();
    this.d2 = this.c.off.clone(); this.l2 = this.d2.length(); this.d2.normalize();
    this.len = this.l1 + this.l2; this.h0 = hinge.clone().normalize();
    this.mid = V(); this.end = V(); this.axis = V(); this.dir = V();
  }
  // Reach for `target` (model space), bending toward `pole`. `soft` eases the last stretch.
  solve(target, pole, soft = 0.03) {
    const S = this.S, A = S.place(this.a), d = t1.subVectors(target, A);
    let L = d.length();
    if (L < 1e-6) { d.copy(this.d1).applyQuaternion(this.a.parent.q); L = 1e-6; } else d.divideScalar(L);
    const max = this.len * 0.999, min = Math.abs(this.l1 - this.l2) + this.len * 0.08, s = this.len * soft;
    if (s > 0 && L > max - s) L = max - s + s * (1 - Math.exp(-(L - (max - s)) / s));
    L = Math.max(min, Math.min(max, L));
    const along = (this.l1 * this.l1 - this.l2 * this.l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, this.l1 * this.l1 - along * along));
    const n = t2.copy(pole).addScaledVector(d, -pole.dot(d));
    if (n.lengthSq() < 1e-8) { n.set(0, 0, 1).addScaledVector(d, -d.z); if (n.lengthSq() < 1e-8) n.set(1, 0, 0); }
    n.normalize();
    this.mid.copy(A).addScaledVector(d, along).addScaledVector(n, h);
    this.end.copy(A).addScaledVector(d, L);
    this.axis.crossVectors(n, d).normalize();   // bending carries the lower bone away from the pole
    this.dir.copy(d);
    const u = V1.subVectors(this.mid, A).normalize();
    S.set(this.a, align(q1, this.d1, this.h0, u, this.axis));
    const w = V1.subVectors(this.end, this.mid).normalize();
    S.set(this.b, align(q1, this.d2, this.h0, w, this.axis));
    this.c.p.copy(this.end);
    return this;
  }
  // Share the end joint's twist with the lower bone.
  twist(q, share = 0.5) {
    q2.copy(this.b.q).invert().multiply(q);
    const ax = this.d2, k = q2.x * ax.x + q2.y * ax.y + q2.z * ax.z;
    q1.set(ax.x * k, ax.y * k, ax.z * k, q2.w); if (q1.lengthSq() < 1e-8) return;
    q1.normalize(); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w);
    q2.identity().slerp(q1, share);
    this.b.l.multiply(q2); this.b.q.multiply(q2);
  }
}
const V1 = V();
