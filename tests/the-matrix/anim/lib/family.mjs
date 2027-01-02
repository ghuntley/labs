// Fitters for families of clips: blows, impacts, falls, stances.
import * as L from './motion.mjs';
import { edit } from './key.mjs';
import { LIMBS, limbOf, bonesOf, maskFor, energy, action, reachAt, thudAt, curve, onto, world, anchor, graft, touch, pin, lockFeet, settleHips, tidy, calmSpin, gaze, channels, env, contactsOf, meanPose, bearing, apart, rest, endOf, put, short, argmax, fit, nearest, snapMap, pdist } from './fit.mjs';
const { M, B, NB, CH, Seq, Pose, sk, Q, add, sub, mul, mix, len, norm, dot, rotY, clamp, lerp, smooth, gauss, wp, wq, lq, setL, soleY } = L;

const LIMB = ['armL', 'armR', 'legL', 'legR'];
const W = p => { sk.fk(p); return Array.from({ length: NB }, (_, b) => wq(b)); };
const lim2 = (v, mx) => { const l = Math.hypot(v[0], v[2]); return l > mx ? [v[0] * mx / l, v[1], v[2] * mx / l] : v; };

// Lay the world-space departure of `src` from `ref` over `base`, so that "the head snaps back"
// stays backward whatever stance it lands in. k: gain per bone. carry: how far a bone rides on its parent.
export function transfer(base, src, ref, k = 1, carry = null) {
  const R = ref.W || W(ref), B0 = base.W || W(base), S = W(src), b0 = base.p0 || base, out = b0.clone(), want = [];
  for (let b = 0; b < NB; b++) {
    const par = L.PAR[b], w = typeof k === 'number' ? k : k[b];
    const abs = w ? Q.mul(Q.scale(Q.mul(S[b], Q.inv(R[b])), w), B0[b]) : B0[b];
    if (par < 0) { want[b] = abs; setL(out, b, abs); continue; }
    const c = carry ? carry[b] : 0;
    let t = abs;
    if (c > 0) {
      const own = w ? Q.mul(lq(b0, b), Q.scale(Q.mul(Q.inv(lq(ref.p0 || ref, b)), lq(src, b)), w)) : lq(b0, b);
      t = Q.slerp(abs, Q.mul(want[par], own), c);
    }
    want[b] = t; setL(out, b, Q.mul(Q.inv(want[par]), t));
  }
  return out;
}
export const refOf = p => ({ p0: p, W: W(p) });

// ---------------------------------------------------------------- blows
export function yaws(s) { const y = [L.heading(lq(s.f[0], 0))]; for (let i = 1; i < s.n; i++) y.push(y[i - 1] + M.wrap(L.heading(lq(s.f[i], 0)) - y[i - 1])); return y; }
// Make sure a contact lands where gameplay expects it.
export function exact(s, c, tol = 0.01) {
  for (let k = 0; k < 3; k++) {
    const d = len(sub(L.pos(s.at(c.t), c.bone), c.at)); if (d < tol) break;
    touch(s, { t: c.t, limb: c.limb, at: c.at, pre: Math.min(0.15, c.t), post: Math.min(0.2, (s.dur - c.t) * 0.7), hold: 0.03, body: 0.5 + k * 0.25, air: false, up: 0.1, max: 0.8 });
  }
  return s;
}
// Speed of one joint relative to the hips.
function limbSpeed(s, bone) {
  const T = s.f.map(p => { sk.fk(p); return sub(wp(bone), wp(0)); });
  return { T, v: gauss(T.map((_, i) => len(sub(T[Math.min(s.n - 1, i + 1)], T[Math.max(0, i - 1)])) / (2 * s.dt)), Math.max(1, s.fps * 0.03)) };
}
// Find a blow in a performance: { hit, a, z } in seconds.
export function findBlow(s, limb, o = {}) {
  const li = limbOf(limb), i = li % 4, Lm = sk.limbs[i], bone = li < 4 ? Lm.e : Lm.l, kick = i >= 2;
  const { T, v } = limbSpeed(s, bone);
  const i0 = s.i(o.from ?? 0), i1 = s.i(o.to ?? s.dur);
  let h;
  if (o.hit !== undefined) h = s.i(o.hit);
  else {
    const k = argmax(v, i0, i1), lo = Math.max(i0, k - s.i(0.25)), hi = Math.min(i1, k + s.i(0.4));
    const score = T.map((r, j) => {
      const hor = Math.hypot(r[0], r[2]);
      if (o.seek === 'top') return r[1];
      if (o.seek === 'up') return r[1] + hor * 0.5;
      if (kick) return hor + r[1] * (o.up ?? 0.6);
      return hor + (o.seek === 'hook' ? 0 : r[1] * 0.2);
    });
    h = argmax(score, lo, hi);
    if (o.seek === 'down') { // the moment the limb comes down through a height
      const top = argmax(T.map(r => r[1]), i0, i1); h = top;
      while (h < i1 && T[h][1] + s.f[h].p[1] > (o.y ?? 1.3)) h++;
    }
  }
  const pk = Math.max(...v.slice(Math.max(0, h - s.i(0.5)), Math.min(s.n, h + s.i(0.5))));
  const th = pk * (o.th ?? 0.12);
  let a = h; const gap = s.i(0.12);
  const quiet = (j, d) => { for (let q = 0; q < gap; q++) { const x = j + q * d; if (x >= 0 && x < s.n && v[x] > th) return false; } return true; };
  while (a > 0 && !quiet(a, -1)) a--;
  let z = h; while (z < s.n - 1 && !quiet(z, 1)) z++;
  return { hit: s.t(h), a: s.t(a), z: s.t(z), peak: pk };
}

