// Procedural motion laid over the baked clips: smooth transitions, a two-bone
// solver for arms and legs, and the acting that follows each spoken line.
import * as THREE from './three.js';
import { clamp, damp, hash, rng, angDiff } from '../core/util.js';
import { chooseGait, sideGait, gaitRate, strikeTime } from '../core/gait.js';
import { act, CARRIAGE, moodName } from '../core/mood.js';
import { sample } from '../core/visemes.js';

// Feel of bodies. Units are in the names.
export const MOVE = {
  breathHz: 0.24, breathRad: 0.018, shiftEverySec: 9, shiftM: 0.022, shiftRate: 1.2,
  handLeadSec: 0.3, handTailSec: 0.45, handHz: 2.6, handDamp: 0.72, reachRate: 7, beatM: 0.07, beatLeadSec: 0.06,
  nodRad: 0.065, shakeRad: 0.1, headRate: 9, browGain: 0.35, lipGain: 1.1, listenDelaySec: 0.35, listenNodRad: 0.08, awayRad: 0.16,
  chestShare: 0.3, lookMaxRad: 1.15, lookRate: 6,
  gaitFadeSec: 0.18, stopFadeSec: 0.22, warpMaxRad: 0.9, accelLean: 0.006, accelLeanMax: 0.16, bankGain: 0.035, bankMaxRad: 0.22,
  lockMaxM: 0.3, lockFadeSec: 0.12, lockRangeM: 22, flinchRad: 0.22, flinchHz: 3.2, coilRad: 0.12, stepDipM: 0.05,
};

const PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20], N = 22;
const V3 = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), v1 = V3(), v2 = V3(), v3 = V3(), v4 = V3(), v5 = V3(), v6 = V3(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), E = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), DOWN = new THREE.Vector3(0, -1, 0);
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const euler = (q, x, y, z) => q.setFromEuler(E.set(x, y, z, 'YXZ'));

function basis(m, d, r) { v5.copy(d).normalize(); v6.copy(r).addScaledVector(v5, -r.dot(v5)).normalize(); const c = v4.crossVectors(v5, v6); return m.makeBasis(v5, v6, c); }
/** Rotation taking rest direction d0 and reference r0 onto d1 and r1. */
function align(out, d0, r0, d1, r1) { basis(m1, d0, r0); basis(m2, d1, r1); return out.setFromRotationMatrix(m2.multiply(m1.transpose())); }

// ------------------------------------------------------------ skeleton
/** Joint positions and rotations in the figure's own space. */
export class Rig {
  constructor(fig) {
    this.fig = fig; this.B = fig.bones; this.J = fig.J; this.hip = fig.J[0][1];
    this.P = Array.from({ length: N }, V3); this.R = Array.from({ length: N }, Q);
    this.len = this.B.slice(0, N).map(b => b.position.length());
    this.rest = this.B.slice(0, N).map(b => b.position.clone().normalize());
  }
  fk(from = 0, to = N - 1) {
    for (let i = from; i <= to; i++) {
      const p = PAR[i], b = this.B[i];
      if (p < 0) { this.P[i].copy(b.position); this.R[i].copy(b.quaternion); }
      else { this.P[i].copy(b.position).applyQuaternion(this.R[p]).add(this.P[p]); this.R[i].multiplyQuaternions(this.R[p], b.quaternion); }
    }
  }
  /** Sets a joint's rotation in figure space. */
  set(i, q) { const p = PAR[i]; this.R[i].copy(q); if (p < 0) this.B[i].quaternion.copy(q); else this.B[i].quaternion.copy(this.R[p]).invert().multiply(q); }
  /** Turns a joint about its own position in figure space. */
  turn(i, q) { this.set(i, q4.multiplyQuaternions(q, this.R[i])); }
  /** Two-bone reach: moves joint c toward `to`, bending toward `pole`. Keeps each bone's twist. */
  reach(a, to, pole) {
    const b = a + 1, c = a + 2, P = this.P, l1 = this.len[b], l2 = this.len[c];
    const d = v1.subVectors(to, P[a]); const r = clamp(d.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998); d.normalize();
    const x = (l1 * l1 - l2 * l2 + r * r) / (2 * r), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const pl = v2.copy(pole).addScaledVector(d, -pole.dot(d)); if (pl.lengthSq() < 1e-8) pl.set(0, 0, 1).addScaledVector(d, -d.z); pl.normalize();
    const mid = v3.copy(P[a]).addScaledVector(d, x).addScaledVector(pl, h);
    const end = tmpE.copy(P[a]).addScaledVector(d, r);
    const keep = q3.copy(this.R[c]);
    tmpA.subVectors(P[b], P[a]).normalize(); tmpB.subVectors(mid, P[a]).normalize();
    this.turn(a, q1.setFromUnitVectors(tmpA, tmpB)); this.fk(b, c);
    tmpA.subVectors(P[c], P[b]).normalize(); tmpB.subVectors(end, P[b]).normalize();
    this.turn(b, q1.setFromUnitVectors(tmpA, tmpB)); this.set(c, keep); this.fk(c, c + 1 < N && PAR[c + 1] === c ? c + 1 : c);
  }
}
const tmpE = V3(), tmpA = V3(), tmpB = V3(), tmpC = V3(), tmpD = V3();

