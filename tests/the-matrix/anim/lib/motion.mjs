// Motion editing: sequences of poses, mocap loading, retiming, looping, grounding.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as M from '../../../../games/the-matrix/anim/math.js';
import { BODY, NB, B, PAR, CH, NCH, HC, Pose, Skel, REF, HIPS, SPINE, CHEST, UCHEST, NECK, HEAD } from '../../../../games/the-matrix/anim/skeleton.js';
import { HAND_POSES, setHand } from '../../../../games/the-matrix/anim/hands.js';
export { M, BODY, NB, B, PAR, CH, NCH, HC, Pose, Skel, REF, HIPS, SPINE, CHEST, UCHEST, NECK, HEAD, HAND_POSES, setHand };

export const SRC = process.env.MX_SRC || '/tmp/mx/src';
export const sk = new Skel();
export const { clamp, lerp, smooth, DEG } = M;

// ---------- small vector helpers on plain arrays
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const Q = {
  id: () => [0, 0, 0, 1],
  axis: (ax, a) => M.qaxis([0, 0, 0, 1], 0, ax[0], ax[1], ax[2], a),
  x: a => M.qaxis([0, 0, 0, 1], 0, 1, 0, 0, a), y: a => M.qaxis([0, 0, 0, 1], 0, 0, 1, 0, a), z: a => M.qaxis([0, 0, 0, 1], 0, 0, 0, 1, a),
  e: (x, y, z) => M.qeuler([0, 0, 0, 1], 0, x, y, z),
  mul: (a, b) => M.qmul([0, 0, 0, 1], 0, a, 0, b, 0),
  inv: a => [-a[0], -a[1], -a[2], a[3]],
  rot: (q, v) => M.qrot([0, 0, 0], 0, q, 0, v[0], v[1], v[2]),
  slerp: (a, b, t) => M.qslerp([0, 0, 0, 1], 0, a, 0, b, 0, t),
  fromto: (a, b) => { a = norm(a); b = norm(b); return M.qfromto([0, 0, 0, 1], 0, ...a, ...b); },
  align: (d0, r0, d1, r1) => M.qalign([0, 0, 0, 1], 0, ...d0, ...r0, ...d1, ...r1),
  exp: v => M.qexp([0, 0, 0, 1], 0, v[0], v[1], v[2]),
  log: q => M.qlog([0, 0, 0], 0, q, 0),
  scale: (q, t) => M.qscale([0, 0, 0, 1], 0, q, 0, t),
};
export const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };

// ---------- pose accessors
export const lq = (p, b) => Array.from(p.q.subarray(b * 4, b * 4 + 4));
export const setL = (p, b, q) => { p.q.set(q, b * 4); };
export const wq = b => Array.from(sk.wq.subarray(b * 4, b * 4 + 4));
export const wp = b => [sk.wp[b * 3], sk.wp[b * 3 + 1], sk.wp[b * 3 + 2]];
export const pos = (p, b) => { sk.fk(p); return wp(typeof b === 'string' ? B[b] : b); };
export const wrot = (p, b) => { sk.fk(p); return wq(typeof b === 'string' ? B[b] : b); };
export const yawOf = q => { const f = Q.rot(q, [0, 0, 1]); return Math.atan2(f[0], f[2]); };
// Heading that stays stable when the body leans far over.
export const heading = q => { const l = Q.rot(q, [1, 0, 0]); return Math.atan2(-l[2], l[0]); };

export function hands(p, l, r = l) { setHand(p.c, 0, l); setHand(p.c, 1, r); return p; }
export function curlHand(k) { return mix(HAND_POSES.relaxed.map((v, i) => (i < 5 ? v * 0.5 : v)), HAND_POSES.fist, clamp(k, 0, 1)); }