// A captured or generated blow in the guide's slot.
// o.hit, o.from, o.to, o.seek: where the blow is in src. o.pre/o.post: seconds of src used either side.
// o.abs: how far the body takes the performer's own pose around contact (0 = only its motion, laid over the stance).
// o.keep: {part: weight} of the guide kept throughout. o.shape: weight of the guide's pose at contact.
export function blow(G, src, o = {}) {
  const g = G.seq, dur = g.dur, c = contactsOf(G)[0], li = c.limb, i = li % 4, kick = i >= 2, mid = li >= 4;
  const job = src.job && !src.job.free ? src.job : null;
  let s = src.clone();
  if (o.cut) s = s.cut(...o.cut);
  if (o.mirror) s = s.mirror();
  let hit, a, z;
  if (job) {
    const base = curve(job.tm); hit = nearest(s, c.bone, c.at, base(c.t), 0.12);
    a = Math.max(job.win[0], hit - (o.pre ?? c.t * (o.pace ?? 2.2))); z = Math.min(job.win[1], hit + (o.post ?? (dur - c.t) * (o.pace2 ?? 2)));
  } else {
    s.ground(0.05);
    const F = findBlow(s, li, { hit: o.hit ?? src.hit, ...o });
    hit = F.hit;
    a = Math.max(0, hit - (o.pre ?? clamp(hit - F.a, c.t, c.t * (o.pace ?? (kick ? 2.4 : 2)))));
    z = Math.min(s.dur, hit + (o.post ?? clamp(F.z - hit, (dur - c.t) * 0.8, (dur - c.t) * (o.pace2 ?? 2.2))));
    // aim
    const p = s.at(o.aimAt ?? hit); sk.fk(p); const r = sub(wp(c.bone), wp(o.aimHip ? sk.limbs[i].u : 0));
    const q = g.at(c.t); sk.fk(q); const r2 = sub(wp(c.bone), wp(0));
    s.yaw(Math.atan2(r2[0], r2[2]) - Math.atan2(r[0], r[2]) + (o.turn || 0));
    s.center(s.i(a), g.f[0].p[0], g.f[0].p[2]);
  }
  // timing: drive in, hang on contact, leave briskly
  const hold = Math.min(o.hold ?? 0.05, (dur - c.t) * 0.25), rate = (z - hit) / (dur - c.t);
  const keys = [[0, a]];
  if (o.wind) keys.push([o.wind[0], o.wind[1] < 0 ? hit + o.wind[1] : o.wind[1]]);
  else if (o.drive !== 0) { const u = 0.5; keys.push([c.t * u, lerp(a, hit, o.drive ?? 0.42)]); }
  keys.push([c.t, hit], [c.t + hold, hit + hold * rate * (o.hang ?? 0.4)]);
  const back = (dur - c.t - hold) * 0.45;
  keys.push([c.t + hold + back, lerp(hit + hold * rate * 0.4, z, o.recoil ?? 0.6)], [dur, z]);
  const w = onto(g, s, curve(keys)); w.loop = false;
  if (o.smooth ?? 0.5) w.smooth((o.smooth ?? 0.5) * g.fps / 30);

  const base = g.f[0], ref = w.f[0].clone(), R = refOf(ref), B0 = refOf(base);
  const absK = o.abs ?? (kick ? 0.85 : 0.5);
  const absM = maskFor({ [LIMB[i]]: o.absLimb ?? 1, ...(o.absParts || {}) }, absK);
  const K = maskFor({ hips: 1, spine: 1, head: 0.6, arms: 1, legs: 0.6, ...(o.gain || {}) });
  const carry = maskFor({ arms: 0.7, legs: 0.8, head: 0.3 }, 0);
  // how present the performance is
  const tin = o.in ?? c.t * 0.7, tout = o.out ?? (dur - c.t) * 0.75;
  const E = t => smooth(t / tin) * (1 - smooth((t - (dur - tout)) / tout));
  const F0 = [2, 3].map(f => endOf(base, f)), S0 = [2, 3].map(f => endOf(ref, f));
  const out = new Seq([], dur, { src: src.src });
  const drift = o.drift ?? 0.8, lunge = o.lunge ?? (kick ? 0.2 : 0.6), stepG = o.footwork ?? (kick ? 0 : 0.6), dz = sub(w.f[w.n - 1].p, ref.p);
  const Y = yaws(w), H0 = L.heading(lq(base, 0)), H1 = L.heading(lq(g.f[g.n - 1], 0));
  w.each((p, t, n, u) => {
    const e = E(t);
    const q = transfer(B0, p, R, Array.from(K, v => v * e), carry);
    if (o.turnThrough) {
      // a full turn: follow the performer's accumulated yaw, closing the gap to the stance at either end
      const y = Y[n], y0 = M.wrap(H0 - Y[0]), y1 = M.wrap(H1 - Y[w.n - 1]);
      const off = t < c.t ? y0 * (1 - smooth(t / c.t)) : y1 * smooth((t - c.t) / (dur - c.t));
      setL(q, 0, Q.mul(Q.y(off), lq(p, 0)));
      for (let b = 1; b < NB; b++) setL(q, b, Q.slerp(lq(base, b), lq(p, b), absM[b] * e));
    } else for (let b = 0; b < NB; b++) if (absM[b] > 0) setL(q, b, Q.slerp(lq(q, b), lq(p, b), absM[b] * e));
    const d = sub(sub(p.p, ref.p), mul(dz, smooth(u)));
    const dl = lim2(mul(d, drift * e), o.max ?? 0.3), gp = g.f[n], gd = sub(gp.p, base.p);
    q.p[0] += lerp(dl[0], gd[0], lunge); q.p[2] += lerp(dl[2], gd[2], lunge);
    q.p[1] = lerp(base.p[1] + lerp(d[1] * e, gd[1], o.sink ?? lunge * 0.6), p.p[1] + (o.lift || 0), (o.absY ?? (kick ? absK : 0)) * e);
    // feet that stay down keep the stance and take the performer's steps
    const S1 = [2, 3].map(f => endOf(p, f));
    sk.fk(q);
    F0.forEach((f, j) => {
      if (kick && 2 + j === i) return;
      const st = lim2(mul(sub(S1[j].at, S0[j].at), (o.steps ?? 0.6) * e), 0.3); st[1] = Math.max(0, st[1]);
      let at = add(f.at, st), fq = Q.mul(Q.scale(Q.mul(S1[j].q, Q.inv(S0[j].q)), e * (o.pivot ?? 0.8)), f.q);
      if (stepG) { const G1 = endOf(gp, 2 + j); at = mix(at, G1.at, stepG); fq = Q.slerp(fq, G1.q, stepG); sk.fk(q); }
      if (kick) { // the support foot goes under the hips as the performer's did
        const k = (o.support ?? 0.8) * e, own = add(S1[j].at, sub(q.p, p.p)); own[1] = Math.max(S1[j].at[1], f.at[1] - 0.01);
        at = mix(at, own, k); fq = Q.slerp(fq, S1[j].q, k);
      }
      put(q, 2 + j, at, fq);
    });
    out.f.push(q);
  });
  for (const [part, k] of Object.entries(o.keep || {})) graft(out, g, part, t => (typeof k === 'function' ? k(t) : k), { root: part.includes('hips') || part === 'all' || part === 'trunk' ? 1 : 0 });
  if (o.shape) anchor(out, [{ t: c.t, pose: g.at(c.t), w: o.shape, pre: c.t * 0.8, post: (dur - c.t) * 0.6, mask: o.shapeParts ? maskFor(o.shapeParts, 0) : null, root: o.shapeRoot ?? 1 }]);
  if (o.mid) o.mid(out, g, c);
  tidy(out, 1.15);
  if (o.look !== 0) gaze(out, [c.at[0], Math.max(1.2, c.at[1]), c.at[2] + 1.5], t => (o.look ?? 0.5) * E(t));
  touch(out, { t: c.t, limb: li, at: c.at, q: o.orient === false ? null : c.q, pre: Math.min(o.cin ?? 0.2, c.t), post: Math.min(o.cout ?? 0.25, (dur - c.t) * 0.8), hold: Math.min(hold, 0.05), body: o.body ?? 0.5, max: 0.5, up: o.up ?? (kick ? 0.08 : 0.02) });
  channels(out, g);
  if (o.post_) o.post_(out, g, c);
  lockFeet(out, { v: 0.9 }); settleHips(out);
  anchor(out, [{ t: 0, pose: base, post: Math.min(0.08, c.t * 0.5) }, { t: dur, pose: g.f[g.n - 1], pre: Math.min(0.12, (dur - c.t) * 0.4) }]);
  if (o.spin !== false) calmSpin(out, o.spin || 16);
  exact(out, c);
  out.f[0] = base.clone(); out.f[out.n - 1] = g.f[g.n - 1].clone();
  return out;
}