// ------------------------------------------------------------ transitions
/** Remembers the pose a clip change leaves behind, before anything is laid over it. */
export function leave(fig) {
  const A = fig.anim; if (!A) return false;
  if (!A.off) { A.off = Array.from({ length: N }, Q); A.offP = V3(); }
  for (let i = 0; i < N; i++) A.off[i].copy(A.base[i]);
  A.offP.copy(A.baseP); A.fresh = true; return true;
}
/** Blends by letting the difference between old and new poses die away, so the new clip moves from the first frame. */
export function settle(fig, k) {
  const A = fig.anim, B = fig.bones;
  if (k < 1 && A.off) {
    if (A.fresh) { A.fresh = false; for (let i = 0; i < N; i++) A.off[i].multiply(q1.copy(B[i].quaternion).invert()); A.offP.sub(B[0].position); }
    const left = 1 - k;
    for (let i = 0; i < N; i++) B[i].quaternion.premultiply(q1.identity().slerp(A.off[i], left));
    B[0].position.addScaledVector(A.offP, left);
  }
  A.fresh = false;
  for (let i = 0; i < N; i++) A.base[i].copy(B[i].quaternion);
  A.baseP.copy(B[0].position);
}

// ------------------------------------------------------------ acting
// Hand shapes: wrist [out, up, forward] from between the shoulders in hip heights, finger and palm directions, elbow pole, fingers, and which way a beat drives.
const SHAPES = {
  offer: { at: [0.24, -0.26, 0.4], f: [-0.1, 0.12, 1], p: [-0.45, 0.9, 0.1], e: [0.5, -1, -0.3], h: 'open', b: [0.3, -1, 0.4] },
  both: { at: [0.19, -0.27, 0.37], f: [-0.3, 0.2, 1], p: [-0.75, 0.65, 0], e: [0.6, -1, -0.3], h: 'open', b: [0.7, -0.7, 0.3], two: 1 },
  beat: { at: [0.21, -0.25, 0.36], f: [-0.2, 0.35, 1], p: [-1, 0.1, 0], e: [0.5, -1, -0.3], h: 'cup', b: [0, -1.2, 0.3] },
  chop: { at: [0.2, -0.2, 0.4], f: [-0.15, 0.3, 1], p: [-1, 0, 0], e: [0.6, -1, -0.2], h: 'open', b: [0, -1.6, 0.5], tw: 0.14 },
  fist: { at: [0.19, -0.2, 0.38], f: [-0.2, 0.25, 1], p: [-1, -0.2, 0], e: [0.7, -1, -0.2], h: 'fist', b: [0, -1.5, 0.5], tw: 0.12 },
  point: { at: [0.2, -0.12, 0.52], f: [-0.1, 0.15, 1], p: [-0.9, -0.4, 0], e: [0.5, -1, 0], h: 'point', b: [0, -0.4, 0.6], tw: 0.12 },
  heart: { at: [0.08, -0.2, 0.2], f: [-0.85, 0.5, -0.1], p: [0, 0, -1], e: [0.8, -1, 0], h: 'open', b: [0, 0, -0.15] },
  sweep: { at: [0.5, -0.17, 0.3], f: [0.8, 0.2, 0.6], p: [-0.2, 1, 0.2], e: [0.3, -1, -0.3], h: 'open', b: [0.8, 0.3, -0.3], tw: -0.16, look: 0.25 },
  wide: { at: [0.36, -0.22, 0.33], f: [0.45, 0.3, 0.85], p: [-0.3, 0.9, 0.3], e: [0.4, -1, -0.3], h: 'open', b: [0.6, 0.3, 0], two: 1 },
  shrug: { at: [0.4, -0.26, 0.28], f: [0.6, 0.2, 0.8], p: [0, 1, 0.1], e: [0.3, -1, -0.4], h: 'open', b: [0.4, 0.5, 0], two: 1, up: 0.16, tilt: 0.1 },
  stop: { at: [0.2, -0.14, 0.36], f: [-0.1, 0.85, 0.5], p: [-0.1, 0.3, 1], e: [0.6, -1, -0.1], h: 'open', b: [0, 0, 0.8], two: 1 },
  weigh: { at: [0.24, -0.3, 0.34], f: [-0.5, 0.1, 1], p: [-0.2, -0.95, 0.1], e: [0.7, -1, -0.3], h: 'open', b: [-1.1, -0.4, 0.3], tw: 0.08 },
  chin: { at: [0.07, -0.07, 0.21], f: [-0.3, 0.9, -0.3], p: [-0.3, 0.1, -1], e: [0.3, -1, 0.6], h: 'cup', b: [0, -0.1, 0.1], tilt: -0.08 },
};
const STANDING = new Set(['idle', 'stand', 'behind', 'clasp', 'fold', 'hip', 'akimbo', 'ponder', 'bowed', 'drift', 'talk', 'explain', 'reason', 'urge', 'point', 'heart', 'plead', 'shrug', 'quiet', 'command', 'grieve', 'recoil', 'wonder', 'muse', 'folded', 'present']);