// ---------- sequence
export class Seq {
  constructor(frames, dur, o = {}) { this.f = frames; this.dur = dur; this.loop = !!o.loop; this.travel = o.travel || null; this.src = o.src || 'keyed'; }
  get n() { return this.f.length; }
  get dt() { return this.dur / (this.f.length - 1); }
  get fps() { return (this.f.length - 1) / this.dur; }
  t(i) { return i * this.dt; }
  i(t) { return clamp(Math.round(t / this.dt), 0, this.n - 1); }
  clone() { return new Seq(this.f.map(p => p.clone()), this.dur, { loop: this.loop, travel: this.travel && this.travel.map(v => [...v]), src: this.src }); }
  at(t, out = new Pose()) {
    let f = t / this.dt;
    if (this.loop) { f %= this.n - 1; if (f < 0) f += this.n - 1; } else f = clamp(f, 0, this.n - 1);
    const i = Math.min(Math.floor(f), this.n - 2), u = f - i;
    out.copy(this.f[i]); return out.blend(this.f[i + 1], u);
  }
  travelAt(t) {
    if (!this.travel) return [0, 0, 0];
    const f = clamp(t / this.dt, 0, this.n - 1), i = Math.min(Math.floor(f), this.n - 2);
    return mix(this.travel[i], this.travel[i + 1], f - i);
  }
  each(fn) { this.f.forEach((p, i) => fn(p, i * this.dt, i, i / (this.n - 1))); return this; }
  track(b) { return this.f.map(p => pos(p, b)); }
  // Resample through a time map fn(u)->source time.
  remap(dur, fn, fps = 30) {
    const n = Math.max(2, Math.round(dur * fps) + 1), fr = [], tr = [];
    for (let i = 0; i < n; i++) { const t = fn(i / (n - 1), (i / (n - 1)) * dur); fr.push(this.at(t)); if (this.travel) tr.push(this.travelAt(t)); }
    return new Seq(fr, dur, { loop: this.loop, travel: this.travel ? tr : null, src: this.src });
  }
  cut(a, b = this.dur) {
    a = clamp(a, 0, this.dur); b = clamp(b, a + this.dt, this.dur);
    const s = this.remap(b - a, u => a + (b - a) * u, this.fps); s.loop = false;
    if (s.travel) { const o = s.travel[0]; s.travel = s.travel.map(v => sub(v, o)); }
    return s;
  }
  retime(dur, fps = 30) { return this.remap(dur, u => u * this.dur, fps); }
  // Piecewise time warp. keys: [[outT, srcT], ...]
  warp(keys, fps = 30) {
    const dur = keys[keys.length - 1][0];
    return this.remap(dur, (u, t) => {
      for (let k = 0; k < keys.length - 1; k++) { const [a, sa] = keys[k], [b, sb] = keys[k + 1]; if (t <= b || k === keys.length - 2) return lerp(sa, sb, clamp((t - a) / (b - a), 0, 1)); }
    }, fps);
  }
  reverse() { const s = this.clone(); s.f.reverse(); if (s.travel) { s.travel.reverse(); const o = s.travel[0]; s.travel = s.travel.map(v => sub(v, o)); } return s; }
  mirror() { const s = this.clone(); s.f.forEach(p => p.mirror()); if (s.travel) s.travel.forEach(v => (v[0] = -v[0])); return s; }
  yaw(a) {
    const q = Q.y(a);
    for (const p of this.f) { setL(p, 0, Q.mul(q, lq(p, 0))); p.p.set(rotY(p.p, a)); }
    if (this.travel) this.travel = this.travel.map(v => rotY(v, a));
    return this;
  }
  shift(x, y, z) { for (const p of this.f) { p.p[0] += x; p.p[1] += y; p.p[2] += z; } return this; }
  // Put the hips of frame i (or the mean) over the origin.
  center(i = 0, x = 0, z = 0) {
    let cx = 0, cz = 0;
    if (i === 'mean') { for (const p of this.f) { cx += p.p[0]; cz += p.p[2]; } cx /= this.n; cz /= this.n; }
    else { const p = this.f[i < 0 ? this.n + i : i]; cx = p.p[0]; cz = p.p[2]; }
    return this.shift(x - cx, 0, z - cz);
  }
  face(i = 0, extra = 0) { return this.yaw(-facing(this.f[i < 0 ? this.n + i : i]) + extra); }
  hands(l, r = l) { for (const p of this.f) hands(p, l, r); return this; }
  ch(name, v) { this.each((p, t, i, u) => { p.c[CH[name]] = typeof v === 'function' ? v(t, u) : v; }); return this; }
  // Distribute the end-to-start error over the clip so it loops.
  closeLoop(frac = 1) {
    const n = this.n, a = this.f[0], z = this.f[n - 1], k0 = Math.floor((n - 1) * (1 - frac));
    const err = []; for (let b = 0; b < NB; b++) err.push(Q.mul(Q.inv(lq(z, b)), lq(a, b)));
    const dp = sub(a.p, z.p), dc = Array.from(a.c, (v, i) => v - z.c[i]);
    for (let i = k0; i < n; i++) {
      const w = smooth((i - k0) / (n - 1 - k0)), p = this.f[i];
      for (let b = 0; b < NB; b++) setL(p, b, Q.mul(lq(p, b), Q.scale(err[b], w)));
      for (let d = 0; d < 3; d++) p.p[d] += dp[d] * w;
      for (let d = 0; d < NCH; d++) p.c[d] = clamp(p.c[d] + dc[d] * w, 0, 1);
    }
    this.f[n - 1] = a.clone(); this.loop = true; return this;
  }
  // Blend the first `sec` seconds in from pose, or the last out to pose.
  from(pose, sec, mask = null) {
    return this.each((p, t) => { if (t < sec) { const w = 1 - smooth(t / sec); p.blend(pose, w, mask, !mask); } });
  }
  to(pose, sec, mask = null) {
    return this.each((p, t) => { const r = this.dur - t; if (r < sec) p.blend(pose, 1 - smooth(r / sec), mask, !mask); });
  }
  // Gaussian smoothing of rotations and root.
  smooth(sig = 1, bones = null) {
    const n = this.n, R = Math.ceil(sig * 2.5), W = []; for (let k = -R; k <= R; k++) W.push(Math.exp(-(k * k) / (2 * sig * sig)));
    const idx = i => (this.loop ? ((i % (n - 1)) + n - 1) % (n - 1) : clamp(i, 0, n - 1));
    const src = this.f.map(p => p.clone());
    for (let i = 0; i < n; i++) {
      const p = this.f[i];
      for (let b = 0; b < NB; b++) {
        if (bones && !bones.includes(b)) continue;
        const c = lq(src[i], b), acc = [0, 0, 0, 0];
        for (let k = -R; k <= R; k++) { const q = src[idx(i + k)].q, o = b * 4; let w = W[k + R]; if (q[o] * c[0] + q[o + 1] * c[1] + q[o + 2] * c[2] + q[o + 3] * c[3] < 0) w = -w; for (let d = 0; d < 4; d++) acc[d] += q[o + d] * w; }
        setL(p, b, M.qnorm(acc));
      }
      if (!bones) for (let d = 0; d < 3; d++) { let s = 0, ws = 0; for (let k = -R; k <= R; k++) { s += src[idx(i + k)].p[d] * W[k + R]; ws += W[k + R]; } p.p[d] = s / ws; }
    }
    return this;
  }
  // Scale horizontal root excursion about the first frame.
  damp(k, about = 0) { const o = Array.from(this.f[about].p); for (const p of this.f) { p.p[0] = o[0] + (p.p[0] - o[0]) * k; p.p[2] = o[2] + (p.p[2] - o[2]) * k; } return this; }
  // Remove net drift so the clip ends where it began.
  undrift(k = 1) { const d = sub(this.f[this.n - 1].p, this.f[0].p); return this.each((p, t, i, u) => { const w = smooth(u) * k; p.p[0] -= d[0] * w; p.p[2] -= d[2] * w; }); }
  // Move smoothed horizontal motion into the travel curve.
  extract(sig = 0.15, axes = [1, 0, 1]) {
    const n = this.n, s = Math.max(0.5, sig * this.fps);
    const tr = [0, 1, 2].map(d => (axes[d] ? gauss(this.f.map(p => p.p[d]), s, true) : new Array(n).fill(0)));
    const o = [tr[0][0], tr[1][0], tr[2][0]];
    const prev = this.travel;
    this.travel = this.f.map((p, i) => { const v = [tr[0][i] - o[0], tr[1][i] - o[1], tr[2][i] - o[2]]; for (let d = 0; d < 3; d++) p.p[d] -= v[d]; return prev ? add(prev[i], v) : v; });
    return this;
  }
  // Scale extracted travel (or author it) to a given end offset.
  scaleTravel(k) { if (this.travel) this.travel = this.travel.map(v => (Array.isArray(k) ? v.map((x, i) => x * k[i]) : mul(v, k))); return this; }
  setTravel(end, fn = u => smooth(u)) { this.travel = this.f.map((p, i) => mul(end, fn(i / (this.n - 1), i * this.dt))); return this; }
  // Amplify or reduce motion around the mean pose.
  amp(k, bones = null) {
    for (let b = 0; b < NB; b++) {
      if (bones && !bones.includes(b)) continue;
      const m = meanQ(this.f.map(p => lq(p, b))), mi = Q.inv(m);
      for (const p of this.f) setL(p, b, Q.mul(m, Q.scale(Q.mul(mi, lq(p, b)), k)));
    }
    if (!bones) { const m = [0, 1, 2].map(d => this.f.reduce((s, p) => s + p.p[d], 0) / this.n); for (const p of this.f) for (let d = 0; d < 3; d++) p.p[d] = m[d] + (p.p[d] - m[d]) * k; }
    return this;
  }
  // Shift vertically so the lowest foot contact sits on the floor.
  ground(pct = 0.1) {
    const lows = this.f.map(p => { sk.fk(p); return Math.min(soleY(0), soleY(1)); }).sort((a, b) => a - b);
    return this.shift(0, -lows[Math.floor(lows.length * pct)], 0);
  }
  // Keep every frame's body above the floor.
  floor(margin = 0) {
    const lift = this.f.map(p => { sk.fk(p); return Math.max(0, margin - lowest()); });
    const sm = gauss(lift.map((v, i) => Math.max(...lift.slice(Math.max(0, i - 2), i + 3))), 1.5);
    this.f.forEach((p, i) => { p.p[1] += Math.max(sm[i], lift[i] * 0.8); });
    return this;
  }
  // Mark planted feet from height and speed.
  contacts(speed = null, hTol = 0.06, vTol = 0.6) {
    for (const s of [0, 1]) {
      const pts = this.f.map(p => { sk.fk(p); const t = wp(B[s ? 'toeR' : 'toeL']); return [t[0], soleY(s), t[2]]; });
      const lo = Math.min(...pts.map(p => p[1]));
      const raw = pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(this.n - 1, i + 1)], dt = (Math.min(this.n - 1, i + 1) - Math.max(0, i - 1)) * this.dt;
        let vx = (b[0] - a[0]) / dt, vz = (b[2] - a[2]) / dt;
        if (speed) { vx += speed[0]; vz += speed[2]; }
        if (this.travel) { const ta = this.travel[Math.max(0, i - 1)], tb = this.travel[Math.min(this.n - 1, i + 1)]; vx += (tb[0] - ta[0]) / dt; vz += (tb[2] - ta[2]) / dt; }
        return p[1] < Math.min(lo, 0.05) + hTol && Math.hypot(vx, vz) < vTol ? 1 : 0;
      });
      const sm = gauss(raw, 1.2, false, this.loop);
      this.f.forEach((p, i) => { p.c[CH.plantL + s] = clamp(sm[i] * 1.3, 0, 1); });
    }
    return this;
  }
}

