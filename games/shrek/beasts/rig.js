// Kinematics for creatures: a pose of model-space channels solved onto the quadruped skeleton.
import * as THREE from '../vendor/three.module.min.js';
import { clamp } from '../engine/math.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), t6 = V(), q1 = Q(), q2 = Q(), q3 = Q(), e1 = new THREE.Euler();
export const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
export const LEGS = ['fL', 'fR', 'bL', 'bR'];

// Every channel a pose can set. Lengths are in leg lengths, angles in radians.
// pitch > 0 raises the nose; yaw > 0 turns left; roll > 0 lifts the left side.
export const CHANNELS = {
  x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0,          // whole body about its centre
  bend: 0, arch: 0, twist: 0,                           // spine: sideways, up/down curl, roll along it
  np: 0, ny: 0, nr: 0, reach: 0,                        // neck pitch (up +), yaw, roll, stretch
  hp: 0, hy: 0, hr: 0,                                  // head
  tp: 0, ty: 0, tw: 0,                                  // tail pitch (up +), yaw, wag amount
  squash: 0, breathe: 1, look: 1, plant: 1, gait: 1,
  ears: 0, earL: 0, earR: 0, jaw: 0,
  // per leg offsets from the rest foot position (x outward, y up, z forward) and hoof curl; free=1 carries the foot with the body
  fLx: 0, fLy: 0, fLz: 0, fLc: 0, fRx: 0, fRy: 0, fRz: 0, fRc: 0, bLx: 0, bLy: 0, bLz: 0, bLc: 0, bRx: 0, bRy: 0, bRz: 0, bRc: 0,
  fFree: 0, bFree: 0,
  // wings and extras
  wing: 0, flap: 0, flapRate: 1, wingUp: 0, wingSweep: 0, glow: 0, puff: 0, lick: 0,
  hx: 0, hy2: 0, hz: 0, curl: 0, aim: 0, snap: 0, flutter: 0,   // long-necked creatures: head offset, tail curl
};
export const KEYS = Object.keys(CHANNELS);
export const newPose = () => ({ ...CHANNELS });
export function blendPose(out, a, b, w) { for (let i = 0; i < KEYS.length; i++) { const k = KEYS[i]; out[k] = a[k] + (b[k] - a[k]) * w; } return out; }
export function copyPose(out, a) { for (let i = 0; i < KEYS.length; i++) out[KEYS[i]] = a[KEYS[i]]; return out; }
export function addPose(out, a, w, base = CHANNELS) { for (let i = 0; i < KEYS.length; i++) { const k = KEYS[i]; out[k] += (a[k] - base[k]) * w; } return out; }

