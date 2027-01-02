// Carries performed motion onto bodies of other proportions. Rotations alone put a hand that touched
// the performer's mouth somewhere in an ogre's cheek. Here each hand keeps its relation to the head,
// the trunk and the other hand.
import * as THREE from '../vendor/three.module.min.js';
import { B, ARM, Pose, Skeleton, sample } from './pose.js';
import { clamp, sm, mix } from './poser.js';

export const FIT = {
  headNear: 1.9, headFar: 3.0,       // in head radii from the head's centre
  pairNear: 0.3, pairFar: 0.75,      // in arm lengths between the wrists
  trunkNear: 0.12, trunkFar: 0.4,    // in arm lengths off the trunk
  bend: 0.5,                        // share of deep forward bends given up by deep bodies
  spread: 0.12,                      // how far heavy bodies carry their arms out
};

// The performer's body, matching REF in tests/shrek/anim/sources.py.
const J = { hips: [0, .96, 0], spine: [0, 1.07, 0], chest: [0, 1.22, 0], chest2: [0, 1.36, 0], neck: [0, 1.51, 0], head: [0, 1.6, 0], eyeL: [.03, 1.71, .08] };
for (const [s, k] of [['L', 1], ['R', -1]]) Object.assign(J, { ['clav' + s]: [.03 * k, 1.45, 0], ['arm' + s]: [.19 * k, 1.45, 0], ['fore' + s]: [.47 * k, 1.45, 0], ['hand' + s]: [.72 * k, 1.45, 0],
  ['thigh' + s]: [.1 * k, .92, 0], ['shin' + s]: [.1 * k, .5, 0], ['foot' + s]: [.1 * k, .09, 0], ['toe' + s]: [.1 * k, .02, .12] });
export const REF = new Skeleton(J, { girth: 0.1, body: { belly: [0.16, 0.11], head: 0.115, mouth: [0, 0.03, 0.1] } });
REF.headC.set(0, 0.09, 0.01);
const RW = 0.16, RF = 0.12, RB = 0.1;

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const R0 = new Pose(), a = V(), b = V(), c = V(), d = V(), e = V(), f = V(), g = V(), pole = V(), qi = Q(), qj = Q();
const T = [V(), V()], mid = V(), rmid = V();

// How unlike the performer this body is.
export function unlike(S) {
  if (S.odd === undefined) S.odd = clamp(Math.max(S.broad, S.chibi, (S.belly - 0.3) / 0.3, (S.headR / S.arm - 0.24) / 0.12, Math.abs(S.shoulder / S.arm - 0.36) / 0.15, (S.girth - 0.3) / 0.5));
  return S.odd;
}

// Soften deep bends on deep bodies. Call before fk.
export function ease(S, P) {
  // Big heads carry less of the performer's nodding and tilting.
  if (S.chibi > 0) for (let i = 4; i < 6; i++) P.q[i].slerp(qi.identity(), 0.35 * S.chibi);
  const k = clamp((S.belly - 0.4) / 0.3) * FIT.bend; if (k <= 0) return;
  for (let i = 1; i < 4; i++) { const q = P.q[i]; if (q.x * q.w > 0) q.slerp(qi.identity(), k); }
}

// Point in the frame of bone i, as bind-space coordinates.
const toBind = (K, i, p, out) => out.subVectors(p, K.P[i]).applyQuaternion(qi.copy(K.W[i]).invert()).add(K.J[i]);
const fromBind = (K, i, p, out) => out.subVectors(p, K.J[i]).applyQuaternion(K.W[i]).add(K.P[i]);

