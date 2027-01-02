// A working skeleton for one body: forward kinematics, two-bone IK and limb aiming in model space.
import * as THREE from '../three.js';
import { BONE } from '../core/rig.js';

export const TRACKS = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'clavL', 'uaL', 'faL', 'handL', 'clavR', 'uaR', 'faR', 'handR', 'thL', 'shL', 'ftL', 'toeL', 'thR', 'shR', 'ftR', 'toeR'];
export const NT = TRACKS.length;
export const K = Object.fromEntries(TRACKS.map((n, i) => [n, i]));
export const PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
export const TO_BONE = TRACKS.map(n => BONE[n]);
export const REF_LEG = 0.85, REF_ANKLE = 0.09;

// A sampled pose: local rotations, hip midpoint in reference metres, four curls per hand.
export class Frame {
  constructor() { this.q = new Float32Array(NT * 4); for (let i = 0; i < NT; i++) this.q[i * 4 + 3] = 1; this.mid = new Float32Array([0, 0.94, 0]); this.curl = new Float32Array(8).fill(0.3); }
  copy(f) { this.q.set(f.q); this.mid.set(f.mid); this.curl.set(f.curl); return this; }
  blend(f, w, mask) {
    if (w <= 0) return this;
    const a = this.q, b = f.q;
    for (let i = 0; i < NT; i++) { const k = mask ? w * mask[i] : w; if (k > 0) nlerp(a, i * 4, b, i * 4, k); }
    if (!mask) for (let i = 0; i < 3; i++) this.mid[i] += (f.mid[i] - this.mid[i]) * w;
    for (let i = 0; i < 8; i++) { const k = mask ? w * mask[i < 4 ? 9 : 13] : w; this.curl[i] += (f.curl[i] - this.curl[i]) * k; }
    return this;
  }
}
export function nlerp(a, i, b, j, w) {
  const s = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -w : w, k = 1 - w;
  const x = a[i] * k + b[j] * s, y = a[i + 1] * k + b[j + 1] * s, z = a[i + 2] * k + b[j + 2] * s, ww = a[i + 3] * k + b[j + 3] * s, l = 1 / (Math.hypot(x, y, z, ww) || 1);
  a[i] = x * l; a[i + 1] = y * l; a[i + 2] = z * l; a[i + 3] = ww * l;
}
export const mask = f => Float32Array.from(TRACKS, (n, i) => f(n, i));
export const UPPER = mask((n, i) => (i === 0 || i >= 14 ? 0 : i === 1 ? 0.4 : i === 2 ? 0.75 : 1));
export const ARMS = mask((n, i) => (i >= 6 && i < 14 ? 1 : 0));
export const ARM_R = mask((n, i) => (i >= 10 && i < 14 ? 1 : 0));
export const ARM_L = mask((n, i) => (i >= 6 && i < 10 ? 1 : 0));

const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion();
const v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), q1 = Qn(), q2 = Qn(), q3 = Qn(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), E = new THREE.Euler();
export const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
export const euler = (x, y, z, o = Qn()) => o.setFromEuler(E.set(x, y, z, 'YXZ'));

function basis(d, r, m) {
  v4.copy(d).normalize(); v5.copy(r).addScaledVector(v4, -r.dot(v4));
  if (v5.lengthSq() < 1e-8) v5.set(v4.y, v4.z, v4.x).addScaledVector(v4, -(v4.x * v4.y + v4.y * v4.z + v4.z * v4.x));
  v5.normalize(); const c = new THREE.Vector3().crossVectors(v4, v5);
  return m.makeBasis(v4, v5, c);
}
// Rotation taking direction d0 and reference r0 onto d1 and r1.
export function align(d0, r0, d1, r1, o = Qn()) {
  basis(d0, r0, m1); basis(d1, r1, m2); m1.transpose(); m2.multiply(m1);
  return o.setFromRotationMatrix(m2);
}