export function meanQ(qs) {
  const c = qs[0], acc = [0, 0, 0, 0];
  for (const q of qs) { const s = q[0] * c[0] + q[1] * c[1] + q[2] * c[2] + q[3] * c[3] < 0 ? -1 : 1; for (let d = 0; d < 4; d++) acc[d] += q[d] * s; }
  return M.qnorm(acc);
}
export function gauss(a, sig, pinEnds = false, loop = false) {
  const n = a.length, R = Math.ceil(sig * 2.5), out = new Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0, ws = 0;
    for (let k = -R; k <= R; k++) {
      let j = i + k, v;
      if (loop) v = a[((j % (n - 1)) + n - 1) % (n - 1)];
      else if (j < 0) v = pinEnds ? 2 * a[0] - a[Math.min(n - 1, -j)] : a[0];
      else if (j >= n) v = pinEnds ? 2 * a[n - 1] - a[Math.max(0, 2 * (n - 1) - j)] : a[n - 1];
      else v = a[j];
      const w = Math.exp(-(k * k) / (2 * sig * sig)); s += v * w; ws += w;
    }
    out[i] = s / ws;
  }
  return out;
}
export function facing(p) {
  sk.fk(p);
  const h = Q.rot(wq(HEAD), [0, 0, 1]), c = Q.rot(wq(UCHEST), [0, 0, 1]), r = Q.rot(wq(HIPS), [0, 0, 1]);
  return Math.atan2(h[0] + c[0] * 0.6 + r[0] * 0.4, h[2] + c[2] * 0.6 + r[2] * 0.4);
}
const _pt = [0, 0, 0];
// Lowest point of a foot's sole in the current sk pose.
export function soleY(s) {
  const f = B[s ? 'footR' : 'footL'], t = f + 1;
  return Math.min(sk.point(_pt, 0, f, 0, -0.09, -0.05)[1], sk.point(_pt, 0, f, 0, -0.09, 0.12)[1], sk.point(_pt, 0, t, 0, -0.02, 0.07)[1]);
}
const RAD = { hips: 0.12, spine: 0.11, chest: 0.12, upperChest: 0.12, neck: 0.07, head: 0.1, shoulderL: 0.08, shoulderR: 0.08, upperArmL: 0.07, upperArmR: 0.07, foreArmL: 0.05, foreArmR: 0.05, handL: 0.035, handR: 0.035, thighL: 0.09, thighR: 0.09, shinL: 0.06, shinR: 0.06 };
export function lowest() {
  let lo = Math.min(soleY(0), soleY(1));
  for (const k in RAD) lo = Math.min(lo, sk.wp[B[k] * 3 + 1] - RAD[k]);
  lo = Math.min(lo, sk.point(_pt, 0, HEAD, 0, 0.1, 0.02)[1] - 0.1);
  return lo;
}

