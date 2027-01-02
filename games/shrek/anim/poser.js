// The vocabulary authored clips are written in. Every measure is relative to the body being posed,
// so one description fits an ogre, a princess and a gingerbread man.
// Angles in radians: pitch > 0 leans or looks forward and down, yaw > 0 turns left, roll > 0 tilts right.
// Sideways measures (x) are positive away from the body's centre line.
import * as THREE from '../vendor/three.module.min.js';
import { B, ARM, LEG, euler, Pose } from './pose.js';

const V3 = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const T = V3(), E = V3(), F = V3(), N = V3(), t1 = V3(), q1 = Q(), q2 = Q(), q3 = Q(), fr = Q();
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
// 0 → 1 → 0 over a one-shot.
export const env = (u, i = 0.2, o = 0.25) => sm(0, i, u) * (1 - sm(1 - o, 1, u));
export const bump = (u, a, b) => (u <= a || u >= b ? 0 : Math.sin(Math.PI * (u - a) / (b - a)));
const sgn = s => (s === 'L' ? 1 : -1);

// Keyed value: K(u, t0, v0, t1, v1, ...). Values are numbers or arrays. Eased between keys.
export function K(u, ...k) {
  if (u <= k[0]) return k[1];
  for (let i = 2; i < k.length; i += 2) if (u <= k[i]) {
    const t = sm(k[i - 2], k[i], u), a = k[i - 1], b = k[i + 1];
    return typeof a === 'number' ? a + (b - a) * t : a.map((v, j) => v + (b[j] - v) * t);
  }
  return k[k.length - 1];
}

export class Poser {
  constructor(S) { this.S = S; this.P = null; this.face = null; this.faceW = 0; this.mouth = 0; this.squash = 0; this.dirty = true; }
  begin(P, ctx) { this.P = P; this.face = null; this.faceW = 0; this.mouth = 0; this.squash = 0; this.dirty = true; this.touched = 0; this.c = ctx; return this; }
  fk() { if (this.dirty) { this.S.fk(this.P); this.dirty = false; } return this.S; }
  get g() { return this.S.girth; }
  // 0 slim, 1 a deep belly in front of the shoulders.
  get deep() { return clamp((this.S.belly - 0.42) / 0.25); }

  // ---- trunk
  // Shift the hips, in leg lengths.
  move(x = 0, y = 0, z = 0) { const L = this.S.leg; this.P.h.x += x * L; this.P.h.y += y * L; this.P.h.z += z * L; this.dirty = true; return this; }
  // Put the hips at a height in leg lengths above the ground (plus `base` metres).
  hipAt(y, x = 0, z = 0, base = 0) { const L = this.S.leg; this.P.h.set(x * L, base + y * L, z * L); this.dirty = true; return this; }
  turn(p = 0, y = 0, r = 0) { this.P.add(0, p, y, r); this.dirty = true; return this; }
  orient(p = 0, y = 0, r = 0) { this.P.set(0, p, y, r); this.dirty = true; return this; }
  spine(p = 0, y = 0, r = 0) { this.P.add(B.spine, p * 0.3, y * 0.3, r * 0.3).add(B.chest, p * 0.35, y * 0.35, r * 0.35).add(B.chest2, p * 0.35, y * 0.35, r * 0.35); this.dirty = true; return this; }
  look(p = 0, y = 0, r = 0) { this.P.add(B.neck, p * 0.4, y * 0.4, r * 0.4).add(B.head, p * 0.6, y * 0.6, r * 0.6); this.dirty = true; return this; }
  shrug(v, fwd = 0, s) { for (const k of s ? [s] : ['L', 'R']) this.P.add(ARM[k][0], 0, -fwd * sgn(k), v * sgn(k)); this.dirty = true; return this; }
  // Straighten the trunk and head, keeping a fraction of the underlying motion.
  still(k = 0.8) { q1.identity(); for (let i = 1; i < 6; i++) this.P.q[i].slerp(q1, k); this.dirty = true; return this; }
  emote(face, w = 1, mouth = 0) { this.face = face; this.faceW = w; this.mouth = mouth; return this; }
  squashBy(v) { this.squash = v; return this; }

