// Key-pose authoring. A spec describes the body in plain terms; solve() turns it into a Pose
// and anim() interpolates a list of keyed specs into a Seq.
//
// Angles are degrees: [pitch, yaw, roll] = bend forward, turn to the left, lean to the left.
// Positions are metres in the actor's frame: +X left, +Y up, +Z forward.
import { M, B, NB, CH, Pose, sk, Q, add, sub, mul, mix, dot, cross, len, norm, rotY, clamp, lerp, smooth, DEG, Seq, lq, setL, wq, wp, fixTwist, steadyTwist, HAND_POSES, setHand, HIPS, SPINE, CHEST, UCHEST, NECK, HEAD } from './motion.mjs';
import { REST } from '../../../../games/the-matrix/core/rig.js';

export const E = a => Q.e(a[0] * DEG, a[1] * DEG, -a[2] * DEG);
const SIDES = ['L', 'R'];

// ------------------------------------------------------------------ spec defaults
export const STAND = {
  hip: [0, 0.965, 0], rot: [0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0], look: [0, 1.6, 5], lookW: 0.8,
  sh: [0, 0, 0, 0], // shoulder raise L, forward L, raise R, forward R
  L: { at: [0.24, 0.93, 0.02], sp: 'c', pole: [0.3, -0.2, -1], f: 'relaxed' },
  R: { at: [-0.24, 0.93, 0.02], sp: 'c', pole: [-0.3, -0.2, -1], f: 'relaxed' },
  fL: { at: [0.12, 0, 0], yaw: 8, pitch: 0 },
  fR: { at: [-0.12, 0, 0], yaw: -8, pitch: 0 },
  ch: {},
};

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
// Deep-merge a partial spec over a base.
export function P(base, ...over) {
  let o = structuredClone(base);
  for (const k of ['L', 'R', 'fL', 'fR']) if (o[k]) { delete o[k].via; delete o[k].step; delete o[k].arc; }
  for (const s of over) {
    if (!s) continue;
    if (s.rot && !s.rotQ) delete o.rotQ;
    for (const k in s) {
      const v = s[k];
      if ((k === 'L' || k === 'R') && v.at && !v.keep) {
        // a new hand target replaces the old one, inheriting only the grip and space
        const sp = v.sp || o[k].sp || 'w';
        o[k] = { f: o[k].f, sp, ...(sp === (o[k].sp || 'w') && o[k].pole ? { pole: o[k].pole } : {}), ...structuredClone(v) };
      } else if ((k === 'fL' || k === 'fR') && v.at && o[k].air && !v.air && v.yaw === undefined && v.at[1] > 0.2) { o[k] = { ...o[k], ...structuredClone(v) }; if (!v.via) delete o[k].via; } // nudging a raised foot
      else if ((k === 'fL' || k === 'fR') && v.at && (!!v.air !== !!o[k].air || (v.sp || 'w') !== (o[k].sp || 'w') || (!!v.ank !== !!o[k].ank && (v.ank || v.dir)))) o[k] = structuredClone(v);
      else if (isObj(v) && isObj(o[k])) { o[k] = { ...o[k], ...structuredClone(v) }; if (!v.via) delete o[k].via; if (v.step === undefined) delete o[k].step; }
      else o[k] = structuredClone(v);
    }
  }
  return o;
}
// Mirror a spec left-right.
export function mir(s) {
  const o = structuredClone(s), X = v => (v ? [-v[0], v[1], v[2]] : v), A = v => (v ? [v[0], -v[1], -v[2]] : v);
  o.hip = X(o.hip); o.rot = A(o.rot); o.spine = A(o.spine); o.head = A(o.head); if (o.look) o.look = X(o.look);
  if (o.sh) o.sh = [o.sh[2], o.sh[3], o.sh[0], o.sh[1]];
  const limb = l => { if (!l) return l; const r = { ...l }; for (const k of ['at', 'pole', 'dir', 'palm', 'up', 'via']) if (r[k]) r[k] = X(r[k]); if (r.yaw !== undefined) r.yaw = -r.yaw; if (r.roll !== undefined) r.roll = -r.roll; return r; };
  [o.L, o.R] = [limb(s.L), limb(s.R)]; [o.fL, o.fR] = [limb(s.fL), limb(s.fR)];
  if (o.ch) { const c = { ...o.ch }; [c.plantL, c.plantR] = [o.ch.plantR, o.ch.plantL]; for (const k in c) if (c[k] === undefined) delete c[k]; o.ch = c; }
  if (o.spin) o.spin = A(o.spin);
  if (o.pivot) o.pivot = X(o.pivot);
  return o;
}

// ------------------------------------------------------------------ solving
const SPW = [0.3, 0.35, 0.35];
const handCh = f => (typeof f === 'string' ? HAND_POSES[f] || HAND_POSES.relaxed : f || HAND_POSES.relaxed);

// Transform a point given in rest-body coordinates attached to bone b.
function inSpace(sp, v, fr) {
  if (!sp || sp === 'w') return v;
  if (sp === 'b') return add(fr.o, rotY(v, fr.yaw)); // body frame: hip xz + heading, y absolute
  if (sp === 'o') return add(fr.o, v);               // follows the hips horizontally
  if (sp === 'm') return add(fr.m, v);               // follows the hips on all axes
  const b = sp === 'c' ? UCHEST : sp === 'h' ? HEAD : sp === 'p' ? HIPS : UCHEST;
  return add(wp(b), Q.rot(wq(b), sub(v, REST[bName(b)])));
}
const flat = sp => !sp || sp === 'w' || sp === 'b' || sp === 'o' || sp === 'm';
function dirSpace(sp, v, fr) {
  if (!sp || sp === 'w' || sp === 'o' || sp === 'm') return v;
  if (sp === 'b') return rotY(v, fr.yaw);
  const b = sp === 'c' ? UCHEST : sp === 'h' ? HEAD : sp === 'p' ? HIPS : UCHEST;
  return Q.rot(wq(b), v);
}
const bName = b => (b === UCHEST ? 'upperChest' : b === HEAD ? 'head' : 'hips');