// ---------------------------------------------------------------- impacts
export function headMove(s, i0 = 0) {
  const h = p => { sk.fk(p); return sub(wp(5), wp(0)); };
  const h0 = h(s.f[i0]); return s.f.map(p => sub(h(p), h0));
}
// Onset and peak of a reaction.
export function findImpact(s, o = {}) {
  const e = energy(s, [5, 3, B.handL, B.handR]);
  const i0 = s.i(o.from ?? 0), i1 = s.i(o.to ?? s.dur);
  const pk = argmax(e, i0, i1), th = e[pk] * 0.25; let a = pk; while (a > i0 && e[a] > th) a--;
  const hm = headMove(s, a), y0 = s.f[a].p[1];
  const mag = hm.map((v, i) => len(v) + Math.abs(s.f[i].p[1] - y0) * 0.7);
  const m = o.x !== undefined ? s.i(o.x) : argmax(mag, a, Math.min(i1, a + Math.round(s.fps * (o.within ?? 0.6))));
  return { a: s.t(a), m: Math.max(s.t(m), s.t(a) + 0.1), v: hm[m], size: mag[m], drop: y0 - s.f[m].p[1] };
}
// A blow taken: the performance's departure from its stance laid over the guide's stance.
export function impact(G, src, o = {}) {
  const g = G.seq, dur = g.dur;
  let s = src.clone(); if (o.cut) s = s.cut(...o.cut);
  s.face(0);
  let F = findImpact(s, o);
  const gm = headMove(g), gmag = gm.map((v, i) => len(v) + Math.abs(g.f[i].p[1] - g.f[0].p[1]) * 0.7), gk = argmax(gmag), gv = gm[gk];
  const dir = o.dir ?? gv;
  if (o.mirror === true || (o.mirror !== false && Math.abs(dir[0]) > 0.04 && Math.abs(F.v[0]) > 0.03 && Math.sign(F.v[0]) !== Math.sign(dir[0]))) { s = s.mirror(); F = findImpact(s, o); }
  const at = o.at ?? clamp(g.t(gk), 0.06, Math.min(0.14, dur * 0.3));
  const a0 = Math.max(0, F.m - clamp(F.m - F.a, 0.1, at * (o.snap ?? 3)));
  const tail = Math.min(s.dur - F.m, (dur - at) * (o.pace ?? 1.8));
  const w = onto(g, s, curve([[0, a0], [at * 0.4, lerp(a0, F.m, o.jolt ?? 0.6)], [at, F.m], [dur, F.m + Math.max(0.1, tail)]])); w.loop = false;
  const ref = w.f[0].clone(), base = g.f[0], R = refOf(ref), B0 = refOf(base);
  const wm = Math.max(0.06, ...headMove(w).map((v, i) => len(v) + Math.abs(w.f[i].p[1] - ref.p[1]) * 0.7));
  const k = (o.k ?? 1) * clamp((gmag[gk] * (o.size ?? 1)) / wm, 0.6, o.gain ?? 1.7);
  const gdrop = g.f[0].p[1] - Math.min(...g.f.map(p => p.p[1])), wdrop = ref.p[1] - Math.min(...w.f.map(p => p.p[1]));
  const ky = o.drop ? clamp(gdrop / Math.max(0.03, wdrop), 0.5, 4) : k;
  const K = maskFor({ hips: 0.8, spine: 1, head: o.head ?? 1.1, arms: o.arms ?? 0.8, legs: o.legs ?? 0.5 });
  const carry = maskFor({ arms: o.carry ?? 0.6, legs: 0.7 }, 0);
  const absM = o.abs ? maskFor({ arms: o.absArms ?? o.abs, legs: 0, ...(o.absParts || {}) }, o.abs) : null;
  const F0 = [2, 3].map(f => endOf(base, f)), S0 = [2, 3].map(f => endOf(ref, f));
  const out = new Seq([], dur, { src: src.src });
  const h0 = at + (o.hold ?? 0.04);
  w.each((p, t) => {
    const e = 1 - smooth((t - h0) / (dur - h0));
    const q = transfer(B0, p, R, Array.from(K, v => v * k * e), carry);
    if (absM) { const ea = e * smooth(t / at); for (let b = 0; b < NB; b++) if (absM[b]) setL(q, b, Q.slerp(lq(q, b), lq(p, b), absM[b] * ea)); }
    const d = sub(p.p, ref.p), mx = o.max ?? 0.2, dl = lim2(mul(d, (o.root ?? 0.6) * e), mx);
    q.p[0] += dl[0]; q.p[2] += dl[2]; q.p[1] += clamp(d[1] * ky, -(o.drop ? 0.4 : 0.25), 0.04) * e;
    const S1 = [2, 3].map(f => endOf(p, f));
    sk.fk(q);
    F0.forEach((f, i) => {
      const st = lim2(mul(sub(S1[i].at, S0[i].at), (o.steps ?? 0.5) * e), mx * 1.3); st[1] = clamp(st[1], 0, 0.15);
      put(q, 2 + i, add(f.at, st), f.q);
    });
    out.f.push(q);
  });
  if (o.mix) graft(out, g, o.mixParts || 'all', o.mix, { root: o.mixParts ? 0 : 1 });
  for (const [part, kk] of Object.entries(o.keep || {})) graft(out, g, part, kk, { root: /hips|all|trunk/.test(part) ? 1 : 0 });
  if (o.mid) o.mid(out, g);
  tidy(out, 1.1); channels(out, g);
  lockFeet(out, { v: 0.8 }); settleHips(out);
  anchor(out, [{ t: dur, pose: g.f[g.n - 1], pre: dur * 0.3 }]);
  out.f[0] = base.clone(); out.f[out.n - 1] = g.f[g.n - 1].clone();
  return out;
}