  // ---- hands. o: { f: finger dir, n: palm normal, e: elbow dir, g: grip, i: index grip, w }
  // Relative to the shoulder, in arm lengths, in the chest's frame.
  arm(s, x, y, z, o) {
    const S = this.fk(), d = sgn(s), a = ARM[s][1]; fr.copy(S.W[B.chest2]);
    T.set(x * d * S.arm, y * S.arm, z * S.arm).applyQuaternion(fr).add(S.P[a]);
    return this.place(s, o);
  }
  // Like arm, but in the body's ground frame whatever the trunk is doing.
  out(s, x, y, z, o) {
    const S = this.fk(), d = sgn(s); fr.identity();
    T.set(x * d * S.arm, y * S.arm, z * S.arm).add(S.P[ARM[s][1]]);
    return this.place(s, o);
  }
  // Both hands on one thing held between the shoulders. yaw swings it left, pitch raises it; reach and half-gap in arm lengths.
  pair(yaw, pitch, reach = 0.8, gap = 0.3, o = {}) {
    const S = this.fk(), A = S.arm, cx = (S.P[B.armL].x + S.P[B.armR].x) / 2, cy = (S.P[B.armL].y + S.P[B.armR].y) / 2, cz = (S.P[B.armL].z + S.P[B.armR].z) / 2;
    const cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp, rx = Math.cos(yaw), rz = -Math.sin(yaw);
    for (const s of 'LR') {
      const d = sgn(s); fr.identity();
      T.set(cx + dx * reach * A + rx * gap * A * d, cy + dy * reach * A, cz + dz * reach * A + rz * gap * A * d);
      this.place(s, { f: [dx * d, dy, dz], n: [-rx, 0, -rz * d], g: 0.9, e: [1, -0.6, -0.2], ...o });
    }
    return this;
  }
  // In front of the trunk. x in half trunk widths from the centre, y in arm lengths from shoulder height, z in arm lengths beyond the belly.
  mid(s, x, y, z, o) {
    const S = this.fk(), d = sgn(s); fr.copy(S.W[B.chest2]);
    const sy = S.J[B.armL].y - S.J[B.chest2].y;
    let front = S.front * mix(0.75, 1, clamp(-y * 1.6)) + S.J[B.chest].z - S.J[B.chest2].z;
    if (S.shape) { const at = S.J[B.armL].y + y * S.arm; front = Math.max(S.row(at)[1], S.row(at - S.arm * 0.15)[1], S.row(at + S.arm * 0.1)[1]) + S.J[0].z - S.J[B.chest2].z; }
    let xx = x * S.wide, zz = z * S.arm;
    const deep = this.deep;
    if (deep > 0 && z > 0.25) {
      // Beyond a deep belly the reach is short: keep the motion inside it and each hand toward its own side.
      const sh = S.J[ARM[s][1]], dx = (sh.x * d - xx) / S.arm, dy = y, room = Math.sqrt(Math.max(0.09, 1.0 - dx * dx - dy * dy)) * S.arm;
      const most = Math.max(0.25 * S.arm, room - (front - (sh.z - S.J[B.chest2].z)));
      zz = mix(zz, 0.25 * S.arm + (z - 0.25) / 0.6 * Math.max(0.05 * S.arm, most - 0.25 * S.arm), deep);
      if (x > -0.2) xx = mix(xx, (0.35 + x * 0.65) * S.wide, deep);
    }
    T.set(xx * d, sy + y * S.arm, front + zz).applyQuaternion(fr).add(S.P[B.chest2]);
    return this.place(s, o);
  }
  // Around the head's centre, in head radii.
  head(s, x, y, z, o) {
    const S = this.fk(), d = sgn(s), r = S.headR; fr.copy(S.W[B.head]);
    T.set(S.headC.x + x * d * r, S.headC.y + y * r, S.headC.z + z * r).applyQuaternion(fr).add(S.P[B.head]);
    if (S.chibi > 0) {
      // Short arms can't reach a big head: bow the head to meet the hand, and aim lower.
      const w = o?.w ?? 1, over = T.distanceTo(S.P[ARM[s][1]]) / S.arm - 0.95;
      if (over > 0 && w > 0.05) {
        this.look(clamp(over * 1.2, 0, 0.45) * w * S.chibi).shrug(0.25 * w * S.chibi, 0.1, s); this.fk(); fr.copy(S.W[B.head]);
        T.set(S.headC.x + x * d * r, S.headC.y + (y - clamp(over, 0, 0.5) * S.chibi) * r, S.headC.z + z * r).applyQuaternion(fr).add(S.P[B.head]);
      }
    }
    return this.place(s, o);
  }
  // Around the mouth, in head radii.
  lips(s, x, y, z, o) {
    const S = this.fk(), d = sgn(s), r = S.headR; fr.copy(S.W[B.head]);
    T.set(x * d * r, S.mouth.y + y * r, S.mouth.z + z * r).applyQuaternion(fr).add(S.P[B.head]);
    return this.place(s, o);
  }
  // Around the pelvis. x in half trunk widths, y and z in leg lengths.
  hip(s, x, y, z, o) {
    const S = this.fk(), d = sgn(s); fr.copy(S.W[0]);
    T.set(x * d * S.wide, y * S.leg, z * S.leg + (z > 0 ? S.deep * 0.6 : z < 0 ? -S.deep * 0.6 : 0)).applyQuaternion(fr).add(S.P[0]);
    return this.place(s, o);
  }
  // On the surface of the trunk. h: 0 at the hip joints, 1 at the shoulders. a: angle around from the front
  // (0 front, 1.57 side, 3.14 back). out: arm lengths off the surface. x: extra sideways shift in arm lengths.
  trunk(s, h, a, out = 0, o, x = 0) {
    const S = this.fk(), d = sgn(s), y = mix(S.hipY, S.J[B.armL].y, h), i = h < 0.3 ? 0 : h < 0.65 ? B.chest : B.chest2;
    const [w, f, b] = S.row(y), cz = (f + b) / 2, rz = (f - b) / 2, pad = out * S.arm;
    // Deep bellies keep each hand toward its own side.
    const deep = clamp((S.belly - 0.35) / 0.35); if (deep > 0 && a < 1.2) a = mix(a, 0.45 + a * 0.6, deep);
    fr.copy(S.W[i]);
    T.set(d * (Math.sin(a) * (w + pad) + x * S.arm) - S.J[i].x, y - S.J[i].y, cz + Math.cos(a) * (rz + pad) + S.J[0].z - S.J[i].z).applyQuaternion(fr).add(S.P[i]);
    return this.place(s, o);
  }
  // In front of the trunk for gestures. x: 1 is the edge of the trunk; y and z in arm lengths, as for mid.
  fore(s, x, y, z, o) {
    const S = this.fk(), d = sgn(s), k = clamp((S.belly - 0.3) / 0.45), L = Math.min(S.arm, S.torso * 1.15);
    const yy = y * L, at = S.J[B.armL].y + yy, [w, f] = S.row(at), half = Math.min(Math.max(w, S.shoulder * 0.8), S.shoulder * 1.3 + S.arm * 0.05);
    const front = Math.max(f, S.row(at - L * 0.15)[1], S.row(at + L * 0.1)[1]) + S.J[0].z - S.J[B.chest2].z;
    const xx = (x <= 1 ? x * half : half + (x - 1) * 0.32 * L * (1 - 0.4 * k));
    fr.copy(S.W[B.chest2]);
    T.set(d * xx, S.J[B.armL].y - S.J[B.chest2].y + yy, front + z * L * (1 - 0.4 * k)).applyQuaternion(fr).add(S.P[B.chest2]);
    return this.place(s, o);
  }
  // Bring the mouth to a point in model space: lean from the waist, then shift the body for the rest.
  // pitch: how far the face looks down in the end. Returns the body's shift in leg lengths.
  mouthTo(v, k, pitch = 0, roll = 0) {
    const S = this.S, P = this.P, L = S.leg, at = () => { this.fk(); return S.point(MT, B.head, 0, S.mouth.y, S.mouth.z); };
    this.still(1); P.q[0].identity(); this.dirty = true;
    const m0 = at().clone(), want = MW.copy(v).lerp(m0, 1 - k);
    const dz = want.z - m0.z, dy = want.y - m0.y, span = Math.max(0.1, m0.y - S.J[B.spine].y);
    // Bend as far as the drop and the reach ask for, within reason.
    const lean = clamp(Math.max(dz / span * 0.6, Math.sqrt(Math.max(0, -dy) / span * 1.2) * 0.6), 0, 0.5);
    this.turn(lean * 0.25).spine(lean * 0.75);
    this.look(pitch * k - lean, 0, roll * k);
    const m = at(), sx = (want.x - m.x) / L, sy = clamp((want.y - m.y) / L, -0.35, 0.12), sz = clamp((want.z - m.z) / L, -0.3, 0.9);
    this.move(sx, sy, sz);
    return [sx, sy, sz];
  }
  // In the body's ground frame, in leg lengths from the origin.
  at(s, x, y, z, o) { const L = this.S.leg; fr.identity(); T.set(x * sgn(s) * L, y * L, z * L); return this.place(s, o); }
  // In model metres.
  to(s, v, o) { fr.identity(); T.copy(v); return this.place(s, o); }
  pointAt(s, v) {
    const S = this.fk(), a = ARM[s][1]; fr.identity();
    const d = t1.subVectors(v, S.P[a]).normalize(); if (d.z < 0.2) { d.z = 0.2; d.normalize(); }
    T.copy(S.P[a]).addScaledVector(d, S.arm * 1.05);
    return this.place(s, { f: [d.x * sgn(s), d.y, d.z], n: [-0.5, -1, 0], g: 1, i: 0 });
  }
  both(fn) { fn('L', 1); fn('R', -1); return this; }