export function concat(seqs, blend = 0.1) {
  let out = seqs[0].clone();
  for (const s0 of seqs.slice(1)) {
    const s = s0.retime(s0.dur, out.fps), k = Math.max(1, Math.round(blend * out.fps));
    const fr = out.f.slice(0, out.n - k);
    for (let i = 0; i < k; i++) fr.push(out.f[out.n - k + i].clone().blend(s.f[i], smooth((i + 1) / (k + 1))));
    fr.push(...s.f.slice(k).map(p => p.clone()));
    out = new Seq(fr, (fr.length - 1) * out.dt, { src: out.src });
  }
  return out;
}
export function hold(pose, dur, fps = 30) { const n = Math.max(2, Math.round(dur * fps) + 1); return new Seq(Array.from({ length: n }, () => pose.clone()), dur); }
export function gen(dur, fn, fps = 30, loop = false) {
  const n = Math.max(2, Math.round(dur * fps) + 1), fr = [];
  for (let i = 0; i < n; i++) fr.push(fn((i / (n - 1)) * dur, i / (n - 1), i));
  return new Seq(fr, dur, { loop });
}
export function blendPose(a, b, w) { return a.clone().blend(b, w); }
export const UPPER = Float32Array.from(BODY.map((n, i) => (i === 1 ? 0.5 : i === 2 ? 0.8 : i > 2 && i < 14 ? 1 : 0)));
export const ARMS_MASK = Float32Array.from(BODY.map((n, i) => (i >= 6 && i < 14 ? 1 : 0)));
export const maskOf = (...names) => Float32Array.from(BODY.map(n => (names.some(m => n === m || (m.endsWith('*') && n.startsWith(m.slice(0, -1)))) ? 1 : 0)));