export class CreatureRig {
  constructor(fig) {
    this.fig = fig; const B = this.B = fig.bones, J = this.J = fig.J, m = this.meta = fig.meta.quad;
    this.spine = m.spine.map(n => B[n]); this.neck = m.neck.map(n => B[n]); this.tail = m.tail.map(n => B[n]); this.head = B.head; this.hips = B.hips;
    this.legs = LEGS.map(id => {
      const b = [1, 2, 3, 4].map(i => B[id[0] + i + id[1]]), j = [1, 2, 3, 4].map(i => J[id[0] + i + id[1]].clone());
      const side = id[1] === 'L' ? 1 : -1, front = id[0] === 'f';
      const toe = new THREE.Vector3(...(front ? m.toeF : m.toeB)); toe.x *= side;
      const foot = j[3].clone().add(toe); foot.y = Math.max(0, foot.y);
      const off = [1, 2, 3].map(i => j[i].clone().sub(j[i - 1]));
      const len = off.map(o => o.length());
      // bend direction of the middle joint in the rest pose
      const axis = j[2].clone().sub(j[0]).normalize(), pole = j[1].clone().sub(j[0]); pole.addScaledVector(axis, -pole.dot(axis));
      if (pole.length() < len[0] * 0.05) pole.set(0, 0, front ? -1 : 1);
      return { id, b, j, side, front, toe, foot, off, len, dir: off.map(o => o.clone().normalize()), pole: pole.normalize(), target: V(), w: [Q(), Q(), Q(), Q()] };
    });
    this.L = (this.legs[0].j[0].y + this.legs[2].j[0].y) / 2;                 // leg length unit
    this.centre = J.hips.clone().lerp(J.chest, 0.5);
    this.span = J.hips.distanceTo(J.chest);
    this.all = [this.hips, ...this.spine.slice(1), ...this.neck, this.head, ...this.tail];
    this.W = new Map(this.all.map(b => [b, Q()])); this.P = new Map(this.all.map(b => [b, V()]));
    this.bodyQ = Q(); this.neckDir = this.neck.map((b, i) => (i < this.neck.length - 1 ? this.neck[i + 1] : this.head).position.clone().normalize());
  }
  fk(b) {
    const p = b.parent, W = this.W.get(b), P = this.P.get(b);
    if (b === this.hips) { W.copy(b.quaternion); P.copy(b.position); return; }
    W.multiplyQuaternions(this.W.get(p), b.quaternion); P.copy(b.position).applyQuaternion(this.W.get(p)).add(this.P.get(p));
  }
  setWorld(b, wq) { const pw = this.W.get(b.parent); if (pw) b.quaternion.copy(pw).invert().multiply(wq); else b.quaternion.copy(wq); this.fk(b); }
  // Model-space transform of a rest point carried by the body.
  carry(out, p) { return out.copy(p).sub(this.J.hips).applyQuaternion(this.W.get(this.hips)).add(this.P.get(this.hips)); }

  // Solve the body, spine, neck, head and tail. feet: optional per-leg {p: Vector3 ground target, curl, w}
  solve(pose, o = {}) {
    const L = this.L, S = this.spine, n = S.length;
    // body
    this.bodyQ.setFromEuler(e1.set(-pose.pitch, pose.yaw, pose.roll, 'YXZ'));
    const piv = o.pivot || this.centre;
    t1.copy(this.J.hips).sub(piv).applyQuaternion(this.bodyQ).add(piv);
    this.hips.position.set(t1.x + pose.x * L, t1.y + pose.y * L, t1.z + pose.z * L); this.hips.quaternion.copy(this.bodyQ); this.fk(this.hips);
    for (let i = 1; i < n; i++) { S[i].quaternion.setFromEuler(e1.set(-pose.arch / (n - 1), pose.bend / (n - 1), pose.twist / (n - 1), 'YXZ')); this.fk(S[i]); }
    // neck
    if (!o.neck?.(this, pose)) {
      const k = this.neck.length;
      for (let i = 0; i < k; i++) {
        const b = this.neck[i], w = 1 / k;
        b.quaternion.setFromEuler(e1.set(-pose.np * w, pose.ny * w, pose.nr * w, 'YXZ'));
        b.position.copy(this.fig.rest[b.name]); if (i > 0 && pose.reach) b.position.multiplyScalar(1 + pose.reach * 0.25);
        this.fk(b);
      }
      this.head.position.copy(this.fig.rest.head); if (pose.reach) this.head.position.multiplyScalar(1 + pose.reach * 0.25);
      // the head keeps some of its level against body pitch
      const stab = (o.stab ?? 0.5) * pose.look;
      this.head.quaternion.setFromEuler(e1.set(-pose.hp + (pose.pitch + pose.arch) * stab, pose.hy, pose.hr, 'YXZ')); this.fk(this.head);
    }
    // tail
    if (!o.tail?.(this, pose)) {
      const k = this.tail.length;
      for (let i = 0; i < k; i++) {
        const ph = (o.time || 0) * (o.wagHz || 1.5) * 6.283 - i * 0.7, w = i === 0 ? 0.5 : 0.5 / Math.max(1, k - 1);
        this.tail[i].quaternion.setFromEuler(e1.set(pose.tp * w, pose.ty * w + Math.sin(ph) * pose.tw * (0.4 + i / k), 0, 'YXZ')); this.fk(this.tail[i]);
      }
    }
    // legs
    for (let i = 0; i < 4; i++) this.solveLeg(this.legs[i], pose, o.feet?.[i]);
  }