// Orientation from the direction the spine points and the direction the chest faces, for tumbling bodies.
export const orient = (up, fwd) => Q.align([0, 1, 0], [0, 0, 1], norm(up), norm(fwd));
// Whole-body rotation about a pivot (flips, cartwheels): spin = [pitch, yaw, roll].
function bodyXform(s) {
  let hip = s.hip, q = s.rotQ || E(s.rot);
  if (s.spin) {
    const sq = s.spinQ || E(s.spin), piv = s.pivot || s.hip;
    hip = add(piv, Q.rot(sq, sub(hip, piv))); q = Q.mul(sq, q);
    return { hip, q, sq, piv };
  }
  return { hip, q, sq: null, piv: null };
}

function torso(p, s) {
  const X = bodyXform(s);
  p.p.set(X.hip); setL(p, HIPS, X.q);
  [SPINE, CHEST, UCHEST].forEach((b, i) => setL(p, b, E(mul(s.spine, SPW[i]))));
  sk.fk(p, 0, 4);
  // head
  const cq = wq(UCHEST);
  let hq = s.headQ || E(s.head || [0, 0, 0]);
  if (!s.headQ && s.look && (s.lookW ?? 1) > 0) {
    const hp = sk.point([0, 0, 0], 0, UCHEST, 0, 0.3, 0.02);
    let tgt = s.look; if (X.sq && s.spinLook) tgt = add(X.piv, Q.rot(X.sq, sub(tgt, X.piv)));
    const d = Q.rot(Q.inv(cq), norm(sub(tgt, hp)));
    const ay = Math.atan2(d[0], d[2]), yaw = clamp(ay, -1.35, 1.35), pitch = clamp(-Math.asin(clamp(d[1], -1, 1)), -0.9, 0.9);
    // a target passing behind lets go rather than snapping from one side to the other
    const lq_ = Q.slerp([0, 0, 0, 1], Q.e(pitch, yaw, 0), (s.lookW ?? 1) * (1 - smooth((Math.abs(ay) - 2.0) / 0.9)));
    hq = Q.mul(lq_, hq);
  }
  X.hq = hq;
  setL(p, NECK, Q.scale(hq, 0.4)); setL(p, HEAD, Q.scale(hq, 0.6));
  const sh = s.sh || [0, 0, 0, 0];
  for (let i = 0; i < 2; i++) {
    const g = i ? -1 : 1;
    setL(p, B['shoulder' + SIDES[i]], Q.e(0, -sh[i * 2 + 1] * DEG * g, sh[i * 2] * DEG * g));
  }
  sk.fk(p);
  return X;
}

function frameOf(s, X) {
  return { o: [s.hip[0], 0, s.hip[2]], m: [s.hip[0], s.hip[1] - 0.98, s.hip[2]], yaw: (s.rot[1] + (s.spin ? s.spin[1] : 0)) * DEG };
}

// Resolve a hand spec to world values against the current torso.
function handW(h, i, fr, X) {
  const g = i ? -1 : 1, sp = h.sp || 'w';
  const xf = v => (X.sq && h.spin !== false && flat(sp) ? add(X.piv, Q.rot(X.sq, sub(v, X.piv))) : v);
  const xd = v => (X.sq && h.spin !== false && flat(sp) ? Q.rot(X.sq, v) : v);
  const at = xf(inSpace(sp, h.at, fr));
  const osp = h.osp || sp;
  const pole = norm(xd(dirSpace(h.psp || sp, h.pole || [0.5 * g, -1, -0.3], fr)));
  let q = null;
  if (h.dir || h.palm) {
    const sh = wp(B['upperArm' + SIDES[i]]);
    const dir = norm(xd(dirSpace(osp, h.dir || [0, 0, 1], fr)));
    const d0 = h.dir ? dir : norm(sub(at, sh));
    const palm = norm(xd(dirSpace(osp, h.palm || [-g, 0, 0], fr)));
    q = Q.align([g, 0, 0], [0, -1, 0], d0, palm);
  }
  return { at, pole, q, wr: h.wr || [0, 0, 0], f: handCh(h.f), grip: h.grip ? 1 : 0, lim: h.lim || 1.45 };
}

function footW(f, i, fr, X) {
  const g = i ? -1 : 1, sp = f.sp || 'w';
  const xf = v => (X.sq && f.spin !== false && flat(sp) ? add(X.piv, Q.rot(X.sq, sub(v, X.piv))) : v);
  const xd = v => (X.sq && f.spin !== false && flat(sp) ? Q.rot(X.sq, v) : v);
  const yaw = (f.yaw || 0) * DEG, pitch = (f.pitch || 0) * DEG, roll = (f.roll || 0) * DEG;
  let q = Q.e(pitch, yaw, -roll * DEG);
  let at;
  if (f.air || sp === 'p' || sp === 'c') {
    at = inSpace(sp, f.at, fr);
    if (sp === 'p' || sp === 'c' || sp === 'b') q = Q.mul(spaceQ(sp, fr), q);
    if (f.dir) { // toe direction and shin-up reference
      const d = norm(dirSpace(sp, f.dir, fr)), up = norm(dirSpace(sp, f.up || [0, 1, 0], fr));
      q = Q.align([0, 0, 1], [0, 1, 0], d, up);
    }
  } else {
    // grounded: `at` is the floor point under the ankle; pitch pivots about the ball (+) or heel (-)
    const base = inSpace(sp, f.at, fr);
    const yq = sp === 'b' ? Q.mul(Q.y(fr.yaw), Q.y(yaw)) : Q.y(yaw);
    q = Q.mul(yq, Q.e(pitch, 0, -roll * DEG));
    const piv = pitch > 0 ? [0, 0, 0.13] : [0, 0, -0.06];
    const ank = [0, 0.09, 0];
    const local = add(piv, Q.rot(Q.e(pitch, 0, -roll * DEG), sub(ank, piv)));
    at = add(base, Q.rot(yq, local));
  }
  let pole = f.pole ? dirSpace(f.psp || sp, f.pole, fr) : Q.rot(q, [0.15 * g, 0.3, 1]);
  if (!f.pole && !f.air) pole = Q.rot(Q.y(yaw + (sp === 'b' ? fr.yaw : 0)), [0.12 * g, 0.1, 1]);
  at = xf(at); pole = norm(xd(pole)); if (X.sq && f.spin !== false && flat(sp)) q = Q.mul(X.sq, q);
  const toe = f.toe !== undefined ? f.toe * DEG : !f.air && pitch > 0 && f.at[1] < 0.05 ? -pitch : 0;
  // `ank` poses the foot from the shin: [point the toes, turn out, tilt the sole in]
  const ank = f.ank ? Q.mul(Q.mul(Q.y(f.ank[1] * DEG * g), Q.x(f.ank[0] * DEG)), Q.z(-(f.ank[2] || 0) * DEG * g)) : null;
  return { at, pole, q, toe, ank, air: !!(f.air || sp === 'p'), free: f.free, plant: f.air || sp === 'p' || f.at[1] > 0.03 ? 0 : 1 };
}
// Keep an airborne ankle inside what an ankle can do.
function ankle(r) {
  const tw = M.qnorm([0, r[1], 0, r[3]]), ta = 2 * Math.atan2(tw[1] * Math.sign(tw[3] || 1), Math.abs(tw[3]));
  const sv = Q.log(Q.mul(r, Q.inv(tw)));
  const x = clamp(sv[0], -0.75, 1.25), z = clamp(sv[2], -0.6, 0.6);
  return Q.mul(Q.exp([x, 0, z]), Q.y(clamp(ta, -0.6, 0.6)));
}
const spaceQ = (sp, fr) => (sp === 'b' ? Q.y(fr.yaw) : sp === 'p' ? wq(HIPS) : sp === 'c' ? wq(UCHEST) : sp === 'h' ? wq(HEAD) : [0, 0, 0, 1]);