const spring = () => ({ x: 0, v: 0 });
function step(s, to, hz, z, dt) {
  const w = hz * 2 * Math.PI, n = Math.ceil(dt / 0.017), h = dt / Math.max(1, n);
  for (let i = 0; i < n; i++) { s.v += ((to - s.x) * w * w - 2 * z * w * s.v) * h; s.x += s.v * h; }
  return s.x;
}

/** Gives a figure the layers in this file. Crowds and the cheapest tier go without. */
export function enliven(fig, name = '', anims = null) {
  if (fig.anim) return fig.anim;
  const R = rng(hash('body:' + name) + Math.floor(Math.random() * 1e6));
  fig.anim = {
    rig: new Rig(fig), base: Array.from({ length: N }, Q), baseP: V3(), R, t: R() * 20, on: 0, name,
    hands: [0, 1].map(() => ({ w: 0, s: null, x: spring(), y: spring(), z: spring(), f: V3(), p: V3(), e: V3(), pose: null })),
    car: [0.5, 0, 0, 0, 0], head: [spring(), spring(), spring()], body: [spring(), spring(), spring()], up: 0, shift: R() < 0.5 ? -1 : 1, shiftTo: 0, shiftT: 4 + R() * 6,
    plan: null, planOf: null, anims, vel: V3(), last: null, acc: 0, bank: 0, warp: 0, yawWas: 0, moving: false, ground: true, near: true, feet: [0, 1].map(() => ({ on: false, at: V3(), off: V3(), w: 0 })), kick: [spring(), spring()], coil: 0, coilTo: 0, two: null, twoW: 0, look: null, lookYaw: 0, lookPitch: 0, listen: null, side: R() < 0.5 ? -1 : 1, arms: true,
  };
  fig.anim.shiftTo = fig.anim.shift; return fig.anim;
}

/** The speech a figure is giving. `src` is { who, text, t, track, mood, thought }. */
export function speakAs(fig, src) {
  if (!src) { fig.speech = null; return null; }
  const s = fig.speech || (fig.speech = {});
  s.who = src.who; s.line = src.text; s.t = src.t; s.dur = src.track.dur; s.mood = src.mood || 0; s.thought = !!src.thought; s.voiced = src.track.voiced; s.track = src.track;
  sample(src.track, src.t, s);
  if (s.thought) { s.open = s.round = s.wide = 0; s.viseme = 'sil'; }
  return s;
}

/** A beat's push: a small lift before the stressed syllable, a drop onto it, and a slow return. */
function pulse(beats, t) {
  let v = 0;
  for (const b of beats) {
    const x = t + MOVE.beatLeadSec - b.t; if (x < -0.35 || x > 0.7) continue;
    v += b.k * (x < -0.08 ? -0.6 * Math.sin(((x + 0.35) / 0.27) * Math.PI * 0.5) : x < 0.06 ? -0.6 + 1.6 * smooth((x + 0.08) / 0.14) : Math.exp(-(x - 0.06) * 5));
  }
  return v;
}

const O = V3(), T1 = V3(), F1 = V3(), P1 = V3(), E1 = V3(), FR = Q(), QH = Q(), QU = Q(), QL = Q(), D1 = V3(), D2 = V3(), H1 = V3(), R1 = V3(), XL = new THREE.Vector3(1, 0, 0), XR = new THREE.Vector3(-1, 0, 0), KEEP = [Q(), Q(), Q()];

