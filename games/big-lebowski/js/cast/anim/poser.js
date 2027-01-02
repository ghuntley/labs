// Authoring layer over one body's skeleton: places the hips, bends the spine and puts hands and feet where a move wants them.
// Directions: +X is the body's left, +Y up, +Z ahead. In hand and foot targets given per side, x runs outward.
import { B, NB, Skel, Pose, SPINE, CHEST, UCHEST, NECK, HEAD } from './skeleton.js';
import { qeuler, qmul, qinvmul, qrot, qalign, qnlerp, qaxis, qid, clamp, lerp, smooth } from './math.js';
import { setHand } from './hands.js';

const _q = new Float64Array(4), _q2 = new Float64Array(4), _q3 = new Float64Array(4), _v = new Float64Array(3), _w = new Float64Array(3);
export const SPINES = [SPINE, CHEST, UCHEST], SHARE = [0.3, 0.35, 0.35];

// ---------------------------------------------------------------- timing helpers
export const ease = smooth;
export const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
export const ss = (a, b, t) => smooth((t - a) / (b - a));
/** Rises over [a,b] and falls over [c,d]. */
export const env = (t, a, b, c, d) => ss(a, b, t) * (1 - ss(c, d, t));
export const outBack = (u, k = 1.7) => { u = clamp(u, 0, 1) - 1; return 1 + (k + 1) * u * u * u + k * u * u; };
export const outCubic = u => 1 - (1 - clamp(u, 0, 1)) ** 3;
export const inCubic = u => clamp(u, 0, 1) ** 3;
/** A move with a wind-up before it and an overshoot after: 0 -> -pre -> 1+over -> 1 between a and b. */
export function snap(t, a, b, pre = 0.15, over = 0.12) {
  const u = (t - a) / (b - a);
  if (u <= 0) return 0; if (u >= 1) return 1;
  if (u < 0.3) return -pre * smooth(u / 0.3);
  if (u < 0.7) return lerp(-pre, 1 + over, smooth((u - 0.3) / 0.4));
  return lerp(1 + over, 1, smooth((u - 0.7) / 0.3));
}
/** Piecewise curve through [[t, v], ...]; v may be a number or an array. Catmull-Rom between keys. */
export function keys(K, t, lin = false) {
  const n = K.length;
  if (t <= K[0][0]) return K[0][1]; if (t >= K[n - 1][0]) return K[n - 1][1];
  let i = 0; while (K[i + 1][0] < t) i++;
  const [t0, a] = K[i], [t1, b] = K[i + 1], h = t1 - t0, u = (t - t0) / h;
  const P = K[Math.max(0, i - 1)], N = K[Math.min(n - 1, i + 2)];
  const f = (a, b, p, q) => {
    if (lin) return a + (b - a) * u;
    const m0 = i === 0 ? 0 : ((b - p) / (t1 - P[0])) * h, m1 = i + 1 === n - 1 ? 0 : ((q - a) / (N[0] - t0)) * h;
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b + (u3 - u2) * m1;
  };
  return typeof a === 'number' ? f(a, b, P[1], N[1]) : a.map((v, j) => f(v, b[j], P[1][j], N[1][j]));
}
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const wave = (t, hz, ph = 0) => Math.sin((t * hz + ph) * Math.PI * 2);