  place(s, o = {}) {
    const S = this.S, P = this.P, d = sgn(s), w = o.w ?? 1, [, a, , h] = ARM[s];
    if (w <= 0.001) return this;
    const dir = (out, v) => out.set(v[0] * d, v[1], v[2]).normalize().applyQuaternion(fr);
    if (o.e) dir(E, o.e); else dir(E, [0.6, -1, -0.35]);
    if (o.b) {
      // Aim a held prop: its +Z along b, its +Y (knuckles) toward k.
      const aim = o.level ? (out, v) => out.set(v[0] * d, v[1], v[2]).normalize() : dir;
      aim(N, o.b); aim(F, o.k || [0, 0, 1]); F.addScaledVector(N, -F.dot(N)); if (F.lengthSq() < 1e-6) F.set(0, 1, 0).addScaledVector(N, -N.y); F.normalize();
      // In the hand, prop +Z = (0.26 d, 0, 0.966) and prop +Y = (0.966 d, 0, -0.26).
      t1.copy(F).multiplyScalar(0.966).addScaledVector(N, 0.26); const z = BZ.copy(N).multiplyScalar(0.966).addScaledVector(F, -0.26);
      F.copy(t1); if (d > 0) N.crossVectors(F, z); else N.crossVectors(z, F);   // palm = -Y
      S.handRot(q2, s, F, N); T.addScaledVector(F, -S.palm);
    } else if (o.f) {
      dir(F, o.f); dir(N, o.n || [-1, 0, 0]); S.handRot(q2, s, F, N);
      T.addScaledVector(F, -S.palm);   // targets name the palm
    } else { t1.subVectors(T, S.P[a]).normalize(); T.addScaledVector(t1, -S.palm * 0.7); }
    // Lift the collarbone into high and forward reaches.
    t1.subVectors(T, S.P[a]).applyQuaternion(q3.copy(S.W[B.chest2]).invert()).divideScalar(S.arm);
    const up = clamp(t1.y) * 0.3 * w, fw = clamp(t1.z - 0.3) * 0.25 * w;
    if (up || fw) { P.add(ARM[s][0], 0, -fw * d, up * d); S.chain(P, ARM[s][0], 4); }
    S.reach(P, 'arm' + s, T, E, w);
    if (o.f || o.b) { q3.copy(S.W[h]).slerp(q2, w); S.world(P, h, q3); }
    else if (w > 0) P.q[h].slerp(q1.identity(), w * 0.8);
    if (o.g !== undefined) this.grip(s, o.g, o.i, w);
    this.touched |= d > 0 ? 1 : 2;
    return this;
  }
  grip(s, g, i = g, w = 1) { const k = s === 'L' ? 0 : 2, G = this.P.g; G[k] += (i - G[k]) * w; G[k + 1] += (g - G[k + 1]) * w; return this; }
  // Direct arm posing: raise (0 = T, -1.4 = down), swing forward, bend elbow.
  fkArm(s, raise, swing = 0, bend = 0.2, twist = 0) {
    const d = sgn(s), [, a, f, h] = ARM[s];
    this.P.q[a].setFromEuler(EUL.set(twist, -swing * d, raise * d, 'YZX'));
    this.P.set(f, 0, -bend * d, 0); this.P.q[h].identity(); this.dirty = true; return this;
  }