// Bend direction of limb i perpendicular to the axis from its root to `at`.
function bendOf(i, at, pole) {
  const d = norm(sub(at, wp(sk.limbs[i].u))), b = sub(pole, mul(d, dot(pole, d))), l = len(b);
  return { d, b: l > 1e-4 ? mul(b, 1 / l) : null, l };
}
// Rotate unit vector a toward b about axis d.
function turnAbout(a, b, d, u) {
  const ang = Math.atan2(dot(cross(a, b), d), dot(a, b));
  return Q.rot(Q.axis(d, ang * u), a);
}
function applyHand(p, i, h, rec) {
  const L = sk.limbs[i], g = L.s;
  let at = h.at;
  if (h.grip > 0 && h.q) at = mix(at, sub(at, Q.rot(h.q, [0.08 * g, -0.03, 0])), h.grip);
  // automatic clavicle assist for high or long reaches
  const shb = L.u - 1;
  sk.fk(p, shb, shb + 2);
  const cq = wq(UCHEST), rel = Q.rot(Q.inv(cq), sub(at, wp(L.u))), d = len(rel), dn = mul(rel, 1 / (d || 1));
  const up = clamp(dn[1], -0.2, 1) * 0.28, fw = clamp((d - 0.4) / 0.2, 0, 1) * clamp(dn[2] - dn[0] * g * 0.5, -0.5, 1) * 0.22;
  setL(p, shb, Q.mul(lq(p, shb), Q.e(0, -fw * g, up * g)));
  sk.fk(p, shb, L.e + 1);
  setL(p, L.e, [0, 0, 0, 1]);
  const B0 = bendOf(i, at, h.pole);
  let pole = h.pole;
  if (rec) { rec.arm[i] = B0; if (rec.fixArm?.[i]) pole = rec.fixArm[i]; }
  sk.ik(p, i, at[0], at[1], at[2], pole[0], pole[1], pole[2], false, 1, 0.015);
  // wrist relative: [flex toward palm, deviation toward thumb, twist]
  const wr = h.wr;
  const relq = Q.mul(Q.mul(Q.x(wr[2] * DEG), Q.y(-wr[1] * DEG * g)), Q.z(-wr[0] * DEG * g));
  const fq = wq(L.l);
  // keep the wrist inside a plausible range
  const local = q => {
    let r = Q.mul(Q.inv(fq), q);
    const twq = M.qnorm([r[0], 0, 0, r[3]]);
    let sw = Q.mul(r, Q.inv(twq)); const sv = Q.log(sw), sa = len(sv);
    const lim = h.lim || 1.45; if (sa > lim) { sw = Q.exp(mul(sv, lim / sa)); r = Q.mul(sw, twq); }
    return r;
  };
  let r = relq;
  if (h.la) r = Q.slerp(h.la, h.lb, h.u); // travel between the wrists solved at the keys
  else if (h.q) r = local(h.q);
  setL(p, L.e, r);
  setHand(p.c, i, h.f);
}
function applyFoot(p, i, f, rec) {
  const L = sk.limbs[2 + i];
  let pole = f.pole;
  if (rec) { rec.leg[i] = bendOf(2 + i, f.at, f.pole); if (rec.fixLeg?.[i]) pole = rec.fixLeg[i]; }
  sk.ik(p, 2 + i, f.at[0], f.at[1], f.at[2], pole[0], pole[1], pole[2], false, 1, 0.01);
  if (f.la) setL(p, L.e, Q.slerp(f.la, f.lb, f.u));
  else if (f.ank) setL(p, L.e, f.ank);
  else {
    sk.setWorld(p, L.e, f.q);
    if (f.air && !f.free) setL(p, L.e, ankle(lq(p, L.e)));
    else if (f.lim > 0) { const r = lq(p, L.e); setL(p, L.e, f.lim >= 1 ? ankle(r) : Q.slerp(r, ankle(r), f.lim)); }
  }
  setL(p, L.e + 1, Q.x(f.toe));
  sk.fkLimb(p, L);
  p.c[CH.plantL + i] = f.plant;
}
// Lower the hips if a planted foot is out of reach.
function fitHips(p, feet) {
  let drop = 0;
  for (let i = 0; i < 2; i++) {
    const f = feet[i]; if (f.plant < 0.5) continue;
    const L = sk.limbs[2 + i], d = sub(f.at, wp(L.u)), max = (L.la + L.lb) * 0.985, h = Math.hypot(d[0], d[2]);
    if (len(d) > max && h < max) drop = Math.max(drop, -d[1] - Math.sqrt(max * max - h * h));
  }
  if (drop > 0) { p.p[1] -= Math.min(drop, 0.3); sk.fk(p); }
}

function finish(p, s, hs, fs, rec) {
  if (s.fit !== false) fitHips(p, fs);
  for (let i = 0; i < 2; i++) applyFoot(p, i, fs[i], rec);
  for (let i = 0; i < 2; i++) applyHand(p, i, hs[i], rec);
  if (!rec) fixTwist(p, 0.55);
  for (const k in s.ch || {}) p.c[CH[k]] = s.ch[k];
  return p;
}