// ---------------------------------------------------------------- measurements of one body
/** m: { off, palm, face:{mouth,chin,brow,ear,top,nose}, girth:{w, front, back, chest}, thighR } */
export function measure(fig) {
  const K = fig.K, k = fig.k, body = fig.body, off = new Float32Array(NB * 3);
  for (const n in B) { const r = fig.rest[n]; off.set([r.x, r.y, r.z], B[n] * 3); }
  const J = n => body.jt[K.bi[n]];
  const rel = (p, n) => { const j = J(n); return [(p.x - j.x) * k, (p.y - j.y) * k, (p.z - j.z) * k]; };
  const face = {}; for (const n of ['mouth', 'chin', 'brow', 'ear', 'top', 'nose', 'nasion', 'cheek', 'nape']) face[n] = rel(fig.fit[n], 'head');
  face.eye = rel(fig.eyesB[0], 'head');
  const col = n => body.col.find(c => K.bi[n] === c[0]);
  const th = col('thighL');
  // extents of the torso in a band about height y
  const slab = y => {
    const P = body.pos; let w = 0, f = -1, b = 1;
    for (let i = 0; i < P.length; i += 3) {
      if (Math.abs(P[i + 1] - y) > 0.025 || Math.abs(P[i]) > 0.3 * body.h / 1.8) continue;
      w = Math.max(w, Math.abs(P[i])); f = Math.max(f, P[i + 2]); b = Math.min(b, P[i + 2]);
    }
    return { w: w * k, front: f * k, back: b * k, y: y * k };
  };
  const sp = slab(col('spine')[2]), ch = slab(col('upperChest')[2] - 0.03), hp = slab(col('hips')[2]);
  // how far hair stands out over the ear and the crown
  const hair = { side: 0, top: 0 }, hm = fig.meshes?.find(m => m.name === 'hair');
  if (hm) {
    const j = J('head'), A = hm.geometry.attributes.position, e = face.ear; let side = 0, top = 0;
    for (let i = 0; i < A.count; i++) {
      const x = Math.abs(A.getX(i) - j.x * k), y = A.getY(i) - j.y * k, z = A.getZ(i) - j.z * k;
      if (Math.abs(z - e[2]) > 0.03) continue;
      if (Math.abs(y - e[1]) < 0.03) side = Math.max(side, x);
      if (x < 0.04) top = Math.max(top, y);
    }
    hair.side = clamp(side - Math.abs(e[0]), 0, 0.06); hair.top = clamp(top - face.top[1], 0, 0.05);
  }
  const mid = fig.rest.middle1L;
  return { off, face, hair, belly: sp, chest: ch, pelvis: hp, thighR: th[7] * k, palm: [Math.abs(mid.x) * 0.8, -0.03 * fig.scale, mid.z], height: fig.height };
}

export class Poser {
  constructor(m) {
    this.m = m; this.S = new Skel(m.off); this.pose = new Pose();
    const S = this.S; S.fk(this.pose); this.pose.p.set([m.off[0], m.off[1], m.off[2]]); S.fk(this.pose);
    this.hip0 = m.off[1]; this.k = this.hip0 / 0.98;
    this.ankle = S.wp[B.footL * 3 + 1];
    this.drop = this.hip0 - S.wp[B.thighL * 3 + 1];           // hips joint above the thigh joints
    this.sh = [S.wp[B.upperArmL * 3], S.wp[B.upperArmL * 3 + 1] - S.wp[UCHEST * 3 + 1], S.wp[B.upperArmL * 3 + 2] - S.wp[UCHEST * 3 + 2]];
    this.reach = S.armLen / 0.54;                               // arm scale against the reference body
    this.legLen = S.legLen; this.armLen = S.armLen;
    this.thigh = S.limbs[2].la; this.shin = S.limbs[2].lb;
    this.hipW = S.wp[B.thighL * 3];
    // how much deeper and broader than the reference this torso is
    this.deep = Math.max(0, m.belly.front - 0.16 * this.k); this.broad = Math.max(0, m.belly.w - 0.17 * this.k);
    this.chestF = m.chest.front - S.wp[UCHEST * 3 + 2];
    this.bellyF = m.belly.front - S.wp[SPINE * 3 + 2]; this.bellyY = m.belly.y - S.wp[SPINE * 3 + 1];
    this.seatLift = this.drop + m.thighR * 0.95;                // hips joint above a seat
    this.dirty = true; this.face = null; this.ball = null; this.prop = null;
  }
  begin(pose) { this.pose = pose; this.dirty = true; this.face = null; this.ball = null; this.prop = null; this.pin = null; this.along = false; this.held = [0, 0]; this.aim = [null, null]; this.planted = [0, 0]; return this; }
  fk() { if (this.dirty) { this.S.fk(this.pose); this.dirty = false; } return this.S; }
  /** Clears to the T-pose with the hips at rest. */
  clear() { this.pose.reset(); this.pose.p[1] = this.hip0; setHand(this.pose.c, 0, 'relaxed'); setHand(this.pose.c, 1, 'relaxed'); this.dirty = true; return this; }

