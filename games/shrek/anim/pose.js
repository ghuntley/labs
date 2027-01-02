// Poses, the motion library and the kinematics that fit them to any body on the shared rig.
import * as THREE from '../vendor/three.module.min.js';
import { PARENT } from '../engine/rig.js';

export const BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', ...['L', 'R'].flatMap(s => ['clav', 'arm', 'fore', 'hand'].map(b => b + s)), ...['L', 'R'].flatMap(s => ['thigh', 'shin', 'foot', 'toe'].map(b => b + s))];
export const B = Object.fromEntries(BONES.map((b, i) => [b, i]));
export const PAR = BONES.map(b => (PARENT[b] ? B[PARENT[b]] : -1));
const NB = BONES.length;
const TWIN = BONES.map((b, i) => (/L$/.test(b) ? B[b.slice(0, -1) + 'R'] : /R$/.test(b) ? B[b.slice(0, -1) + 'L'] : i));
export const UPPER = BONES.map(b => (/^(hips|thigh|shin|foot|toe)/.test(b) ? 0 : b === 'spine' ? 0.5 : b === 'chest' ? 0.8 : 1));
export const LEGS = BONES.map((b, i) => (UPPER[i] ? 0 : 1));
export const ARMS = { L: BONES.map(b => (/^(clav|arm|fore|hand)L/.test(b) ? 1 : 0)), R: BONES.map(b => (/^(clav|arm|fore|hand)R/.test(b) ? 1 : 0)) };
export const KEEP = { L: UPPER.map((w, i) => (ARMS.L[i] ? 0 : w)), R: UPPER.map((w, i) => (ARMS.R[i] ? 0 : w)) };
export const ARM = { L: [B.clavL, B.armL, B.foreL, B.handL], R: [B.clavR, B.armR, B.foreR, B.handR] };
export const LEG = { L: [B.thighL, B.shinL, B.footL, B.toeL], R: [B.thighR, B.shinR, B.footR, B.toeR] };

const V3 = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const qa = Q(), qb = Q(), qc = Q(), va = V3(), vb = V3(), vc = V3(), vd = V3(), ve = V3(), m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), eu = new THREE.Euler();
export const euler = (out, pitch, yaw, roll) => out.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ'));

// ------------------------------------------------------------------ library
export async function decode(buf) {
  const bytes = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const n = new DataView(bytes.buffer).getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n)));
  let at = 8 + n; const F = meta.frames;
  const read = (ch, k) => {
    const src = new Int16Array(bytes.slice(at, at + F * ch * 2).buffer), out = new Float32Array(F * ch); at += F * ch * 2;
    for (let c = 0; c < ch; c++) { let v = 0; for (let i = 0; i < F; i++) { v = (v + src[c * F + i]) << 16 >> 16; out[i * ch + c] = v / k; } }
    return out;
  };
  const q = read(NB * 4, meta.k || 8192), h = read(3, 4096), g = bytes.subarray(at, at + F * 4), lib = { q, h, g };
  for (const [name, c] of Object.entries(meta.clips)) { c.name = name; Object.defineProperty(c, 'lib', { value: lib }); }
  return { clips: meta.clips, q, h, g };
}
// Later packs add to or replace clips of earlier ones.
export const merge = (...libs) => ({ ...libs[0], clips: Object.assign({}, ...libs.filter(Boolean).map(l => l.clips)) });

// The average pose of a clip, for adding its restlessness onto another pose.
export function meanOf(c) {
  if (c.mean) return c.mean;
  const { q, h } = c.lib, M = { q: BONES.map(Q), h: V3() };
  for (let b = 0; b < NB; b++) {
    let x = 0, y = 0, z = 0, w = 0; const o0 = (c.o * NB + b) * 4;
    for (let i = 0; i < c.n; i++) { const o = o0 + i * NB * 4, s = q[o] * q[o0] + q[o + 1] * q[o0 + 1] + q[o + 2] * q[o0 + 2] + q[o + 3] * q[o0 + 3] < 0 ? -1 : 1; x += q[o] * s; y += q[o + 1] * s; z += q[o + 2] * s; w += q[o + 3] * s; }
    M.q[b].set(x, y, z, w).normalize();
  }
  for (let i = 0; i < c.n; i++) { const o = (c.o + i) * 3; M.h.x += h[o] / c.n; M.h.y += h[o + 1] / c.n; M.h.z += h[o + 2] / c.n; }
  Object.defineProperty(c, 'mean', { value: M }); return M;
}

