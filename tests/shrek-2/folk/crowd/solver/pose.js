// Authoring poses in terms that fit any body.
// Sides: 1 (or 'l') is the character's left, -1 (or 'r') the right.
// Arm targets are in arm lengths; foot targets and hip offsets in leg lengths.
// Angles: bend/nod/pitch + forward, twist/turn/yaw + toward the left, lean/tilt/roll + toward the left.
import { clamp, lerp } from '../../../../../games/shrek-2/core/math.js';
import { C, A, G, SIZE, ARM0, ARMN, LEG0, LEGN, armAt, legAt } from './body.js';

const side = s => (s === 'l' ? 1 : s === 'r' ? -1 : s);

export class Pose {
  constructor(B, v) { this.B = B; this.v = v || new Float32Array(SIZE); this.c = null; }
  copy(o) { this.v.set(o.v || o); return this; }
  get(n) { return this.v[C[n]]; }
  set(n, x) { this.v[C[n]] = x; return this; }
  add(n, x) { this.v[C[n]] += x; return this; }

  // Relaxed standing pose.
  rest() {
    const v = this.v, B = this.B; v.fill(0);
    v[C.look] = 1; v[C.plant] = 1; v[C.level] = 1;
    for (const s of [1, -1]) { this.hang(s); this.foot(s, 0.02, 0, 0); this.v[legAt(s) + G.yaw] = 0.12 * s; }
    return this;
  }

  // ------------------------------------------------------------ trunk
  // Hip offset in leg lengths: left, up, forward.
  move(x = 0, y = 0, z = 0) { const L = this.B.leg, v = this.v; v[C.hx] = x * L; v[C.hy] = y * L; v[C.hz] = z * L; return this; }
  shift(x = 0, y = 0, z = 0) { const L = this.B.leg, v = this.v; v[C.hx] += x * L; v[C.hy] += y * L; v[C.hz] += z * L; return this; }
  // Absolute hip position in metres.
  hips(x, y, z) { const h = this.B.hip, v = this.v; v[C.hx] = x - h.x; v[C.hy] = y - h.y; v[C.hz] = z - h.z; return this; }
  drop(f) { this.v[C.hy] = -f * this.B.leg; return this; }
  rot(pitch = 0, yaw = 0, roll = 0) { const v = this.v; v[C.pitch] = pitch; v[C.yaw] = yaw; v[C.roll] = roll; return this; }
  spine(bend = 0, twist = 0, lean = 0) { const v = this.v; v[C.bend] = bend; v[C.twist] = twist; v[C.lean] = lean; return this; }
  bend(x) { this.v[C.bend] += x; return this; }
  twist(x) { this.v[C.twist] += x; return this; }
  lean(x) { this.v[C.lean] += x; return this; }
  head(nod = 0, turn = 0, tilt = 0) { const v = this.v; v[C.nod] = nod; v[C.turn] = turn; v[C.tilt] = tilt; return this; }
  nod(x) { this.v[C.nod] += x; return this; }
  turn(x) { this.v[C.turn] += x; return this; }
  tilt(x) { this.v[C.tilt] += x; return this; }
  pelvis(pitch = 0, twist = 0, tilt = 0) { const v = this.v; v[C.hipPitch] = pitch; v[C.hipTwist] = twist; v[C.hipTilt] = tilt; return this; }
  shrug(x, y = x) { this.v[C.shL] = x; this.v[C.shR] = y; return this; }
  hunch(x) { this.v[C.fwdL] = this.v[C.fwdR] = x; return this; }
  jaw(x) { this.v[C.jaw] = x; return this; }
  look(x) { this.v[C.look] = x; return this; }
  squash(x) { this.v[C.squash] = x; return this; }
  // Turn the whole body about the vertical through the origin, carrying planted feet along.
  spin(a) {
    const v = this.v, c = Math.cos(a), s = Math.sin(a), r = i => { const x = v[i], z = v[i + 2]; v[i] = x * c + z * s; v[i + 2] = -x * s + z * c; };
    v[C.yaw] += a; r(C.hx);
    for (let k = 0; k < 2; k++) { const g = LEG0 + k * LEGN; if (v[g + G.free] < 0.5) { r(g + G.x); r(g + G.kx); v[g + G.yaw] += a; } }
    return this;
  }