  // ------------------------------------------------------------ torso
  hip(x, y, z) { const p = this.pose.p; p[0] = x; p[1] = y; p[2] = z; this.dirty = true; return this; }
  shift(x, y, z) { const p = this.pose.p; p[0] += x; p[1] += y; p[2] += z; this.dirty = true; return this; }
  /** Sets the hips' orientation. pitch > 0 tips forward, yaw > 0 turns left, roll > 0 tips right. */
  tilt(pitch = 0, yaw = 0, roll = 0) { qeuler(this.pose.q, 0, pitch, yaw, roll); this.dirty = true; return this; }
  /** Adds a rotation in the bone's own frame. */
  rot(b, x, y = 0, z = 0) { if (typeof b === 'string') b = B[b]; qeuler(_q, 0, x, y, z); qmul(this.pose.q, b * 4, this.pose.q, b * 4, _q, 0); this.dirty = true; return this; }
  set(b, x, y = 0, z = 0) { if (typeof b === 'string') b = B[b]; qeuler(this.pose.q, b * 4, x, y, z); this.dirty = true; return this; }
  /** Adds a rotation about the axes of the model. */
  turn(b, x, y = 0, z = 0) { if (typeof b === 'string') b = B[b]; const S = this.fk(); qeuler(_q, 0, x, y, z); S.addWorld(this.pose, b, _q); this.dirty = true; return this; }
  spine(pitch = 0, yaw = 0, roll = 0) { for (let i = 0; i < 3; i++) this.rot(SPINES[i], pitch * SHARE[i], yaw * SHARE[i], roll * SHARE[i]); return this; }
  head(pitch = 0, yaw = 0, roll = 0) { this.rot(NECK, pitch * 0.4, yaw * 0.4, roll * 0.4); return this.rot(HEAD, pitch * 0.6, yaw * 0.6, roll * 0.6); }
  /** Straightens the spine and neck by w. */
  upright(w = 1, from = SPINE, to = HEAD) { qid(_q); for (let b = from; b <= to; b++) qnlerp(this.pose.q, b * 4, this.pose.q, b * 4, _q, 0, w); this.dirty = true; return this; }
  /** Levels the head against the lean of the torso. */
  level(w = 1, pitch = 0) {
    const S = this.fk(); qrot(_v, 0, S.wq, UCHEST * 4, 0, 0, 1);
    const p = Math.asin(clamp(_v[1], -1, 1)); // positive when the chest faces up
    return this.head((p + pitch) * w);
  }
  /** Raises (up) and draws forward (fwd) a shoulder, in radians. */
  shoulder(i, up = 0, fwd = 0) { const s = i ? -1 : 1; return this.rot(i ? B.shoulderR : B.shoulderL, 0, -fwd * s, up * s); }
  shoulders(up = 0, fwd = 0) { this.shoulder(0, up, fwd); return this.shoulder(1, up, fwd); }
  look(w) { this.pose.c[17] = w; return this; }
  /** An expression this move calls for. */
  emote(name, w = 1) { if (w > 0.01) (this.face ||= {})[name] = w; return this; }