function poseArm(rig, side, H) {
  const sg = side ? -1 : 1, a = 7 + side * 4, X0 = side ? XR : XL, k = rig.hip;
  const loc = (o, v) => o.set(v.x * sg, v.y, v.z).applyQuaternion(FR);
  T1.set(H.x.x * sg * k, H.y.x * k, H.z.x * k).applyQuaternion(FR).add(O);
  for (let i = 0; i < 3; i++) KEEP[i].copy(rig.B[a + i].quaternion);
  const sh = rig.P[a], l1 = rig.len[a + 1], l2 = rig.len[a + 2];
  const d = tmpC.subVectors(T1, sh), r = clamp(d.length(), 0.1 * k, (l1 + l2) * 0.97); d.normalize();
  loc(E1, H.e); E1.addScaledVector(d, -E1.dot(d)).normalize();
  const x = (l1 * l1 - l2 * l2 + r * r) / (2 * r), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const el = tmpD.copy(sh).addScaledVector(d, x).addScaledVector(E1, h);
  D1.subVectors(el, sh).normalize(); D2.copy(sh).addScaledVector(d, r).sub(el).normalize();
  H1.crossVectors(D1, D2).normalize();
  align(QU, X0, Z, D1, R1.crossVectors(H1, D1));
  align(QH, X0, DOWN, loc(F1, H.f), loc(P1, H.p));
  align(QL, X0, Z, D2, R1.crossVectors(H1, D2));
  align(q2, X0, DOWN, D2, R1.copy(DOWN).applyQuaternion(QH)); QL.slerp(q2, 0.65);
  rig.set(a, QU); rig.set(a + 1, QL); rig.set(a + 2, QH);
  const w = smooth(H.w);
  if (w < 1) for (let i = 0; i < 3; i++) rig.B[a + i].quaternion.copy(KEEP[i].slerp(rig.B[a + i].quaternion, w));
  rig.fk(a, a + 2);
}

/** Everything laid over the sampled clip. */
export function layer(fig, dt) {
  const A = fig.anim, rig = A.rig, B = fig.bones, name = fig.cur.name, sp = fig.speech;
  A.t += dt;
  const standing = STANDING.has(name) && !A.busy;
  A.on = damp(A.on, standing ? 1 : 0, standing ? 5 : 12, dt);
  rig.fk();
  if (A.on > 0.01) perform(fig, A, rig, B, sp, dt, name);
  else for (const H of A.hands) { H.w = 0; H.pose = null; }
  drive(fig, A, rig, dt);
}