  solveLeg(g, pose, foot) {
    const L = this.L, id = g.id, par = g.b[0].parent, pw = this.W.get(par);
    const top = t1.copy(g.b[0].position).applyQuaternion(pw).add(this.P.get(par));
    const free = g.front ? pose.fFree : pose.bFree;
    // ground-space target
    const T = g.target;
    if (foot) T.copy(foot.p); else T.copy(g.foot);
    const ox = pose[id + 'x'] * L * g.side, oy = pose[id + 'y'] * L, oz = pose[id + 'z'] * L;
    T.x += ox; T.y += oy; T.z += oz;
    if (free > 0.001) {
      // carried with the body: rest offset in the parent's frame
      t2.copy(g.foot).sub(g.j[0]); t2.x += ox; t2.y += oy; t2.z += oz; t2.applyQuaternion(pw).add(top); T.lerp(t2, clamp(free));
    }
    const curl = pose[id + 'c'] + (foot ? foot.curl * (1 - free) : 0);
    // frame of the leg: blend of upright and body
    const frameQ = q3.identity().slerp(pw, 0.35 + 0.65 * clamp(free));
    // hoof and cannon
    const toe = t3.copy(g.toe).applyQuaternion(frameQ);
    const fet = t4.copy(T).sub(toe);                                   // fetlock target
    const cq = q1.setFromAxisAngle(X, curl * (g.front ? 1.5 : 1.1));   // positive curl folds the hoof back
    const cannon = t5.copy(g.off[2]).applyQuaternion(cq).applyQuaternion(frameQ);
    // when overreached, straighten the cannon toward the target
    const reachMax = (g.len[0] + g.len[1]) * 0.995;
    let joint = t6.copy(fet).sub(cannon);
    let d = joint.distanceTo(top);
    if (d > reachMax * 0.97) {
      const straight = t2.subVectors(fet, top).normalize().multiplyScalar(g.len[2]);
      cannon.lerp(straight, clamp((d - reachMax * 0.97) / (g.len[2] * 0.8)) * 0.8).setLength(g.len[2]);
      joint.copy(fet).sub(cannon); d = joint.distanceTo(top);
    }
    // two-bone IK top -> mid -> joint
    const [l1, l2] = g.len, D = t2.subVectors(joint, top); d = Math.max(1e-5, D.length()); D.divideScalar(d);
    const dc = clamp(d, Math.abs(l1 - l2) + 1e-3, reachMax);
    const pole = this._pole || (this._pole = V()); pole.copy(g.pole).applyQuaternion(pw); pole.addScaledVector(D, -pole.dot(D)).normalize();
    const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const mid = (this._mid || (this._mid = V())).copy(top).addScaledVector(D, a).addScaledVector(pole, h);
    const end = (this._end || (this._end = V())).copy(top).addScaledVector(D, dc);
    // orient bones, keeping twist from the parent
    const aim = (i, from, dir) => { const r = (this._r || (this._r = V())).copy(g.dir[i]).applyQuaternion(from); q2.setFromUnitVectors(r, dir); g.w[i].multiplyQuaternions(q2, from); };
    const u = this._u || (this._u = V());
    aim(0, pw, u.subVectors(mid, top).normalize());
    aim(1, g.w[0], u.subVectors(end, mid).normalize());
    aim(2, g.w[1], u.copy(cannon).normalize());
    g.w[3].copy(frameQ).multiply(q1.setFromAxisAngle(X, curl * 1.2));
    g.b[0].quaternion.copy(pw).invert().multiply(g.w[0]);
    for (let i = 1; i < 4; i++) g.b[i].quaternion.copy(g.w[i - 1]).invert().multiply(g.w[i]);
  }
}