// ---------- mocap library
let INDEX = null;
const cache = new Map();
export function libIndex() { return (INDEX ||= JSON.parse(readFileSync(join(SRC, 'lib/index.json'), 'utf8'))); }
export const MOCAP_USED = new Set();
export function mocap(name) {
  MOCAP_USED.add(name);
  if (cache.has(name)) return cache.get(name).clone();
  const m = libIndex()[name]; if (!m) throw new Error('no mocap ' + name);
  const buf = readFileSync(join(SRC, 'lib', name + '.bin'));
  const a = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4), S = 3 + NB * 4 + 2, fr = [];
  for (let i = 0; i < m.n; i++) {
    const o = i * S, p = new Pose(); p.p.set(a.subarray(o, o + 3));
    for (let b = 0; b < NB; b++) {
      if (PAR[b] < 0) M.qcopy(p.q, 0, a, o + 3); else M.qinvmul(p.q, b * 4, a, o + 3 + PAR[b] * 4, a, o + 3 + b * 4);
    }
    for (const s of [0, 1]) { const c = a[o + 3 + NB * 4 + s]; setHand(p.c, s, c < 0 ? 'relaxed' : curlHand(c * 0.8)); }
    fr.push(p);
  }
  const s = new Seq(fr, (m.n - 1) / m.fps, { src: m.src });
  s.each(p => fixTwist(p));
  cache.set(name, s); return s.clone();
}

