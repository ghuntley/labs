// Fitting performed motion (captured or generated) into the slot a first-release clip occupies:
// same duration, travel, end poses and contact points, with the performance in between.
import * as L from './motion.mjs';
import { edit } from './key.mjs';
import { bearing, apart, rest, join } from '../clips/common.mjs';
const { M, B, NB, CH, NCH, Seq, Pose, sk, Q, add, sub, mul, mix, len, norm, dot, cross, rotY, clamp, lerp, smooth, gauss, wp, wq, lq, setL, soleY, meanQ } = L;

export const LIMBS = ['handL', 'handR', 'footL', 'footR', 'foreArmL', 'foreArmR', 'shinL', 'shinR'];
export const limbOf = n => (typeof n === 'number' ? n : LIMBS.indexOf(n));
const FEAT = ['handL', 'handR', 'footL', 'footR', 'shinL', 'shinR', 'foreArmL', 'foreArmR', 'head'].map(n => B[n]);
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
export const PARTS = {
  hips: [0], spine: [1, 2, 3], head: [4, 5], armL: range(6, 10), armR: range(10, 14), legL: range(14, 18), legR: range(18, 22),
  arms: range(6, 14), legs: range(14, 22), upper: range(1, 14), torso: range(1, 6), trunk: range(0, 4), all: range(0, 22),
  handL: [9], handR: [13], hands: [9, 13],
};
export const bonesOf = s => (Array.isArray(s) ? s : String(s).split('+').flatMap(k => PARTS[k] || [B[k]]));

// ---------------------------------------------------------------- measuring
export function joints(p) { sk.fk(p); return Array.from({ length: NB }, (_, b) => wp(b)); }
// Joint positions relative to the hips.
export function feat(p, yaw = 0) { sk.fk(p); const h = wp(0); return FEAT.map(b => rotY(sub(wp(b), h), yaw)); }
export const fdist = (a, b) => { let e = 0; for (let i = 0; i < a.length; i++) e += (a[i][0] - b[i][0]) ** 2 + (a[i][1] - b[i][1]) ** 2 + (a[i][2] - b[i][2]) ** 2; return Math.sqrt(e / a.length); };
export const pdist = (p, q) => fdist(feat(p), feat(q));
// Speed of the body in m/s per frame.
export function energy(s, bones = FEAT) {
  const J = s.f.map(p => { sk.fk(p); return [wp(0), ...bones.map(b => wp(b))]; });
  return gauss(J.map((j, i) => { const a = J[Math.max(0, i - 1)], b = J[Math.min(s.n - 1, i + 1)]; let e = 0; for (let k = 0; k < j.length; k++) e += len(sub(b[k], a[k])); return e / j.length / (2 * s.dt); }), Math.max(1, s.fps * 0.05));
}
const argmax = (a, i0 = 0, i1 = a.length - 1) => { let k = i0; for (let i = i0; i <= i1; i++) if (a[i] > a[k]) k = i; return k; };
// The stretch in which the action happens: [start, peak, end] seconds.
export function action(s, o = {}) {
  const e = energy(s, o.bones ? o.bones.map(b => B[b]) : FEAT), i0 = s.i(o.from ?? 0), i1 = s.i(o.to ?? s.dur);
  const k = argmax(e, i0, i1), th = e[k] * (o.th ?? 0.18);
  let a = k, z = k;
  while (a > i0 && e[a] > th) a--;
  const th2 = e[k] * (o.th2 ?? 0.12);
  while (z < i1 && (e[z] > th2 || z - k < 3)) z++;
  return [s.t(a), s.t(k), s.t(z)];
}
// Time at which a pose is furthest from the first.
export function extreme(s, a = 0, b = s.dur) {
  const f0 = feat(s.at(a)), h0 = s.at(a).p[1]; let best = -1, bt = a;
  for (let i = s.i(a); i <= s.i(b); i++) { const d = fdist(f0, feat(s.f[i])) + Math.abs(s.f[i].p[1] - h0); if (d > best) { best = d; bt = s.t(i); } }
  return bt;
}
// Time of greatest reach of a limb along its own outward direction.
export function reachAt(s, limb, a = 0, b = s.dur, o = {}) {
  const i = limbOf(limb), Lm = sk.limbs[i % 4], bone = i < 4 ? Lm.e : Lm.l;
  let best = -1e9, bt = a;
  for (let k = s.i(a); k <= s.i(b); k++) {
    sk.fk(s.f[k]); const r = sub(wp(bone), wp(i % 4 < 2 ? 3 : 0));
    let v = o.dir ? dot(r, o.dir) : Math.hypot(r[0], r[2]);
    if (i % 4 >= 2 && !o.low) v += r[1] * (o.up ?? 0.6);
    if (o.up && i % 4 < 2) v += r[1] * o.up;
    if (v > best) { best = v; bt = s.t(k); }
  }
  return bt;
}
// First time the hips come down to the floor.
export function thudAt(s, a = 0, h = 0.3) { for (let i = s.i(a); i < s.n; i++) if (s.f[i].p[1] < h) return s.t(i); return s.dur * 0.7; }