  // ------------------------------------------------------------ arms
  // Wrist in rest-space metres.
  hand(s, x, y, z) { const a = armAt(side(s)), v = this.v; v[a + A.x] = x; v[a + A.y] = y; v[a + A.z] = z; v[a + A.ww] = 0; v[a + A.hw] = 0; return this; }
  // From the shoulder: outward, up, forward.
  arm(s, out, up, fwd) { s = side(s); const B = this.B, L = B.arm; return this.hand(s, s * (B.sh.x + out * L), B.sh.y + up * L, B.sh.z + fwd * L); }
  arms(out, up, fwd) { return this.arm(1, out, up, fwd).arm(-1, out, up, fwd); }
  // From the middle of the chest: x in shoulder half-widths toward this arm's side (negative crosses over),
  // y from shoulder height, z in front of the body's surface.
  mid(s, x, y, z) {
    s = side(s); const B = this.B, L = B.arm, Y = B.sh.y + y * L;
    return this.hand(s, s * x * B.sh.x, Y, B.frontAt(Math.min(Y, B.sh.y)) + B.armR * 0.6 + z * L);
  }
  mids(x, y, z) { return this.mid(1, x, y, z).mid(-1, x, y, z); }
  // Beside the mouth, in head radii: x outward, y up, z forward.
  face(s, x, y, z) { s = side(s); const B = this.B, r = B.headR; this.hand(s, s * x * r, B.mouth.y + y * r, B.mouth.z + z * r); this.v[armAt(s) + A.hw] = 1; return this; }
  // Put the palm at a rest-space point, with the fingers and palm facing given directions (outward, up, forward).
  palmAt(s, x, y, z, fo, fu, ff, no, nu, nf) {
    s = side(s); const l = Math.hypot(fo, fu, ff) || 1, k = this.B.palm / l;
    this.hand(s, x - s * fo * k, y - fu * k, z - ff * k); return this.aim(s, fo, fu, ff, no, nu, nf);
  }
  // Palm at the mouth, offset in head radii.
  atMouth(s, x, y, z, fo = -0.3, fu = 1, ff = -0.2, no = 0, nu = 0, nf = -1) {
    s = side(s); const B = this.B, r = B.headR;
    this.palmAt(s, s * x * r, B.mouth.y + y * r, B.mouth.z + z * r + B.armR * 0.5, fo, fu, ff, no, nu, nf); this.v[armAt(s) + A.hw] = 1; return this.elbow(s, 0.5, -1, 0.2);
  }
  // On the side of the waist.
  akimbo(s, k = 1) {
    s = side(s); const B = this.B, y = lerp(B.hip.y, B.sh.y, 0.3), [w, f, b] = B.girth(y);
    this.hand(s, s * (w + B.armR * 0.9), y, (f - b) * 0.3); this.elbow(s, 1, 0.1, -0.5);
    return this.aim(s, -0.3, -0.6, 0.7, -1, 0, 0, k).grip(s, 0.5);
  }
  // Resting on the belly.
  belly(s, x = 0.5, y = 0.35) { s = side(s); const B = this.B, Y = lerp(B.hip.y, B.sh.y, y), [w, f] = B.girth(Y); return this.hand(s, s * x * w, Y, f * (1 - 0.35 * x * x) + B.armR * 0.7); }
  // On the chest.
  heart(s, x = 0.3) { return this.belly(s, x, 0.78); }
  hang(s, swing = 0, out = 0) {
    s = side(s); const B = this.B, o = B.hangOut + out, d = Math.sqrt(Math.max(0.2, 0.93 * 0.93 - o * o - swing * swing));
    this.arm(s, o, -d, swing + 0.04); this.elbow(s, 0.35, 0, -1); this.loose(s); return this.grip(s, 0.3);
  }
  hangs(swing = 0, out = 0) { return this.hang(1, swing, out).hang(-1, swing, out); }
  nudge(s, out, up, fwd) { s = side(s); const a = armAt(s), L = this.B.arm, v = this.v; v[a] += s * out * L; v[a + 1] += up * L; v[a + 2] += fwd * L; return this; }
  // Where the elbow points.
  elbow(s, out, up, fwd) { s = side(s); const a = armAt(s) + A.px, v = this.v; v[a] = s * out; v[a + 1] = up; v[a + 2] = fwd; return this; }
  elbows(out, up, fwd) { return this.elbow(1, out, up, fwd).elbow(-1, out, up, fwd); }
  // Orient the hand: finger direction then palm normal, each outward, up, forward.
  aim(s, fo, fu, ff, no, nu, nf, w = 1) {
    s = side(s); const a = armAt(s), v = this.v;
    v[a + A.fx] = s * fo; v[a + A.fy] = fu; v[a + A.fz] = ff; v[a + A.nx] = s * no; v[a + A.ny] = nu; v[a + A.nz] = nf; v[a + A.ow] = w; v[a + A.free] = 0; return this;
  }
  aims(fo, fu, ff, no, nu, nf, w = 1) { return this.aim(1, fo, fu, ff, no, nu, nf, w).aim(-1, fo, fu, ff, no, nu, nf, w); }
  // Point a held blade (leaving the fist on the thumb side) along a direction, with the knuckles toward another.
  blade(s, bo, bu, bf, fo = 0, fu = -0.3, ff = 1) {
    // In outward terms the palm faces fingers × thumb.
    const no = fu * bf - ff * bu, nu = ff * bo - fo * bf, nf = fo * bu - fu * bo;
    return this.aim(s, fo, fu, ff, no, nu, nf);
  }
  // Point a held blade in the body's upright frame (x left, y up, z forward), ignoring the spine.
  edge(s, x, y, z, fx = x, fy = y - 0.8, fz = z + 0.2) {
    s = side(s); const a = armAt(s), v = this.v;
    // In this mode the palm channels carry the blade's direction.
    v[a + A.fx] = fx; v[a + A.fy] = fy; v[a + A.fz] = fz; v[a + A.nx] = x; v[a + A.ny] = y; v[a + A.nz] = z;
    v[a + A.ow] = 1; v[a + A.free] = 1; return this;
  }
  // The same in outward, up, forward terms.
  wield(s, o, u, f, fo = 0, fu = -0.3, ff = 1) { s = side(s); return this.edge(s, s * o, u, f, s * fo, fu, ff); }
  loose(s) { const a = armAt(side(s)); this.v[a + A.ow] = 0; this.v[a + A.flex] = 0; return this; }
  flex(s, x) { this.v[armAt(side(s)) + A.flex] = x; return this; }
  grip(s, c, i = c, th = c * 0.7) { const a = armAt(side(s)), v = this.v; v[a + A.curl] = c; v[a + A.idx] = i; v[a + A.thumb] = th; return this; }
  grips(c, i = c, th = c * 0.7) { return this.grip(1, c, i, th).grip(-1, c, i, th); }
  fist(s) { return this.grip(s, 1, 1, 0.9); }
  fists() { return this.grips(1, 1, 0.9); }
  open(s) { return this.grip(s, 0.05, 0.05, 0); }
  opens() { return this.grips(0.05, 0.05, 0); }
  point(s) { return this.grip(s, 1, 0, 0.8); }
  // Reach for a point fixed in model space.
  reach(s, x, y, z, w = 1) { const a = armAt(side(s)), v = this.v; v[a + A.wx] = x; v[a + A.wy] = y; v[a + A.wz] = z; v[a + A.ww] = w; return this; }

