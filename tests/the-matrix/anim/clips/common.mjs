// Helpers shared by the clip modules.
import * as L from '../lib/motion.mjs';
import { anim, solve, P, mir, life, texture, edit, hq, specOf, E } from '../lib/key.mjs';
import { posture } from '../lib/gait.mjs';
export * from '../lib/motion.mjs';
export * from '../lib/key.mjs';
export * from '../lib/gait.mjs';
export * from '../lib/registry.mjs';
export * from './poses.mjs';
import { GUARD as _G, DOWN as _D, PRONE as _P } from './poses.mjs';
const { mocap, Seq, gen, hold, smooth, clamp, lerp, B, CH, sk, wp, wq, pos, sub, add, mul, mix, len, norm, Q, lq, setL, gauss, facing } = L;

export const TAU = Math.PI * 2;
export const S = (u, k = 1, ph = 0) => Math.sin(TAU * (u * k + ph));
// Envelope: 0 -> 1 over [a,b], hold, 1 -> 0 over [c,d].
export const env = (t, a, b, c = 1e9, d = 1e9) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));
export const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * (t - a) / (b - a)));

// A looping slice of mocap, centred and facing forward.
export function loopOf(src, a, len_, o = {}) {
  let s = mocap(src);
  if (o.mirror) s = s.mirror();
  s = s.cut(a, a + len_);
  if (o.face) s.face(0, o.yaw || 0); else if (o.yaw) s.yaw(o.yaw);
  s.center(o.center ?? 'mean', o.x || 0, o.z || 0);
  if (o.ground !== false) s.ground(0.1);
  if (o.amp) s.amp(o.amp);
  if (o.damp !== undefined) s.damp(o.damp);
  s = s.retime(o.dur || len_, o.fps || 20);
  s.closeLoop(o.close ?? 0.35);
  if (o.hands) s.hands(...[].concat(o.hands));
  return s;
}
// A one-shot slice of mocap.
export function cutOf(src, a, b, o = {}) {
  let s = mocap(src);
  if (o.mirror) s = s.mirror();
  s = s.cut(a, b);
  if (o.face !== undefined && o.face !== false) s.face(o.face === true ? 0 : o.face, o.yaw || 0); else if (o.yaw) s.yaw(o.yaw);
  s.center(o.center ?? 0, o.x || 0, o.z || 0);
  if (o.ground !== false) s.ground(o.gpct ?? 0.1);
  if (o.dur) s = s.retime(o.dur, o.fps || 30);
  if (o.hands) s.hands(...[].concat(o.hands));
  return s;
}
// Find the window of length len with the most (or least) hand motion.
export function busiest(src, len_, o = {}) {
  const s = mocap(src), e = [];
  let prev = null;
  for (const p of s.f) { sk.fk(p); const c = [wp(B.handL), wp(B.handR), wp(B.head)]; e.push(prev ? len(sub(c[0], prev[0])) + len(sub(c[1], prev[1])) + len(sub(c[2], prev[2])) : 0); prev = c; }
  const w = Math.round(len_ * s.fps); let best = s.i(o.from ?? 1), bs = -1e9;
  for (let i = s.i(o.from ?? 1); i + w < s.n; i += 5) {
    let t = 0; for (let k = i; k < i + w; k++) t += e[k];
    // prefer windows whose ends match
    const gap = len(sub(pos(s.f[i], 'handL'), pos(s.f[i + w], 'handL'))) + len(sub(pos(s.f[i], 'handR'), pos(s.f[i + w], 'handR')));
    const sc = (o.calm ? -t : t) * (o.k ?? 1) - gap * (o.gapW ?? 2);
    if (sc > bs) { bs = sc; best = i; }
  }
  return s.t(best);
}
export const auto = (src, len_, o = {}) => loopOf(src, o.at ?? busiest(src, len_, o), len_, o);