// ---------------------------------------------------------------- time
// Monotone cubic through [[x, y], ...].
export function curve(keys) {
  const n = keys.length, X = keys.map(k => k[0]), Y = keys.map(k => k[1]), d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / Math.max(1e-6, X[i + 1] - X[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return x => {
    if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1];
    let i = 0; while (x > X[i + 1]) i++;
    const h = X[i + 1] - X[i], u = (x - X[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * Y[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * Y[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}
// Resample src onto the frames of g through a time map.
export function onto(g, src, map) {
  const s = new Seq(g.f.map((_, i) => src.at(map(g.t(i)))), g.dur, { loop: g.loop, src: src.src });
  return s;
}
export const world = s => { const o = s.clone(); if (o.travel) { o.f.forEach((p, i) => { for (let d = 0; d < 3; d++) p.p[d] += o.travel[i][d]; }); o.travel = null; } return o; };

// ---------------------------------------------------------------- correcting toward fixed poses
// Pull s onto poses at given times by spreading the difference smoothly around them.
// anchors: [{ t, pose, w = 1, pre, post, bones, root = 1 }]
export function anchor(s, anchors) {
  const A = anchors.filter(a => a && (a.w ?? 1) > 0).sort((a, b) => a.t - b.t).map(a => {
    const cur = s.at(a.t), set = a.bones ? new Set(bonesOf(a.bones)) : null;
    const err = Array.from({ length: NB }, (_, b) => (set && !set.has(b) ? null : Q.log(Q.mul(lq(a.pose, b), Q.inv(lq(cur, b))))));
    return { ...a, w: a.w ?? 1, err, dp: sub(a.pose.p, cur.p), root: a.root ?? (set ? 0 : 1) };
  });
  if (!A.length) return s;
  A.forEach((a, i) => {
    a.pre = Math.min(a.pre ?? 0.3, i ? a.t - A[i - 1].t : 1e9); a.post = Math.min(a.post ?? 0.3, i < A.length - 1 ? A[i + 1].t - a.t : 1e9);
    a.pre = Math.max(a.pre, 1e-3); a.post = Math.max(a.post, 1e-3);
  });
  return s.each((p, t) => {
    for (const a of A) {
      const dt = t - a.t, r = dt < 0 ? -dt / a.pre : dt / a.post;
      if (r >= 1) continue;
      const w = (1 - smooth(r)) * a.w;
      for (let b = 0; b < NB; b++) if (a.err[b]) setL(p, b, Q.mul(Q.exp(mul(a.err[b], w * (a.mask ? a.mask[b] : 1))), lq(p, b)));
      if (a.root) for (let d = 0; d < 3; d++) p.p[d] += a.dp[d] * w * a.root;
    }
  });
}

// Carry the difference between two poses through the whole clip, moving from one to the other.
// This is how a performance in one stance is laid over another.
export function rebase(s, a, b, o = {}) {
  const diff = (pose, ref) => ({ e: Array.from({ length: NB }, (_, i) => Q.log(Q.mul(lq(pose, i), Q.inv(lq(ref, i))))), d: sub(pose.p, ref.p) });
  const A = diff(a, s.f[0]), Z = diff(b || a, b ? s.f[s.n - 1] : s.f[0]);
  const k = o.k ?? 1, mask = o.mask;
  return s.each((p, t, i, u) => {
    const w = o.w ? o.w(t, u) : smooth(u);
    for (let j = 0; j < NB; j++) { const kk = (mask ? mask[j] : k); if (kk) setL(p, j, Q.mul(Q.exp(mul(mix(A.e[j], Z.e[j], w), kk)), lq(p, j))); }
    for (let d = 0; d < 3; d++) p.p[d] += lerp(A.d[d], Z.d[d], w) * (o.root ?? 1);
  });
}
export const maskFor = (spec, base = 1) => { const m = new Float32Array(NB).fill(base); for (const k in spec) for (const b of bonesOf(k)) m[b] = spec[k]; return m; };

// Blend parts of another sequence (same timing) or a pose into s.
export function graft(s, src, parts, w = 1, o = {}) {
  const bones = bonesOf(parts), tmp = new Pose();
  return s.each((p, t, i, u) => {
    const k = typeof w === 'function' ? w(t, u) : w; if (k <= 1e-3) return;
    const q = src instanceof Seq ? src.at(t, tmp) : src;
    let fix = null;
    if (o.world && bones.includes(1)) fix = Q.mul(Q.mul(Q.inv(lq(p, 0)), lq(q, 0)), lq(q, 1));
    for (const b of bones) setL(p, b, Q.slerp(lq(p, b), b === 1 && fix ? Q.slerp(lq(q, 1), fix, o.world) : lq(q, b), k));
    if (o.root) for (let d = 0; d < 3; d++) p.p[d] = lerp(p.p[d], q.p[d], k * o.root);
  });
}

// Add the motion of src (its departure from `ref`) onto s.
export function layerOn(s, src, parts, k = 1, ref = null, o = {}) {
  const bones = bonesOf(parts), tmp = new Pose();
  const R = ref || meanPose(src);
  return s.each((p, t, i, u) => {
    const kk = typeof k === 'function' ? k(t, u) : k; if (kk <= 1e-3) return;
    src.at(o.map ? o.map(t, u) : t, tmp);
    for (const b of bones) setL(p, b, Q.mul(lq(p, b), Q.scale(Q.mul(Q.inv(lq(R, b)), lq(tmp, b)), kk)));
    if (o.root) for (let d = 0; d < 3; d++) p.p[d] += (tmp.p[d] - R.p[d]) * o.root * kk;
  });
}
export function meanPose(s) {
  const p = s.f[0].clone();
  for (let b = 0; b < NB; b++) setL(p, b, meanQ(s.f.map(f => lq(f, b))));
  for (let d = 0; d < 3; d++) p.p[d] = s.f.reduce((a, f) => a + f.p[d], 0) / s.n;
  return p;
}

// ---------------------------------------------------------------- limbs
const endOf = (p, i) => { sk.fk(p); const e = sk.limbs[i].e; return { at: wp(e), q: wq(e) }; };
export const ends = p => [0, 1, 2, 3].map(i => endOf(p, i));
function put(p, i, at, q) {
  const Lm = sk.limbs[i];
  if (q) sk.setWorld(p, Lm.e, q);
  sk.ikSwing(p, i, at[0], at[1], at[2], true);
}
// How far short a limb falls of `at`.
function short(i, at, k = 0.97) { const Lm = sk.limbs[i]; return len(sub(at, wp(Lm.u))) - (Lm.la + Lm.lb) * k; }

// Bring a limb onto a point at time t, easing in and out. The body leans in when the limb alone can't reach.
// c: { t, limb, at, q, pre, post, hold, body, w }
export function touch(s, c) {
  const li = limbOf(c.limb), i = li % 4, mid = li >= 4, Lm = sk.limbs[i];
  const pre = c.pre ?? 0.15, post = c.post ?? 0.2, hold = c.hold ?? 0;
  const W = t => (t < c.t ? 1 - smooth((c.t - t) / pre) : t <= c.t + hold ? 1 : 1 - smooth((t - c.t - hold) / post)) * (c.w ?? 1);
  const ref = s.at(c.t); sk.fk(ref);
  const bone = mid ? Lm.l : Lm.e, d = sub(c.at, wp(bone));
  // share taken by the whole body
  let body = [0, 0, 0];
  if (c.body !== 0) {
    const need = mid ? 1 : clamp(Math.max(short(i, c.at) / Math.max(len(d), 1e-3), 0) + (c.body ?? 0.35), 0, 1);
    body = mul(d, need); const l = len(body), mx = c.max ?? 0.45; if (l > mx) body = mul(body, mx / l);
    if (c.flat !== false && !c.air) body[1] = clamp(body[1], -0.2, c.up ?? 0.08);
  }
  const dq = c.q && !mid ? Q.mul(c.q, Q.inv(wq(Lm.e))) : null;
  return s.each((p, t) => {
    const w = W(t); if (w <= 1e-3) return;
    const feet = [2, 3].map(f => (f === i || c.air ? null : endOf(p, f)));
    const planted = [2, 3].map(f => { sk.fk(p); return 1 - smooth((soleY(f - 2) - 0.03) / 0.1); });
    for (let k = 0; k < 3; k++) p.p[k] += body[k] * w;
    sk.fk(p);
    [2, 3].forEach((f, j) => { if (feet[j] && planted[j] > 0) put(p, f, mix(wp(sk.limbs[f].e), feet[j].at, planted[j] * (c.keepFeet ?? 1)), feet[j].q); });
    if (mid) return;
    const e = add(wp(Lm.e), mul(sub(d, body), w));
    put(p, i, e, dq ? Q.mul(Q.scale(dq, w), wq(Lm.e)) : null);
  });
}

// Hold limbs on the path they take in `src`. w may be a function of time. space: 'w' | 'chest' | 'head' | 'hips'
export function pin(s, src, limbs, w = 1, space = 'w') {
  const tmp = new Pose(), ref = { chest: 3, head: 5, hips: 0 }[space];
  const list = [].concat(limbs).map(limbOf);
  return s.each((p, t, i, u) => {
    const k = typeof w === 'function' ? w(t, u) : w; if (k <= 1e-3) return;
    const g = src instanceof Seq ? src.at(t, tmp) : src; sk.fk(g);
    const T = list.map(l => {
      const Lm = sk.limbs[l]; let at = wp(Lm.e), q = wq(Lm.e), pole = sub(wp(Lm.l), mix(wp(Lm.u), at, 0.5));
      if (ref !== undefined) { const iq = Q.inv(wq(ref)), o = wp(ref); at = Q.rot(iq, sub(at, o)); q = Q.mul(iq, q); pole = Q.rot(iq, pole); }
      return { at, q, pole };
    });
    sk.fk(p);
    list.forEach((l, j) => {
      const Lm = sk.limbs[l]; let { at, q, pole } = T[j];
      if (ref !== undefined) { const rq = wq(ref); at = add(wp(ref), Q.rot(rq, at)); q = Q.mul(rq, q); pole = Q.rot(rq, pole); }
      const cur = wp(Lm.e), cp = sub(wp(Lm.l), mix(wp(Lm.u), cur, 0.5));
      sk.setWorld(p, Lm.e, Q.slerp(wq(Lm.e), q, k));
      const tg = mix(cur, at, k), pl = norm(mix(norm(cp), norm(pole), k));
      sk.ik(p, l, tg[0], tg[1], tg[2], pl[0], pl[1], pl[2], true, 1, 0.01);
    });
  });
}

// ---------------------------------------------------------------- feet
// Find where feet rest on the ground, hold them there and mark them planted.
export function lockFeet(s, o = {}) {
  const n = s.n, tr = i => (s.travel ? s.travel[i] : [0, 0, 0]);
  const vTol = o.v ?? Math.max(0.5, 0.35 / Math.max(0.4, Math.min(1, s.dur))), hTol = o.h ?? 0.07;
  for (const f of [0, 1]) {
    const Lm = sk.limbs[2 + f];
    const T = s.f.map((p, i) => { sk.fk(p); return { a: add(wp(Lm.e), tr(i)), t: add(wp(Lm.e + 1), tr(i)), y: soleY(f) + tr(i)[1] * 0, q: wq(Lm.e) }; });
    const lo = Math.min(0.04, Math.max(-0.02, Math.min(...T.map(t => t.y))));
    const r = Math.max(1, Math.round(s.fps * 0.03));
    let on = T.map((t, i) => {
      const a = T[Math.max(0, i - r)], b = T[Math.min(n - 1, i + r)], dt = (Math.min(n - 1, i + r) - Math.max(0, i - r)) * s.dt;
      const v = Math.min(Math.hypot(b.t[0] - a.t[0], b.t[2] - a.t[2]), Math.hypot(b.a[0] - a.a[0], b.a[2] - a.a[2])) / dt;
      return t.y < lo + hTol && v < vTol ? 1 : 0;
    });
    if (o.always) on = on.map(() => 1);
    // close pinholes, drop flickers
    const runs = []; for (let i = 0; i < n; i++) if (on[i]) { let j = i; while (j + 1 < n && on[j + 1]) j++; runs.push([i, j]); i = j; }
    const min = Math.max(2, Math.round(s.fps * 0.06)), gap = Math.round(s.fps * 0.05);
    const R = []; for (const q of runs) { const l = R[R.length - 1]; if (l && q[0] - l[1] <= gap) l[1] = q[1]; else R.push([...q]); }
    const keep = R.filter(([a, b]) => b - a + 1 >= min || a === 0 || b === n - 1);
    const corr = Array.from({ length: n }, () => [0, 0, 0]), w = new Array(n).fill(0);
    for (const [a, b] of keep) {
      // hold the end of the run that meets a fixed pose, otherwise its middle
      const k = a === 0 ? 0 : b === n - 1 ? n - 1 : (a + b) >> 1, ref = T[k].t;
      for (let i = a; i <= b; i++) {
        let c = [ref[0] - T[i].t[0], 0, ref[2] - T[i].t[2]];
        if (a === 0 && b === n - 1 && !o.always) { const e = T[n - 1].t, u = smooth(i / (n - 1)); c = [lerp(ref[0], e[0], u) - T[i].t[0], 0, lerp(ref[2], e[2], u) - T[i].t[2]]; }
        c[1] = -clamp(T[i].y, -0.05, 0.06) * (o.down ?? 0.8);
        const l = Math.hypot(c[0], c[2]), mx = o.max ?? 0.2; if (l > mx) { c[0] *= mx / l; c[2] *= mx / l; }
        corr[i] = c; w[i] = 1;
      }
    }
    const fade = Math.max(2, Math.round(s.fps * (o.fade ?? 0.1)));
    const out = corr.map(c => [...c]);
    for (const [a, b] of keep) for (let k = 1; k <= fade; k++) {
      const e = 1 - smooth(k / (fade + 1));
      if (a - k >= 0 && !w[a - k]) for (let d = 0; d < 3; d++) out[a - k][d] += corr[a][d] * e;
      if (b + k < n && !w[b + k]) for (let d = 0; d < 3; d++) out[b + k][d] += corr[b][d] * e;
    }
    const ws = gauss(w, Math.max(0.8, s.fps * 0.025), false, s.loop);
    s.f.forEach((p, i) => {
      p.c[CH.plantL + f] = clamp(ws[i] * 1.3 - 0.15, 0, 1);
      if (o.lock === false || len(out[i]) < 1e-4) return;
      sk.fk(p); put(p, 2 + f, add(wp(Lm.e), out[i]), T[i].q);
    });
  }
  return s;
}
// Lower the hips wherever a planted foot would be out of reach.
export function settleHips(s, k = 0.985) {
  const need = s.f.map(p => {
    sk.fk(p); let d = 0;
    for (const f of [0, 1]) { const Lm = sk.limbs[2 + f]; if (p.c[CH.plantL + f] < 0.5) continue; const v = sub(wp(Lm.e), wp(Lm.u)), mx = (Lm.la + Lm.lb) * k, h = Math.hypot(v[0], v[2]); const y = Math.sqrt(Math.max(0, mx * mx - h * h)); d = Math.max(d, -v[1] - y); }
    return clamp(d, 0, 0.12);
  });
  const sm = gauss(need, Math.max(1, s.fps * 0.06));
  return s.each((p, t, i) => { if (sm[i] < 1e-3) return; const F = [2, 3].map(f => endOf(p, f)); p.p[1] -= sm[i]; sk.fk(p); F.forEach((e, f) => put(p, 2 + f, e.at, e.q)); });
}

// ---------------------------------------------------------------- tidying
// Keep wrists, ankles, neck and spine inside what a body does.
const LIMITS = [[1, 0.7], [2, 0.7], [3, 0.7], [4, 0.9], [5, 1.1], [6, 0.7], [10, 0.7], [9, 1.5], [13, 1.5], [16, 1.3], [20, 1.3], [17, 1.2], [21, 1.2]];
export function tidy(s, k = 1) {
  return s.each(p => { for (const [b, mx] of LIMITS) { const v = Q.log(lq(p, b)), a = len(v), m = mx * k; if (a > m * 0.8) { const soft = m * 0.8 + m * 0.3 * Math.tanh((a - m * 0.8) / (m * 0.3)); setL(p, b, Q.exp(mul(v, soft / a))); } } });
}
// Rebuild elbows and knees as clean hinges, keeping where the limbs are.
export function hinges(s, limbs = [0, 1, 2, 3]) {
  return s.each(p => {
    sk.fk(p);
    for (const i of limbs) { const Lm = sk.limbs[i], e = wp(Lm.e), q = wq(Lm.e); sk.ik(p, i, e[0], e[1], e[2], null, 0, 0, false, 1, 0); sk.setWorld(p, Lm.e, q); sk.fkLimb(p, Lm); }
  });
}
// Limit how fast the whole body turns, spreading a spin over its neighbours.
export function calmSpin(s, maxRate = 14) {
  const n = s.n; if (n < 6) return s;
  const yaw = [L.heading(lq(s.f[0], 0))];
  for (let i = 1; i < n; i++) yaw.push(yaw[i - 1] + M.wrap(L.heading(lq(s.f[i], 0)) - yaw[i - 1]));
  let peak = 0; for (let i = 1; i < n; i++) peak = Math.max(peak, Math.abs(yaw[i] - yaw[i - 1]) / s.dt);
  if (peak <= maxRate) return s;
  let sm = yaw;
  for (let it = 0; it < 6; it++) {
    sm = gauss(sm, Math.max(1, s.fps * 0.04), true);
    sm = sm.map((v, i) => lerp(yaw[i], v, smooth(Math.min(i, n - 1 - i) / (s.fps * 0.08))));
    let pk = 0; for (let i = 1; i < n; i++) pk = Math.max(pk, Math.abs(sm[i] - sm[i - 1]) / s.dt);
    if (pk <= maxRate) break;
  }
  return s.each((p, t, i) => {
    const d = sm[i] - yaw[i]; if (Math.abs(d) < 1e-4) return;
    const F = [2, 3].map(f => endOf(p, f)), pl = [p.c[CH.plantL], p.c[CH.plantR]];
    setL(p, 0, Q.mul(Q.y(d), lq(p, 0))); sk.fk(p);
    F.forEach((e, f) => { if (pl[f] > 0.01) put(p, 2 + f, mix(wp(sk.limbs[2 + f].e), e.at, pl[f]), Q.slerp(wq(sk.limbs[2 + f].e), e.q, pl[f])); });
  });
}
// Turn the head toward a point.
export function gaze(s, at, w = 0.6) { return s.each((p, t, i, u) => { const k = typeof w === 'function' ? w(t, u) : w; if (k > 1e-3) edit(p, e => e.look(at, k), {}); }); }
// Scale the motion of some bones about the first frame.
export function amplify(s, parts, k, ref = s.f[0].clone()) {
  const bones = bonesOf(parts);
  return s.each((p, t, i, u) => { const kk = typeof k === 'function' ? k(t, u) : k; for (const b of bones) setL(p, b, Q.mul(lq(ref, b), Q.scale(Q.mul(Q.inv(lq(ref, b)), lq(p, b)), kk))); });
}
export function channels(s, g, o = {}) {
  const tmp = new Pose();
  return s.each((p, t) => {
    g.at(t, tmp);
    for (let c = o.ownHands ? 14 : 0; c < NCH; c++) if (c !== CH.plantL && c !== CH.plantR || o.plant) p.c[c] = tmp.c[c];
  });
}
export const env = (t, a, b, c = 1e9, d = 1e9) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));

// ---------------------------------------------------------------- whole clips
// Contacts a guide makes: [{t, limb, at, q}]
export function contactsOf(G) {
  const m = G.meta, out = [];
  (m.hits || []).forEach((t, i) => {
    const h = G.info.hit?.[i]; let limb = h ? h[0] : i === 0 ? limbOf(m.limb) : -1;
    const p = G.seq.at(t); sk.fk(p);
    if (limb < 0) { if (i === 0 && m.limb) { out.push({ t, limb: -1, bone: B[m.limb], at: wp(B[m.limb]) }); return; } limb = [0, 1, 2, 3].sort((a, b) => wp(sk.limbs[b].e)[2] - wp(sk.limbs[a].e)[2])[0]; }
    const Lm = sk.limbs[limb % 4], b = limb < 4 ? Lm.e : Lm.l;
    out.push({ t, limb, bone: b, at: wp(b), q: wq(b) });
  });
  return out;
}

// Place a free performance over the guide: turn and move it so that it starts (or strikes) where the guide does.
export function align(G, src, o = {}) {
  const s = src.clone(), g = world(G.seq);
  if (o.yaw !== undefined) s.yaw(o.yaw);
  else if (o.aim) { // point the striking limb the way the guide's goes
    const c = o.aim, p = s.at(c.src); sk.fk(p); const r = sub(wp(c.bone), wp(0));
    const q = g.at(c.t); sk.fk(q); const r2 = sub(wp(c.bone), wp(0));
    s.yaw(Math.atan2(r2[0], r2[2]) - Math.atan2(r[0], r[2]));
  } else if (o.along) { const d = sub(s.f[s.n - 1].p, s.f[0].p), e = sub(g.f[g.n - 1].p, g.f[0].p); s.yaw(Math.atan2(e[0], e[2]) - Math.atan2(d[0], d[2])); }
  else if (o.end) s.yaw(bearing(g.f[g.n - 1]) - bearing(s.f[s.n - 1]));
  else if (o.face) s.yaw(L.facing(g.f[0]) - L.facing(s.f[0]));
  else s.yaw(bearing(g.f[0]) - bearing(s.f[0]));
  if (o.turn) s.yaw(o.turn);
  if (o.end) s.center(-1, g.f[g.n - 1].p[0], g.f[g.n - 1].p[2]); else s.center(0, g.f[0].p[0], g.f[0].p[2]);
  return s;
}

// The general fit. `src` is in world space and already covers the wanted stretch.
// o.map [[clipT, srcT]] or o.win [a, b]; o.drift: how much of the source's own travel to keep;
// o.in / o.out: seconds over which the ends meet the guide (0 = free); o.anchors [{t, w, pre, post, bones}];
// o.rebase: carry the stance difference through; o.hits: false to skip contacts.
export function fit(G, src, o = {}) {
  const g = G.seq, dur = g.dur;
  const win = o.win || [0, src.dur];
  const keys = o.map ? [[0, win[0]], ...o.map.filter(k => k[0] > 1e-3 && k[0] < dur - 1e-3), [dur, win[1]]] : [[0, win[0]], [dur, win[1]]];
  for (let i = 1; i < keys.length; i++) if (keys[i][1] <= keys[i - 1][1]) keys[i][1] = keys[i - 1][1] + 0.01;
  const map = curve(keys);
  let s = onto(g, src, map); s.loop = false;
  if (o.smooth) s.smooth(o.smooth * g.fps / 30);
  // travel
  const gw = world(g), A = Array.from(gw.f[0].p), Z = Array.from(gw.f[gw.n - 1].p), a = Array.from(s.f[0].p), z = Array.from(s.f[s.n - 1].p);
  if (o.root !== 'keep') {
    const drift = o.drift ?? 1;
    const acc = [0]; for (let i = 1; i < s.n; i++) acc.push(acc[i - 1] + Math.hypot(s.f[i].p[0] - s.f[i - 1].p[0], s.f[i].p[2] - s.f[i - 1].p[2]) + 0.002);
    s.each((p, t, i, u) => {
      const w = o.even ? smooth(u) : lerp(smooth(u), acc[i] / acc[s.n - 1], 0.6), G_ = gw.f[i].p;
      for (const d of [0, 2]) {
        const own = (p.p[d] - lerp(a[d], z[d], w)) * drift;
        const line = o.follow ? G_[d] : lerp(A[d], o.free ? A[d] + (z[d] - a[d]) * drift : Z[d], w);
        p.p[d] = line + (o.follow ? (p.p[d] - lerp(a[d], z[d], u)) * drift : own);
      }
      if (o.lift) p.p[1] += o.lift;
      if (o.height) p.p[1] = lerp(p.p[1], G_[1], o.height);
    });
  }
  if (g.travel) { s.travel = g.travel.map(v => [...v]); s.f.forEach((p, i) => { for (let d = 0; d < 3; d++) p.p[d] -= s.travel[i][d]; }); }
  if (o.pre) o.pre(s);
  const first = o.first || g.f[0], last = o.last || g.f[g.n - 1];
  if (o.rebase) rebase(s, first, last, typeof o.rebase === 'object' ? o.rebase : { k: o.rebase === true ? 1 : o.rebase });
  if (o.mid) o.mid(s);
  const tin = o.in ?? Math.min(0.25, dur * 0.3), tout = o.out ?? Math.min(0.35, dur * 0.35);
  const C = o.hits === false ? [] : contactsOf(G);
  const anchors = [];
  if (tin > 0) anchors.push({ t: 0, pose: first, post: C.length ? Math.min(tin, C[0].t) : tin, w: o.inW ?? 1 });
  for (const an of o.anchors || []) anchors.push({ pose: g.at(an.t), pre: 0.2, post: 0.25, ...an });
  if (tout > 0) anchors.push({ t: dur, pose: last, pre: tout, w: o.outW ?? 1 });
  anchor(s, anchors);
  if (o.tidy !== false) tidy(s, o.tidy || 1);
  C.forEach((c, i) => {
    const nx = C[i + 1]?.t ?? dur, pv = C[i - 1]?.t ?? 0;
    const pre = Math.min(o.cin ?? 0.2, (c.t - pv) * (i ? 0.6 : 1)), post = Math.min(o.cout ?? 0.25, (nx - c.t) * 0.8);
    if (c.limb < 0) { const d = sub(c.at, L.pos(s.at(c.t), c.bone)); s.each((p, t) => { const w = env(t, c.t - pre, c.t, c.t, c.t + post); for (let k = 0; k < 3; k++) p.p[k] += d[k] * w; }); return; }
    touch(s, { t: c.t, limb: c.limb, at: c.at, q: o.orient === false ? null : c.q, pre, post, hold: Math.min(o.hold ?? 0.03, post * 0.3), body: o.body, air: !!G.info.air, max: o.max });
  });
  channels(s, g, o);
  if (o.hands) s.hands(...[].concat(o.hands));
  if (o.post) o.post(s);
  if (!G.info.air && G.info.seat === undefined && o.floor !== false) {
    if (G.info.noik || o.rest) rest(s, o.rest || {});
    else if (o.feet !== false) { lockFeet(s, o.feet || {}); settleHips(s); }
  } else if (o.plant !== false) channels(s, g, { ...o, plant: true, ownHands: true });
  if (o.exact !== false) { if (tin > 0 && (o.inW ?? 1) === 1) s.f[0] = first.clone(); if (tout > 0 && (o.outW ?? 1) === 1) s.f[s.n - 1] = last.clone(); }
  return s;
}

// A loop in the guide's place. o.keep: how far the mean pose is pulled back to the guide's.
export function fitLoop(G, src, o = {}) {
  const g = G.seq, dur = o.dur || g.dur, win = o.win || [0, src.dur];
  let s = src.cut(win[0], win[1]); s.loop = false;
  const gm = meanPose(g);
  if (o.align !== false) {
    const sm = meanPose(s);
    s.yaw((o.yaw ?? 0) + (o.face ? L.facing(gm) - L.facing(sm) : bearing(gm) - bearing(sm)));
    s.center('mean', gm.p[0], gm.p[2]);
  }
  if (o.ground) s.ground(0.1);
  if (o.damp !== undefined) s.damp(o.damp);
  if (o.smooth) s.smooth(o.smooth);
  const fps = o.fps || (dur > 3 ? 15 : 30);
  s = s.retime(dur, fps);
  if (o.amp) s.amp(o.amp);
  if (o.keep) {
    const sm = meanPose(s), k = o.keep === true ? 1 : o.keep;
    const mask = o.parts ? maskFor(o.parts, typeof k === 'number' ? k : 0) : null;
    rebase(s, gm, null, { k, mask, root: o.root ?? (typeof k === 'number' ? k : 1), w: () => 0 });
  } else if (o.y !== false && (G.info.seat !== undefined || G.info.air || G.info.noik)) { const sm = meanPose(s); s.shift(0, gm.p[1] - sm.p[1], 0); }
  if (o.tidy !== false) tidy(s);
  s.closeLoop(o.close ?? 0.4);
  const gg = g.dur === dur ? g : g.retime(dur, fps);
  channels(s, gg, o);
  if (o.hands) s.hands(...[].concat(o.hands));
  if (o.post) o.post(s, gg);
  if (!G.info.air && !G.info.noik && o.feet !== false) {
    if (o.feet === 'lock') lockFeet(s, {}); else { lockFeet(s, { always: true, down: G.info.seat !== undefined ? 0 : 0.8, max: 0.3 }); for (const p of s.f) { p.c[CH.plantL] = g.f[0].c[CH.plantL]; p.c[CH.plantR] = g.f[0].c[CH.plantR]; } }
  } else if (G.info.noik && !G.info.air && G.info.seat === undefined && o.floor !== false) rest(s);
  else for (const p of s.f) { p.c[CH.plantL] = g.f[0].c[CH.plantL]; p.c[CH.plantR] = g.f[0].c[CH.plantR]; }
  s.f[s.n - 1] = s.f[0].clone(); s.loop = true;
  return s;
}

// The guide carrying the life of a performance: its departures from its own mean, laid over the authored pose.
export function enliven(G, src, o = {}) {
  const g = G.seq, s = g.clone(); s.src = src.src;
  const win = o.win || [0, src.dur];
  let t = src.cut(win[0], win[1]); t.loop = false;
  if (o.smooth) t.smooth(o.smooth);
  t = t.retime(g.dur, 30); if (g.loop) t.closeLoop(0.5);
  const ref = o.ref === 'first' ? t.f[0].clone() : meanPose(t);
  const F = s.f.map(p => [2, 3].map(f => endOf(p, f)));
  const k = o.k ?? 1, fade = g.loop ? 1 : (tt => env(tt, 0, o.in ?? 0.15, g.dur - (o.out ?? 0.2), g.dur));
  const kk = typeof k === 'function' ? (tt, u) => k(tt, u) * (fade === 1 ? 1 : fade(tt)) : fade === 1 ? k : tt => k * fade(tt);
  layerOn(s, t, o.parts || 'hips+upper', kk, ref, { root: o.root ?? 0.6 });
  if (o.arms !== undefined) layerOn(s, t, 'arms', (tt, u) => (typeof kk === 'function' ? kk(tt, u) : kk) * o.arms, ref);
  if ((o.root ?? 0.6) && o.feet !== false && !G.info.air) s.each((p, tt, i) => { sk.fk(p); F[i].forEach((e, f) => put(p, 2 + f, e.at, e.q)); });
  if (o.hold) pin(s, g, o.hold, o.holdW ?? 1, o.space || 'w');
  if (o.post) o.post(s);
  if (g.loop) s.f[s.n - 1] = s.f[0].clone();
  return s;
}
export { bearing, apart, rest, join };

// ---------------------------------------------------------------- snap
// Time map that gives a blow its snap: the limb accelerates into contact, hangs there a moment and
// leaves quickly. `base` maps clip time to source time; `peak` is where the source really lands.
export function snapMap(dur, base, hits, o = {}) {
  const keys = [[0, base(0)]];
  hits.forEach((h, i) => {
    const t = h.t, pk = h.src ?? base(t), rate = (base(Math.min(dur, t + 0.05)) - base(Math.max(0, t - 0.05))) / (Math.min(dur, t + 0.05) - Math.max(0, t - 0.05));
    const pv = i ? hits[i - 1].t : 0, nx = i < hits.length - 1 ? hits[i + 1].t : dur;
    const a = (t - pv) * (i ? 0.3 : o.lead ?? 0.55), hold = Math.min(o.hold ?? 0.05, (nx - t) * 0.2), b = (nx - t) * (o.tail ?? 0.4);
    // before: cover more of the source late, so the blow arrives at speed
    keys.push([t - a, pk - a * rate * (o.drive ?? 1.25)]);
    keys.push([t, pk]);
    keys.push([t + hold, pk + hold * rate * 0.35]);
    if (b > hold * 1.5) keys.push([t + b, pk + b * rate * (o.recoil ?? 1.15)]);
  });
  keys.push([dur, base(dur)]);
  const K = [keys[0]];
  for (const k of keys.slice(1, -1)) if (k[0] > K[K.length - 1][0] + 0.01 && k[1] > K[K.length - 1][1] + 0.005 && k[0] < dur - 0.01 && k[1] < base(dur)) K.push(k);
  return K.slice(1);
}
// Where near `t` the limb is closest to its target.
export function nearest(src, bone, at, t, r = 0.15) {
  let best = 1e9, bt = t;
  for (let i = src.i(t - r); i <= src.i(t + r); i++) { sk.fk(src.f[i]); const d = len(sub(wp(bone), at)) + Math.abs(src.t(i) - t) * 0.1; if (d < best) { best = d; bt = src.t(i); } }
  return bt;
}

export { endOf, put, short, argmax };