export function solve(s) {
  const p = new Pose(), X = torso(p, s), fr = frameOf(s, X);
  const fs = [footW(s.fL, 0, fr, X), footW(s.fR, 1, fr, X)];
  if (s.fit !== false) fitHips(p, fs);
  const hs = [handW(s.L, 0, fr, X), handW(s.R, 1, fr, X)];
  return finish(p, { ...s, fit: false }, hs, fs);
}

// ------------------------------------------------------------------ interpolation
export const EASE = {
  lin: u => u,
  io: u => u * u * (3 - 2 * u),
  io3: u => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2),
  in: u => u * u,
  in3: u => u * u * u,
  out: u => 1 - (1 - u) * (1 - u),
  out3: u => 1 - (1 - u) ** 3,
  out5: u => 1 - (1 - u) ** 5,
  // strike: gathers, then accelerates hard into contact
  hit: u => 0.2 * u + 0.8 * u * u * (0.5 + 0.5 * u),
  // straight out of guard: moving at once, still fastest at contact
  drive: u => 0.45 * u + 0.55 * u * u,
  snap: u => 1 - (1 - u) ** 4,
  // an impact: fastest at once, without spending most of the motion in the first frame
  jolt: u => 0.25 * u + 0.75 * (1 - (1 - u) ** 3),
  back: u => { const c = 1.4; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; },
  hold: u => (u < 1 ? 0 : 1),
};

// Hermite spline through keys with optional per-segment easing.
// keys: [{t, v:[...], e}] where e eases the segment arriving at that key.
function curve(keys, loop, dur) {
  const n = keys.length, dim = keys[0].v.length;
  const tan = keys.map((k, i) => {
    let a = keys[i - 1], b = keys[i + 1], ta = a?.t, tb = b?.t;
    if (loop) { if (!a || i === 0) { a = keys[n - 2]; ta = a.t - dur; } if (!b || i === n - 1) { b = keys[1]; tb = b.t + dur; } }
    if (!a || !b || k.stop) return new Array(dim).fill(0);
    return k.v.map((v, d) => {
      const s0 = (v - a.v[d]) / (k.t - ta), s1 = (b.v[d] - v) / (tb - k.t);
      if (s0 * s1 <= 0) return 0; // no overshoot at extrema
      const m = (s0 * (tb - k.t) + s1 * (k.t - ta)) / (tb - ta);
      return Math.sign(m) * Math.min(Math.abs(m), 3 * Math.min(Math.abs(s0), Math.abs(s1)));
    });
  });
  return t => {
    if (loop) { t %= dur; if (t < 0) t += dur; }
    if (t <= keys[0].t) return { i: 0, j: 0, u: 0, v: keys[0].v };
    if (t >= keys[n - 1].t) return { i: n - 1, j: n - 1, u: 0, v: keys[n - 1].v };
    let i = 0; while (keys[i + 1].t < t) i++;
    const A = keys[i], Bk = keys[i + 1], h = Bk.t - A.t, u = (t - A.t) / h;
    if (Bk.e) { const w = (EASE[Bk.e] || EASE.io)(u); return { i, j: i + 1, u: w, v: A.v.map((v, d) => v + (Bk.v[d] - v) * w) }; }
    const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    const ta = A.e || A.stop ? null : tan[i], tb = tan[i + 1];
    return { i, j: i + 1, u: h01, v: A.v.map((v, d) => h00 * v + h10 * h * (ta ? ta[d] : 0) + h01 * Bk.v[d] + h11 * h * tb[d]) };
  };
}

const torsoVec = s => [...s.hip, ...s.rot, ...s.spine, ...(s.sh || [0, 0, 0, 0]), ...(s.spin || [0, 0, 0]), ...(s.pivot || s.hip)];
const headVec = s => [...(s.head || [0, 0, 0]), ...(s.look || [0, 1.6, 5]), s.look ? s.lookW ?? 1 : 0];