  // ------------------------------------------------------------ points
  at(b) { if (typeof b === 'string') b = B[b]; const w = this.fk().wp; return [w[b * 3], w[b * 3 + 1], w[b * 3 + 2]]; }
  on(b, x, y, z) { if (typeof b === 'string') b = B[b]; this.fk().point(_v, 0, b, x, y, z); return [_v[0], _v[1], _v[2]]; }
  dir(b, x, y, z) { if (typeof b === 'string') b = B[b]; qrot(_v, 0, this.fk().wq, b * 4, x, y, z); return [_v[0], _v[1], _v[2]]; }
  /** A point given from the middle of the shoulders in reference metres, following the chest. */
  C(x, y, z) {
    const r = this.reach, fwd = z > 0 ? z * r + this.deep * 0.8 * smooth(clamp(z / 0.2, 0, 1)) * (1 - 0.5 * smooth(clamp(y / 0.3, 0, 1))) : z * r;
    return this.on(UCHEST, x * r + Math.sign(x) * Math.min(Math.abs(x), 0.2) * this.broad * 3, this.sh[1] + y * r, this.sh[2] + fwd);
  }
  /** A point on or near a feature of the face, offset in reference metres in the head's frame. */
  F(name, x = 0, y = 0, z = 0) { const f = this.m.face[name]; return this.on(HEAD, f[0] + x, f[1] + y, f[2] + z); }
  /** A point on the front of the belly. */
  belly(x = 0, y = 0, z = 0) { return this.on(SPINE, x, this.bellyY + y, this.bellyF + z); }
  /** A point from the hips, in reference metres, in the model's axes. */
  H(x, y, z) { const p = this.pose.p; return [p[0] + x * this.k, p[1] + y * this.k, p[2] + z * this.k]; }
  /** A point along a thigh (u 0 hip .. 1 knee), lifted onto its top. */
  lap(i, u = 0.6, lift = 0.02, x = 0) {
    const a = this.at(i ? B.thighR : B.thighL), b = this.at(i ? B.shinR : B.shinL), p = mix3(a, b, u);
    return [p[0] + x, p[1] + this.m.thighR + lift, p[2]];
  }