// Keyed loop from a base spec and a per-frame modifier.
export function live(dur, base, mod, o = {}) {
  const s = gen(dur, (t, u) => { const sp = structuredClone(base); mod?.(sp, u % 1, t); return solve(sp); }, o.fps || 15, true);
  if (o.tex) texture(s, typeof o.tex === 'string' ? mocap(o.tex).cut(o.texAt ?? 2, (o.texAt ?? 2) + dur) : o.tex, o.texK ?? 1, o.texBones, o.rootK || 0);
  else if (o.life !== 0) life(s, o.life ?? 1, o.seed || 1);
  return s;
}
export const planted = s => s.ch('plantL', 1).ch('plantR', 1);
// Breathing and sway for keyed idles.
export function breathe(sp, u, k = 1, n = 1) {
  const b = S(u, n);
  sp.spine = add(sp.spine, [-1.2 * b * k, 0, 0]);
  sp.sh = add4(sp.sh || [0, 0, 0, 0], [1.5 * b * k, 0, 1.5 * b * k, 0]);
  return sp;
}
export const add4 = (a, b) => a.map((v, i) => v + b[i]);
export const nudge = (l, d) => { l.at = add(l.at, d); return l; };

// Standard keyed one-shot.
export const K = (m, keys, o = {}) => anim(m.dur, keys, { fps: m.fps || (m.dur < 1.3 ? 60 : 30), ...o });

// Apply an edit over time with weight w(t).
export const over = (s, w, fn, pin) => s.each((p, t, i, u) => { const k = typeof w === 'function' ? w(t, u) : w; if (k > 1e-3) edit(p, e => fn(e, k, t, p), pin); });

// Overlay the upper body of another sequence or pose.
export function upper(s, src, w = 1, mask = L.UPPER) {
  const tmp = new L.Pose();
  return s.each((p, t, i, u) => {
    const o = src instanceof Seq ? src.at(src.loop ? u * src.dur * Math.max(1, Math.round(s.dur / src.dur)) : Math.min(t, src.dur), tmp) : src;
    p.blend(o, typeof w === 'function' ? w(t, u) : w, mask, false);
  });
}
// Time of peak speed / reach for a limb.
export function peak(s, limb, mode = 'reach', a = 0, b = s.dur) {
  const tr = s.f.map(p => { sk.fk(p); return { e: wp(B[limb]), h: wp(0) }; });
  let best = -1e9, bi = 0;
  for (let i = Math.max(1, s.i(a)); i < Math.min(s.n - 1, s.i(b)); i++) {
    const r = sub(tr[i].e, tr[i].h);
    const v = mode === 'reach' ? Math.hypot(r[0], r[2]) : mode === 'fwd' ? r[2] : mode === 'high' ? r[1] : mode === 'low' ? -tr[i].e[1] : len(sub(tr[i + 1].e, tr[i - 1].e));
    if (v > best) { best = v; bi = i; }
  }
  return s.t(bi);
}

// Shared solved poses.
const memo = f => { let v; return () => (v ||= f()).clone(); };
export const pStand = memo(() => mocap('rm_idle_neutral_01').cut(2, 3).center('mean').ground().f[0]);
export const pGuard = memo(() => solve(_G));
export const pDown = memo(() => solve(_D));
export const pProne = memo(() => solve(_P));

// Align a mocap slice. o.along: 'move' aligns travel to +Z (or o.dir); o.lie aligns the lying body's axis.
export function take(src, a, b, o = {}) {
  let s = mocap(src); if (o.mirror) s = s.mirror();
  s = s.cut(a, b);
  const fr = i => s.f[i < 0 ? s.n + i : i];
  if (o.along !== undefined) { const d = sub(s.f[s.n - 1].p, s.f[0].p); s.yaw(o.along - Math.atan2(d[0], d[2])); }
  else if (o.axis !== undefined) { // point the body's up axis (while lying) along this heading
    const u = Q.rot(lq(fr(o.axisAt ?? -1), 0), [0, 1, 0]); s.yaw(o.axis - Math.atan2(u[0], u[2]));
  } else if (o.face !== false) s.face(o.face ?? 0);
  if (o.yaw) s.yaw(o.yaw);
  s.center(o.center ?? 0, o.x || 0, o.z || 0);
  if (o.ground !== false) s.ground(o.gpct ?? 0.1);
  if (o.lift) s.shift(0, o.lift, 0);
  if (o.keep !== undefined) s.damp(o.keep, o.about ?? 0);
  if (o.undrift) s.undrift();
  if (o.warp) s = s.warp(o.warp, o.fps || 30); else if (o.dur) s = s.retime(o.dur, o.fps || 30);
  if (o.hands) s.hands(...[].concat(o.hands));
  if (o.from) s.from(o.from, o.fin ?? 0.15);
  if (o.to) s.to(o.to, o.fout ?? 0.25);
  if (o.floor !== false) s.floor();
  if (o.look !== undefined) s.ch('look', o.look);
  return s;
}

