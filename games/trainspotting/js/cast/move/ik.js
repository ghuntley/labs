// Placing limbs. Everything here works on the posed bones of a figure, in the frame of its body
// (+X to the figure's left, +Y up, +Z ahead), unless it says world.
import * as THREE from '../../gfx/three.js';

export const B = {};
export const PARENT = [];
export function bindRig(rig) { rig.bones.forEach((b, i) => { B[b] = i; PARENT[i] = rig.parent[i]; }); }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const [a, b, c, d, n, e, g, h, x, y, z, r1, r2] = Array.from({ length: 13 }, () => V());
const [q1, q2, q3, q4, q5] = Array.from({ length: 5 }, () => Q());
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), eu = new THREE.Euler();
const ZAX = V(0, 0, 1);

export const idx = k => (typeof k === 'number' ? k : B[k]);

// Position and rotation of a bone in the body's frame.
export function fk(f, k, pos, rot) {
  pos.set(0, 0, 0); rot.identity();
  for (let i = idx(k); i >= 0; i = PARENT[i]) { const o = f.bones[i]; pos.applyQuaternion(o.quaternion).add(o.position); rot.premultiply(o.quaternion); }
  return pos;
}
const _q = Q();
export const at = (f, k, out = V()) => fk(f, k, out, _q);