  // ------------------------------------------------------------ hands
  /** Where the grip of hand i is now. */
  grip(i) { const p = this.m.palm; return this.on(i ? B.handR : B.handL, (i ? -1 : 1) * p[0], p[1], p[2]); }
  fingers(i, g, w = 1) { setHand(this.pose.c, i, g, w); if (this.aim?.[i] && w > 0.5) this.aim[i].g = g; return this; }
  /**
   * Puts the grip of hand i (0 left, 1 right) at `to` in model space.
   * o.f fingers' direction, o.p palm's facing, o.e elbow's direction (all model space, absolute),
   * o.g finger pose, o.w weight, o.wrist aims the wrist instead of the grip.
   */
  hand(i, to, o = {}) {
    const w = o.w ?? 1; if (w <= 0.001) return this;
    const S = this.fk(), L = S.limbs[i], s = L.s, P = this.pose, pm = this.m.palm;
    let f = o.f, p = o.p;
    const sh = this.at(L.u);
    if (!f) { f = [to[0] - sh[0], to[1] - sh[1], to[2] - sh[2]]; }
    if (!p) p = [-s, -0.3, 0];
    qalign(_q3, 0, s, 0, 0, 0, -1, 0, f[0], f[1], f[2], p[0], p[1], p[2]);
    let tx = to[0], ty = to[1], tz = to[2];
    if (!o.wrist) { qrot(_w, 0, _q3, 0, s * pm[0], pm[1], pm[2]); tx -= _w[0]; ty -= _w[1]; tz -= _w[2]; }
    if (w < 1) { const c = this.at(L.e); tx = lerp(c[0], tx, w); ty = lerp(c[1], ty, w); tz = lerp(c[2], tz, w); qnlerp(_q3, 0, S.wq, L.e * 4, _q3, 0, w); }
    const e = o.e || [s * 0.6, -1, -0.3];
    S.ik(P, i, tx, ty, tz, e[0], e[1], e[2], false, 1, o.soft ?? 0.03);
    // the forearm takes part of the wrist's twist
    qinvmul(_q, 0, S.wq, L.l * 4, _q3, 0);
    const tw = Math.atan2(_q[0], _q[3]) * 2, t2 = (tw > Math.PI ? tw - 2 * Math.PI : tw < -Math.PI ? tw + 2 * Math.PI : tw) * 0.55;
    qaxis(_q2, 0, L.db[0], L.db[1], L.db[2], t2); qmul(P.q, L.l * 4, P.q, L.l * 4, _q2, 0); S.fkLimb(P, L);
    S.setWorld(P, L.e, _q3); S.fkLimb(P, L);
    if (o.g) setHand(P.c, i, o.g, w);
    this.held[i] = Math.max(this.held[i], w);
    if (this.aim && w > 0.5) this.aim[i] = { to, f, p, e, g: o.g || this.aim[i]?.g || null, wrist: !!o.wrist };
    return this;
  }
  /**
   * Hand i in chest space. All vectors are for the left hand (x outward) and mirror for the right.
   * to: [out, up, ahead] from the middle of the shoulders.
   */
  arm(i, to, o = {}) {
    const s = i ? -1 : 1, D = v => v && this.dir(UCHEST, v[0] * s, v[1], v[2]);
    return this.hand(i, this.C(to[0] * s, to[1], to[2]), { ...o, f: D(o.f || [0, 0, 1]), p: D(o.p || [-1, 0, 0]), e: D(o.e || [0.6, -1, -0.3]) });
  }
  arms(to, o = {}) { this.arm(0, to, o); return this.arm(1, to, o); }
  /** Hand i at a model point, with directions given for the left hand in model axes. */
  reachTo(i, to, o = {}) {
    const s = i ? -1 : 1, D = v => v && [v[0] * s, v[1], v[2]];
    return this.hand(i, to, { ...o, f: D(o.f || [0, 0, 1]), p: D(o.p || [-1, 0, 0]), e: D(o.e || [0.6, -1, -0.3]) });
  }
  /** Hand i at a feature of the face. Offsets and directions as for the left hand, in the head's frame. */
  touch(i, name, off, o = {}) {
    const s = i ? -1 : 1, f = this.m.face[name], D = v => v && this.dir(HEAD, v[0] * s, v[1], v[2]);
    const to = this.on(HEAD, Math.abs(f[0]) * s * (o.cross ? -1 : 1) + off[0] * s, f[1] + off[1], f[2] + off[2]);
    return this.hand(i, to, { ...o, f: D(o.f || [-0.3, 1, 0]), p: D(o.p || [0, 0, -1]), e: D(o.e || [0.5, -1, 0.3]) });
  }
  /** Lets an arm hang. out: how far from the body. */
  hang(i, out = 0, fwd = 0, w = 1) {
    const s = i ? -1 : 1, sh = this.at(i ? B.upperArmR : B.upperArmL), L = this.armLen;
    return this.hand(i, [sh[0] + s * (0.06 + this.broad * 1.2 + out), sh[1] - L * 1.02, sh[2] + 0.04 + fwd], { f: [s * 0.05, -1, 0.1], p: [-s, 0, -0.2], e: [s * 0.3, 0, -1], g: 'relaxed', w });
  }