// A heavy blow taken. The guide gives the silhouette and the stumbling steps that read at a distance;
// the performance supplies the jolt, the flailing and the uneven recovery.
export function reel(G, src, o = {}) {
  const g = G.seq, dur = g.dur;
  let s = src.clone(); if (o.cut) s = s.cut(...o.cut);
  s.face(0);
  let F = findImpact(s, { within: 0.5, ...o });
  const gm = headMove(g), gmag = gm.map((v, i) => len(v) + Math.abs(g.f[i].p[1] - g.f[0].p[1]) * 0.7), gk = argmax(gmag), gv = gm[gk];
  if (o.mirror === true || (o.mirror !== false && Math.abs(gv[0]) > 0.04 && Math.abs(F.v[0]) > 0.03 && Math.sign(F.v[0]) !== Math.sign(gv[0]))) { s = s.mirror(); F = findImpact(s, { within: 0.5, ...o }); }
  const at = clamp(g.t(gk), 0.08, dur * 0.4);
  const a0 = Math.max(0, F.m - clamp(F.m - F.a, 0.1, at * 2.5));
  const tail = Math.max(0.2, Math.min(s.dur - F.m, (dur - at) * (o.pace ?? 2)));
  const w = onto(g, s, curve([[0, a0], [at, F.m], [dur, F.m + tail]])); w.loop = false;
  const ref = w.f[0].clone(), R = refOf(ref), base = g.f[0];
  const wm = Math.max(0.08, ...headMove(w).map(len));
  const k = (o.k ?? 0.3) * clamp(0.3 / wm, 0.6, 1.5);
  const K = maskFor({ hips: 0.5, spine: 0.6, head: 1, arms: o.arms ?? 1.3, legs: 0.4, ...(o.parts || {}) });
  const carry = maskFor({ arms: 0.8, legs: 1, head: 0.4 }, 0);
  const big = o.big ?? 1.05, B0 = refOf(base);
  const out = new Seq([], dur, { src: src.src });
  const dz = sub(w.f[w.n - 1].p, ref.p);
  w.each((p, t, i, u) => {
    const gp = g.f[i], e = env(t, 0, 0.08, dur * 0.6, dur);
    // the authored blow, a little larger
    const b = transfer(B0, gp, B0, maskFor({ spine: big, head: big, arms: 1 + (big - 1) * 0.5 }, 1), carry);
    for (let d = 0; d < 3; d++) b.p[d] = base.p[d] + (gp.p[d] - base.p[d]) * (d === 1 ? 1 : big);
    const q = transfer(b, p, R, Array.from(K, v => v * k * e), carry);
    const d = lim2(mul(sub(sub(p.p, ref.p), mul(dz, u)), 0.3 * e), 0.08);
    q.p[0] += d[0]; q.p[2] += d[2]; q.p[1] += clamp(d[1], -0.08, 0.04);
    const Fe = [2, 3].map(f => endOf(gp, f)); sk.fk(q);
    Fe.forEach((f, j) => put(q, 2 + j, f.at, f.q));
    q.c.set(gp.c); out.f.push(q);
  });
  if (o.mid) o.mid(out, g);
  tidy(out, 1.2); settleHips(out);
  out.f[0] = base.clone(); out.f[out.n - 1] = g.f[g.n - 1].clone();
  return out;
}

