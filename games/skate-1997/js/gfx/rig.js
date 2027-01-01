// Pose solver: places the hips, bends the spine and reaches hands and feet with two-bone IK.
// All targets are in the body's root space.
import * as THREE from 'three';
import { B, DIM, JOINTS } from './body.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), t6 = V(), pole = V(), mid = V(), end = V();
const qa = Q(), qb = Q(), qc = Q(), m4 = new THREE.Matrix4(), e3 = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

// Quaternion taking basis (a0, b0) onto (a1, b1). a is primary.
const bx = V(), by = V(), bz = V();
function basis(out, a, b) {
  bx.copy(a).normalize();
  bz.crossVectors(bx, b); if (bz.lengthSq() < 1e-8) bz.set(0, 0, 1).cross(bx); bz.normalize();
  by.crossVectors(bz, bx);
  m4.makeBasis(bx, by, bz);
  return out.setFromRotationMatrix(m4);
}
const q0 = Q(), q1 = Q();
function align(out, a0, b0, a1, b1) { basis(q0, a0, b0).invert(); basis(q1, a1, b1); return out.copy(q1).multiply(q0); }

export function makePose() {
  return {
    hip: new THREE.Vector3(0, 0.98, 0), hipR: new THREE.Vector3(), // pitch(x) yaw(y) roll(z)
    spine: new THREE.Vector3(), chest: new THREE.Vector3(), head: new THREE.Vector3(),
    look: new THREE.Vector3(), lookW: 0,
    foot: [new THREE.Vector3(0.1, 0.09, 0), new THREE.Vector3(-0.1, 0.09, 0)],
    footR: [new THREE.Vector3(), new THREE.Vector3()], // pitch yaw roll
    knee: [new THREE.Vector3(0.1, 0, 1), new THREE.Vector3(-0.1, 0, 1)],
    hand: [new THREE.Vector3(0.25, 0.9, 0), new THREE.Vector3(-0.25, 0.9, 0)],
    elbow: [new THREE.Vector3(0.3, 0, -1), new THREE.Vector3(-0.3, 0, -1)],
    // hand orientation: direction fingers point and direction the palm faces (root space); w blends from forearm-follow
    hdir: [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1, 0)],
    palm: [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1, 0, 0)],
    hw: [0, 0],
    curl: [0.3, 0.3], icurl: [0.3, 0.3], thumb: [0.2, 0.2],
    jaw: 0, shrug: 0,
  };
}
const VS = ['hip', 'hipR', 'spine', 'chest', 'head', 'look'], AS = ['foot', 'footR', 'knee', 'hand', 'elbow', 'hdir', 'palm'], NS = ['hw', 'curl', 'icurl', 'thumb'], SS = ['lookW', 'jaw', 'shrug'];
export function blendPose(o, a, b, t) {
  for (const k of VS) o[k].lerpVectors(a[k], b[k], t);
  for (const k of AS) for (let i = 0; i < 2; i++) o[k][i].lerpVectors(a[k][i], b[k][i], t);
  for (const k of NS) for (let i = 0; i < 2; i++) o[k][i] = a[k][i] + (b[k][i] - a[k][i]) * t;
  for (const k of SS) o[k] = a[k] + (b[k] - a[k]) * t;
  return o;
}
export const copyPose = (o, a) => blendPose(o, a, a, 0);

const DOWN = new THREE.Vector3(0, -1, 0), FWD = new THREE.Vector3(0, 0, 1), BACK = new THREE.Vector3(0, 0, -1);
const OUT = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0)];

export class Rig {
  constructor(body) {
    this.body = body; this.b = body.bones;
    this.wq = this.b.map(() => Q()); this.wp = this.b.map(() => V());
  }
  fk(i) {
    const p = JOINTS[i][0], b = this.b[i];
    if (p < 0) { this.wq[i].copy(b.quaternion); this.wp[i].copy(b.position); return; }
    this.wq[i].multiplyQuaternions(this.wq[p], b.quaternion);
    this.wp[i].copy(b.position).applyQuaternion(this.wq[p]).add(this.wp[p]);
  }
  setWorld(i, q) { const p = JOINTS[i][0]; this.b[i].quaternion.copy(this.wq[p]).invert().multiply(q); this.fk(i); }
  rot(i, v, k = 1) { e3.set(v.x * k, v.y * k, v.z * k, 'YXZ'); this.b[i].quaternion.setFromEuler(e3); this.fk(i); }