// Share forearm twist between forearm and hand so wrists don't candy-wrap.
export function fixTwist(p, share = 0.6) {
  for (const s of [0, 1]) {
    const L = sk.limbs[s], q = lq(p, L.e), ax = L.db;
    const d = q[0] * ax[0] + q[1] * ax[1] + q[2] * ax[2];
    let tw = M.qnorm([ax[0] * d, ax[1] * d, ax[2] * d, q[3]]);
    const part = Q.scale(tw, share);
    setL(p, L.l, Q.mul(lq(p, L.l), part));
    setL(p, L.e, Q.mul(Q.inv(part), q));
  }
  return p;
}
// fixTwist over a whole sequence, keeping the shared twist continuous when it crosses half a turn.
export function steadyTwist(seq, share = 0.6) {
  for (const s of [0, 1]) {
    const L = sk.limbs[s], ax = L.db, n = seq.n;
    const raw = seq.f.map(p => { const q = lq(p, L.e); let a = 2 * Math.atan2(q[0] * ax[0] + q[1] * ax[1] + q[2] * ax[2], q[3]); return M.wrap(a); });
    // unwrap along the path
    const un = [raw[0]]; for (let i = 1; i < n; i++) un.push(un[i - 1] + M.wrap(raw[i] - raw[i - 1]));
    const lo = Math.min(...un), hi = Math.max(...un);
    // the same split as fixTwist unless the path crosses half a turn
    let part = hi - lo < 4.5 && Math.max(hi, -lo) < 4 ? un.map(a => clamp(a * share, -1.8, 1.8)) : raw.map(a => a * share * (1 - smooth((Math.abs(a) - 2.2) / 0.9)));
    if (seq.loop) { const e = part[n - 1] - part[0]; part = part.map((v, i) => v - e * (i / (n - 1))); }
    seq.f.forEach((p, i) => { const q = lq(p, L.e), t = Q.axis(ax, part[i]); setL(p, L.l, Q.mul(lq(p, L.l), t)); setL(p, L.e, Q.mul(Q.inv(t), q)); });
  }
  return seq;
}
// Limit a joint's local rotation angle.
export function limit(p, b, max) { const v = Q.log(lq(p, b)), a = len(v); if (a > max) setL(p, b, Q.exp(mul(v, max / a))); return p; }