// The guide with a performance's motion laid over it in world space, timed to the guide's own peak.
export function over(G, src, o = {}) {
  const g = G.seq, dur = g.dur;
  let s = src.clone(); if (o.cut) s = s.cut(...o.cut);
  if (o.mirror) s = s.mirror();
  s.face(0);
  const [a, , z] = o.win ? [o.win[0], 0, o.win[1]] : action(s, { th: 0.2 });
  const w = onto(g, s, curve([[0, a], ...(o.map || []), [dur, Math.min(s.dur, Math.max(a + 0.2, Math.min(z, a + dur * (o.pace ?? 2.5))))]])); w.loop = false;
  const ref = w.f[0].clone(), R = refOf(ref);
  const K = maskFor({ hips: 0.6, spine: 1, head: 0.8, arms: 0.6, legs: 0.4, ...(o.parts || {}) });
  const carry = maskFor({ arms: 0.8, legs: 1, head: 0.4 }, 0);
  const out = new Seq([], dur, { src: src.src, travel: g.travel && g.travel.map(v => [...v]) });
  const dz = sub(w.f[w.n - 1].p, ref.p);
  w.each((p, t, i, u) => {
    const e = (o.k ?? 0.6) * env(t, 0, o.in ?? Math.min(0.1, dur * 0.25), dur - (o.out ?? dur * 0.35), dur), gp = g.f[i];
    const q = transfer(gp, p, R, Array.from(K, v => v * e), carry);
    const d = lim2(mul(sub(sub(p.p, ref.p), mul(dz, u)), (o.root ?? 0.4) * e), 0.15);
    q.p[0] += d[0]; q.p[2] += d[2]; q.p[1] += clamp(d[1], -0.15, 0.08);
    if (o.feet !== false) { const F = [2, 3].map(f => endOf(gp, f)); sk.fk(q); F.forEach((f, j) => put(q, 2 + j, f.at, f.q)); }
    q.c.set(gp.c); out.f.push(q);
  });
  for (const [part, kk] of Object.entries(o.keep || {})) graft(out, g, part, kk);
  if (o.post) o.post(out, g);
  tidy(out, 1.2);
  out.f[0] = g.f[0].clone(); out.f[out.n - 1] = g.f[g.n - 1].clone();
  return out;
}

// ---------------------------------------------------------------- falls
export const faceUp = p => Q.rot(lq(p, 0), [0, 0, 1])[1];
// A fall to the floor, landing on the guide's thud.
export function fall(G, src, o = {}) {
  const g = G.seq, dur = g.dur, thud = o.thud ?? G.info.thud ?? dur * 0.5;
  let s = src.clone(); if (o.cut) s = s.cut(...o.cut);
  if (o.mirror) s = s.mirror();
  s.ground(0.03);
  const y0 = s.f[0].p[1], y1 = Math.min(...s.f.map(p => p.p[1]));
  const land = o.land ?? thudAt(s, 0, y1 + (y0 - y1) * (o.h ?? 0.12));
  let a = o.start;
  if (a === undefined) {
    let i = s.i(land); while (i > 0 && s.f[i].p[1] < y0 - 0.06) i--;
    a = land - clamp(land - s.t(i) + 0.2, thud * 0.9, thud * (o.pace ?? 2));
  }
  a = Math.max(0, a);
  const z = Math.min(s.dur, land + Math.max(0.3, (dur - thud) * (o.tail ?? 1.2)));
  const w = s.cut(a, z), gw = world(g);
  // start facing the way the guide starts and come to rest along it, turning on the way down
  const y0w = M.wrap(L.facing(gw.f[0]) - L.facing(w.f[0])), y1w = M.wrap(bearing(gw.f[gw.n - 1]) - bearing(w.f[w.n - 1]));
  const dy = M.wrap(y1w - y0w) + (o.spin || 0);
  w.center(0);
  w.each((p, t) => { const y = y0w + dy * smooth(t / (land - a)); setL(p, 0, Q.mul(Q.y(y), lq(p, 0))); p.p.set(rotY(p.p, y)); });
  w.center(0, gw.f[0].p[0], gw.f[0].p[2]);
  const map = [[thud, land - a], ...(o.map || []).map(([t, x]) => [t, x - a])].sort((p, q) => p[0] - q[0]);
  let last = g.f[g.n - 1];
  if (o.own) {
    last = w.f[w.n - 1].clone(); last.p[0] = g.f[g.n - 1].p[0]; last.p[2] = g.f[g.n - 1].p[2];
    last.p[1] = g.f[g.n - 1].p[1];
    const one = new Seq([last, last.clone()], 0.1); rest(one, { settle: 1 }); last = one.f[0]; last.c.set(g.f[g.n - 1].c);
    last.p[1] = clamp(last.p[1], g.f[g.n - 1].p[1] - 0.04, g.f[g.n - 1].p[1] + 0.06);
  }
  const tout = o.out ?? Math.max(0.3, (dur - thud) * 0.8);
  const r = fit(G, w, { map, in: o.in ?? Math.min(0.15, thud * 0.4), out: 0, rest: { settle: t => smooth((t - thud) / 0.2) }, drift: o.drift ?? 0.6, smooth: 0.7,
    post: x => { if (o.mix) graft(x, g, o.mixParts || 'all', o.mix, { root: 1 }); }, ...o.fit });
  r.to(last, tout); rest(r); r.f[r.n - 1] = last.clone();
  return r;
}