  // ------------------------------------------------------------ legs
  // Ankle offset from its rest spot: outward, up, forward.
  foot(s, out = 0, up = 0, fwd = 0) {
    s = side(s); const B = this.B, L = B.leg, g = legAt(s), v = this.v;
    v[g] = s * (B.ankle.x + out * L); v[g + 1] = B.ankle.y + up * L; v[g + 2] = B.ankle.z + fwd * L;
    v[g + G.kx] = s * 0.15; v[g + G.ky] = 0; v[g + G.kz] = 1; v[g + G.pitch] = 0; v[g + G.yaw] = 0.1 * s; v[g + G.roll] = 0; v[g + G.toe] = 0; v[g + G.free] = 0; v[g + G.air] = 0;
    return this;
  }
  feet(out = 0, up = 0, fwd = 0) { return this.foot(1, out, up, fwd).foot(-1, out, up, fwd); }
  footAt(s, x, y, z) { const g = legAt(side(s)), v = this.v; v[g] = x; v[g + 1] = y; v[g + 2] = z; return this; }
  step(s, out, up, fwd) { s = side(s); const g = legAt(s), L = this.B.leg, v = this.v; v[g] += s * out * L; v[g + 1] += up * L; v[g + 2] += fwd * L; return this; }
  knee(s, out, up, fwd) { s = side(s); const g = legAt(s) + G.kx, v = this.v; v[g] = s * out; v[g + 1] = up; v[g + 2] = fwd; return this; }
  knees(out, up, fwd) { return this.knee(1, out, up, fwd).knee(-1, out, up, fwd); }
  // pitch + points the toes down; yaw + turns them out.
  ankle(s, pitch = 0, yaw = 0.1, toe = 0) { s = side(s); const g = legAt(s), v = this.v; v[g + G.pitch] = pitch; v[g + G.yaw] = yaw * s; v[g + G.toe] = toe; return this; }
  ankles(pitch = 0, yaw = 0.1, toe = 0) { return this.ankle(1, pitch, yaw, toe).ankle(-1, pitch, yaw, toe); }
  // Legs carried by the hips instead of planted.
  free(s, out = 0, up = 0, fwd = 0) { this.foot(s, out, up, fwd); this.v[legAt(side(s)) + G.free] = 1; this.v[C.plant] = 0; return this; }
  frees(out = 0, up = 0, fwd = 0) { return this.free(1, out, up, fwd).free(-1, out, up, fwd); }
  // Leg by angles from the hip: swing forward, spread out, knee bend. Carried by the hips.
  leg(s, swing, spread = 0.05, bend = 0.1, point = 0.3) {
    s = side(s); const B = this.B, L = B.legs[0], g = legAt(s), v = this.v;
    const d = Math.sqrt(L.l1 * L.l1 + L.l2 * L.l2 + 2 * L.l1 * L.l2 * Math.cos(bend)) * 0.995, half = Math.atan2(L.l2 * Math.sin(bend), L.l1 + L.l2 * Math.cos(bend)), a = swing - half;
    const cs = Math.cos(spread);
    v[g] = s * (B.thigh.x + Math.sin(spread) * d); v[g + 1] = B.thigh.y - Math.cos(a) * d * cs; v[g + 2] = B.thigh.z + Math.sin(a) * d * cs;
    v[g + G.kx] = s * (Math.sin(spread) + 0.1); v[g + G.ky] = Math.sin(a); v[g + G.kz] = Math.cos(a);
    v[g + G.pitch] = point - (a - half); v[g + G.yaw] = 0.1 * s; v[g + G.roll] = 0; v[g + G.toe] = 0; v[g + G.free] = 1; v[g + G.air] = 0; v[C.plant] = 0;
    return this;
  }
  legs(swing, spread, bend, point) { return this.leg(1, swing, spread, bend, point).leg(-1, swing, spread, bend, point); }
  // Fighting or lunging stance: `lead` foot forward.
  stance(lead = 1, len = 0.35, wide = 0.12, drop = 0.12) {
    lead = side(lead); this.foot(lead, wide, 0, len).foot(-lead, wide, 0, -len * 0.9); this.ankle(-lead, 0, 0.6); this.knee(-lead, 0.5, 0, 1);
    return this.drop(drop);
  }
  // Mirror left and right.
  mirror() {
    const v = this.v;
    for (const n of ['hx', 'yaw', 'roll', 'twist', 'lean', 'turn', 'tilt', 'hipTwist', 'hipTilt', 'tail']) v[C[n]] = -v[C[n]];
    let t = v[C.shL]; v[C.shL] = v[C.shR]; v[C.shR] = t; t = v[C.fwdL]; v[C.fwdL] = v[C.fwdR]; v[C.fwdR] = t;
    for (let i = 0; i < ARMN; i++) { t = v[ARM0 + i]; v[ARM0 + i] = v[ARM0 + ARMN + i]; v[ARM0 + ARMN + i] = t; }
    for (let i = 0; i < LEGN; i++) { t = v[LEG0 + i]; v[LEG0 + i] = v[LEG0 + LEGN + i]; v[LEG0 + LEGN + i] = t; }
    for (let k = 0; k < 2; k++) {
      const a = ARM0 + k * ARMN, g = LEG0 + k * LEGN;
      for (const i of [A.x, A.px, A.fx, A.nx, A.wx]) v[a + i] = -v[a + i];
      for (const i of [G.x, G.kx, G.yaw]) v[g + i] = -v[g + i];
    }
    return this;
  }
}

// ------------------------------------------------------------ curves
export const TAU = Math.PI * 2;
export const sin = Math.sin, cos = Math.cos;
export const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const seg = (t, a, b) => clamp((t - a) / (b - a));
// 0 → 1 → 0 over [a, b] with eased edges of width e.
export const env = (t, a, b, e = 0.15, o = e) => ease((t - a) / e) * (1 - ease((t - (b - o)) / o));
export const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI));
// Cheap smooth noise in -1..1.
export const nz = (t, s = 0) => Math.sin(t * 1.3 + s * 7.1) * 0.5 + Math.sin(t * 2.17 + s * 3.3) * 0.3 + Math.sin(t * 3.71 + s * 1.9) * 0.2;
export const frac = t => t - Math.floor(t);
