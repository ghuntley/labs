// The vocabulary clips are authored in. Lengths are metres on a 1.8 m figure and scale to the body;
// sideways values for a limb are positive outward, so the same numbers serve left and right.
import { B, SIDE, NF, clamp, mix, smooth, qrot, qeuler, qmul, qfrom, qlerp, qbasis, qinvrot } from './rig.js';

export const L = 0, R = 1;
// thumb, index, middle, pinky, spread
export const GRIP = {
  relax: [0.25, 0.25, 0.35, 0.45, 0.05], open: [0.05, 0.05, 0.05, 0.08, 0.5], flat: [0.2, 0.02, 0.02, 0.02, -0.1], spread: [-0.1, 0, 0, 0.03, 1.2],
  fist: [0.85, 1, 1, 1, 0], hold: [0.55, 0.62, 0.68, 0.72, 0], loose: [0.4, 0.45, 0.5, 0.55, 0.05], cup: [0.2, 0.3, 0.32, 0.35, -0.1],
  point: [0.75, 0, 1, 1, 0], thumb: [-0.35, 1, 1, 1, 0.6], pinch: [0.6, 0.5, 0.55, 0.6, 0], horns: [0.7, 0, 1, 0, 0.6], claw: [0.3, 0.5, 0.5, 0.55, 0.9],
  trigger: [0.6, 0.35, 0.85, 0.9, 0], two: [0.7, 0.05, 0.9, 0.95, 0.3], pen: [0.55, 0.45, 0.7, 0.8, 0], keys: [0.3, 0.35, 0.35, 0.4, 0.6],
};

export const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
export const out3 = u => 1 - (1 - clamp(u, 0, 1)) ** 3;
export const in3 = u => clamp(u, 0, 1) ** 3;
// Rises over [a,b], holds, falls over [c,d].
export const env = (u, a, b, c, d) => smooth(a, b, u) * (1 - smooth(c, d, u));
// A quick strike peaking at `at`.
export const hit = (u, at, pre = 0.15, post = 0.4) => (u < at ? in3((u - at + pre) / pre) : 1 - ease((u - at) / post));
export const pulse = (u, at, w) => Math.exp(-(((u - at) / w) ** 2));
// Piecewise curve through [t0, v0, t1, v1, ...].
export function keys(u, k) {
  if (u <= k[0]) return k[1];
  for (let i = 2; i < k.length; i += 2) if (u <= k[i]) return mix(k[i - 1], k[i + 1], ease((u - k[i - 2]) / (k[i] - k[i - 2])));
  return k[k.length - 1];
}
export const sin = Math.sin, cos = Math.cos, TAU = Math.PI * 2;
export const osc = (t, hz, ph = 0) => Math.sin((t * hz + ph) * TAU);

const P = new Float32Array(3), D = new Float32Array(3), N = new Float32Array(3), Q = new Float32Array(3), T = new Float32Array(4), feet = new Float32Array(6), fq = new Float32Array(8);

export class Poser {
  constructor(rig) {
    this.rig = rig; this.F = rig.F; this.k = rig.F.k;
    const F = this.F, J = F.J;
    // extra depth of a broad body compared with the one clips were authored on
    this.deep = Math.max(-0.03, F.front / F.k - 0.17); this.gut = Math.max(-0.03, F.belly / F.k - 0.16); this.wide = Math.max(0, F.waist / F.k - 0.18);
    this.backD = Math.max(-0.03, F.back / F.k - 0.14);
    this.shY = J[B.upperArmL * 3 + 1]; this.shZ = J[B.upperArmL * 3 + 2];
    this.reset();
  }
  reset() { this.t = 0; this.u = 0; this.w = 1; this.face = null; this.faceW = 0; this.look = 1; this.busy = 0; this.seat = 0.45; this.planted = false; this.free = false; this.prop = null; this.propW = 0; this.hand = R; this.item = null; this.air = false; this.moving = false; this.planted = false; if (this.used) this.used[0] = this.used[1] = 0; else this.used = [0, 0]; if (this.poles) this.poles[0] = this.poles[1] = null; }