export class Skel {
  constructor(joints) {
    const J = n => new THREE.Vector3().fromArray(joints, BONE[n] * 3);
    this.J = J;
    this.bind = TRACKS.map(J);
    this.off = this.bind.map((b, i) => (PAR[i] < 0 ? V() : b.clone().sub(this.bind[PAR[i]])));
    this.lq = TRACKS.map(Qn); this.wq = TRACKS.map(Qn); this.wp = TRACKS.map(V);
    const mid = this.bind[K.thL].clone().add(this.bind[K.thR]).multiplyScalar(0.5);
    this.hipOff = this.bind[0].clone().sub(mid); this.bindMid = mid;
    this.limbs = {};
    for (const s of ['L', 'R']) for (const [kind, a, b, c] of [['arm', 'ua', 'fa', 'hand'], ['leg', 'th', 'sh', 'ft']]) {
      const u = K[a + s], l = K[b + s], e = K[c + s], g = s === 'L' ? 1 : -1;
      const du = this.off[l].clone().normalize(), dl = this.off[e].clone().normalize();
      const fold = kind === 'arm' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 0, -1);
      const canon = kind === 'arm' ? new THREE.Vector3(g, 0, 0) : new THREE.Vector3(0, -1, 0);
      const hinge = new THREE.Vector3().crossVectors(canon, fold);
      // Bodies whose bind pose strays from a strict T are corrected so clips mean the same on all of them.
      const fixU = align(du, hinge, canon, hinge), fixL = align(dl, hinge, canon, hinge);
      this.limbs[kind + s] = { u, l, e, g, L1: this.off[l].length(), L2: this.off[e].length(), du, dl, hinge, fixU, fixL };
    }
    const leg = this.limbs.legL;
    this.leg = leg.L1 + leg.L2; this.ankle = this.bind[K.ftL].y; this.k = this.leg / REF_LEG;
    this.arm = this.limbs.armL.L1 + this.limbs.armL.L2;
    const eye = J('eyeL').add(J('eyeR')).multiplyScalar(0.5);
    this.eyeOff = eye.sub(this.bind[K.head]);
    this.needFix = Object.values(this.limbs).some(L => 1 - Math.abs(L.fixU.w) > 4e-3 || 1 - Math.abs(L.fixL.w) > 4e-3);
  }
  // Hip midpoint in this body's metres for a frame.
  midOf(f, o) { return o.set(f.mid[0] * this.k, this.ankle + (f.mid[1] - REF_ANKLE) * this.k, f.mid[2] * this.k); }
  load(f) {
    for (let i = 0; i < NT; i++) this.lq[i].fromArray(f.q, i * 4);
    this.setMid(this.midOf(f, v1)); this.fk();
    if (this.needFix) for (const L of Object.values(this.limbs)) {
      q3.copy(this.wq[L.e]);
      _qb.copy(this.wq[L.l]).multiply(L.fixL);
      this.setWorld(L.u, q2.copy(this.wq[L.u]).multiply(L.fixU)); this.setWorld(L.l, _qb); this.setWorld(L.e, q3);
    }
    return this;
  }
  setMid(m) { this.wp[0].copy(this.hipOff).applyQuaternion(this.lq[0]).add(m); }
  getMid(o) { return o.copy(this.hipOff).applyQuaternion(this.wq[0]).negate().add(this.wp[0]); }
  moveMid(m) { this.getMid(v2); this.wp[0].add(v3.subVectors(m, v2)); this.fk(); }
  fk(from = 0) {
    if (from === 0) this.wq[0].copy(this.lq[0]);
    for (let i = Math.max(1, from); i < NT; i++) { const p = PAR[i]; this.wq[i].multiplyQuaternions(this.wq[p], this.lq[i]); this.wp[i].copy(this.off[i]).applyQuaternion(this.wq[p]).add(this.wp[p]); }
  }
  store(f) {
    for (let i = 0; i < NT; i++) this.lq[i].toArray(f.q, i * 4);
    const m = this.getMid(v1); f.mid[0] = m.x / this.k; f.mid[1] = (m.y - this.ankle) / this.k + REF_ANKLE; f.mid[2] = m.z / this.k;
    return f;
  }
  setWorld(i, q) {
    if (i === 0) { this.getMid(v1); const m = v1.clone(); this.lq[0].copy(q); this.setMid(m); this.fk(); return; }
    this.lq[i].copy(this.wq[PAR[i]]).invert().multiply(q); this.fk(i);
  }
  // Turn a bone about a model-space axis.
  turn(i, axis, a) { if (!a) return; q1.setFromAxisAngle(axis, a); this.setWorld(i, q2.multiplyQuaternions(q1, this.wq[i])); }
  // Turn a bone in its own frame.
  bend(i, x, y, z) { if (!x && !y && !z) return; this.lq[i].multiply(euler(x, y, z, q1)); if (i === 0) this.setWorld(0, this.lq[0].clone()); else this.fk(i); }
  // Turn a bone about the axes of another bone's frame.
  turnIn(i, frame, x, y, z) {
    if (!x && !y && !z) return;
    const F = this.wq[frame].clone(); euler(x, y, z, q1); q1.premultiply(F).multiply(F.invert());
    this.setWorld(i, q2.multiplyQuaternions(q1, this.wq[i]));
  }
  // Point in a bone's frame -> model space.
  at(i, x, y, z, o = V()) { return o.set(x, y, z).applyQuaternion(this.wq[i]).add(this.wp[i]); }
  dir(i, x, y, z, o = V()) { return o.set(x, y, z).applyQuaternion(this.wq[i]); }

  // Set a limb from the directions of its two segments.
  aim(name, du, dl, pole) {
    const L = this.limbs[name], u = _u.copy(du).normalize(), l = _l.copy(dl).normalize();
    _h.crossVectors(u, l); const b = _h.length();
    if (pole) { _p.crossVectors(pole, u).normalize(); if (b < 0.3) { _h.normalize().multiplyScalar(b / 0.3).addScaledVector(_p, 1 - b / 0.3); } }
    if (_h.lengthSq() < 1e-6) _h.copy(L.hinge).applyQuaternion(this.wq[L.u]);
    _h.normalize();
    align(L.du, L.hinge, u, _h, _qa); this.setWorld(L.u, _qa);
    _qb.setFromUnitVectors(u, l).multiply(_qa);
    // keep the lower segment's own bind direction honest
    if (this.needFix) align(L.dl, L.hinge, l, _h, _qb);
    this.setWorld(L.l, _qb);
  }
  // Place the end of a limb at target, bending toward pole (a direction). keepEnd holds the end's world rotation.
  reach(name, target, pole, w = 1, keepEnd = true) {
    if (w <= 0.001) return;
    const L = this.limbs[name], root = this.wp[L.u];
    _t.copy(this.wp[L.e]).lerp(target, w);
    _end.copy(this.wq[L.e]);
    _d.subVectors(_t, root); let d = _d.length(); const max = (L.L1 + L.L2) * 0.999;
    if (d < 1e-5) return;
    _d.divideScalar(d); d = Math.min(max, Math.max(Math.abs(L.L1 - L.L2) + 0.02, d));
    const a = (L.L1 * L.L1 + d * d - L.L2 * L.L2) / (2 * d), h = Math.sqrt(Math.max(0, L.L1 * L.L1 - a * a));
    _cur.subVectors(this.wp[L.l], root); _cur.addScaledVector(_d, -_cur.dot(_d));
    if (pole) { _pp.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize(); if (_cur.lengthSq() > 1e-6) _cur.normalize().lerp(_pp, w); else _cur.copy(_pp); }
    if (_cur.lengthSq() < 1e-8) _cur.set(0, 0, 1).addScaledVector(_d, -_d.z);
    _cur.normalize();
    _e.copy(_d).multiplyScalar(a).addScaledVector(_cur, h); _f.copy(_d).multiplyScalar(d).sub(_e);
    this.aim(name, _e, _f, _cur);
    if (keepEnd) this.setWorld(L.e, _end);
  }
  // Orient a hand: fingers along `along`, palm facing `palm`.
  hand(s, along, palm, w = 1) {
    if (w <= 0.001) return;
    const i = K['hand' + s], g = s === 'L' ? 1 : -1;
    align(_a.set(g, 0, 0), _b.set(0, -1, 0), along, palm, _qa);
    if (w < 1) _qa.copy(_qb.copy(this.wq[i]).slerp(_qa, w));
    this.setWorld(i, _qa);
  }
  write(pose, joints, hipH) {
    for (let i = 0; i < NT; i++) this.lq[i].toArray(pose.q, TO_BONE[i] * 4);
    const p = this.wp[0]; pose.hips[0] = (p.x - joints[0]) / hipH; pose.hips[1] = (p.y - joints[1]) / hipH; pose.hips[2] = (p.z - joints[2]) / hipH;
  }
}
const _u = V(), _l = V(), _h = V(), _p = V(), _t = V(), _d = V(), _cur = V(), _pp = V(), _e = V(), _f = V(), _a = V(), _b = V(), _qa = Qn(), _qb = Qn(), _end = Qn();