// ------------------------------------------------------------------ more authoring helpers
import { DEFS as _DEFS } from '../lib/registry.mjs';
// Build another clip's sequence (for transitions that must match it).
const _built = new Map();
export function built(name) {
  if (!_built.has(name)) { const d = _DEFS[name]; if (!d) throw new Error('no clip ' + name); const m = structuredClone(d.m); m.info = {}; _built.set(name, d.build(m)); }
  return _built.get(name).clone();
}
// Mirror a left-side limb spec for the right side.
export const mx = l => { const r = { ...l }; for (const k of ['at', 'pole', 'dir', 'palm', 'up', 'via']) if (r[k]) r[k] = [-r[k][0], r[k][1], r[k][2]]; if (r.yaw !== undefined) r.yaw = -r.yaw; if (r.roll !== undefined) r.roll = -r.roll; return r; };
export const sym = l => ({ L: l, R: mx(l) });
export const legs = l => ({ fL: l, fR: mx(l) });
// Transform a spec rigidly: rotate yaw (deg) about the origin, then translate.
export function xf(s, d = [0, 0, 0], yaw = 0) {
  const o = structuredClone(s), a = yaw * L.DEG, R = v => L.rotY(v, a), T = v => add(R(v), d);
  o.hip = T(o.hip); o.rot = [o.rot[0], o.rot[1] + yaw, o.rot[2]];
  if (o.look) o.look = T(o.look);
  if (o.pivot) o.pivot = T(o.pivot);
  for (const k of ['L', 'R', 'fL', 'fR']) {
    const l = o[k], sp = l.sp || 'w';
    if (sp === 'w') { l.at = T(l.at); for (const q of ['pole', 'dir', 'palm', 'up', 'via']) if (l[q]) l[q] = R(l[q]); if (k[0] === 'f' && !l.dir) l.yaw = (l.yaw || 0) + yaw; }
    else if (sp === 'o' || sp === 'm') { l.at = R(l.at); if (sp === 'o') l.at[1] += d[1]; for (const q of ['pole', 'dir', 'palm', 'up']) if (l[q]) l[q] = R(l[q]); if (k[0] === 'f' && !l.dir) l.yaw = (l.yaw || 0) + yaw; }
    else if (sp === 'b') l.at = [l.at[0], l.at[1] + d[1], l.at[2]];
  }
  return o;
}
// Move a spec forward (and sideways), carrying planted feet.
export const fwd = (s, z, x = 0) => xf(s, [x, 0, z]);
// Joint position of a solved spec.
export const at = (s, b) => pos(solve(s), b);
// Piecewise travel curve: keys [[t, [x,y,z], ease?]].
import { EASE as _E } from '../lib/key.mjs';
export function path(s, keys) {
  s.travel = s.f.map((p, i) => {
    const t = s.t(i);
    if (t <= keys[0][0]) return [...keys[0][1]];
    for (let k = 1; k < keys.length; k++) if (t <= keys[k][0]) { const [a, A] = keys[k - 1], [b, Bv, e] = keys[k]; return mix(A, Bv, (_E[e || 'io'])((t - a) / (b - a))); }
    return [...keys[keys.length - 1][1]];
  });
  return s;
}
// Keyed one-shot that goes out to a pose and returns: base -> pose -> [hold] -> base.
export function gest(m, base, pose, o = {}) {
  const d = m.dur, tin = o.in ?? d * 0.3, tout = o.out ?? d * 0.72;
  const keys = [[0, o.start || base]];
  if (o.pre) keys.push(...o.pre);
  keys.push([tin, pose, o.e || 'out']);
  if (o.mid) keys.push(...o.mid);
  if (tout > keys[keys.length - 1][0] + 1e-3) keys.push([tout, o.hold || keys[keys.length - 1][1]]);
  if (o.post) keys.push(...o.post);
  keys.push([d, o.end || base, o.endE]);
  return K(m, keys, o.opt || {});
}
// Deterministic jitter.
export const jit = (t, f = 20, seed = 0) => Math.sin(t * f * 6.283 + seed) * 0.6 + Math.sin(t * f * 9.71 + seed * 2.3) * 0.4;

