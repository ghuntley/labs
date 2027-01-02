// Flat skeleton state with forward kinematics in model space. Rest rotations are identity.
import * as THREE from '../../vendor/three.module.min.js';

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Skel {
  constructor(model, bones) {
    this.model = model; this.obj = bones; const n = this.n = model.bones.length;
    this.idx = model.index_ || Object.fromEntries(model.bones.map((b, i) => [b.name, i]));
    this.par = new Int16Array(n); this.rest = []; this.off = []; this.q = []; this.p = []; this.wq = []; this.wp = []; this.s = [];
    for (let i = 0; i < n; i++) {
      const b = model.bones[i]; this.par[i] = b.parent; const r = V3(...b.p); this.rest.push(r);
      const o = b.parent >= 0 ? r.clone().sub(this.rest[b.parent]) : r.clone(); this.off.push(o);
      this.q.push(new THREE.Quaternion()); this.p.push(o.clone()); this.wq.push(new THREE.Quaternion()); this.wp.push(r.clone()); this.s.push(V3(1, 1, 1));
    }
    this.scaled = new Uint8Array(n);
  }
  i(n) { const i = this.idx[n]; return i === undefined ? -1 : i; }
  reset() { for (let i = 0; i < this.n; i++) { this.q[i].identity(); this.p[i].copy(this.off[i]); if (this.scaled[i]) { this.s[i].set(1, 1, 1); } } }
  fk(i) {
    const pa = this.par[i];
    if (pa < 0) { this.wq[i].copy(this.q[i]); this.wp[i].copy(this.p[i]); }
    else { this.wq[i].multiplyQuaternions(this.wq[pa], this.q[i]); this.wp[i].copy(this.p[i]).applyQuaternion(this.wq[pa]).add(this.wp[pa]); }
  }
  fkAll(from = 0, to = this.n) { for (let i = from; i < to; i++) this.fk(i); }
  // set local rotation from euler (YXZ)
  rot(i, x, y, z) { if (i < 0) return; _e.set(x, y, z, 'YXZ'); this.q[i].setFromEuler(_e); }
  add(i, x, y, z) { if (i < 0) return; _e.set(x, y, z, 'YXZ'); _q.setFromEuler(_e); this.q[i].multiply(_q); }
  pre(i, x, y, z) { if (i < 0) return; _e.set(x, y, z, 'YXZ'); _q.setFromEuler(_e); this.q[i].premultiply(_q); }
  // set model-space rotation
  setW(i, wq) { const pa = this.par[i]; if (pa < 0) this.q[i].copy(wq); else this.q[i].copy(this.wq[pa]).invert().multiply(wq); this.fk(i); }
  move(i, x, y, z) { if (i < 0) return; this.p[i].set(this.off[i].x + x, this.off[i].y + y, this.off[i].z + z); }
  scale(i, x, y = x, z = x) { if (i < 0) return; this.s[i].set(x, y, z); this.scaled[i] = 1; }
  // model-space position of a rest-space point attached to bone i
  point(i, r, out) { return out.copy(r).sub(this.rest[i]).applyQuaternion(this.wq[i]).add(this.wp[i]); }
  flush() {
    const O = this.obj; if (!O) return;
    for (let i = 0; i < this.n; i++) { const o = O[i]; o.quaternion.copy(this.q[i]); o.position.copy(this.p[i]); if (this.scaled[i]) { o.scale.copy(this.s[i]); if (this.s[i].x === 1 && this.s[i].y === 1 && this.s[i].z === 1) this.scaled[i] = 0; } }
  }
}

// Rotation taking rest direction d0 (with hinge h0) to direction d1 (hinge h1).
const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), bx = V3(), by = V3(), bz = V3();
function basis(m, d, h) { by.copy(d).normalize(); bx.copy(h).addScaledVector(by, -h.dot(by)); if (bx.lengthSq() < 1e-10) bx.set(1, 0, 0).addScaledVector(by, -by.x); bx.normalize(); bz.crossVectors(bx, by); return m.makeBasis(bx, by, bz); }
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
export function align(out, d0, h0, d1, h1) { qa.setFromRotationMatrix(basis(m0, d0, h0)).invert(); qb.setFromRotationMatrix(basis(m1, d1, h1)); return out.multiplyQuaternions(qb, qa); }