// ---------------------------------------------------------------- stances
// A held stance carrying the sway, bounce and shifting of a performance, in world space.
export function stance(G, src, o = {}) {
  const g = G.seq, dur = o.dur || g.dur, fps = o.fps || 20;
  let s = src.clone(); if (o.cut) s = s.cut(...o.cut);
  if (o.mirror) s = s.mirror();
  const base = o.base || g.f[0];
  s.yaw(bearing(base) - bearing(meanPose(s)));
  s.center('mean');
  if (o.smooth) s.smooth(o.smooth);
  s = s.retime(dur, fps); s.closeLoop(o.close ?? 0.5); s.loop = true;
  const ref = meanPose(s), R = refOf(ref);
  const K = maskFor({ hips: o.hips ?? 1, spine: o.spine ?? 1, head: o.head ?? 0.7, arms: o.arms ?? 0.8, legs: 0.3, ...(o.parts || {}) });
  const carry = maskFor({ arms: o.carry ?? 0.8, legs: 1, head: 0.3 }, 0);
  let k = o.k ?? 1, r = o.root ?? 1, bob = o.bob ?? r;
  if (o.amp) { // scale each group to a wanted size: [metres of sway, metres of bob, radians of turn, radians of arm]
    const [sw, bb, tn, am] = o.amp, rms = f => Math.sqrt(s.f.reduce((a, p) => a + f(p) ** 2, 0) / s.n) || 1e-3;
    const ang = (p, b) => len(Q.log(Q.mul(Q.inv(lq(ref, b)), lq(p, b))));
    r *= sw / rms(p => Math.hypot(p.p[0] - ref.p[0], p.p[2] - ref.p[2])); bob *= bb / rms(p => p.p[1] - ref.p[1]);
    const kt = clamp(tn / rms(p => ang(p, 0) + ang(p, 2)), 0.05, 4), ka = clamp(am / rms(p => ang(p, 7) + ang(p, 11)), 0.05, 4), kh = clamp(tn * 0.8 / rms(p => ang(p, 5) + ang(p, 4)), 0.05, 4);
    for (let b = 0; b < NB; b++) K[b] *= b >= 6 && b < 14 ? ka : b === 4 || b === 5 ? kh : kt;
  }
  const out = new Seq([], dur, { src: src.src, loop: true }), tmp = new Pose();
  const cache = refOf(base);
  s.each((p, t, i, u) => {
    const b = o.over ? g.at(u * g.dur, tmp) : base;
    const q = transfer(o.over ? b : cache, p, R, Array.from(K, v => v * k), carry);
    const d = sub(p.p, ref.p);
    q.p[0] += d[0] * r; q.p[2] += d[2] * r; q.p[1] += d[1] * bob;
    if (o.feet !== false) { const F = [2, 3].map(f => endOf(b, f)); sk.fk(q); F.forEach((f, j) => put(q, 2 + j, f.at, f.q)); }
    q.c.set((o.over ? b : g.at(u * g.dur, tmp)).c);
    out.f.push(q);
  });
  if (o.hold) pin(out, o.over ? (g.dur === dur ? g : g.retime(dur, fps)) : base, o.hold, o.holdW ?? 1, o.space || 'w');
  if (o.post) o.post(out, g);
  out.f[out.n - 1] = out.f[0].clone();
  return out;
}

// Spread any turn of a joint that is too fast to read over its neighbours.
export function ease(s, lim = 0.9, keep = []) {
  const n = s.n, k = s.fps / 60, r = Math.max(2, Math.round(s.fps * 0.05));
  const kept = keep.map(t => s.i(t));
  for (let pass = 0; pass < 4; pass++) {
    let hit = false;
    for (let b = 0; b < NB; b++) for (let i = 1; i < n; i++) {
      if (M.qangle(s.f[i - 1].q, b * 4, s.f[i].q, b * 4) * k < lim) continue;
      hit = true;
      let a = Math.max(0, i - 1 - r), z = Math.min(n - 1, i + r);
      for (const q of kept) { if (q < i && q > a && i - q > 1) a = q; if (q >= i && q < z && q - i > 1) z = q; }
      const A = lq(s.f[a], b), Z = lq(s.f[z], b);
      for (let j = a + 1; j < z; j++) setL(s.f[j], b, Q.slerp(lq(s.f[j], b), Q.slerp(A, Z, (j - a) / (z - a)), pass < 2 ? 0.7 : 1));
      i = z;
    }
    if (!hit) break;
  }
  return s;
}