  // ------------------------------------------------------------ body
  // Bend the spine: forward, turn left, tilt left.
  spine(fwd = 0, turn = 0, tilt = 0) {
    const r = this.rig;
    r.bend(B.spine, fwd * 0.3, turn * 0.3, -tilt * 0.3, B.hips);
    r.bend(B.chest, fwd * 0.35, turn * 0.35, -tilt * 0.35, B.spine);
    r.bend(B.upperChest, fwd * 0.35, turn * 0.35, -tilt * 0.35, B.chest);
  }
  // Tip the head: down, turn left, tilt left.
  head(down = 0, turn = 0, tilt = 0) {
    const r = this.rig;
    r.bend(B.neck, down * 0.4, turn * 0.4, -tilt * 0.4, B.upperChest);
    r.bend(B.head, down * 0.6, turn * 0.6, -tilt * 0.6, B.neck);
  }
  // Raise and bring forward the shoulders.
  shrug(up = 0, fwd = 0, s = -1) {
    for (let i = 0; i < 2; i++) if (s < 0 || s === i) { const S = SIDE[i]; this.rig.bend(S.shoulder, 0, -S.sg * fwd, S.sg * up, B.upperChest); }
  }
  // Swing a whole arm from the shoulder: forward, outward, twist.
  arm(s, fwd = 0, out = 0, twist = 0) {
    const S = SIDE[s];
    this.rig.bend(S.arm, -fwd, 0, S.sg * out, B.upperChest);
    if (twist) this.rig.twist(S.arm, twist, 0, 0);
  }
  elbow(s, a) { const S = SIDE[s]; this.rig.twist(S.fore, 0, -S.sg * a, 0); }
  // Wrist: flex toward the palm, roll.
  wrist(s, flex = 0, roll = 0, side = 0) { const S = SIDE[s]; this.rig.twist(S.hand, roll, -S.sg * side, -S.sg * flex); }
  leg(s, fwd = 0, out = 0, knee = 0) { const S = SIDE[s]; this.rig.bend(S.thigh, -fwd, 0, S.sg * out, B.hips); if (knee) this.rig.twist(S.shin, knee, 0, 0); }

  // Remember where the feet are so that the hips can move over them.
  plant() {
    const r = this.rig;
    for (let s = 0; s < 2; s++) { const f = SIDE[s].foot; for (let i = 0; i < 3; i++) feet[s * 3 + i] = r.wp[f * 3 + i]; for (let i = 0; i < 4; i++) fq[s * 4 + i] = r.wq[f * 4 + i]; }
    this.planted = true;
  }
  // Shift the hips (left, up, forward), keeping the feet where they are.
  hips(x = 0, y = 0, z = 0, fwd = 0, turn = 0, tilt = 0) {
    const r = this.rig, k = this.k;
    if (!this.planted) this.plant();
    r.wp[0] += x * k; r.wp[1] += y * k; r.wp[2] += z * k;
    if (fwd || turn || tilt) r.bend(B.hips, fwd, turn, -tilt); else r.fk(0, 22);
  }
  // Put a foot somewhere in figure space.
  foot(s, x, y, z, yaw = 0, pitch = 0, w = 1, pole) {
    const r = this.rig, S = SIDE[s], k = this.k;
    if (this.planted && w >= 1) { feet[s * 3] = S.sg * x * k; feet[s * 3 + 1] = y * k + this.F.ankle; feet[s * 3 + 2] = z * k; qeuler(fq, s * 4, pitch, S.sg * yaw, 0); this.poles ||= [null, null]; this.poles[s] = pole || null; return; }
    this.solveLeg(s, S.sg * x * k, y * k + this.F.ankle, z * k, pole, w);
    qeuler(T, 0, pitch, S.sg * yaw, 0); if (w < 1) qlerp(T, 0, r.wq, S.foot * 4, T, 0, w); r.setWorld(S.foot, T);
  }
  step(s, x, y, z) { if (!this.planted) this.plant(); const k = this.k; feet[s * 3] += SIDE[s].sg * x * k; feet[s * 3 + 1] += y * k; feet[s * 3 + 2] += z * k; }
  solveLeg(s, x, y, z, pole, w = 1) {
    const S = SIDE[s], p = pole || KNEE;
    this.rig.reachLeg(s, x, y, z, S.sg * p[0], p[1], p[2], w);
  }
  // Finish hip and foot edits.
  settle() {
    if (!this.planted) return;
    const r = this.rig; this.planted = false;
    for (let s = 0; s < 2; s++) {
      const S = SIDE[s], p = this.poles?.[s];
      if (p) { this.solveLeg(s, feet[s * 3], feet[s * 3 + 1], feet[s * 3 + 2], p); r.setWorld(S.foot, fq, s * 4); this.poles[s] = null; }
      else { r.setWorld(S.foot, fq, s * 4); r.nudge(s, true, feet[s * 3], feet[s * 3 + 1], feet[s * 3 + 2]); }
    }
  }
  // Place the whole body: hips at a point, turned by the given angles.
  root(x, y, z, fwd = 0, turn = 0, tilt = 0) {
    const r = this.rig, k = this.k;
    r.wp[0] = x * k; r.wp[1] = y; r.wp[2] = z * k; qeuler(r.q, 0, fwd, turn, -tilt); r.fk(0, 22);
  }
  // Straighten the spine and limbs to a neutral stand before building a pose from nothing.
  neutral(armDown = 1.3) {
    const r = this.rig; for (let i = 1; i < 22; i++) { r.q[i * 4] = r.q[i * 4 + 1] = r.q[i * 4 + 2] = 0; r.q[i * 4 + 3] = 1; }
    for (const S of SIDE) { qeuler(r.q, S.arm * 4, 0, 0, -S.sg * armDown); qeuler(r.q, S.fore * 4, 0, -S.sg * 0.2, 0); }
    r.fk(0, 22);
  }