function perform(fig, A, rig, B, sp, dt, name) {
  const on = A.on, t = A.t, k = rig.hip, L = A.listen, src = sp || L;
  // carriage follows the feeling in the air
  const code = src?.mood || 0, C = CARRIAGE[moodName(code)], g = (sp ? 1 : 0.45) * [0.6, 0.7, 1, 1.25][code & 3];
  for (let i = 0; i < 5; i++) A.car[i] = damp(A.car[i], i ? C[i] * g : C[i], 2.5, dt);

  let ph = null, hx = 0, hy = 0, hz = A.car[4] * A.side, lean = A.car[1], twist = 0, up = A.car[2], push = 0;
  if (sp) {
    if (A.planOf !== sp.track) { A.planOf = sp.track; A.plan = act(sp.track, sp.mood, A.rest || 'stand', sp.who); }
    for (const p of A.plan) if (sp.t > p.t0 - MOVE.handLeadSec && sp.t < p.t1 + MOVE.handTailSec) { ph = p; if (sp.t < p.t1) break; }
    push = pulse(sp.track.beats, sp.t) * (sp.thought ? 0.3 : 0.5 + A.car[0] * 0.7);
    hx += push * MOVE.nodRad; lean += 0.03 + Math.max(0, push) * 0.02;
    // a breath before each phrase
    for (const p of A.plan) { const x = sp.t - p.t0; if (x > -0.4 && x < 0.6) up += 0.05 * Math.exp(-((x + 0.1) ** 2) / 0.04); }
    if (ph) {
      const x = sp.t - ph.t0, len = ph.t1 - ph.t0, env = smooth(x / 0.25) * (1 - smooth((x - Math.min(len, 0.9)) / 0.3));
      if (ph.shake) hy += Math.sin(x * 15) * MOVE.shakeRad * env;
      if (ph.nod) hx += Math.max(0, Math.sin(x * 11)) * MOVE.nodRad * 1.6 * env;
      if (ph.ask) { const e = smooth((x - len * 0.4) / 0.5); hz += 0.09 * A.side * e; hx -= 0.05 * e; lean += 0.03 * e; }
      if (ph.away) { const e = smooth((x + 0.3) / 0.4) * (sp.thought ? 1 : 1 - smooth((x - len * 0.5) / 0.4)); hy += ph.away * MOVE.awayRad * e; hx += (A.car[3] > 0.05 ? 0.07 : -0.04) * e; }
      const S = SHAPES[ph.move];
      if (S && A.arms) { const sg = ph.hand ? 1 : -1; twist += (S.tw || 0.05) * sg * (S.two ? 0 : 1) * ph.k; up += (S.up || 0) * ph.k; hz += (S.tilt || 0) * sg; if (S.look) hy -= S.look * sg * (1 - smooth((x - 0.7) / 0.5)); }
    }
  } else if (L) {
    // listeners answer a moment later
    const x = L.t - MOVE.listenDelaySec - (A.side > 0 ? 0.15 : 0);
    if (x > 0) {
      const h = hash(L.text + A.name), P = L.track.phrases;
      P.forEach((p, i) => {
        const r = (h >>> (i % 16)) % 7, y = x - p.t1 + 0.2;
        if (r < 3 && y > 0 && y < 1.1) hx += Math.max(0, Math.sin(y * 9)) * MOVE.listenNodRad * Math.sin((y / 1.1) * Math.PI) * (r ? 0.7 : 1.2);
        if (r === 3 && y > 0 && y < 2) hz += 0.08 * A.side * Math.sin((y / 2) * Math.PI);
        if (r === 4 && p.cry && y > -0.6 && y < 1.5) lean -= 0.05 * Math.sin(((y + 0.6) / 2.1) * Math.PI);
      });
    }
  }
  hx += A.car[3];
  // idle wander of the head
  hy += (Math.sin(t * 0.37) + Math.sin(t * 0.91 + 2) * 0.5) * 0.025; hx += Math.sin(t * 0.53 + 1) * 0.015;

  // attention
  let ly = 0, lp = 0;
  if (A.look) {
    const q = fig.pivot.worldToLocal(v1.copy(A.look)).sub(rig.P[5]);
    const yaw = Math.atan2(q.x, q.z); if (Math.abs(yaw) < 2.3) { ly = clamp(yaw, -MOVE.lookMaxRad, MOVE.lookMaxRad); lp = clamp(-Math.atan2(q.y, Math.hypot(q.x, q.z)), -0.4, 0.4) * 0.7; }
  }
  A.lookYaw = damp(A.lookYaw, ly, MOVE.lookRate, dt); A.lookPitch = damp(A.lookPitch, lp, MOVE.lookRate, dt);

  // weight moves from foot to foot
  if ((A.shiftT -= dt) < 0 || (ph && ph !== A.lastPh && ph.k > 0.8 && A.shiftT < 2)) { A.shiftTo = -A.shiftTo; A.shiftT = MOVE.shiftEverySec * (0.6 + A.R() * 0.8); }
  if (ph) A.lastPh = ph;
  A.shift = damp(A.shift, A.shiftTo, MOVE.shiftRate, dt);
  A.br = (A.br ?? t) + dt * MOVE.breathHz * 6.283 * (1 + A.car[0] * 0.4); const breath = Math.sin(A.br);
  const fl = step(A.body[0], lean, 1.8, 0.9, dt) * on, tw = step(A.body[1], twist, 2, 0.85, dt) * on;
  A.up = damp(A.up, up, 6, dt);

  const grounded = name !== 'drift';
  if (grounded) {
    tmpF[0].copy(rig.P[16]); tmpF[1].copy(rig.P[20]);
    const s = A.shift * on * MOVE.shiftM * k;
    B[0].position.x += s; B[0].position.y -= (Math.abs(s) * 0.25 + 0.008 * k) * on; B[0].position.z += fl * 0.06 * k;
    rig.fk(0, 0); rig.turn(0, euler(q1, 0, s * 1.2, s * 1.1)); rig.fk(1, 21);
    rig.turn(1, euler(q1, 0, 0, -s * 2.2));
    for (let i = 0; i < 2; i++) rig.reach(14 + i * 4, tmpF[i], tmpG.set((i ? -0.2 : 0.2), 0, 1));
    rig.fk(1, 3);
  }
  const share = A.lookYaw * MOVE.chestShare * on;
  rig.turn(1, euler(q1, fl * 0.5, (tw + share) * 0.4, 0)); rig.fk(2, 2);
  rig.turn(2, euler(q1, fl * 0.5 - breath * MOVE.breathRad * on, (tw + share) * 0.6, 0)); rig.fk(3, 13);
  const lift = (A.up + breath * 0.012) * on;
  rig.turn(6, q1.setFromAxisAngle(R1.set(0, 0, 1).applyQuaternion(rig.R[3]), lift)); rig.turn(10, q1.setFromAxisAngle(R1, -lift)); rig.fk(7, 13);

  // the head holds its line of sight whatever the chest does
  const px = (step(A.head[0], hx, 4, 0.7, dt) + A.lookPitch - fl * 0.8) * on, py = (step(A.head[1], hy, 3.2, 0.8, dt) + A.lookYaw * (1 - MOVE.chestShare) - tw) * on, pz = step(A.head[2], hz, 2.5, 0.9, dt) * on;
  rig.turn(4, euler(q1, px * 0.4, py * 0.45, pz * 0.4)); rig.fk(5, 5); rig.turn(5, euler(q1, px * 0.6, py * 0.55, pz * 0.6));

  // hands
  O.addVectors(rig.P[7], rig.P[11]).multiplyScalar(0.5);
  v1.set(0, 0, 1).applyQuaternion(rig.R[2]); FR.setFromAxisAngle(Y, Math.atan2(v1.x, v1.z));
  const S = ph && A.arms && STANDING.has(name) ? SHAPES[ph.move] : null;
  for (let i = 0; i < 2; i++) {
    const H = A.hands[i], held = fig.hands?.[i]?.held?.visible, want = S && !held && (S.two || ph.hand === i) ? S : null;
    if (want) {
      const amp = 0.55 + 0.5 * ph.k, lag = want.two && i !== ph.hand ? 0.07 : 0, b = pulse(ph.beats, sp.t - lag) * MOVE.beatM * ph.k * 1.4;
      // quieter speakers keep their hands closer and lower
      const spread = 0.75 + 0.3 * amp, asym = want.two && i !== ph.hand ? -0.03 : 0;
      const tx = want.at[0] * (want === SHAPES.heart || want === SHAPES.chin ? 1 : spread) + want.b[0] * b, ty = want.at[1] + (amp - 0.9) * 0.08 + asym + want.b[1] * b, tz = want.at[2] * (want === SHAPES.heart || want === SHAPES.chin ? 1 : 0.85 + 0.18 * amp) + want.b[2] * b;
      if (H.w < 0.02 || !H.s) { H.x.x = tx; H.y.x = ty - 0.08; H.z.x = tz - 0.05; H.x.v = H.y.v = H.z.v = 0; H.f.fromArray(want.f); H.p.fromArray(want.p); H.e.fromArray(want.e); }
      const e = 1 - Math.exp(-9 * dt); H.f.lerp(v1.fromArray(want.f), e); H.p.lerp(v1.fromArray(want.p), e); H.e.lerp(v1.fromArray(want.e), e);
      H.s = want; H.pose = want.h;
      const hz_ = MOVE.handHz * (0.8 + ph.k * 0.5);
      step(H.x, tx, hz_, MOVE.handDamp, dt); step(H.y, ty, hz_ * 1.3, MOVE.handDamp, dt); step(H.z, tz, hz_, MOVE.handDamp, dt);
      H.w = Math.min(1, H.w + dt * MOVE.reachRate * 0.4 * (0.7 + ph.k * 0.5));
    } else { H.w = Math.max(0, H.w - dt * MOVE.reachRate * 0.28); if (H.w < 0.5) H.pose = null; }
    if (H.w > 0 && H.s) { const w = H.w; H.w = w * on; poseArm(rig, i, H); H.w = w; }
  }
}
const tmpF = [V3(), V3()], tmpG = V3();