// ---------------------------------------------------------------- attitudes
// A captured idle wearing part of an authored attitude.
// o.keep: share of the authored mean pose per part. o.hold: hands kept where the guide holds them, in `space`.
export function attitude(G, src, o = {}) {
  const g = G.seq, dur = o.dur || g.dur;
  let s = src.clone(); if (o.cut) s = s.cut(...o.cut);
  if (o.mirror) s = s.mirror();
  const gm = meanPose(g);
  s.yaw((o.yaw ?? 0) + (o.face ? -L.facing(meanPose(s)) : 0));
  s.center('mean', gm.p[0], gm.p[2]);
  if (o.ground !== false) s.ground(0.1);
  s = s.retime(dur, o.fps || 15);
  if (o.amp) s.amp(o.amp);
  if (o.damp !== undefined) { const c = meanPose(s).p; s.each(p => { p.p[0] = lerp(c[0], p.p[0], o.damp); p.p[2] = lerp(c[2], p.p[2], o.damp); }); }
  const sm = meanPose(s), K = maskFor(o.keep || {}, o.k ?? 0.4);
  const err = Array.from({ length: NB }, (_, b) => Q.scale(Q.mul(lq(gm, b), Q.inv(lq(sm, b))), K[b]));
  const dy = (gm.p[1] - sm.p[1]) * (o.y ?? 0.5);
  const F = s.f.map(p => [2, 3].map(f => endOf(p, f))), GF = [2, 3].map(f => endOf(gm, f)), SF = [2, 3].map(f => endOf(sm, f));
  s.each((p, t, i) => {
    for (let b = 0; b < NB; b++) if (K[b]) setL(p, b, Q.mul(err[b], lq(p, b)));
    p.p[1] += dy;
    if (o.feet !== false) {
      sk.fk(p); const fk = o.stance ?? 0.5;
      F[i].forEach((f, j) => { const at = add(f.at, mul(sub(GF[j].at, SF[j].at), fk)); at[1] = f.at[1]; put(p, 2 + j, at, Q.slerp(f.q, GF[j].q, fk)); });
    }
  });
  if (o.smooth) s.smooth(o.smooth);
  tidy(s);
  s.closeLoop(o.close ?? 0.35);
  channels(s, g, { ownHands: o.ownHands, plant: true });
  if (o.hands) s.hands(...[].concat(o.hands));
  if (o.hold) L.steadyTwist(pin(s, gm, o.hold, o.holdW ?? 1, o.space || 'hips'), 0.7);
  if (o.post) o.post(s, g);
  if (o.feet !== false) lockFeet(s, { always: true, down: 0.8, max: 0.3 });
  s.f[s.n - 1] = s.f[0].clone(); s.loop = true;
  return s;
}

// Moments in a conversational loop where a gesture lands: the ends of quick hand strokes.
export function beats(s, gap = 0.6) {
  const e = energy(s, [B.handL, B.handR, B.foreArmL, B.foreArmR]), mean = e.reduce((a, b) => a + b, 0) / e.length, out = [];
  const r = Math.max(2, Math.round(s.fps * 0.25));
  const peaks = [];
  for (let i = r; i < s.n - r; i++) { if (e[i] < mean * 1.05) continue; let top = true; for (let k = -r; k <= r; k++) if (e[i + k] > e[i]) { top = false; break; } if (top) peaks.push(i); }
  peaks.sort((a, b) => e[b] - e[a]);
  for (const i of peaks) {
    let j = i; while (j < s.n - 1 && e[j] > e[i] * 0.5 && j - i < r * 1.5) j++;
    const t = s.t(j); if (out.every(x => Math.abs(x - t) > gap)) out.push(t);
  }
  return out.sort((a, b) => a - b).map(t => Math.round(t * 100) / 100);
}