// o: { head, pair, trunk } scale each influence (default 1); 0 turns one off.
export function fitHands(S, P, clip, t, o = {}) {
  const odd = unlike(S), all = o.w ?? 1, body = o.always ? 1 : sm(0.05, 0.5, odd), w = all;
  if (w < 0.02) return P;
  REF.fk(sample(null, clip, t, R0, REF), 0, 14); S.fk(P, 0, 14);
  const k = S.arm / REF.arm, kh = S.headR / REF.headR;
  REF.point(a, B.head, 0, REF.headC.y, REF.headC.z); S.point(b, B.head, 0, S.headC.y, S.headC.z);
  const L = REF.P[B.handL], Rr = REF.P[B.handR];
  const wp = (1 - sm(FIT.pairNear, FIT.pairFar, L.distanceTo(Rr) / REF.arm)) * (o.pair ?? 1) * body;
  if (wp > 0) {
    // Where the pair sits: between the shoulders, scaled, and clear of the belly.
    rmid.addVectors(L, Rr).multiplyScalar(0.5);
    toBind(REF, B.chest2, rmid, c);
    const y = mix(S.hipY, S.J[B.armL].y, (c.y - REF.hipY) / (J.armL[1] - REF.hipY));
    const front = S.row(y)[1] + S.J[0].z, z0 = S.J[B.armL].z;
    d.set(c.x * k, y + (c.y > J.armL[1] ? (c.y - J.armL[1]) * (k - (S.J[B.armL].y - S.hipY) / (J.armL[1] - REF.hipY)) : 0), Math.max(z0 + c.z * k, c.z > 0 ? front + Math.max(0.08, (c.z - RF) / REF.arm) * S.arm * 0.8 + S.arm * 0.1 : -1e9));
    if (c.z <= 0) d.z = z0 + c.z * k;
    fromBind(S, B.chest2, d, mid);
  }
  for (let i = 0; i < 2; i++) {
    const s = i ? 'R' : 'L', sg = i ? -1 : 1, [, sh, , hd] = ARM[s], R = REF.P[hd], out = T[i].copy(S.P[hd]);
    // Carry heavy arms a little out from the body.
    if (S.girth > 0.4 && body > 0) { c.subVectors(out, S.P[sh]); const low = clamp(-c.y / S.arm); out.x += sg * FIT.spread * S.arm * S.girth * low; }
    // trunk
    toBind(REF, B.chest, R, c);
    const h = (c.y - REF.hipY) / (J.armL[1] - REF.hipY);
    if (h > -0.35 && h < 1.05 && (o.trunk ?? 1) > 0) {
      const cz = (RF - RB) / 2, rz = (RF + RB) / 2, ex = c.x / RW, ez = (c.z - cz) / rz, r = Math.hypot(ex, ez) || 1e-3;
      const gap = (r - 1) * Math.hypot(c.x, c.z - cz) / r / REF.arm;
      const wt = (1 - sm(FIT.trunkNear, FIT.trunkFar, gap)) * sm(-0.35, -0.1, h) * (1 - sm(0.85, 1.05, h)) * (o.trunk ?? 1) * body;
      if (wt > 0) {
        const y = mix(S.hipY, S.J[B.armL].y, h), [tw, tf, tb] = S.row(y), pad = Math.max(gap, 0.04) * S.arm + S.armR * 0.5;
        let ang = Math.atan2(ex * sg, ez);
        const deep = clamp((S.belly - 0.35) / 0.35); if (deep > 0 && ang < 1.2 && ang > -0.3) ang = mix(ang, 0.4 + ang * 0.6, deep * 0.8);
        const bi = h < 0.3 ? 0 : h < 0.65 ? B.chest : B.chest2;
        d.set(sg * Math.sin(ang) * (tw + pad), y, S.J[0].z + (tf + tb) / 2 + Math.cos(ang) * ((tf - tb) / 2 + pad));
        out.lerp(fromBind(S, bi, d, e), wt);
      }
    }
    // pair
    if (wp > 0) out.lerp(e.subVectors(R, rmid).multiplyScalar(k * mix(1, 1.3, S.broad)).add(mid), wp);
    // head
    const dist = R.distanceTo(a) / REF.headR, wh = (1 - sm(FIT.headNear, FIT.headFar, dist)) * (o.head ?? 1);
    if (wh > 0) {
      // Map through the mouth in front and the skull elsewhere, measuring from the palm.
      qi.copy(REF.W[B.head]).invert();
      f.set(sg * REF.palm * 1.3, 0, 0).applyQuaternion(REF.W[hd]).add(R).sub(REF.P[B.head]).applyQuaternion(qi);
      const front = sm(0.2, 0.8, f.z / REF.headR) * (1 - sm(0.4, 1.0, f.y / REF.headR));
      c.subVectors(f, REF.headC); const rr = c.length() / REF.headR;
      c.multiplyScalar(kh * Math.max(1, (1.05 + S.armR / S.headR * 0.4) / Math.max(rr, 0.3))).add(S.headC);
      d.subVectors(f, REF.mouth).multiplyScalar(mix(k, kh, 0.6)); d.y -= (o.low ?? 0) * S.headR; d.z += S.armR * 0.3 * S.girth; d.add(S.mouth);
      c.lerp(d, front);
      g.set(sg * S.palm * 1.3, 0, 0).applyQuaternion(S.W[hd]);
      e.copy(c).applyQuaternion(S.W[B.head]).add(S.P[B.head]).sub(g);
      out.lerp(e, wh);
    }
    if (S.girth > 0.3 && body > 0 && o.trunk !== 0) S.clear(out, S.arm * 0.08);
  }
  for (let i = 0; i < 2; i++) {
    const s = i ? 'R' : 'L', [, sh, , hd] = ARM[s];
    if (T[i].distanceToSquared(S.P[hd]) < 1e-6 * S.arm * S.arm) continue;
    // Out of reach of a big head: lift the shoulder toward it.
    const over = T[i].distanceTo(S.P[sh]) / S.arm - 0.95;
    if (over > 0) { const up = clamp((T[i].y - S.P[sh].y) / S.arm, 0, 1); P.add(ARM[s][0], 0, 0, (i ? -1 : 1) * clamp(over * 1.5, 0, 0.3) * up * w); S.chain(P, ARM[s][0], 4); }
    S.bend(pole, 'arm' + s); pole.x += (i ? -0.25 : 0.25) * S.girth; pole.y -= 0.1;
    S.reach(P, 'arm' + s, T[i], pole, w, true, true);
  }
  return P;
}