// ------------------------------------------------------------ gait
const GAITS = new WeakMap();
/** Measures how fast a gait carries this skeleton, and how high its feet ride, by walking the clip once. */
export function measure(fig, anims, name) {
  const c = anims.clips[name]; if (!c?.speed) return null;
  let per = GAITS.get(fig.J); if (!per) GAITS.set(fig.J, (per = {}));
  if (per[name]) return per[name];
  const rig = new Rig(fig), saved = fig.bones.slice(0, N).map(b => b.quaternion.clone()), p0 = fig.bones[0].position.clone();
  const n = c.frames, R = anims.v.root, h = fig.J[0][1] / 8000, dx = Math.sin(c.dir || 0), dz = Math.cos(c.dir || 0), path = [[], []];
  for (let f = 0; f < n; f++) {
    const i = c.start + f; for (let b = 0; b < N; b++) fig.bones[b].quaternion.fromArray(anims.q, (i * N + b) * 4);
    fig.bones[0].position.set(R[i * 3] * h, R[i * 3 + 1] * h, R[i * 3 + 2] * h + 0.09 * fig.J[0][1]); rig.fk();
    path[0].push(rig.P[17].clone()); path[1].push(rig.P[21].clone());
  }
  saved.forEach((q, i) => fig.bones[i].quaternion.copy(q)); fig.bones[0].position.copy(p0);
  // speed over the middle of each stance
  const duty = c.duty || 0.5; let sum = 0, cnt = 0, low = Infinity;
  path.forEach((P, s) => {
    const a = Math.ceil((s * 0.5 + duty * 0.25) * n), b = Math.floor((s * 0.5 + duty * 0.8) * n);
    for (let f = a; f < Math.max(b, a + 1); f++) { const u = P[f % n], v = P[(f + 1) % n]; sum -= ((v.x - u.x) * dx + (v.z - u.z) * dz) * c.fps; cnt++; low = Math.min(low, u.y); }
  });
  return (per[name] = { speed: sum / cnt, low, duty, dur: n / c.fps, dir: c.dir || 0 });
}
const scaleOf = fig => fig.pivot.scale.y;
/** Natural ground speed of a gait for this figure, in m/s. */
export const natural = (fig, anims, name) => { const g = measure(fig, anims, name); return g ? g.speed * scaleOf(fig) : 0; };

/**
 * Picks the gait and playback rate for moving at (vx, vz) while facing `yaw`.
 * `only` forces one clip. Returns { clip, rate, from } or null when standing.
 */