// ------------------------------------------------------------------ acting helpers
// A hand given for the right side; `side` 'L' mirrors it.
export const hand = (side, at, o = {}) => { const h = { at, sp: 'w', pole: [-0.5, -1, -0.3], ...o }; return side === 'L' ? mx(h) : h; };
// Both hands from a right-side description.
export const pairH = (at, o = {}) => ({ R: hand('R', at, o), L: hand('L', at, o) });
// Hand whose grip point (palm centre) sits at `at`.
export const grab = (side, at, o = {}) => hand(side, at, { grip: 1, dir: [0, 0, 1], palm: [1, 0, 0], f: 'grip', ...o });
// Keep an existing hand spec and change some fields.
export const keep = (h, o) => ({ ...h, ...o, keep: 1 });
export const moved = (h, d, o = {}) => ({ ...h, at: add(h.at, d), ...o, keep: 1 });
// Spec of a built clip's frame, so keyed work can meet mocap exactly.
export function specFrom(name, t = 0) { const s = built(name); return specOf(s.at(t < 0 ? s.dur : t)); }
// Periodic noise for loops.
export const wob = (u, n = 1, seed = 0) => 0.6 * S(u, n, seed * 0.37) + 0.4 * S(u, n * 2 + 1, seed * 0.71 + 0.2);
// Keyed loop.
export const KL = (m, keys, o = {}) => anim(m.dur, keys, { loop: true, fps: 20, ...o });
// World position of a point given in a spec's head or chest space.
export function spaceAt(s, sp, v) { const p = solve(s); let out; edit(p, e => { out = e.space(sp, v); }, {}); return out; }
// Find the window in [min,max] seconds whose ends match best, preferring lively ones.
export function findLoop(src, min, max, o = {}) {
  const s = mocap(src), step = Math.max(1, Math.round(s.fps / 10)), F = [];
  for (let i = 0; i < s.n; i += step) { sk.fk(s.f[i]); const h = wp(0); F.push({ t: s.t(i), h, v: ['handL', 'handR', 'footL', 'footR', 'head', 'shinL', 'shinR'].flatMap(b => sub(wp(B[b]), h)) }); }
  const d = (a, b) => { let e = len(sub(a.h, b.h)) ** 2 * 2; for (let k = 0; k < a.v.length; k++) e += (a.v[k] - b.v[k]) ** 2; return e; };
  const en = F.map((f, i) => (i ? d(f, F[i - 1]) : 0)), dt = step / s.fps;
  let best = null, bs = 1e9;
  for (let a = Math.round((o.from ?? 1) / dt); a < F.length; a++) {
    let e = 0; for (let k = 1; k < Math.round(min / dt) && a + k < F.length; k++) e += en[a + k];
    for (let L_ = Math.round(min / dt); L_ <= Math.round(max / dt) && a + L_ < F.length; L_++) {
      e += en[a + L_]; const sc = d(F[a], F[a + L_]) - (o.lively ?? 0.05) * e;
      if (sc < bs) { bs = sc; best = [F[a].t, F[a + L_].t]; }
    }
  }
  return best;
}

// Move horizontal travel after t0 out of the pose, so feet authored in place stay planted.
export function carry(s, t0, end, span = 0.6, fn = u => 1 - (1 - u) ** 2) {
  s.travel = s.f.map((p, i) => { const v = mul(end, fn(clamp((s.t(i) - t0) / span, 0, 1))); p.p[0] -= v[0]; p.p[2] -= v[2]; return v; });
  return s;
}
// The same pose a full turn on, for spins that end where they began.
export function turned(s, deg) {
  const o = structuredClone(s); o.rot[1] += deg;
  for (const k of ['fL', 'fR']) if (!o[k].dir && (o[k].sp || 'w') !== 'p') o[k].yaw = (o[k].yaw || 0) + deg;
  return o;
}