// anim(dur, [[t, spec, ease?], ...], {loop, fps, lag:{hip,spine,arm,head,leg}, arc})
// A key's ease shapes the motion arriving at it. ease may be an object per group: {all, body, arm, leg, head}.
export const RATE = { min: 0 };
export function anim(dur, keys, o = {}) {
  const loop = !!o.loop, fps = Math.max(o.fps || 30, loop ? 0 : RATE.min);
  keys = keys.map(([t, s, e]) => ({ t, s, e }));
  if (loop && keys[keys.length - 1].t < dur - 1e-6) keys.push({ t: dur, s: keys[0].s, e: o.close });
  const ez = (e, g) => (e && typeof e === 'object' ? e[g] ?? e.all : e);
  const mk = (fn, g) => curve(keys.map(k => ({ t: k.t, v: fn(k.s), e: ez(k.e, g) })), loop, dur);
  const lag = { hip: -0.03, spine: -0.015, arm: 0, head: 0.03, leg: 0, ...(o.lag || {}) };
  const cHip = mk(s => torsoVec(s), 'body'), cSp = mk(s => s.spine, 'body'), cHead = mk(headVec, 'head');
  const cArmG = ['L', 'R'].map(k => curve(keys.map(kk => ({ t: kk.t, v: [0], e: kk.e && typeof kk.e === 'object' ? kk.e[k] ?? kk.e.arm ?? kk.e.all : kk.e })), loop, dur));
  const cLeg = ['fL', 'fR'].map(k => curve(keys.map(kk => ({ t: kk.t, v: [0], e: kk.e && typeof kk.e === 'object' ? kk.e[k] ?? kk.e.leg ?? kk.e.all : kk.e })), loop, dur));
  const chans = [...new Set(keys.flatMap(k => Object.keys(k.s.ch || {})))];
  const cCh = chans.length ? mk(s => chans.map(c => s.ch?.[c] ?? (c === 'look' ? 1 : 0)), 'body') : null;
  const anySpin = keys.some(k => k.s.spin), anyQ = keys.some(k => k.s.rotQ);
  const n = Math.max(2, Math.round(dur * fps) + 1), fr = [], recs = [];
  // lag fades out at the ends so the first and last frames match their keys
  // `lead` ends the body's lead at that time, so the hips do not pull away from a limb still held out
  const lt = (t, l) => { if (loop || !l) return t + l; const w = Math.min(1, t / 0.1, (dur - t) / 0.1, l < 0 && o.lead !== undefined ? (o.lead - t) / 0.06 : 1); return t - l * Math.max(0, w); };
  // each key solved on its own, for wrists and elbows to travel between
  const solved = [];
  const keyPose = i => {
    if (solved[i]) return solved[i];
    const sp = keys[i].s, p = new Pose(), X = torso(p, sp), fr0 = frameOf(sp, X), rec = { arm: [], leg: [] };
    const fs = [footW(sp.fL, 0, fr0, X), footW(sp.fR, 1, fr0, X)];
    if (sp.fit !== false) fitHips(p, fs);
    const hs = [handW(sp.L, 0, fr0, X), handW(sp.R, 1, fr0, X)];
    finish(p, { fit: false }, hs, fs, rec);
    const ci = Q.inv(wq(UCHEST));
    const hi = Q.inv(wq(HIPS));
    const rel = [0, 1].map(k => Q.rot(ci, sub(wp(sk.limbs[k].e), wp(sk.limbs[k].u))));
    return (solved[i] = { hq: X.hq, rel, hs, fs, cq: wq(UCHEST), wr: [0, 1].map(k => lq(p, sk.limbs[k].e)), bend: [0, 1].map(k => Q.rot(ci, rec.arm[k].b || [0, -1, 0])),
      ank: [0, 1].map(k => lq(p, sk.limbs[2 + k].e)), knee: [0, 1].map(k => Q.rot(hi, rec.leg[k].b || [0, 0, 1])), fq: fs.map(f => f.q) });
  };
  for (let k = 0; k < keys.length; k++) keyPose(k);
  const swingWay = [], segs = [];
  // Choices about how a limb travels between two keys are made once for the whole stretch,
  // measured halfway through it, so the path cannot switch in mid-flight.
  const segOf = i => {
    if (segs[i]) return segs[i];
    const A = keys[i].s, Z = keys[i + 1].s, ka = keyPose(i), kb = keyPose(i + 1);
    const mid = (cHip((keys[i].t + keys[i + 1].t) / 2)).v;
    const s = { hip: mid.slice(0, 3), rot: mid.slice(3, 6), spine: mix(A.spine, Z.spine, 0.5), sh: mid.slice(9, 13), head: [0, 0, 0], look: null, lookW: 0, headQ: ka.hq };
    if (anySpin) { s.spin = mid.slice(13, 16); s.pivot = mid.slice(16, 19); }
    if (A.rotQ || Z.rotQ) s.rotQ = Q.slerp(A.rotQ || E(A.rot), Z.rotQ || E(Z.rot), 0.5);
    const p = new Pose(), X = torso(p, s), fr0 = frameOf(s, X);
    const leg = ['fL', 'fR'].map((k, j) => {
      const a = footW(A[k], j, fr0, X), b = footW(Z[k], j, fr0, X), hp = wp(sk.limbs[2 + j].u), ra = sub(a.at, hp), rb = sub(b.at, hp), l0 = len(ra), l1 = len(rb);
      return { round: l0 > 0.1 && l1 > 0.1 && dot(ra, rb) / (l0 * l1) <= -0.5, swing: dot(ka.fs[j].pole, kb.fs[j].pole) < 0.5 || dot(a.pole, b.pole) < 0.5 };
    });
    const arm = ['L', 'R'].map((k, j) => {
      const a = handW(A[k], j, fr0, X), b = handW(Z[k], j, fr0, X), qa = ka.hs[j].q, qb = kb.hs[j].q;
      return { local: !!(qa || qb) && (!qa || !qb || M.qangle(qa, 0, qb, 0) > 1.6), swing: dot(ka.hs[j].pole, kb.hs[j].pole) < 0.7 || dot(a.pole, b.pole) < 0.7 || M.qangle(ka.cq, 0, kb.cq, 0) > 0.8 };
    });
    return (segs[i] = { leg, arm });
  };
  for (let k = 0; k + 1 < keys.length; k++) segOf(k);
  for (let f = 0; f < n; f++) {
    const t = (f / (n - 1)) * dur;
    const hv = cHip(lt(t, lag.hip)).v, sv = cSp(lt(t, lag.spine)).v, dv = cHead(lt(t, lag.head)).v;
    const s = { hip: hv.slice(0, 3), rot: hv.slice(3, 6), spine: sv, sh: hv.slice(9, 13), head: dv.slice(0, 3), look: dv.slice(3, 6), lookW: dv[6] };
    {
      // gaze that swings wide turns the neck directly instead of dragging the target through the head
      const c = cHead(lt(t, lag.head)), A = keys[c.i].s, Z = keys[c.j].s;
      if (c.i !== c.j && A.look && Z.look) {
        const da = norm(sub(A.look, A.hip)), dz = norm(sub(Z.look, Z.hip));
        if (dot(da, dz) < 0.3) s.headQ = Q.slerp(keyPose(c.i).hq, keyPose(c.j).hq, clamp(c.u, 0, 1));
      }
    }
    if (anySpin) { s.spin = hv.slice(13, 16); s.pivot = hv.slice(16, 19); }
    if (anyQ) { const c = cHip(lt(t, lag.hip)), a = keys[c.i].s, b = keys[c.j].s; if (a.rotQ || b.rotQ) s.rotQ = Q.slerp(a.rotQ || E(a.rot), b.rotQ || E(b.rot), c.u); }
    const near = keys[cHip(t).i].s; s.fit = near.fit; s.spinLook = near.spinLook;
    const p = new Pose(), X = torso(p, s), fr0 = frameOf(s, X);
    const fs = ['fL', 'fR'].map((k, i) => {
      const c = cLeg[i](lt(t, lag.leg)), A = keys[c.i].s[k], Bq = keys[c.j].s[k];
      const a = footW(A, i, fr0, X); if (c.i === c.j) return a;
      const b = footW(Bq, i, fr0, X); let u = c.u;
      const dist = Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2]);
      const stepH = Bq.step ?? (a.plant && b.plant && dist > 0.06 ? Math.min(0.14, 0.04 + dist * 0.25) : 0);
      // two feet that move in the same beat take turns, the one leading the way first
      if (stepH && Bq.step === undefined && o.stagger !== false) {
        const ok = i ? 'fL' : 'fR', OA = keys[c.i].s[ok], OB = keys[c.j].s[ok];
        if (!OA.air && !OB.air && OB.step === undefined && (OA.sp || 'w') === 'w' && (OB.sp || 'w') === 'w' && (A.sp || 'w') === 'w') {
          const od = [OB.at[0] - OA.at[0], OB.at[2] - OA.at[2]], ol = Math.hypot(od[0], od[1]);
          if (ol > 0.06 && keys[c.j].t - keys[c.i].t > 0.12) {
            const dx = b.at[0] - a.at[0], dz = b.at[2] - a.at[2], lead = (a.at[0] - OA.at[0]) * dx + (a.at[2] - OA.at[2]) * dz;
            const first = Math.abs(lead) < 1e-4 ? i === 0 : lead > 0, span = o.stagger ?? 0.65;
            u = smooth(clamp((u - (first ? 0 : 1 - span)) / span, 0, 1));
          }
        }
      }
      let at = mix(a.at, b.at, u);
      if (stepH) at[1] += Math.sin(Math.PI * clamp(u, 0, 1)) * stepH;
      let pole = norm(mix(a.pole, b.pole, u)), la = null, lb = null, lim = 0;
      if (a.air || b.air) {
        const ka = keyPose(c.i), kb = keyPose(c.j), w = clamp(u, 0, 1);
        // legs swing about the hip
        const hp = wp(sk.limbs[2 + i].u), ra = sub(a.at, hp), rb = sub(b.at, hp), l0 = len(ra), l1 = len(rb), arc = Bq.arc ?? (a.air && b.air ? 0.7 : 0.4);
        const S = segOf(c.i).leg[i];
        if (arc > 0 && !S.round) at = mix(at, add(hp, mul(norm(sub(at, hp)), lerp(l0, l1, u))), arc);
        else if (arc > 0) {
          // passing under the body: go round by the knee side
          const na = mul(ra, 1 / l0), nb = mul(rb, 1 / l1), mid = norm(add(add(na, nb), Q.rot(wq(HIPS), [0.5 * (i ? -1 : 1), -0.6, 0.6])));
          const dir = w < 0.5 ? norm(mix(na, mid, w * 2)) : norm(mix(mid, nb, w * 2 - 1));
          at = add(hp, mul(dir, lerp(l0, l1, u)));
        }
        // swinging round must not carry the foot through the floor
        if (arc > 0) at[1] = Math.max(at[1], Math.min(0.08, a.at[1], b.at[1]));
        // the ankle travels between the angles solved at the keys
        if (a.ank || b.ank || M.qangle(ka.fq[i], 0, kb.fq[i], 0) > 0.8) { la = ka.ank[i]; lb = kb.ank[i]; }
        // otherwise keep the ankle limit the keys were solved with, so the foot does not snap on arrival
        else lim = lerp(a.air && !a.free ? 1 : 0, b.air && !b.free ? 1 : 0, w);
        if (S.swing) {
          const hq_ = wq(HIPS), A0 = ka.knee[i], B0 = kb.knee[i];
          let k = dot(A0, B0) < -0.8 ? mix(A0, [0, 0, 1], Math.sin(Math.PI * w)) : mix(A0, B0, w);
          if (dot(A0, B0) < -0.8 && w > 0.5) k = mix([0, 0, 1], B0, w * 2 - 1);
          pole = norm(Q.rot(hq_, k));
        }
      }
      if (Bq.via) { const w = Math.sin(Math.PI * clamp(u, 0, 1)); for (let d = 0; d < 3; d++) at[d] += Bq.via[d] * w; }
      return { at, pole, q: Q.slerp(a.q, b.q, clamp(u, 0, 1)), la, lb, lim, u: clamp(u, 0, 1), free: 1, toe: lerp(a.toe, b.toe, u), plant: stepH && u > 0.05 && u < 0.95 ? 0 : lerp(a.plant, b.plant, u) };
    });
    if (s.fit !== false) fitHips(p, fs);
    const hs = ['L', 'R'].map((k, i) => {
      const c = cArmG[i](lt(t, lag.arm + (lag[k] || 0))), A = keys[c.i].s[k], Bq = keys[c.j].s[k];
      const a = handW(A, i, fr0, X); if (c.i === c.j) return a;
      const b = handW(Bq, i, fr0, X), u = c.u;
      // blend cartesian and spherical paths about the shoulder
      const sh = wp(sk.limbs[i].u), k0 = keyPose(c.i), k1 = keyPose(c.j);
      let ra = sub(a.at, sh), rb = sub(b.at, sh);
      // through a big turn of the body, hands ride with the chest
      if (M.qangle(k0.cq, 0, k1.cq, 0) > 1.2 && !(Bq.grip && A.grip)) {
        const cq = wq(UCHEST), e0 = smooth(u / 0.3), e1 = smooth((1 - u) / 0.3);
        ra = mix(ra, Q.rot(cq, k0.rel[i]), e0); rb = mix(rb, Q.rot(cq, k1.rel[i]), e1);
      }
      const la = len(ra), lb = len(rb);
      let at = add(sh, mix(ra, rb, u));
      const arc = Bq.arc ?? o.arc ?? 0.6;
      if (arc > 0 && la > 0.05 && lb > 0.05) {
        let dir = norm(sub(at, sh));
        const na = mul(ra, 1 / la), nb = mul(rb, 1 / lb), opp = dot(na, nb);
        if (opp < -0.3) {
          // opposite targets: swing through the front of the body rather than through the shoulder
          const fw = Q.rot(wq(UCHEST), [0.3 * (i ? -1 : 1), 0, 1]), mid = norm(add(add(na, nb), mul(fw, 1.2)));
          const w = clamp(u, 0, 1), sw = w < 0.5 ? norm(mix(na, mid, w * 2)) : norm(mix(mid, nb, w * 2 - 1));
          dir = norm(mix(dir, sw, smooth((-opp - 0.3) / 0.4)));
        }
        const sph = add(sh, mul(dir, lerp(la, lb, u))); at = mix(at, sph, arc);
      }
      if (Bq.via) { const w = Math.sin(Math.PI * clamp(u, 0, 1)); for (let d = 0; d < 3; d++) at[d] += Bq.via[d] * w; }
      const q = a.q && b.q ? Q.slerp(a.q, b.q, clamp(u, 0, 1)) : a.q || b.q;
      const ka = keyPose(c.i), kb = keyPose(c.j);
      const S = segOf(c.i).arm[i], viaLocal = S.local;
      let pole = norm(mix(a.pole, b.pole, u));
      // swing the elbow the way the solved keys suggest when the poles disagree
      if (S.swing) {
        const cq = wq(UCHEST), d = norm(sub(at, sh)), w = clamp(u, 0, 1);
        const flatB = v => { const r = sub(v, mul(d, dot(v, d))); return len(r) > 0.05 ? norm(r) : null; };
        const A0 = flatB(Q.rot(cq, ka.bend[i])), B0 = flatB(Q.rot(cq, kb.bend[i]));
        if (A0 && B0) {
          let ang = Math.atan2(dot(cross(A0, B0), d), dot(A0, B0));
          // near a half turn, keep to one way round for the whole segment: the one passing below the arm
          const sk_ = c.i * 2 + i;
          if (swingWay[sk_] === undefined) {
            const d0 = norm(mix(norm(ka.rel[i]), norm(kb.rel[i]), 0.5)), a0 = ka.bend[i], b0 = kb.bend[i];
            let g0 = Math.atan2(dot(cross(a0, b0), d0), dot(a0, b0));
            if (Math.abs(g0) > 2.4) g0 = cross(d0, a0)[1] < 0 ? 1 : -1;
            swingWay[sk_] = Math.sign(g0) || 1;
          }
          if (Math.abs(ang) > 1.6 && Math.sign(ang) !== swingWay[sk_]) ang += swingWay[sk_] * 2 * Math.PI;
          pole = Q.rot(Q.axis(d, ang * w), A0);
        } else if (A0 || B0) pole = A0 || B0;
      }
      return { at, pole, q, qa: a.q, qb: b.q, la: viaLocal ? ka.wr[i] : null, lb: kb.wr[i], u: clamp(u, 0, 1), wr: mix(a.wr, b.wr, u), f: mix(a.f, b.f, clamp(u, 0, 1)), grip: lerp(a.grip, b.grip, clamp(u, 0, 1)), lim: Math.max(a.lim, b.lim) };
    });
    s.ch = {}; if (cCh) { const v = cCh(t).v; chans.forEach((c, i) => (s.ch[c] = v[i])); }
    const rec = { arm: [], leg: [], p: p.clone(), hs, fs, ch: s.ch };
    fr.push(finish(p, { ...s, fit: false }, hs, fs, rec)); recs.push(rec);
  }
  // Second pass: keep elbows and knees from flipping where a pole lines up with its limb.
  const win = Math.max(2, Math.round(0.07 * fps));
  let fixed = false;
  for (const [k, fk] of [['arm', 'fixArm'], ['leg', 'fixLeg']]) for (let i = 0; i < 2; i++) {
    const tr = steadyBend(recs.map(r => r[k][i]), win, loop);
    if (tr) { fixed = true; tr.forEach((b, f) => { if (b) (recs[f][fk] ||= [])[i] = b; }); }
  }
  if (fixed) recs.forEach((r, f) => { if (r.fixArm || r.fixLeg) { const p = r.p; sk.fk(p); fr[f] = finish(p, { ch: r.ch, fit: false }, r.hs, r.fs, r); } });
  const seq = new Seq(fr, dur, { loop });
  steadyTwist(seq, 0.55);
  if (o.life) life(seq, o.life);
  return seq;
}