export function stride(fig, anims, vx, vz, yaw, only) {
  const sp = Math.hypot(vx, vz), cur = fig.cur, rel = angDiff(yaw, Math.atan2(vx, vz));
  const nat = g => natural(fig, anims, g);
  const clip = only || sideGait(rel, sp) || chooseGait(sp, nat, cur.name), g = measure(fig, anims, clip); if (!g) return null;
  const was = cur.c.speed ? cur.c : null;
  // keep step across a change of gait
  const from = was ? ((((cur.t * was.fps) / was.frames) % 1) + 1) % 1 * g.dur : g.dur * 0.92;
  if (fig.anim) fig.anim.warpTo = clamp(angDiff(g.dir, rel), -MOVE.warpMaxRad, MOVE.warpMaxRad) * (Math.abs(angDiff(g.dir, rel)) < 1.6 ? 1 : 0);
  return { clip, rate: gaitRate(sp, g.speed * scaleOf(fig)), from, fade: was ? MOVE.gaitFadeSec : 0.12 };
}

/** Keeps a passer-by's steps in time with how fast it is carried. */
export function keepStep(fig, anims, dt) {
  const root = fig.root.parent, cur = fig.cur; if (!root || dt <= 0 || !cur.c.speed) return;
  const K = fig.step ||= { x: root.position.x, z: root.position.z, v: 0 };
  const v = Math.hypot(root.position.x - K.x, root.position.z - K.z) / dt; K.x = root.position.x; K.z = root.position.z;
  if (v < 20) K.v = damp(K.v, v, 6, dt);
  if (K.v > 0.3) cur.speed = gaitRate(K.v, natural(fig, anims, cur.name));
}

// ------------------------------------------------------------ blows
/** Starts pacing a strike. `windup` and `total` are real seconds. */
export function strike(fig, clip, windup, total, quick) {
  const c = fig.anim.anims.clips[clip], S = { c: { hit: c.hit, pre: c.pre, len: (c.frames - 1) / c.fps }, t: 0, windup, total, quick };
  fig.play(clip, quick ? 0.05 : 0.12, { restart: true, from: strikeTime(S.c, 0, windup, total), speed: 0 });
  fig.anim.blow = S; fig.cur.blow = S;
}
export function paceBlow(fig, dt) {
  const S = fig.cur.blow; if (!S) { fig.anim.coilTo = 0; return; }
  S.t += dt; fig.cur.t = strikeTime(S.c, S.t, S.windup, S.total);
  fig.anim.coilTo = S.quick ? 0 : S.t < S.windup ? smooth(S.t / (S.windup * 0.7)) * (1 - smooth((S.t - S.windup + 0.12) / 0.12)) : 0;
}
/** A blow lands on this body, pushing along world direction (dx, dz). */
export function flinch(fig, dx, dz, k = 1) {
  const A = fig.anim; if (!A) return;
  const yaw = fig.root.parent ? fig.root.parent.rotation.y : 0, c = Math.cos(yaw), s = Math.sin(yaw);
  const lx = dx * c - dz * s, lz = dx * s + dz * c, j = MOVE.flinchRad * k * MOVE.flinchHz * 6.283 * 1.6;
  A.kick[0].v += lz * j; A.kick[1].v -= lx * j;
}