export class Pose {
  constructor() { this.q = BONES.map(Q); this.h = V3(); this.g = [0.3, 0.3, 0.3, 0.3]; }
  copy(o) { for (let i = 0; i < NB; i++) this.q[i].copy(o.q[i]); this.h.copy(o.h); for (let i = 0; i < 4; i++) this.g[i] = o.g[i]; return this; }
  reset(S) { for (const q of this.q) q.identity(); this.h.copy(S.J[0]); this.g.fill(0.3); return this; }
  blend(o, w, mask) {
    if (w <= 0) return this;
    if (w >= 1 && !mask) return this.copy(o);
    for (let i = 0; i < NB; i++) { const k = mask ? w * mask[i] : w; if (k > 0) this.q[i].slerp(o.q[i], k); }
    const kh = mask ? w * mask[0] : w; if (kh > 0) this.h.lerp(o.h, kh);
    for (let i = 0; i < 4; i++) { const k = mask ? w * mask[i < 2 ? B.handL : B.handR] : w; this.g[i] += (o.g[i] - this.g[i]) * k; }
    return this;
  }
  // Swap left and right.
  mirror() {
    for (let i = 0; i < NB; i++) { const j = TWIN[i]; if (j > i) { qa.copy(this.q[i]); this.q[i].copy(this.q[j]); this.q[j].copy(qa); } }
    for (const q of this.q) { q.y = -q.y; q.z = -q.z; }
    this.h.x = -this.h.x; const g = this.g; [g[0], g[1], g[2], g[3]] = [g[2], g[3], g[0], g[1]]; return this;
  }
  // Rotate a bone further, in its parent's frame.
  add(i, pitch = 0, yaw = 0, roll = 0) { if (pitch || yaw || roll) this.q[i].premultiply(euler(qa, pitch, yaw, roll)); return this; }
  set(i, pitch = 0, yaw = 0, roll = 0) { euler(this.q[i], pitch, yaw, roll); return this; }
}

// Sample a library clip at t seconds into pose P, scaled to skeleton S.
export function sample(lib, c, t, P, S) {
  lib = c.lib || lib;
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : Math.min(1, Math.max(0, t / c.d)), x = u * (c.n - 1), i = Math.min(c.n - 2, Math.floor(x)), f = x - i;
  const a = c.o + i, q = lib.q; let o = a * NB * 4;
  for (let b = 0; b < NB; b++, o += 4) {
    const p = o + NB * 4;
    P.q[b].set(q[o] + (q[p] - q[o]) * f, q[o + 1] + (q[p + 1] - q[o + 1]) * f, q[o + 2] + (q[p + 2] - q[o + 2]) * f, q[o + 3] + (q[p + 3] - q[o + 3]) * f).normalize();
  }
  const h = lib.h, k = a * 3, L = S.unit;
  P.h.set(0, S.lift, 0).applyQuaternion(P.q[0]);
  P.h.x += S.J[0].x + (h[k] + (h[k + 3] - h[k]) * f) * L; P.h.y += (h[k + 1] + (h[k + 4] - h[k + 1]) * f) * L; P.h.z += S.J[0].z + (h[k + 2] + (h[k + 5] - h[k + 2]) * f) * L;
  for (let j = 0; j < 4; j++) P.g[j] = (lib.g[a * 4 + j] + (lib.g[a * 4 + 4 + j] - lib.g[a * 4 + j]) * f) / 255;
  return P;
}

// ------------------------------------------------------------------ skeleton
// Rotation taking the canonical frame (d0, r0) onto (d1, r1).
function basis(m, d, r) { va.copy(d).normalize(); vb.crossVectors(va, r); if (vb.lengthSq() < 1e-10) vb.set(va.y, va.z, va.x).cross(va); vb.normalize(); vc.crossVectors(vb, va); return m.makeBasis(va, vc, vb); }
export function align(out, d0, r0, d1, r1) { basis(m4, d0, r0); basis(m5, d1, r1); return out.setFromRotationMatrix(m5.multiply(m4.transpose())); }