// Sets a bone's rotation in the body's frame.
export function setRot(f, k, rot, w = 1) {
  const i = idx(k), p = PARENT[i];
  if (p < 0) q5.copy(rot); else { fk(f, p, r2, q5); q5.invert().multiply(rot); }
  if (w >= 1) f.bones[i].quaternion.copy(q5); else f.bones[i].quaternion.slerp(q5, w);
}
// Turns a bone about axes of the body.
export function turn(f, k, rot) {
  const i = idx(k), p = PARENT[i];
  if (p < 0) { f.bones[i].quaternion.premultiply(rot); return; }
  fk(f, p, r2, q4); q5.copy(q4).invert().multiply(rot).multiply(q4); f.bones[i].quaternion.premultiply(q5);
}
const _t = Q();
// pitch +forward, yaw +left, roll +toward the right (the crown goes to -X).
export function bend(f, k, pitch, yaw = 0, roll = 0) { if (pitch || yaw || roll) turn(f, k, _t.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ'))); }

// Rotation carrying a limb that rests along `ax` with reference `ref0` onto `dir` and `ref`.
function basis(m, dir, ref) { y.copy(ref).addScaledVector(dir, -ref.dot(dir)); if (y.lengthSq() < 1e-8) y.set(dir.y, dir.z, dir.x).addScaledVector(dir, -(dir.y * dir.x + dir.z * dir.y + dir.x * dir.z)); y.normalize(); return m.makeBasis(dir, y, z.crossVectors(dir, y)); }
export function aim(q, dir, ref, ax, ref0) { basis(m1, dir, ref); basis(m2, ax, ref0); return q.setFromRotationMatrix(m1.multiply(m2.transpose())); }

const AX = { L: V(1, 0, 0), R: V(-1, 0, 0) }, DOWN = V(0, -1, 0);
export const ARM = { L: ['shoulderL', 'upperArmL', 'foreArmL', 'handL'], R: ['shoulderR', 'upperArmR', 'foreArmR', 'handR'] };
export const LEG = { L: ['thighL', 'shinL', 'footL'], R: ['thighR', 'shinR', 'footR'] };
export const len = (f, i, j) => f.rest[idx(i)].distanceTo(f.rest[idx(j)]);
export const armLen = (f, s) => len(f, ARM[s][1], ARM[s][2]) + len(f, ARM[s][2], ARM[s][3]);
export const legLen = (f, s) => len(f, LEG[s][0], LEG[s][1]) + len(f, LEG[s][1], LEG[s][2]);

// Where the middle joint goes for a two-bone chain from `o` to `t`.
function joint(o, t, la, lb, pole, out, end) {
  d.subVectors(t, o); let L = d.length();
  if (L < 1e-5) { d.set(0, -1, 0); L = 1e-5; } else d.divideScalar(L);
  L = Math.max(Math.abs(la - lb) + 0.02, Math.min(L, (la + lb) * 0.995));
  const along = (la * la - lb * lb + L * L) / (2 * L), off = Math.sqrt(Math.max(0, la * la - along * along));
  n.copy(pole).addScaledVector(d, -pole.dot(d));
  if (n.lengthSq() < 1e-6) n.set(0, 0, 1).addScaledVector(d, -d.z);
  n.normalize();
  out.copy(o).addScaledVector(d, along).addScaledVector(n, off);
  end.copy(o).addScaledVector(d, L);
}

// Puts a wrist at `to`. pole: where the elbow points. fingers, palm: directions for the hand (optional).
export function arm(f, s, to, pole, fingers, palm, w = 1, curl) {
  const sg = s === 'L' ? 1 : -1, [, U, F, H] = ARM[s], la = len(f, U, F), lb = len(f, F, H);
  fk(f, U, a, q1);
  joint(a, to, la, lb, pole, b, c);
  e.subVectors(b, a).normalize(); g.subVectors(c, b).normalize();
  h.crossVectors(e, g); if (h.lengthSq() < 1e-6) h.crossVectors(n, d); h.normalize();
  r1.set(0, -sg, 0);
  aim(q1, e, h, AX[s], r1); aim(q2, g, h, AX[s], r1);
  if (fingers && palm) {
    aim(q3, x.copy(fingers).normalize(), palm, AX[s], DOWN);
    r1.set(0, -1, 0).applyQuaternion(q3); aim(q4, g, r1, AX[s], DOWN); q2.slerp(q4, 0.6);
  } else { fk(f, H, r1, q3); }
  setRot(f, U, q1, w); setRot(f, F, q2, w); setRot(f, H, q3, w);
  if (curl !== undefined && curl !== null) grip(f, s, curl, w);
}

export function grip(f, s, curl, w = 1) {
  const sg = s === 'L' ? 1 : -1;
  f.bones[B['fingers' + s]].quaternion.slerp(q4.setFromAxisAngle(ZAX, -sg * curl), w);
  f.bones[B['fingers2' + s]].quaternion.slerp(q4.setFromAxisAngle(ZAX, -sg * curl * 0.9), w);
  f.bones[B['thumb' + s]].quaternion.slerp(q4.setFromAxisAngle(ZAX, -sg * curl * 0.4), w);
}

// The middle of the palm's surface, from the wrist.
export const PALM_ALONG = 0.065, PALM_OUT = 0.018;
const pf = V(), pn = V(), pw = V();
// Lays the palm on point `p`, facing along `palm`, fingers running along `fingers`.
export function palmTo(f, s, p, palm, fingers, pole, w = 1, curl = 0.4) {
  pn.copy(palm).normalize(); pf.copy(fingers).addScaledVector(pn, -fingers.dot(pn));
  if (pf.lengthSq() < 1e-6) pf.set(0, 1, 0).addScaledVector(pn, -pn.y);
  pf.normalize();
  const k = len(f, 'hand' + s, 'fingers' + s) / 0.095;
  pw.copy(p).addScaledVector(pf, -PALM_ALONG * k).addScaledVector(pn, -PALM_OUT * k);
  arm(f, s, pw, pole, pf, pn, w, curl);
}
// Where the palm is now.
export function palmAt(f, s, out = V(), normal) {
  fk(f, 'hand' + s, out, q1);
  const k = len(f, 'hand' + s, 'fingers' + s) / 0.095;
  pf.set(s === 'L' ? 1 : -1, 0, 0).applyQuaternion(q1); pn.set(0, -1, 0).applyQuaternion(q1);
  if (normal) normal.copy(pn);
  return out.addScaledVector(pf, PALM_ALONG * k).addScaledVector(pn, PALM_OUT * k);
}

// Moves an ankle to `to`, keeping the turn of the foot and the way the knee points.
const keep = Q(), kp = V(), ko = V(), kk = V(), kf = V(), kd = V();
export function leg(f, s, to, w = 1, pole) {
  const [T, S, F] = LEG[s], la = len(f, T, S), lb = len(f, S, F);
  fk(f, T, ko, q1); fk(f, S, kk, q2); fk(f, F, kf, keep);
  if (pole) kp.copy(pole);
  else {
    kd.subVectors(kf, ko).normalize(); kp.subVectors(kk, ko); kp.addScaledVector(kd, -kp.dot(kd));
    r1.set(0, 0, 1).applyQuaternion(q1); // the front of the thigh
    kp.multiplyScalar(8).addScaledVector(r1, 0.3);
  }
  joint(ko, to, la, lb, kp, b, c);
  // swing each bone from where it points now, which keeps its twist
  e.subVectors(kk, ko).normalize(); g.subVectors(b, ko).normalize();
  q3.setFromUnitVectors(e, g); q1.premultiply(q3);
  e.subVectors(kf, kk).normalize(); g.subVectors(c, b).normalize();
  q3.setFromUnitVectors(e, g); q2.premultiply(q3);
  setRot(f, T, q1, w); setRot(f, S, q2, w); setRot(f, F, keep, w);
}

// Raises the shoulders.
export function shrug(f, k) {
  if (!k) return;
  f.bones[B.shoulderL].quaternion.multiply(q4.setFromAxisAngle(ZAX, 0.22 * k));
  f.bones[B.shoulderR].quaternion.multiply(q4.setFromAxisAngle(ZAX, -0.22 * k));
}

// ------------------------------------------------------------------ frames
const mi = new THREE.Matrix4();
// Refreshes the figure's place in the world. Call once before converting.
export function frame(f) { f.body.updateWorldMatrix(true, false); }
export const toBody = (f, p, out = V()) => out.set(p.x, p.y, p.z).applyMatrix4(mi.copy(f.body.matrixWorld).invert());
export const toWorld = (f, p, out = V()) => out.copy(p).applyMatrix4(f.body.matrixWorld);
export const dirToBody = (f, v, out = V()) => out.copy(v).transformDirection(mi.copy(f.body.matrixWorld).invert());
export const dirToWorld = (f, v, out = V()) => out.copy(v).transformDirection(f.body.matrixWorld);
export const worldAt = (f, k, out = V()) => toWorld(f, at(f, k, out), out);
export const scaleOf = f => { const m = f.body.matrixWorld.elements; return Math.hypot(m[0], m[1], m[2]); };