// Repair a track of bend directions. Returns replacement poles (null where untouched) or null.
function steadyBend(tr, win, loop) {
  const n = tr.length;
  const ang = (a, b, d) => Math.atan2(dot(cross(a, b), d), dot(a, b));
  const carry = (b, d) => { const v = sub(b, mul(d, dot(b, d))); return len(v) > 1e-4 ? norm(v) : null; };
  const good = tr.map(t => t.b && t.l > 0.2);
  let bad = good.some(g => !g);
  for (let f = 1; f < n && !bad; f++) if (Math.abs(ang(tr[f - 1].b, tr[f].b, tr[f].d)) > 0.9) bad = true;
  if (!bad || !good.some(Boolean)) return null;
  // mark unreliable stretches, including abrupt swings
  const ok = good.slice();
  for (let f = 1; f < n; f++) if (good[f] && good[f - 1] && Math.abs(ang(tr[f - 1].b, tr[f].b, tr[f].d)) > 0.9) for (let k = Math.max(1, f - win); k < Math.min(n - 1, f + win); k++) ok[k] = false;
  const out = tr.map(() => null);
  for (let f = 0; f < n; f++) {
    if (ok[f]) continue;
    let e = f; while (e < n && !ok[e]) e++;
    const a = f - 1, z = e;
    for (let k = f; k < e; k++) {
      const d = tr[k].d;
      const A = a >= 0 ? carry(tr[a].b, d) : null, Z = z < n ? carry(tr[z].b, d) : null;
      let b = A && Z ? turnAbout(A, Z, d, smooth((k - a) / (z - a))) : A || Z;
      if (!b) continue;
      // keep some of the authored direction where it is merely weak
      if (tr[k].b && !good[k] && !(A && Z)) b = turnAbout(b, tr[k].b, d, smooth(tr[k].l / 0.2) * 0.5);
      out[k] = b;
    }
    f = e;
  }
  return out;
}