// ------------------------------------------------------------ per frame body dynamics
const W1 = V3(), W2 = V3(), W3 = V3(), INV = new THREE.Matrix4(), POLE = V3(), FOOT = [V3(), V3()];
function drive(fig, A, rig, dt) {
  const B = fig.bones, root = fig.root.parent || fig.root, k = rig.hip, cur = fig.cur, g = cur.c.speed && A.anims ? measure(fig, A.anims, cur.name) : null;
  if (dt > 0) {
    const p = root.position;
    if (!A.last || A.last.distanceToSquared(p) > 9) { (A.last ||= V3()).copy(p); A.vel.set(0, 0, 0); A.yawWas = root.rotation.y; for (const f of A.feet) { f.on = false; f.w = 0; } }
    W1.subVectors(p, A.last).divideScalar(dt); A.last.copy(p);
    const before = Math.hypot(A.vel.x, A.vel.z); A.vel.lerp(W1, 1 - Math.exp(-12 * dt)); const sp = Math.hypot(A.vel.x, A.vel.z);
    A.acc = damp(A.acc, clamp(((sp - before) / dt) * MOVE.accelLean, -MOVE.accelLeanMax, MOVE.accelLeanMax), 8, dt);
    const turn = angDiff(A.yawWas, root.rotation.y) / dt; A.yawWas = root.rotation.y;
    A.bank = damp(A.bank, clamp(-turn * sp * MOVE.bankGain * 0.25, -MOVE.bankMaxRad, MOVE.bankMaxRad), 7, dt);
  }
  const live = A.ground && !A.dead;
  // set this skeleton's soles on the ground
  A.sole = damp(A.sole || 0, g ? clamp(fig.J[17][1] - g.low, -0.05, 0.05) : 0, 10, dt);
  if (Math.abs(A.sole) > 1e-3) { B[0].position.y += A.sole; rig.fk(); }
  A.warp = damp(A.warp, g ? A.warpTo || 0 : 0, 10, dt);
  A.coil = damp(A.coil, A.coilTo, 14, dt);
  const kx = step(A.kick[0], 0, MOVE.flinchHz, 0.45, dt), kz = step(A.kick[1], 0, MOVE.flinchHz, 0.45, dt);
  FOOT[0].copy(rig.P[16]); FOOT[1].copy(rig.P[20]);
  if (live) {
    const lean = (g || Math.abs(A.acc) > 0.01) && !A.busy ? A.acc : 0, bank = g ? A.bank : 0;
    if (Math.abs(A.warp) > 0.005 || Math.abs(lean) > 0.003 || Math.abs(bank) > 0.003 || A.coil > 0.01) {
      // legs follow the path while the chest keeps facing ahead; the whole body leans into starts and turns
      rig.turn(0, euler(q1, lean * 0.5, A.warp, bank)); B[0].position.x -= bank * 0.3 * k; B[0].position.y -= A.coil * MOVE.stepDipM * k;
      rig.fk(1, 21);
      rig.turn(1, euler(q1, lean * 0.5 - A.coil * MOVE.coilRad * 0.5, -A.warp * 0.55 - A.coil * MOVE.coilRad, 0)); rig.fk(2, 2);
      rig.turn(2, euler(q1, -A.coil * MOVE.coilRad * 0.5, -A.warp * 0.45 - A.coil * MOVE.coilRad, 0)); rig.fk(3, 13);
    }
  }
  if (Math.abs(kx) + Math.abs(kz) > 0.002 && !A.dead) {
    rig.turn(1, euler(q1, kx * 0.4, kx * 0.3 * A.side, kz * 0.4)); rig.fk(2, 2); rig.turn(2, euler(q1, kx * 0.6, 0, kz * 0.6)); rig.fk(3, 13);
    rig.turn(5, euler(q1, kx * 0.7, 0, kz * 0.5));
  }

  // planted feet stay where they landed
  if (live && A.near && (g || A.feet[0].w > 0 || A.feet[1].w > 0 || A.coil > 0.01)) {
    fig.pivot.updateWorldMatrix(true, false); INV.copy(fig.pivot.matrixWorld).invert();
    const ph = g ? ((((cur.t / g.dur) % 1) + 1) % 1) : 0;
    for (let i = 0; i < 2; i++) {
      const F = A.feet[i], a = 14 + i * 4, ank = rig.P[a + 2], u = (ph + i * 0.5) % 1;
      const down = g ? u > 0.01 && u < g.duty * 0.95 && fig.fade > 0.5 : A.coil > 0.3;
      W2.copy(rig.P[a + 3]).applyMatrix4(fig.pivot.matrixWorld);
      if (down && !F.on) { F.on = true; F.at.copy(W2); if (F.w > 0) F.at.addScaledVector(F.off, F.w); F.w = 1; F.off.set(0, 0, 0); }
      if (F.on) {
        F.off.subVectors(F.at, W2); F.off.y = 0;
        if (!down || F.off.length() > MOVE.lockMaxM * scaleOf(fig)) F.on = false;
      } else F.w = Math.max(0, F.w - dt / MOVE.lockFadeSec);
      if (F.w <= 0 && !(A.coil > 0.01)) continue;
      W3.copy(ank).applyMatrix4(fig.pivot.matrixWorld).addScaledVector(F.off, smooth(F.w)).applyMatrix4(INV);
      if (!g && A.coil > 0.01) W3.y = FOOT[i].y;
      POLE.subVectors(rig.P[a + 1], rig.P[a]).add(W1.set(0, 0, 0.15 * k).applyAxisAngle(Y, A.warp));
      rig.reach(a, W3, POLE);
    }
  }

  // the off hand finds the shaft
  A.twoW = damp(A.twoW, A.two && A.two.visible && (cur.c.two || cur.name === 'spearGuard') ? 1 : 0, 18, dt);
  if (A.twoW > 0.02 && A.two) {
    const h = A.two; W1.copy(h.position).applyQuaternion(rig.R[13]).add(rig.P[13]);
    W2.set(0, 1, 0).applyQuaternion(q2.multiplyQuaternions(rig.R[13], h.quaternion));
    // slide to wherever along the shaft the clip put the left hand
    const along = clamp(W3.subVectors(rig.P[9], W1).dot(W2), 0.2 * k, 0.7 * k);
    W1.addScaledVector(W2, along);
    // wrist sits behind the fist
    W3.set(0.087 * k, -0.03 * k, 0).applyQuaternion(rig.R[9]); W1.sub(W3).lerp(rig.P[9], 1 - A.twoW);
    POLE.subVectors(rig.P[8], rig.P[7]);
    rig.reach(7, W1, POLE);
  }
}