// ---- hands
const FING = [['idx', 'idx2', 'idx3'], ['fing', 'fing2', 'fing3'], ['ring', 'ring2', 'ring3'], ['pinky', 'pinky2', 'pinky3']];
const FB = ['L', 'R'].map(s => ({ f: FING.map(c => c.map(n => BONE[n + s])), t: ['thumb', 'thumb2', 'thumb3'].map(n => BONE[n + s]) }));
const setq = (q, i, x, y, z, a) => { const s = Math.sin(a / 2); q[i * 4] = x * s; q[i * 4 + 1] = y * s; q[i * 4 + 2] = z * s; q[i * 4 + 3] = Math.cos(a / 2); };
// curl: thumb, index, middle, ring, pinky in 0..1. spread fans the fingers.
export function writeHand(q, side, curl, spread = 0) {
  const g = side ? -1 : 1, H = FB[side];
  for (let f = 0; f < 4; f++) {
    const c = curl[f + 1], b = H.f[f];
    euler(0, -g * spread * (1.2 - f) * 0.12, -g * c * 1.35, q1).toArray(q, b[0] * 4);
    setq(q, b[1], 0, 0, 1, -g * c * 1.6); setq(q, b[2], 0, 0, 1, -g * c * 1.0);
  }
  const t = curl[0];
  euler(0.25 + t * 0.3, g * (0.15 + t * 0.5), -g * t * 0.35, q1).toArray(q, H.t[0] * 4);
  setq(q, H.t[1], 0, 1, 0, g * (0.1 + t * 0.6)); setq(q, H.t[2], 0, 1, 0, g * (0.1 + t * 0.7));
}
// Share forearm twist with the twist bone.
export function writeTwist(q) {
  for (const [h, t] of [[BONE.handL, BONE.twistL], [BONE.handR, BONE.twistR]]) {
    const x = q[h * 4], w = q[h * 4 + 3], l = Math.hypot(x, w) || 1;
    const a = 2 * Math.atan2(x / l, w / l); setq(q, t, 1, 0, 0, Math.atan2(Math.sin(a), Math.cos(a)) * 0.5);
  }
}