  // Solve a two-bone chain. bendAxis0: rest direction the middle joint points toward.
  chain(i0, i1, i2, target, poleDir, l1, l2, restDir, restBend) {
    this.fk(i0);
    const s = this.wp[i0];
    t1.subVectors(target, s);
    let d = t1.length();
    const maxd = (l1 + l2) * 0.999;
    if (d < 1e-4) t1.copy(restDir); else t1.divideScalar(d);
    d = Math.min(Math.max(d, Math.abs(l1 - l2) + 0.02), maxd);
    end.copy(s).addScaledVector(t1, d);
    pole.copy(poleDir).addScaledVector(t1, -poleDir.dot(t1));
    if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1).addScaledVector(t1, -t1.z);
    pole.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    mid.copy(s).addScaledVector(t1, a).addScaledVector(pole, h);
    t2.subVectors(mid, s).normalize();
    // Use the hinge axis as secondary so twist stays stable.
    t4.crossVectors(t1, pole).normalize();
    t5.crossVectors(restDir, restBend).normalize();
    align(qa, restDir, t5, t2, t4); this.setWorld(i0, qa);
    t3.subVectors(end, mid).normalize();
    align(qa, restDir, t5, t3, t4); this.setWorld(i1, qa);
    this.b[i2].quaternion.identity(); this.fk(i2);
  }

  torso(P) {
    const b = this.b;
    b[B.hips].position.copy(P.hip);
    this.rot(B.hips, P.hipR);
    this.rot(B.spine, P.spine);
    this.rot(B.chest, P.chest);
    // head
    e3.set(P.head.x, P.head.y, P.head.z, 'YXZ'); qb.setFromEuler(e3);
    if (P.lookW > 0.001) {
      this.b[B.neck].quaternion.identity(); this.fk(B.neck); this.b[B.head].quaternion.identity(); this.fk(B.head);
      t1.subVectors(P.look, this.wp[B.head]).applyQuaternion(qc.copy(this.wq[B.chest]).invert()).normalize();
      const yaw = Math.max(-1.3, Math.min(1.3, Math.atan2(t1.x, t1.z))), pitch = Math.max(-0.6, Math.min(0.7, -Math.asin(Math.max(-1, Math.min(1, t1.y)))));
      e3.set(pitch + P.head.x * 0.5, yaw, P.head.z, 'YXZ'); qc.setFromEuler(e3);
      qb.slerp(qc, P.lookW);
    }
    b[B.neck].quaternion.identity().slerp(qb, 0.4); this.fk(B.neck);
    b[B.head].quaternion.copy(b[B.neck].quaternion).invert().multiply(qb); this.fk(B.head);
    b[B.jaw].rotation.set(P.jaw * 0.16, 0, 0);
    const m = this.body.mouth;
    if (m) { m.visible = P.jaw > 0.08; m.scale.set(0.8 + 0.1 * Math.min(1, P.jaw), 0.15 + P.jaw * 0.95, 1); }
    for (let i = 0; i < 2; i++) { const o = i * 7; b[B.clavL + o].rotation.set(0, 0, (i ? -1 : 1) * P.shrug * 0.25); this.fk(B.clavL + o); this.fk(B.armL + o); }
  }
  shoulder(i) { return this.wp[B.armL + i * 7]; }
  apply(P, solved) {
    const b = this.b;
    if (!solved) this.torso(P);

    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, o = i * 7;
      // arms: elbow points backward in rest
      this.chain(B.armL + o, B.foreL + o, B.handL + o, P.hand[i], P.elbow[i], DIM.upper, DIM.fore, OUT[i], BACK);
      if (P.hw[i] > 0.001) {
        align(qa, OUT[i], DOWN, P.hdir[i], P.palm[i]);
        qb.copy(this.wq[B.handL + o]).slerp(qa, P.hw[i]);
        // share some twist with the forearm
        this.setWorld(B.handL + o, qb);
      }
      b[B.fingL + o].rotation.set(0, 0, -s * P.curl[i] * 1.6);
      b[B.idxL + o].rotation.set(0, 0, -s * P.icurl[i] * 1.6);
      b[B.thumbL + o].rotation.set(0, s * P.thumb[i] * 0.9, -s * P.thumb[i] * 0.5);

      const l = i * 3;
      this.chain(B.thighL + l, B.shinL + l, B.footL + l, P.foot[i], P.knee[i], DIM.thigh, DIM.shin, DOWN, FWD);
      const fr = P.footR[i];
      e3.set(fr.x, fr.y, fr.z, 'YXZ'); qa.setFromEuler(e3);
      this.setWorld(B.footL + l, qa);
    }
  }
  // Chest-space point (given in rest coordinates) to root space. Valid after apply().
  chestPoint(out, x, y, z) {
    const j = JOINTS[B.chest];
    return out.set(x - j[1], y - j[2], z - j[3]).applyQuaternion(this.wq[B.chest]).add(this.wp[B.chest]);
  }
  chestDir(out, x, y, z) { return out.set(x, y, z).applyQuaternion(this.wq[B.chest]); }
}