// ---------------------------------------------------------------- gestures
// A performed gesture. o.x: source time of its fullest moment, laid on the guide's holdAt.
// o.keep: {part: share of the guide}. o.add: carry only the motion (for additive clips).
export function gesture(G, src, o = {}) {
  const g = G.seq, dur = g.dur;
  let s = src.clone(); if (o.cut) s = s.cut(...o.cut);
  if (o.mirror) s = s.mirror();
  if (o.flipAuto) { // make sure the working hand is the guide's
    const side = o.flipAuto === 'R' ? 1 : 0, mv = i => { const T = s.track(sk.limbs[i].e); return Math.max(...T.map(v => len(sub(v, T[0])))); };
    if (mv(1 - side) > mv(side) * 1.2) s = s.mirror();
  }
  s.ground(0.05); s.face(0, o.yaw || 0); s.center(0, g.f[0].p[0], g.f[0].p[2]);
  const keys = o.keys || (o.even ? [[0, 0], [dur / 2, s.dur / 2], [dur, s.dur]] : shapeMap(g, s, { holdAt: G.info.holdAt, ...o }));
  const a = keys[0][1], at = keys[1][0], end = keys[keys.length - 1];
  if (o.add) {
    const w = onto(g, s, curve(keys)); w.loop = false;
    const ref = w.f[0].clone(), base = g.f[0], out = new Seq([], dur, { src: src.src });
    const K = maskFor({ spine: 1, head: 1, arms: 0.7, ...(o.parts || {}) }, 0);
    w.each((p, t, i) => {
      const e = env(t, 0, o.in ?? 0.12, dur - (o.out ?? dur * 0.3), dur) * (o.k ?? 1), q = base.clone();
      for (let b = 1; b < 14; b++) if (K[b]) setL(q, b, Q.mul(lq(base, b), Q.scale(Q.mul(Q.inv(lq(ref, b)), lq(p, b)), K[b] * e)));
      q.c.set(g.f[i].c); out.f.push(q);
    });
    if (o.mix) graft(out, g, 'upper', o.mix);
    out.f[0] = base.clone(); out.f[out.n - 1] = g.f[g.n - 1].clone();
    return out;
  }
  const rel = keys[keys.length - 2][0];
  return fit(G, s, { win: [a, end[1]], map: keys.slice(1, -1), drift: o.drift ?? 0.5, in: o.in ?? Math.min(0.25, at * 0.8), out: o.out ?? clamp((dur - rel) * 1.1, 0.15, 0.45), smooth: 0.8,
    mid: q => { for (const [part, k] of Object.entries(o.keep || {})) graft(q, g, part, k, { root: /hips|all|trunk/.test(part) ? 1 : 0 }); o.mid?.(q, g); },
    post: q => { if (o.hold) pin(q, g, o.hold, o.holdW ?? 1, o.space || 'w'); o.post?.(q, g); }, ...o.fit });
}
function extremeOf(s, a = 0, b = s.dur) {
  const f = p => { sk.fk(p); const h = wp(0); return [9, 13, 5, 8, 12].map(k => sub(wp(k), h)); };
  const f0 = f(s.at(a)); let best = -1, bt = a;
  for (let i = s.i(a); i <= s.i(b); i++) { const d = f(s.f[i]).reduce((e, v, k) => e + len(sub(v, f0[k])), 0); if (d > best) { best = d; bt = s.t(i); } }
  return bt;
}
export { extremeOf };
// How far a gesture has gone at each frame, 0..1.
export function shapeOf(s, bones = [9, 13, 5, 8, 12]) {
  const f = p => { sk.fk(p); const h = wp(0); return [...bones.map(k => sub(wp(k), h)), Q.rot(wq(5), [0, 0, 0.3]), [0, h[1] * 1.5, 0]]; };
  const f0 = f(s.f[0]), d = gauss(s.f.map(p => f(p).reduce((e, v, k) => e + len(sub(v, f0[k])), 0)), Math.max(1, s.fps * 0.05));
  const mx = Math.max(1e-4, ...d); return d.map(v => v / mx);
}
// [rise start, arrived, leaving, done] of a shape curve.
function phases(s, d) {
  const k = argmax(d), th = 0.7; let a = k, b = k, c = k, z = k;
  while (a > 0 && d[a] > th) a--; while (b < s.n - 1 && d[b] > th) b++;
  c = a; while (c > 0 && d[c] > 0.12) c--; z = b; while (z < s.n - 1 && d[z] > 0.15) z++;
  return [c, a, b, z].map(i => s.t(i));
}
// Time map laying a performance's rise, hold and release over the guide's.
export function shapeMap(g, s, o = {}) {
  const dur = g.dur, G = phases(g, shapeOf(g)), S = phases(s, shapeOf(s)), pace = o.pace ?? 2.5;
  let g1 = Math.max(0.08, G[1]), g2 = Math.min(dur - 0.1, Math.max(G[2], g1 + 0.1));
  const hold = o.holdAt; if (hold !== undefined && hold > g2) g2 = Math.min(dur - 0.1, hold);
  let [s0, s1, s2, s3] = S;
  s0 = Math.max(s0, s1 - g1 * pace); s1 = Math.max(s1, s0 + 0.05);
  s2 = clamp(s2, s1 + 0.05, s1 + Math.max(0.1, (g2 - g1) * pace));
  s3 = clamp(s3, s2 + 0.05, s2 + Math.max(0.1, (dur - g2) * pace));
  return [[0, s0], [g1, s1], [g2, s2], [dur, s3]];
}

// A change of posture (sitting down, rising, kneeling), timed by the height of the hips.
export function shift(G, src, o = {}) {
  const g = G.seq, dur = g.dur;
  let s = src.clone(); if (o.cut) s = s.cut(...o.cut);
  const prog = x => { const y = gauss(x.f.map(p => p.p[1]), Math.max(1, x.fps * 0.05)), y0 = y[0], y1 = y[y.length - 1]; return u => { const i = y.findIndex(v => (v - y0) / (y1 - y0) >= u); return x.t(i < 0 ? x.n - 1 : i); }; };
  const gp = prog(g), sp = prog(s);
  const lead = gp(0.1), tail = dur - gp(0.95);
  const a = o.a ?? Math.max(0, sp(0.1) - lead * 1.5), z = o.z ?? Math.min(s.dur, sp(0.95) + Math.max(0.1, tail * 1.5));
  if (o.mirror === 'auto' || o.mirror === undefined) { const m = s.mirror(), c = x => apart(x.at(a), g.f[0]) + apart(x.at(z), g.f[g.n - 1]); if (c(m) < c(s) * 0.9) s = m; } else if (o.mirror) s = s.mirror();
  s.yaw(bearing(g.f[o.end ? g.n - 1 : 0]) - bearing(s.at(o.end ? z : a)));
  s.center(s.i(a), g.f[0].p[0], g.f[0].p[2]);
  const map = [0.25, 0.5, 0.75].map(u => [gp(u), sp(u)]);
  const w = onto(g, s, curve([[0, a], ...map, [dur, z]])); w.loop = false;
  const A0 = Array.from(w.f[0].p), Z0 = Array.from(w.f[w.n - 1].p), GA = g.f[0].p, GZ = g.f[g.n - 1].p;
  w.each((p, t) => {
    const u = clamp((p.p[1] - A0[1]) / (Z0[1] - A0[1] || 1), 0, 1);
    for (const d of [0, 2]) p.p[d] = lerp(GA[d], GZ[d], u) + (p.p[d] - lerp(A0[d], Z0[d], u)) * (o.drift ?? 0.3);
    p.p[1] += lerp(GA[1] - A0[1], GZ[1] - Z0[1], u);
  });
  if (o.mix) graft(w, g, o.mixParts || 'all', o.mix, { root: 0.5 });
  anchor(w, [{ t: 0, pose: g.f[0], post: o.in ?? dur * 0.35 }, { t: dur, pose: g.f[g.n - 1], pre: o.out ?? dur * 0.4 }]);
  tidy(w, 1.1); channels(w, g, { plant: true });
  if (G.info.seat === undefined) rest(w);
  w.f[0] = g.f[0].clone(); w.f[w.n - 1] = g.f[g.n - 1].clone();
  return w;
}