  // ---- legs
  // Ankle offset from its standing spot, in leg lengths, in the ground frame. o: { p: toe pitch, y: yaw, e: knee dir, w }
  foot(s, x = 0, y = 0, z = 0, o = {}) {
    const S = this.fk(), d = sgn(s), L = S.leg, [, , ft] = LEG[s], w = o.w ?? 1;
    T.set(S.J[ft].x + x * d * L, S.ankle + y * L, S.J[ft].z + z * L);
    const e = o.e || [0.15 + S.girth * 0.3, 0.1, 1]; E.set(e[0] * d, e[1], e[2]);
    S.reach(this.P, 'leg' + s, T, E, w);
    euler(q2, o.p || 0, (o.y ?? 0.12) * d, (o.r || 0) * d); q3.copy(S.W[ft]).slerp(q2, w); S.world(this.P, ft, q3);
    this.P.q[ft + 1].slerp(q1.identity(), w); S.chain(this.P, ft, 2);
    return this;
  }
  // Ankle relative to the hip joint, in leg lengths, in the pelvis frame.
  leg(s, x, y, z, o = {}) {
    const S = this.fk(), d = sgn(s), L = S.leg, [t, , ft] = LEG[s], w = o.w ?? 1; fr.copy(S.W[0]);
    T.set(x * d * L, y * L, z * L).applyQuaternion(fr).add(S.P[t]);
    const e = o.e || [0.1, 0.2, 1]; E.set(e[0] * d, e[1], e[2]).applyQuaternion(fr);
    S.reach(this.P, 'leg' + s, T, E, w);
    euler(q2, o.p ?? 0.3, (o.y ?? 0.1) * d, 0); this.P.q[ft].slerp(q2, w); this.P.q[ft + 1].slerp(q1.identity(), w);
    S.chain(this.P, ft, 2); return this;
  }
  // Lower the hips (leg lengths) while the feet stay where they are.
  dip(k, fwd = 0) {
    const S = this.fk(); DL.copy(S.P[B.footL]); DR.copy(S.P[B.footR]);
    this.move(0, -k, fwd); this.fk();
    S.reach(this.P, 'legL', DL, S.bend(E, 'legL').add(FWD), 1, true, true); S.reach(this.P, 'legR', DR, S.bend(E, 'legR').add(FWD), 1, true, true);
    return this;
  }
  // Cross-fade between two whole-body descriptions.
  between(k, a, b) {
    if (k <= 0) { a(); return this; } if (k >= 1) { b(); return this; }
    const P = this.P; this.P = PB.copy(P); this.dirty = true; b();
    this.P = P; this.dirty = true; a(); P.blend(PB, k); this.dirty = true; return this;
  }
  // Feet on the floor in front of a seated pelvis, whatever its tilt.
  floor(s, x, z, o) { return this.foot(s, x, (this.c?.seat || 0) / this.S.leg, z, o); }
  stand(wide = 0, fwd = 0) { this.foot('L', wide, 0, fwd); this.foot('R', wide, 0, -fwd); return this; }
}
const MT = V3(), MW = V3(), BZ = V3(), EUL = new THREE.Euler(), DL = V3(), DR = V3(), FWD = new THREE.Vector3(0, 0, 0.6), PB = new Pose();