  // ------------------------------------------------------------ legs
  /**
   * Plants the ankle of leg i at (x, y, z). o.yaw turns the toes outward, o.pitch > 0 points them down,
   * o.knee is the direction the knee points (x outward).
   */
  foot(i, x, y, z, o = {}) {
    const S = this.fk(), L = S.limbs[2 + i], s = L.s, P = this.pose, w = o.w ?? 1;
    if (w <= 0.001) return this;
    if (w < 1) { const c = this.at(L.e); x = lerp(c[0], x, w); y = lerp(c[1], y, w); z = lerp(c[2], z, w); }
    const kn = o.knee || [0.15, 0, 1], yaw = (o.yaw ?? 0.12) * s + (o.turn || 0);
    const cy = Math.cos(o.turn || 0), sy = Math.sin(o.turn || 0), kx = kn[0] * s;
    S.ik(P, 2 + i, x, y, z, kx * cy + kn[2] * sy, kn[1], kn[2] * cy - kx * sy, false, 1, o.soft ?? 0.01);
    qeuler(_q3, 0, o.pitch || 0, yaw, (o.roll || 0) * s);
    if (w < 1) { qmul(_q, 0, S.wq, L.l * 4, P.q, L.e * 4); qnlerp(_q3, 0, _q, 0, _q3, 0, w); }
    S.setWorld(P, L.e, _q3);
    qeuler(P.q, (L.e + 1) * 4, o.toe ?? (o.pitch > 0 && y < this.ankle + 0.12 ? -o.pitch : 0), 0, 0);
    S.fkLimb(P, L); this.planted[i] = 1;
    return this;
  }
  /** Stands with the feet `w` apart from the middle and `z` ahead. */
  stand(w = 0.12, z = 0, o = {}) { const x = w * this.k + this.broad * 0.5; this.foot(0, x, this.ankle, z, o); return this.foot(1, -x, this.ankle, z, o); }
  /** Remembers where the feet are, to put them back after the hips move. */
  keepFeet() { const S = this.fk(); this.kept = [B.footL, B.footR].map(b => [S.wp[b * 3], S.wp[b * 3 + 1], S.wp[b * 3 + 2], ...S.wq.slice(b * 4, b * 4 + 4)]); return this; }
  putFeet(dx = 0) {
    if (!this.kept) return this; const S = this.fk();
    this.kept.forEach((k, i) => {
      const L = S.limbs[2 + i];
      if (dx > 0) {
        // a wider stance turns the knees out over the toes
        qrot(_v, 0, k, 3, 0, 0, 1); const l = Math.hypot(_v[0], _v[2]) || 1;
        S.ik(this.pose, 2 + i, k[0] + dx * L.s, k[1], k[2], _v[0] / l + L.s * (0.2 + dx * 2), 0, _v[2] / l, false, 1, 0.005);
      } else S.ik(this.pose, 2 + i, k[0] + dx * L.s, k[1], k[2], null, 0, 0, false, 1, 0.005);
      S.setWorld(this.pose, L.e, k, 3); S.fkLimb(this.pose, L);
    });
    this.kept = null; return this;
  }
  /** Poses a leg by angles: lift forward, spread outward, bend the knee, point the foot. */
  leg(i, lift = 0, spread = 0, bend = 0, point = 0, twist = 0) {
    const L = this.S.limbs[2 + i], s = L.s;
    this.set(L.u, -lift, twist * s, spread * s); this.set(L.l, bend); return this.set(L.e, point);
  }
  /** Poses an arm by angles from hanging: fwd raises it forward, out to the side, bend folds the elbow. */
  swing(i, fwd = 0, out = 0.1, bend = 0.15, twist = 0) {
    const L = this.S.limbs[i], s = L.s;
    // down, then out, then forward
    qeuler(_q, 0, 0, 0, -s * (Math.PI / 2 - out)); qaxis(_q2, 0, 0, 1, 0, -twist * s); qmul(_q, 0, _q2, 0, _q, 0);
    qaxis(_q2, 0, 1, 0, 0, -fwd); qmul(this.pose.q, L.u * 4, _q2, 0, _q, 0);
    qaxis(this.pose.q, L.l * 4, 0, 1, 0, -bend * s); qid(this.pose.q, L.e * 4);
    this.dirty = true; return this;
  }
  /** Sits on a seat of height h. */
  sit(h, o = {}) {
    const { back = 0.1, fwd = 0, spread = 0.16, reach = 0.42, x = 0, floor = 0, lean = 0, yaw = 0 } = o;
    this.clear();
    this.hip(x, h + this.seatLift, fwd - 0.04);
    this.tilt(-back, yaw, 0);
    this.spine(back * 0.8 + lean); this.head(back * 0.2 - lean * 0.6);
    if (!o.nofeet) for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, r = (Array.isArray(reach) ? reach[i] : reach) * this.k;
      this.foot(i, x + s * (spread * this.k + this.broad * 0.6), floor + this.ankle, fwd + r, { knee: [0.2 + spread, 0.5, 1], yaw: 0.15 });
    }
    return this;
  }
}

