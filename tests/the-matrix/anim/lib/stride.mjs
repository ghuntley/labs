// Locomotion from long captures: clean cycles, styled gaits, and transitions that carry their distance.
import * as L from './motion.mjs';
import { cycle, plant, stride, posture, phase, sideways } from './gait.mjs';
import { meanPose, maskFor, lockFeet, settleHips, tidy, endOf, put, gaze } from './fit.mjs';
const { M, B, NB, CH, Seq, Pose, sk, Q, add, sub, mul, mix, len, rotY, clamp, lerp, smooth, gauss, wp, wq, lq, setL, heading } = L;
const r3 = v => Math.round(v * 1000) / 1000;

// Stretches of a long take where the performer travels straight at a steady pace.
export function stretches(s, o = {}) {
  const win = o.win || 2.4, n = Math.round(win * s.fps), out = [];
  const P = s.f.map(p => [p.p[0], p.p[2]]);
  for (let i = s.i(o.from ?? 1); i + n < s.n; i += Math.round(s.fps * 0.25)) {
    const a = P[i], b = P[i + n], m = P[i + (n >> 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz); if (d < 0.5) continue;
    const off = Math.abs((m[0] - a[0]) * dz - (m[1] - a[1]) * dx) / d;
    const v1 = Math.hypot(m[0] - a[0], m[1] - a[1]), v2 = Math.hypot(b[0] - m[0], b[1] - m[1]);
    const rel = M.wrap(Math.atan2(dx, dz) - heading(lq(s.f[i + (n >> 1)], 0)));
    const err = Math.abs(M.wrap(rel - (o.dir || 0)));
    if (err > (o.tol ?? 0.7)) continue;
    out.push({ t: s.t(i), v: d / win, sc: off * 4 + Math.abs(v1 - v2) * 2 + err * 0.5 - (d / win) * 0.15 });
  }
  return out.sort((x, y) => x.sc - y.sc);
}

// One cycle from a long take.
export function longCycle(src, o = {}) {
  let s = typeof src === 'string' ? L.mocap(src) : src;
  if (o.mirror) s = s.mirror();
  const win = o.win || 2.6, S = stretches(s, { ...o, win });
  if (!S.length) throw new Error('no straight stretch in ' + src);
  const at = o.at ?? S[0].t;
  return cycle(s.cut(at, at + win), { dir: o.dir || 0, find: { min: o.min || 0.6, max: o.max || 1.8, from: 0.1 }, phase: o.phase });
}

// Bring a cycle to a wanted ground speed, sharing the change between stride and cadence.
export function pace(s, v, o = {}) {
  const k = v / s.v, ks = clamp(Math.pow(k, o.share ?? 0.5), o.lo ?? 0.7, o.hi ?? 1.35);
  if (Math.abs(ks - 1) > 0.01) stride(s, ks, ks > 1 ? (ks - 1) * 0.08 : 0);
  const dur = o.dur || (s.dur * s.v) / v, dir = s.dir;
  const r = s.retime(dur, o.fps || 30); r.loop = true; r.v = v; r.dir = dir; return r;
}

// Lay the manner of one gait over another. `ref` is the same performer's plain gait, so only the manner carries over.
export function styled(base, sty, ref, o = {}) {
  const k = o.k ?? 0.7, K = maskFor({ legs: 0.35, head: 0.6, ...(o.parts || {}) }, 1), amp = o.amp ?? 1;
  const bm = meanPose(base), sm = meanPose(sty), rm = ref ? meanPose(ref) : bm;
  const out = base.clone(); out.v = base.v; out.dir = base.dir;
  const tmp = new Pose();
  const dy = (sm.p[1] - rm.p[1]) * (o.y ?? k);
  const feetOf = s => { const m = [[0, 0, 0], [0, 0, 0]]; for (const p of s.f) for (const f of [0, 1]) { const e = endOf(p, 2 + f).at; for (let d = 0; d < 3; d++) m[f][d] += (e[d] - (d === 1 ? 0 : p.p[d])) / s.n; } return m; };
  const sf = feetOf(sty), rf = feetOf(ref || base);
  out.each((p, t, i, u) => {
    sty.at(u * sty.dur, tmp);
    const F = [2, 3].map(f => endOf(p, f));
    for (let b = 0; b < NB; b++) {
      const w = k * K[b]; if (!w) continue;
      const mean = Q.mul(Q.scale(Q.mul(lq(sm, b), Q.inv(lq(rm, b))), w), lq(bm, b));
      const dev = Q.slerp(Q.mul(Q.inv(lq(bm, b)), lq(p, b)), Q.scale(Q.mul(Q.inv(lq(sm, b)), lq(tmp, b)), amp), Math.min(1, w * (o.own ?? 1)));
      setL(p, b, Q.mul(mean, dev));
    }
    for (let d = 0; d < 3; d++) p.p[d] = lerp(p.p[d], bm.p[d] + (tmp.p[d] - sm.p[d]) * amp, Math.min(1, k));
    p.p[1] += dy; sk.fk(p);
    F.forEach((f, j) => put(p, 2 + j, add(f.at, [clamp((sf[j][0] - rf[j][0]) * (o.wide ?? k), -0.08, 0.1), 0, 0]), f.q));
  });
  return out;
}

// Finish a cycle and record its speed.
export function done(m, s, o = {}) {
  if (o.hands) s.hands(o.hands);
  if (o.post) posture(s, o.post);
  if (o.fn) o.fn(s);
  tidy(s, 1.15);
  s.loop = true; s.f[s.n - 1] = s.f[0].clone();
  plant(s, { loose: true, ...o });
  if (o.settle !== false) { settleHips(s, 0.99); s.f[s.n - 1] = s.f[0].clone(); }
  m.info.v = r3(s.v);
  if (s.dir) m.info.dir = r3(s.dir); else delete m.info.dir;
  return s;
}
// A built cycle, ready to be reworked.
export function reopen(c) { const s = c.seq.clone(); s.v = c.info.v; s.dir = c.info.dir || 0; s.loop = true; return s; }

// ---------------------------------------------------------------- transitions
const sample = (a, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const f = (i / n) * (a.length - 1), k = Math.min(a.length - 2, Math.floor(f)); return r3(lerp(a[k], a[k + 1], f - k)); });