// Heading of a body whether upright or lying: where it would face standing up.
export function bearing(p) {
  sk.fk(p);
  const f = Q.rot(wq(0), [0, 0, 1]), u = norm(sub(wp(B.neck), wp(0))), l = Q.rot(wq(0), [1, 0, 0]);
  // on the back the feet point the way; face down the head does
  const w = smooth((0.85 - u[1]) / 0.5), s = f[1] > 0 ? -1 : 1;
  const hx = -l[2], hz = l[0];
  return Math.atan2(hx * (1 - w) + u[0] * s * w, hz * (1 - w) + u[2] * s * w);
}

// Keep a body resting on the floor: the trunk is lifted clear and stray hands and feet are set on it.
export function rest(s, o = {}) {
  const T = [[0, 0.11], [B.spine, 0.1], [B.chest, 0.11], [B.upperChest, 0.11], [B.neck, 0.07], [B.head, 0.1], [B.upperArmL, 0.07], [B.upperArmR, 0.07], [B.thighL, 0.08], [B.thighR, 0.08], [B.shinL, 0.05], [B.shinR, 0.05]];
  const low = p => { sk.fk(p); let lo = 9; for (const [b, r] of T) lo = Math.min(lo, sk.wp[b * 3 + 1] - r); return lo; };
  const lows = s.f.map(low);
  // o.settle pulls a body that floats (captured on a mat) down onto the floor
  const all = s.f.map((p, i) => { sk.fk(p); return Math.min(lows[i], L.soleY(0), L.soleY(1), wp(B.handL)[1] - 0.035, wp(B.handR)[1] - 0.035); });
  let lift = lows.map((v, i) => {
    if (v < 0) return -v;
    const k = o.settle ? (typeof o.settle === 'function' ? o.settle(s.t(i)) : o.settle) : 0;
    return -clamp(all[i], 0, 0.15) * k;
  });
  lift = gauss(lift, Math.max(1, s.fps * 0.05));
  s.f.forEach((p, i) => { p.p[1] += Math.max(lift[i], -lows[i] - 0.03); });
  const need = [0, 1, 2, 3].map(i => s.f.map(p => {
    sk.fk(p); const Lm = sk.limbs[i];
    const y = i < 2 ? Math.min(wp(Lm.e)[1] - 0.035, wp(Lm.l)[1] - 0.04, sk.point([0, 0, 0], 0, Lm.e, 0.1 * Lm.s, 0, 0)[1] - 0.02) : L.soleY(i - 2) + 0.01;
    return Math.max(0, -y);
  }));
  const sm = need.map(a => gauss(a.map((v, i) => Math.max(...a.slice(Math.max(0, i - 2), i + 3))), 1.5));
  s.f.forEach((p, i) => {
    sk.fk(p);
    for (let k = 0; k < 4; k++) { const d = Math.max(sm[k][i], need[k][i] * 0.8); if (d < 1e-3) continue; const e = wp(sk.limbs[k].e); sk.ikSwing(p, k, e[0], e[1] + d, e[2]); }
  });
  return s;
}

// Join a sequence to fixed poses by fading out the difference, so its own motion carries on underneath.
export function join(s, pose, sec, end = false) {
  const ref = s.f[end ? s.n - 1 : 0].clone();
  const err = Array.from({ length: L.NB }, (_, b) => Q.mul(lq(pose, b), Q.inv(lq(ref, b))));
  const dp = sub(pose.p, ref.p);
  return s.each((p, t) => {
    const r = end ? s.dur - t : t; if (r >= sec) return;
    const w = 1 - smooth(r / sec);
    for (let b = 0; b < L.NB; b++) setL(p, b, Q.mul(Q.scale(err[b], w), lq(p, b)));
    for (let d = 0; d < 3; d++) p.p[d] += dp[d] * w;
    for (let d = 0; d < L.NCH; d++) p.c[d] = clamp(p.c[d] + (pose.c[d] - ref.c[d]) * w, 0, 1);
  });
}