  // ------------------------------------------------------------ hands
  // Frames: 'c' chest (origin between the shoulders), 'h' head (origin between the eyes), 'p' pelvis, 'w' figure space.
  point(o, fr, s, x, y, z) {
    const r = this.rig, F = this.F, k = this.k, sg = s < 0 ? 1 : SIDE[s].sg; x *= sg;
    if (fr === 'w') { o[0] = x * k; o[1] = y * k; o[2] = z * k; return o; }
    if (fr === 'm') { o[0] = x; o[1] = y; o[2] = z; return o; }
    if (fr === 'h') { const hk = (F.head?.k || k); return r.at(o, B.head, x * hk, F.eye[1] + y * hk, F.eye[2] + z * hk); }
    if (fr === 'p') { const g = z > 0 ? this.gut * smooth(0, 0.15, z) : -this.backD * smooth(0, 0.1, -z); return r.at(o, B.hips, (x + Math.sign(x) * this.wide * smooth(0.05, 0.2, Math.abs(x))) * k, F.hip + y * k, (z + g) * k); }
    // chest
    const g = z > 0 ? mix(this.deep, this.gut, smooth(-0.1, -0.4, y)) * smooth(0.02, 0.16, z) : -this.backD * smooth(0, 0.1, -z);
    return r.at(o, B.upperChest, (x + Math.sign(x) * this.wide * 0.6 * smooth(0.05, 0.2, Math.abs(x))) * k, this.shY + y * k, this.shZ + (z + g) * k);
  }
  vec(o, fr, s, v) {
    const sg = s < 0 ? 1 : SIDE[s].sg, b = fr === 'h' ? B.head : fr === 'p' ? B.hips : fr === 'c' ? B.upperChest : -1;
    if (b < 0) { o[0] = v[0] * sg; o[1] = v[1]; o[2] = v[2]; return o; }
    return qrot(o, 0, this.rig.wq, b * 4, v[0] * sg, v[1], v[2]);
  }
  // Bring the palm of hand s to a point. o: { f: finger direction, n: palm normal, e: elbow direction, g: grip, w, wrist }
  reach(s, fr, x, y, z, o = NONE) {
    const w = (o.w ?? 1) * this.w; if (w <= 0.001) return;
    if (this.planted) this.settle();
    const r = this.rig, S = SIDE[s];
    this.point(P, fr, s, x, y, z);
    this.solveHand(s, fr, P[0], P[1], P[2], o, w);
  }
  solveHand(s, fr, x, y, z, o, w) {
    const r = this.rig, S = SIDE[s], F = this.F;
    const of = o.of || fr;
    let tx = x, ty = y, tz = z;
    const aimed = o.f && o.n;
    if (aimed) {
      this.vec(D, of, s, o.f); this.vec(N, of, s, o.n);
      if (!o.wrist) { // back off from the palm to the wrist
        let l = Math.hypot(D[0], D[1], D[2]) || 1; const fx = D[0] / l, fy = D[1] / l, fz = D[2] / l;
        const d = N[0] * fx + N[1] * fy + N[2] * fz; let nx = N[0] - fx * d, ny = N[1] - fy * d, nz = N[2] - fz * d; l = Math.hypot(nx, ny, nz) || 1;
        tx -= fx * F.palm + (nx / l) * 0.025 * F.k; ty -= fy * F.palm + (ny / l) * 0.025 * F.k; tz -= fz * F.palm + (nz / l) * 0.025 * F.k;
      }
    } else if (!o.wrist) {
      const a = S.arm * 3; let dx = x - r.wp[a], dy = y - r.wp[a + 1], dz = z - r.wp[a + 2]; const l = Math.hypot(dx, dy, dz) || 1;
      tx -= (dx / l) * F.palm * 0.8; ty -= (dy / l) * F.palm * 0.8; tz -= (dz / l) * F.palm * 0.8;
    }
    this.vec(Q, o.ef || (fr === 'w' || fr === 'm' ? 'w' : 'c'), s, o.e || ELBOW);
    // let the shoulder follow a long reach
    const a = S.arm * 3, far = Math.hypot(tx - r.wp[a], ty - r.wp[a + 1], tz - r.wp[a + 2]) / (F.arm + F.fore);
    const lift = smooth(0.85, 1.15, far) * 0.12 * w;
    if (lift > 0.001) { qinvrot(Q2, 0, r.wq, B.upperChest * 4, tx - r.wp[a], ty - r.wp[a + 1], tz - r.wp[a + 2]); const l = Math.hypot(Q2[0], Q2[1], Q2[2]) || 1; this.shrug((Q2[1] / l) * lift * 1.5, (Q2[2] / l) * lift * 1.5, s); }
    // relax the wrist before solving so that an unaimed hand continues the forearm
    if (!aimed) qlerp(r.q, S.hand * 4, r.q, S.hand * 4, I4, 0, w * 0.8);
    if (aimed) {
      r.reachArm(s, tx, ty, tz, Q[0], Q[1], Q[2], w);
      r.aimHand(s, D[0], D[1], D[2], N[0], N[1], N[2], w);
    } else {
      r.reachArm(s, tx, ty, tz, Q[0], Q[1], Q[2], w);
      qlerp(r.q, S.hand * 4, r.q, S.hand * 4, I4, 0, w); r.chain(S.hand);
    }
    if (o.g) this.grip(s, o.g, w, true);
    if (w > 0.3) this.busy |= 1 << s;
    if (w > this.used[s]) this.used[s] = w;
  }
  // Both hands, mirrored.
  both(fr, x, y, z, o) { this.reach(L, fr, x, y, z, o); this.reach(R, fr, x, y, z, o); }
  grip(s, g, w = 1, raw = false) {
    const G = typeof g === 'string' ? GRIP[g] : g, f = this.rig.pose.f, k = raw ? w : w * this.w;
    for (let i = 0; i < NF; i++) f[s * NF + i] += (G[i] - f[s * NF + i]) * k;
  }
  // A hand on a point given in rest space and carried by a bone (x unmirrored, metres).
  on(s, bone, x, y, z, o = NONE) {
    const w = (o.w ?? 1) * this.w; if (w <= 0.001) return;
    if (this.planted) this.settle();
    this.rig.at(P, bone, x, y, z); this.solveHand(s, 'c', P[0], P[1], P[2], o, w);
  }
  // A hand at a point in figure space, in metres (x unmirrored).
  to(s, x, y, z, o = NONE) {
    const w = (o.w ?? 1) * this.w; if (w <= 0.001) return;
    if (this.planted) this.settle();
    this.solveHand(s, 'w', x, y, z, o, w);
  }
  // Height of the hips and their forward offset, in authored units.
  get hipY() { return this.rig.wp[1]; }
  get hipZ() { return this.rig.wp[2]; }
  // Move a hand from where it is, in figure space.
  move(s, x, y, z) { const S = SIDE[s], p = this.rig.wp, h = S.hand * 3, k = this.k * this.w; this.rig.nudge(s, false, p[h] + S.sg * x * k, p[h + 1] + y * k, p[h + 2] + z * k); }
  // Where a hand's palm is now, in figure space (unmirrored).
  palm(s, o = [0, 0, 0]) { return this.rig.grip(o, s); }
  emote(face, w = 1) { if (w * this.w > this.faceW) { this.face = face; this.faceW = Math.min(1, w * this.w); } }
}
const NONE = {}, KNEE = [0.15, 0, 1], ELBOW = [0.5, -1, -0.35], I4 = new Float32Array([0, 0, 0, 1]), Q2 = new Float32Array(3);