// Setting off or pulling up. The clip stays over the origin and info.go records the distance covered.
export function transit(m, src, o = {}) {
  let s = typeof src === 'string' ? L.mocap(src) : src.clone();
  if (o.mirror) s = s.mirror();
  if (o.cut) s = s.cut(...o.cut);
  const d = sub(s.f[s.n - 1].p, s.f[0].p); s.yaw(-Math.atan2(d[0], d[2]));
  s.center(0).ground(0.1);
  s = s.retime(o.dur || s.dur, 30).smooth(1);
  if (o.hands) s.hands(o.hands);
  if (o.post) posture(s, o.post);
  if (o.fn) o.fn(s);
  tidy(s);
  s.extract(0.12, [0, 0, 1]);
  let z = 0; const Z = s.travel.map(v => (z = Math.max(z, v[2])));
  s.f.forEach((p, i) => { p.p[2] += s.travel[i][2] - Z[i]; s.travel[i] = [0, 0, Z[i]]; });
  lockFeet(s, { v: o.tol || 0.7, h: 0.06 });
  s.travel = null;
  m.info.go = sample(Z, 24);
  return s;
}

// Carry the upper body of another cycle or pose, keeping some of this one's motion.
export function wear(s, top, o = {}) {
  const K = maskFor(o.parts || {}, o.k ?? 1), tm = top instanceof Seq ? meanPose(top) : top, sm = meanPose(s), tmp = new Pose();
  const own = o.own ?? 0.6;
  s.each((p, t, i, u) => {
    const q = top instanceof Seq ? top.at(u * top.dur, tmp) : top;
    for (let b = 1; b < 14; b++) {
      if (!K[b]) continue;
      const want = Q.mul(lq(q, b), Q.scale(Q.mul(Q.inv(lq(sm, b)), lq(p, b)), own));
      setL(p, b, Q.slerp(lq(p, b), want, K[b]));
    }
    if (o.hands !== false) for (let c = 0; c < 14; c++) p.c[c] = q.c[c];
  });
  return s;
}
// Square the body up to face forward while the feet keep their path.
export function square(s, k = 1) {
  const y = -heading(lq(meanPose(s), 0)) * k;
  return s.each(p => { const F = [2, 3].map(f => endOf(p, f)); setL(p, 0, Q.mul(Q.y(y), lq(p, 0))); sk.fk(p); F.forEach((f, j) => put(p, 2 + j, f.at, Q.mul(Q.y(y * 0.6), f.q))); });
}
// Set the mean height of the hips.
export function lower(s, y) { const d = meanPose(s).p[1] - y; posture(s, { drop: d }); return s; }
// Mirror a cycle.
export function flip(s) { const r = s.mirror(); r.v = s.v; r.dir = -(s.dir || 0); r.loop = true; return phase(r, r.dir); }
export { cycle, posture, gaze };
// Take some of the slouch out of a performer's trunk.
export function upright(s, ref, k) {
  const last = s.f[s.n - 1], E = [1, 2, 3, 4, 5].map(b => Q.scale(Q.mul(lq(ref, b), Q.inv(lq(last, b))), k));
  return s.each(p => E.forEach((e, i) => setL(p, i + 1, Q.mul(e, lq(p, i + 1)))));
}
// Soften how far the trunk rocks and the hips sink through a transition.
export function temper(s, k, ref = s.f[s.n - 1].clone()) {
  return s.each(p => {
    const F = [2, 3].map(f => endOf(p, f));
    for (let b = 0; b < 6; b++) setL(p, b, Q.slerp(lq(ref, b), lq(p, b), k));
    p.p[1] = lerp(ref.p[1], p.p[1], k); sk.fk(p);
    F.forEach((f, j) => put(p, 2 + j, f.at, f.q));
  });
}