// Two-bone limb. `bend` is the rest direction the middle joint points toward (e.g. +Z for knees, -Z for elbows).
export class Limb {
  constructor(S, a, b, c, bend) {
    this.S = S; this.a = S.i(a); this.b = S.i(b); this.c = S.i(c); this.ok = this.a >= 0 && this.b >= 0 && this.c >= 0; if (!this.ok) return;
    this.d0 = S.rest[this.b].clone().sub(S.rest[this.a]); this.d1 = S.rest[this.c].clone().sub(S.rest[this.b]);
    this.l0 = this.d0.length(); this.l1 = this.d1.length(); this.len = this.l0 + this.l1;
    this.d0.normalize(); this.d1.normalize();
    this.h0 = V3().crossVectors(this.d0, bend).normalize(); // hinge axis
    this.inv0 = new THREE.Quaternion(); this.inv1 = new THREE.Quaternion();
    this.inv0.setFromRotationMatrix(basis(m0, this.d0, this.h0)).invert(); this.inv1.setFromRotationMatrix(basis(m1, this.d1, this.h0)).invert();
    this.mid = V3(); this.end = V3(); this.q0 = new THREE.Quaternion(); this.q1 = new THREE.Quaternion();
  }
  // Solve so that c reaches target, middle joint toward pole (direction). Leaves wq of a,b set. Returns reach ratio.
  solve(target, pole, soft = 0.02) {
    const S = this.S; S.fk(this.a); const A = S.wp[this.a];
    const dir = _v.subVectors(target, A); let d = dir.length(); const max = this.len * 0.9995;
    if (d < 1e-6) { dir.set(0, -1, 0); d = 1e-6; } else dir.divideScalar(d);
    // soft reach limit avoids pops at full extension
    const sl = this.len * soft, knee = max - sl; let dd = d;
    if (sl > 0 && d > knee) dd = knee + sl * (1 - Math.exp(-(d - knee) / sl)); else if (d > max) dd = max;
    dd = Math.max(dd, Math.abs(this.l0 - this.l1) + this.len * 0.05);
    const x = (this.l0 * this.l0 - this.l1 * this.l1 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, this.l0 * this.l0 - x * x));
    const pd = _v2.copy(pole).addScaledVector(dir, -pole.dot(dir)); if (pd.lengthSq() < 1e-8) pd.set(dir.y, -dir.x, 0.3).addScaledVector(dir, 0); pd.normalize();
    this.mid.copy(A).addScaledVector(dir, x).addScaledVector(pd, h); this.end.copy(A).addScaledVector(dir, dd);
    const hinge = _v3.crossVectors(dir, pd).normalize();
    const e0 = bx2.subVectors(this.mid, A).normalize(); qb.setFromRotationMatrix(basis(m1, e0, hinge)); this.q0.multiplyQuaternions(qb, this.inv0);
    const e1 = bx2.subVectors(this.end, this.mid).normalize(); qb.setFromRotationMatrix(basis(m1, e1, hinge)); this.q1.multiplyQuaternions(qb, this.inv1);
    S.setW(this.a, this.q0); S.setW(this.b, this.q1); S.fk(this.c);
    return d / this.len;
  }
}
const bx2 = V3();

// Damped spring on a scalar or vector.
export class Spring3 {
  constructor() { this.x = V3(); this.v = V3(); }
  step(target, k, d, dt) { const n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n; for (let i = 0; i < n; i++) { this.v.x += ((target.x - this.x.x) * k - this.v.x * d) * h; this.v.y += ((target.y - this.x.y) * k - this.v.y * d) * h; this.v.z += ((target.z - this.x.z) * k - this.v.z * d) * h; this.x.addScaledVector(this.v, h); } return this.x; }
  reset(t) { if (t) this.x.copy(t); else this.x.set(0, 0, 0); this.v.set(0, 0, 0); }
}