// Spread isolated one- or two-frame jumps in a limb over a short window.
// `keep` lists times (contacts) that must stay exactly as authored.
export function despike(seq, keep = [], o = {}) {
  const n = seq.n; if (n < 8) return 0;
  const lim = (o.lim ?? 1.3) * (seq.fps < 45 ? 1.15 : 1), win = Math.max(2, Math.round((o.win ?? 0.06) * seq.fps));
  const kept = keep.map(t => seq.i(t));
  const groups = [[NECK, HEAD], ...sk.limbs.map(L => [L.u, L.l, L.e])];
  let count = 0;
  for (let gi = 0; gi < groups.length; gi++) {
    const G = groups[gi], li = gi - 1;
    const d = [0]; for (let i = 1; i < n; i++) d.push(Math.max(...G.map(b => M.qangle(seq.f[i - 1].q, b * 4, seq.f[i].q, b * 4))));
    for (let i = 3; i < n; i++) {
      if (d[i] < lim) continue;
      let j = i; while (j + 1 < n && d[j + 1] > lim * 0.6 && j - i < 2) j++;
      const around = Math.max(d[i - 2] || 0, d[j + 2] || 0, d[i - 3] || 0, d[j + 3] || 0);
      if (Math.max(...d.slice(i, j + 1)) < around * 1.8 && d[i] < 2) { i = j; continue; }
      let a = Math.max(0, i - 1 - win), z = Math.min(n - 1, j + win);
      for (const k of kept) { if (k < i && k > a) a = k; if (k >= j && k < z) z = k; if (k >= i && k < j) z = k; }
      if (z - a < 2) { i = j; continue; }
      // legs keep their authored path; only the twist and knee are smoothed
      const pin = li >= 2 ? seq.f.slice(a + 1, z).map(p => { sk.fk(p); return [wp(G[2]), wq(G[2])]; }) : null;
      for (const b of G) { const A = lq(seq.f[a], b), Z = lq(seq.f[z], b); for (let k = a + 1; k < z; k++) setL(seq.f[k], b, Q.slerp(A, Z, (k - a) / (z - a))); }
      if (pin) pin.forEach(([at, q], o2) => { const p = seq.f[a + 1 + o2]; sk.fk(p); sk.setWorld(p, G[2], q); sk.ikSwing(p, li, at[0], at[1], at[2]); });
      count++; i = z;
    }
  }
  return count;
}

// Lift a foot whose toe or ankle dips through the floor between keys. Frames at either end are left alone.
export function clearFeet(seq, depth = 0.02) {
  const n = seq.n; if (n < 6) return seq;
  for (const s of [0, 1]) {
    const L = sk.limbs[2 + s];
    const need = seq.f.map(p => { sk.fk(p); return Math.max(0, -depth - Math.min(wp(L.e)[1] - 0.03, wp(L.e + 1)[1])); });
    if (!need.some(v => v > 0.01)) continue;
    const r = Math.max(1, Math.round(seq.fps * 0.04));
    const sm = gauss(need.map((v, i) => Math.max(...need.slice(Math.max(0, i - r), i + r + 1))), r);
    seq.f.forEach((p, i) => {
      const d = Math.max(sm[i], need[i]) * smooth(Math.min(i, n - 1 - i) / (r * 2));
      if (d < 1e-3) return;
      sk.fk(p); const e = wp(L.e); sk.ikSwing(p, 2 + s, e[0], e[1] + d + 0.01 * Math.min(1, d / 0.01), e[2]);
    });
  }
  return seq;
}