const GIRTH = { ogre: 1, big: 0.7, round: 1, short: 0.45, f: 0.05, child: 0.15, tiny: 0.4, m: 0.2 };

export class Skeleton {
  // joints: { bone: [x,y,z] } model-space bind positions. o: { girth, body, info }
  constructor(joints, o = {}) {
    this.J = BONES.map(b => new THREE.Vector3(...joints[b]));
    this.O = BONES.map((b, i) => (PAR[i] < 0 ? V3() : this.J[i].clone().sub(this.J[PAR[i]])));
    this.W = BONES.map(Q); this.P = BONES.map(V3);
    const J = n => this.J[B[n]], info = o.info || {}, body = o.body || {};
    this.thigh = J('thighL').distanceTo(J('shinL')); this.shin = J('shinL').distanceTo(J('footL')); this.leg = this.thigh + this.shin;
    this.upper = J('armL').distanceTo(J('foreL')); this.lower = J('foreL').distanceTo(J('handL')); this.arm = this.upper + this.lower;
    this.ankle = J('footL').y; this.hipY = J('thighL').y;
    // Library heights are in units of the source hip height, which sits near the thigh joints.
    this.unit = this.hipY; this.lift = J('hips').y - this.hipY;
    this.shoulder = Math.abs(J('armL').x); this.stance = Math.abs(J('thighL').x);
    this.torso = J('neck').y - this.hipY;
    // A body without legs shuffles along on its stumps.
    this.legless = this.hipY < this.torso * 0.45; this.stride = this.legless ? this.torso * 0.9 : this.unit;
    this.girth = o.girth ?? GIRTH[info.build] ?? 0.2;
    const g = this.girth, k = this.torso / 0.59;
    this.wide = body.belly?.[0] ?? Math.max(this.shoulder * (0.85 + 0.35 * g), (0.15 + 0.2 * g) * k);
    this.deep = body.belly?.[1] ?? (0.11 + 0.2 * g) * k;
    this.front = this.deep * (1 + 0.25 * g); this.back = this.deep * (1 - 0.25 * g); this.seatDrop = 0.12 * this.leg; this.armR = 0.08 * this.arm;
    this.headR = body.head ?? (info.head ? info.head / 2 : 0.125 * k);
    this.mouth = body.mouth ? new THREE.Vector3(...body.mouth) : new THREE.Vector3(0, this.headR * 0.1, this.headR * 0.85);
    this.headC = new THREE.Vector3(0, Math.max(this.headR * 0.55, this.mouth.y + this.headR * 0.45), this.mouth.z - this.headR * 0.85);
    this.palm = this.arm * 0.13;
    this.fix = BONES.map(() => null);
    // Limbs modelled off the canonical axes still point where the motion says.
    for (const [s, d] of [['L', 1], ['R', -1]]) for (const [i, c] of [[ARM[s][1], [d, 0, 0]], [ARM[s][2], [d, 0, 0]], [LEG[s][0], [0, -1, 0]], [LEG[s][1], [0, -1, 0]]]) {
      const dir = this.O[i + 1].clone().normalize(), can = new THREE.Vector3(...c);
      if (dir.angleTo(can) > 0.06) this.fix[i] = Q().setFromUnitVectors(dir, can);
    }
    this.fixed = this.fix.some(Boolean);
    this.eye = joints.eyeL ? new THREE.Vector3(0, joints.eyeL[1] - J('head').y, joints.eyeL[2] - J('head').z) : new THREE.Vector3(0, this.headR * 0.7, this.headR * 0.65);
    if (joints.eyeL && body.head) this.headC.set(0, this.eye.y - this.headR * 0.05, this.eye.z - this.headR * 0.7);
    // 0 for human proportions, 1 for a big head on short arms.
    this.chibi = Math.min(1, Math.max(0, (this.headR / this.arm - 0.36) / 0.1));
    // How far captured motion should keep the face up.
    this.proud = Math.max(this.chibi, 0.75 * Math.min(1, Math.max(0, (this.headR / this.arm - 0.28) / 0.07)));
    // 0 for human shoulders, 1 when the hands of captured motion can no longer meet.
    this.broad = Math.min(1, Math.max(0, (this.shoulder / this.arm - 0.4) / 0.12));
    this.belly = this.front / this.arm; this.skirt = false;
    this.rest = this.back * 0.9;   // hip height above the floor when lying on the back
    this.limb = {};
    for (const [s, d] of [['L', 1], ['R', -1]]) {
      const [, a, f, h] = ARM[s], [t, n, ft] = LEG[s];
      this.limb['arm' + s] = { a, b: f, c: h, l1: this.O[f].length(), l2: this.O[h].length(), d1: this.O[f].clone().normalize(), d2: this.O[h].clone().normalize(), hinge: new THREE.Vector3(0, -d, 0) };
      this.limb['leg' + s] = { a: t, b: n, c: ft, l1: this.O[n].length(), l2: this.O[ft].length(), d1: this.O[n].clone().normalize(), d2: this.O[ft].clone().normalize(), hinge: X.clone() };
    }
  }
  // Adopt bulk measured from the mesh (see shape.js).
  fit(M) {
    if (!M) return this;
    this.shape = M; this.wide = M.wide; this.front = M.front; this.back = M.back; this.deep = (M.front + M.back) / 2; this.seatDrop = M.seat; this.armR = M.arm;
    this.rest = M.back * 0.92; this.skirt = !!M.skirt;
    // How much belly stands in front of the shoulders, in arm lengths.
    this.belly = Math.max(0, M.front - (this.J[B.armL].z - this.J[0].z)) / this.arm;
    return this;
  }
  // [halfWidth, front, back] of the trunk at bind height y, depths from the hips' axis.
  row(y) {
    const M = this.shape; if (!M) return [this.wide, this.front, -this.back];
    const n = M.rows.length, f = Math.min(n - 1, Math.max(0, (y - M.y0) / (M.y1 - M.y0) * n - 0.5)), i = Math.min(n - 2, Math.floor(f)), t = f - i, a = M.rows[i], b = M.rows[i + 1];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  // Lowest point of the trunk and skull in the current pose.
  lowest() {
    let lo = Infinity;
    for (const i of [0, B.chest, B.chest2]) {
      const y = this.J[i].y, [w, f, b] = this.row(y), dz = this.J[0].z - this.J[i].z;
      for (const [x, z] of [[0, f], [0, b], [w * 0.8, (f + b) / 2], [-w * 0.8, (f + b) / 2]]) lo = Math.min(lo, this.point(ve, i, x, 0, z + dz).y);
    }
    return Math.min(lo, this.point(ve, B.head, 0, this.headC.y, this.headC.z).y - this.headR * 0.85);
  }
  // Bring library rotations onto this body.
  adapt(P) {
    if (!this.fixed) return P;
    for (let i = 0; i < NB; i++) {
      const pf = PAR[i] < 0 ? null : this.fix[PAR[i]];
      if (pf) P.q[i].premultiply(qa.copy(pf).invert());
      if (this.fix[i]) P.q[i].multiply(this.fix[i]);
    }
    return P;
  }
  fk(P, from = 0, to = NB) {
    for (let i = from; i < to; i++) {
      const p = PAR[i];
      if (p < 0) { this.W[0].copy(P.q[0]); this.P[0].copy(P.h); }
      else { this.W[i].multiplyQuaternions(this.W[p], P.q[i]); this.P[i].copy(this.O[i]).applyQuaternion(this.W[p]).add(this.P[p]); }
    }
    return this;
  }
  chain(P, i, n = 4) { return this.fk(P, i, Math.min(NB, i + n)); }
  // Set a bone's model-space rotation.
  world(P, i, w) { if (PAR[i] < 0) P.q[i].copy(w); else P.q[i].copy(this.W[PAR[i]]).invert().multiply(w); this.W[i].copy(w); }
  // Rotate a bone in model space about its joint.
  spin(P, i, r) { this.world(P, i, qc.copy(r).multiply(this.W[i])); }
  point(out, i, x, y, z) { return out.set(x, y, z).applyQuaternion(this.W[i]).add(this.P[i]); }

  // Two-bone reach. pole: direction the middle joint bends toward. keep: preserve the end bone's model rotation.
  // soft: keep the limb's current twist (for small corrections).
  reach(P, name, target, pole, w = 1, keep = false, soft = false) {
    const L = this.limb[name], { a, b, c, l1, l2 } = L;
    this.chain(P, a, 3);
    const A = this.P[a], D = tD.subVectors(target, A); let d = D.length(); if (d < 1e-6) return;
    D.divideScalar(d); d = Math.min((l1 + l2) * 0.998, Math.max(Math.abs(l1 - l2) + (l1 + l2) * 0.08, d));
    const N = tN.copy(pole); N.addScaledVector(D, -N.dot(D));
    if (N.lengthSq() < 1e-8) { N.set(0, 0, 1).addScaledVector(D, -D.z); if (N.lengthSq() < 1e-8) N.set(1, 0, 0); }
    N.normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), up = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const u1 = tU.copy(D).multiplyScalar(along).addScaledVector(N, up), u2 = tV.copy(D).multiplyScalar(d).sub(u1);
    const end = tE.copy(this.W[c]);
    if (soft) {
      vd.subVectors(this.P[b], A).normalize(); tQ.copy(this.W[a]).premultiply(qa.setFromUnitVectors(vd, u1.normalize()));
      vd.subVectors(this.P[c], this.P[b]).normalize(); tR.copy(this.W[b]).premultiply(qa.setFromUnitVectors(vd, u2.normalize()));
    } else {
      const H = tH.crossVectors(N, D).normalize();
      align(tQ, L.d1, L.hinge, u1, H); align(tR, L.d2, L.hinge, u2, H);
    }
    if (w < 1) { tQ.copy(qb.copy(this.W[a]).slerp(tQ, w)); tR.copy(qb.copy(this.W[b]).slerp(tR, w)); }
    this.world(P, a, tQ); this.world(P, b, tR);
    if (keep) this.world(P, c, end);
    this.chain(P, a, 4);
  }
  // Current bend direction of a limb.
  bend(out, name) {
    const { a, b, c } = this.limb[name];
    vd.subVectors(this.P[c], this.P[a]).normalize(); out.subVectors(this.P[b], this.P[a]); out.addScaledVector(vd, -out.dot(vd));
    if (out.lengthSq() < 1e-6 * this.leg * this.leg) out.set(0, 0, name[0] === 'l' ? 1 : -1).applyQuaternion(this.W[a]);
    return out.normalize();
  }
  // Model rotation of a hand whose fingers point along f and whose palm faces n.
  handRot(out, s, f, n) { return align(out, s === 'L' ? X : NX, NY, f, n); }
  // Push a point out of the torso. Returns true when moved.
  clear(p, pad = 0) {
    const i = B.chest; ve.subVectors(p, this.P[i]).applyQuaternion(qb.copy(this.W[i]).invert());
    if (this.shape) {
      const y = ve.y + this.J[i].y; if (y > this.J[B.armL].y - this.arm * 0.12 || y < this.shape.y0) return false;
      const [w, f, b] = this.row(y), rx = w + pad, rz = (f - b) / 2 + pad, cz = (f + b) / 2 + this.J[0].z - this.J[i].z;
      const x = ve.x / rx, z = (ve.z - cz) / rz, r = Math.hypot(x, z);
      if (r >= 1 || r < 1e-4) return false;
      ve.x = x / r * rx; ve.z = z / r * rz + cz;
      p.copy(ve.applyQuaternion(this.W[i]).add(this.P[i])); return true;
    }
    const top = (this.J[B.armL].y - this.J[i].y) * 0.8, bot = this.J[0].y - this.J[i].y - this.leg * 0.25;
    if (ve.y > top || ve.y < bot) return false;
    const mid = (top + bot) / 2, half = (top - bot) / 2, taper = Math.sqrt(Math.max(0.15, 1 - ((ve.y - mid) / (half * 1.15)) ** 2));
    const rx = this.wide * taper + pad, rz = this.deep * taper + pad, cz = this.deep * 0.25 * this.girth;
    const x = ve.x / rx, z = (ve.z - cz) / rz, r = Math.hypot(x, z);
    if (r >= 1 || r < 1e-4) return false;
    ve.x = x / r * rx; ve.z = z / r * rz + cz;
    p.copy(ve.applyQuaternion(this.W[i]).add(this.P[i])); return true;
  }
}
const NX = new THREE.Vector3(-1, 0, 0), NY = new THREE.Vector3(0, -1, 0);
const tD = V3(), tN = V3(), tU = V3(), tV = V3(), tH = V3(), tE = Q(), tQ = Q(), tR = Q();
export { X, Y, Z };