// Subtle organic drift layered on a keyed sequence.
export function life(seq, k = 1, seed = 1) {
  const per = seq.dur;
  const w = (t, f, ph) => { const c = seq.loop ? Math.max(1, Math.round(per * f)) / per : f; return Math.sin(2 * Math.PI * c * t + ph + seed); };
  return seq.each((p, t) => {
    const add_ = (b, x, y, z) => setL(p, b, Q.mul(lq(p, b), Q.e(x * k, y * k, z * k)));
    add_(CHEST, 0.012 * w(t, 0.3, 0), 0.01 * w(t, 0.21, 1), 0.008 * w(t, 0.17, 2));
    add_(UCHEST, 0.01 * w(t, 0.3, 0.5), 0.01 * w(t, 0.23, 3), 0);
    add_(HEAD, 0.02 * w(t, 0.4, 1), 0.03 * w(t, 0.27, 2), 0.015 * w(t, 0.33, 4));
    for (const b of [B.upperArmL, B.upperArmR]) add_(b, 0.015 * w(t, 0.37, b), 0.02 * w(t, 0.29, b * 2), 0.015 * w(t, 0.31, b * 3));
  });
}

// Layer the small motions of a mocap clip (deviation from its mean) onto a sequence.
export function texture(seq, src, k = 1, bones = [SPINE, CHEST, UCHEST, NECK, HEAD, B.shoulderL, B.shoulderR, B.upperArmL, B.upperArmR, B.foreArmL, B.foreArmR], rootK = 0) {
  const s = seq.loop ? src.retime(seq.dur).closeLoop(0.5) : src;
  const mean = bones.map(b => { const c = lq(s.f[0], b), acc = [0, 0, 0, 0]; for (const p of s.f) { const q = lq(p, b), g = q[0] * c[0] + q[1] * c[1] + q[2] * c[2] + q[3] * c[3] < 0 ? -1 : 1; for (let d = 0; d < 4; d++) acc[d] += q[d] * g; } return Q.inv(M.qnorm(acc)); });
  const mr = [0, 1, 2].map(d => s.f.reduce((a, p) => a + p.p[d], 0) / s.n);
  const tmp = new Pose();
  return seq.each((p, t) => {
    s.at(seq.loop ? t : Math.min(t, s.dur), tmp);
    let feet = null;
    if (rootK) { sk.fk(p); feet = [0, 1].map(i => ({ at: wp(sk.limbs[2 + i].e), q: wq(sk.limbs[2 + i].e) })); for (let d = 0; d < 3; d++) p.p[d] += (tmp.p[d] - mr[d]) * rootK; }
    bones.forEach((b, i) => setL(p, b, Q.mul(lq(p, b), Q.scale(Q.mul(mean[i], lq(tmp, b)), k))));
    if (feet) { sk.fk(p); feet.forEach((f, i) => { sk.setWorld(p, sk.limbs[2 + i].e, f.q); sk.ikSwing(p, 2 + i, ...f.at); }); }
  });
}