// Fit a mocap slice between two fixed poses. The slice is turned and moved to start on `a`;
// whatever is left over at the end is taken up while the body is moving.
// o: { dur, warp: [[u, srcT]], mirror, yaw, align: 'start'|'end', spread, fin, fout, hands, settle, edit, lift, look }
// How far apart two poses are, ignoring where they stand and which way they face.
export function apart(p, q) {
  const rel = x => { const y = -bearing(x), h = wp(0); return ['handL', 'handR', 'footL', 'footR', 'shinL', 'shinR', 'foreArmL', 'foreArmR', 'head'].map(b => L.rotY(sub(wp(B[b]), h), y)); };
  const A = rel(p), Z = rel(q); return A.reduce((e, v, i) => e + len(sub(v, Z[i])), 0);
}
export function bridge(src, t0, t1, a, b, o = {}) {
  let s = typeof src === 'string' ? mocap(src) : src.clone();
  if (o.mirror === 'auto') {
    const cost = x => (a ? apart(x.at(t0), a) : 0) + (b ? apart(x.at(t1), b) : 0), m = s.mirror();
    if (cost(m) < cost(s)) s = m;
  } else if (o.mirror) s = s.mirror();
  s = s.cut(t0, t1);
  if (o.smooth !== 0) s.smooth(o.smooth ?? 1);
  const A = a || s.f[0].clone(), Z = b || s.f[s.n - 1].clone();
  if (o.heading !== undefined) s.yaw(o.heading - bearing(s.f[o.headingAt ? s.i(o.headingAt - t0) : 0]));
  else if (o.align === 'end') s.yaw(bearing(Z) - bearing(s.f[s.n - 1]));
  else if (a) s.yaw(bearing(a) - bearing(s.f[0]));
  if (o.yaw) s.yaw(o.yaw);
  // `anchor` starts the slice over the origin even without a starting pose
  const A0 = a || (o.anchor ? { p: [0, 0, 0] } : null);
  if (A0) s.center(0, A0.p[0], A0.p[2]); else s.center(b ? -1 : 0, b ? b.p[0] : 0, b ? b.p[2] : 0);
  if (o.lift) s.shift(0, o.lift, 0);
  const fps = o.fps || (o.dur < 1.3 ? 60 : 30);
  s = o.warp ? s.warp(o.warp.map(([u, t]) => [u * o.dur, t - t0]), fps) : s.retime(o.dur, fps);
  if (A0 && b) {
    const z = s.f[s.n - 1], turn = a ? L.M.wrap(bearing(b) - bearing(z)) * (o.turn ?? 1) : 0, c0 = [z.p[0], z.p[2]];
    // progress measured by how far the hips have moved
    const acc = [0]; for (let i = 1; i < s.n; i++) acc.push(acc[i - 1] + len(sub(s.f[i].p, s.f[i - 1].p)) + 0.002);
    const [w0, w1] = o.spread || [0, 1];
    s.each((p, t, i, u) => {
      const w = smooth(((o.spread ? u : acc[i] / acc[s.n - 1]) - w0) / (w1 - w0)), r = L.rotY([p.p[0] - c0[0], 0, p.p[2] - c0[1]], turn * w);
      p.p[0] = c0[0] + r[0] + (b.p[0] - c0[0]) * w; p.p[2] = c0[1] + r[2] + (b.p[2] - c0[1]) * w;
      setL(p, 0, Q.mul(Q.y(turn * w), lq(p, 0)));
    });
  }
  s.hands(...[].concat(o.hands || 'relaxed'));
  s.ch('look', o.look ?? 0);
  o.edit?.(s);
  if (o.rest !== false) rest(s, o);
  if (a) { if (o.soft) s.from(a, o.fin ?? 0.3); else join(s, a, o.fin ?? 0.3); s.f[0] = a.clone(); }
  if (b) { join(s, b, o.fout ?? 0.35, true); s.f[s.n - 1] = b.clone(); }
  return s;
}

// Replace everything in `s` after t with `tail`, which should begin on the pose at t.
export function splice(s, t, tail) {
  const i0 = s.i(t), out = s.clone();
  for (let i = i0; i < s.n; i++) tail.at(Math.min(tail.dur, (i - i0) * s.dt), out.f[i]);
  return out;
}