// ------------------------------------------------------------------ editing existing poses
// Edit a pose in world terms while keeping chosen effectors pinned.
export function edit(p, fn, pin = { fL: 1, fR: 1 }) {
  sk.fk(p);
  const saved = {};
  const idx = { L: 0, R: 1, fL: 2, fR: 3 };
  for (const k in idx) { const e = sk.limbs[idx[k]].e; saved[k] = { at: wp(e), q: wq(e) }; }
  const api = {
    saved,
    get: b => wp(typeof b === 'string' ? B[b] : b),
    rot: b => wq(typeof b === 'string' ? B[b] : b),
    // add a world-space rotation (degrees [pitch,yaw,roll]) to a bone
    turn(b, a) { b = typeof b === 'string' ? B[b] : b; sk.addWorld(p, b, E(a)); sk.fk(p, b); },
    turnQ(b, q) { b = typeof b === 'string' ? B[b] : b; sk.addWorld(p, b, q); sk.fk(p, b); },
    local(b, a) { b = typeof b === 'string' ? B[b] : b; setL(p, b, Q.mul(lq(p, b), E(a))); sk.fk(p, b); },
    bend(a) { [SPINE, CHEST, UCHEST].forEach((b, i) => setL(p, b, Q.mul(lq(p, b), E(mul(a, SPW[i]))))); sk.fk(p); },
    move(d) { p.p[0] += d[0]; p.p[1] += d[1]; p.p[2] += d[2]; sk.fk(p); },
    reach(k, at, pole = null, q = null, w = 1) {
      const i = idx[k], e = sk.limbs[i].e; const cur = wp(e); const tgt = w < 1 ? mix(cur, at, w) : at;
      const keep = q ? (w < 1 ? Q.slerp(wq(e), q, w) : q) : wq(e);
      if (pole) sk.ik(p, i, ...tgt, ...pole, false, 1, 0.015); else sk.ikSwing(p, i, ...tgt, false);
      sk.setWorld(p, e, keep); sk.fkLimb(p, sk.limbs[i]); delete todo[k];
    },
    look(tgt, w = 1) {
      const hq = wq(HEAD), f = Q.rot(hq, [0, 0, 1]), d = norm(sub(tgt, wp(HEAD)));
      const r = Q.scale(Q.fromto(f, d), w);
      sk.addWorld(p, NECK, Q.scale(r, 0.4)); sk.fk(p, NECK); sk.addWorld(p, HEAD, Q.scale(r, 0.6)); sk.fk(p, HEAD);
    },
    space: (sp, v) => inSpace(sp, v, { o: [p.p[0], 0, p.p[2]], m: [p.p[0], p.p[1] - 0.98, p.p[2]], yaw: 0 }),
  };
  const todo = { ...pin };
  fn(api, p);
  for (const k in todo) if (todo[k]) api.reach(k, saved[k].at, null, saved[k].q, todo[k]);
  return p;
}
// Hand orientation from finger direction and palm normal.
export const hq = (side, dir, palm) => Q.align([side === 'L' || side === 0 ? 1 : -1, 0, 0], [0, -1, 0], norm(dir), norm(palm));

// Read a spec back out of a pose so keyed edits can start from mocap.
export function specOf(p) {
  sk.fk(p);
  const eul = q => { // inverse of E (YXZ)
    const f = Q.rot(q, [0, 0, 1]), u = Q.rot(q, [0, 1, 0]), l = Q.rot(q, [1, 0, 0]);
    const pitch = Math.asin(clamp(-f[1], -1, 1)), yaw = Math.atan2(f[0], f[2]), roll = Math.atan2(l[1], u[1]);
    return [pitch / DEG, yaw / DEG, -roll / DEG];
  };
  const s = { hip: Array.from(p.p), rot: eul(lq(p, 0)), spine: eul(Q.mul(Q.inv(wq(HIPS)), wq(UCHEST))), head: eul(Q.mul(Q.inv(wq(UCHEST)), wq(HEAD))), look: null, lookW: 0, sh: [0, 0, 0, 0], ch: {}, fit: false };
  for (let i = 0; i < 2; i++) {
    const A = sk.limbs[i], g = A.s, a = wp(A.u), m = wp(A.l), e = wp(A.e), q = wq(A.e);
    s[SIDES[i]] = { at: e, sp: 'w', pole: norm(sub(m, mix(a, e, 0.5))), dir: Q.rot(q, [g, 0, 0]), palm: Q.rot(q, [0, -1, 0]), f: Array.from(p.c.subarray(i * 7, i * 7 + 7)) };
    const Lg = sk.limbs[2 + i], a2 = wp(Lg.u), m2 = wp(Lg.l), e2 = wp(Lg.e), q2 = wq(Lg.e);
    s['f' + SIDES[i]] = { at: e2, air: true, free: 1, dir: Q.rot(q2, [0, 0, 1]), up: Q.rot(q2, [0, 1, 0]), pole: norm(sub(m2, mix(a2, e2, 0.5))) };
  }
  return s;
}
