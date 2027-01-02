// Fighting: captured strikes, blows that reach their target, bodies that reel from where they were hit,
// and turns that never snap round in a single frame.
import { clamp, lerp, damp, smooth, angle } from '../core/math.js';
import { C, A, G, ARM0, ARMN, LEG0, LEGN, SIZE } from './body.js';
import { Pose, ease, seg, bump, sin, cos } from './pose.js';
import { sample } from './clip.js';
import { at, fit, frameBuf, meanOf, family, clip, M, MA0, MAN, MG0, MGN } from './motion.js';
import { gripOf, armed } from './hold.js';
import { Other, mkHit, skullOf, segDist } from './proxy.js';
import { frameOf } from './contact.js';
import { Spring } from './steps.js';
import { V, Q, align, X, Z } from './skel.js';
import { ANIM as T } from './tuning.js';

const L = 0, R = 1, side = k => (k ? -1 : 1);
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), t6 = V(), q1 = Q(), q2 = Q(), H = mkHit(), NX = V(-1, 0, 0);
const buf = frameBuf();
let Q1 = null;

// ---------------------------------------------------------------- the moves
// by: what lands. k: 0 left, 1 right, 2 both. zone: where on the target. sweep: sideways travel of the blow (+ toward my left).
// clips: captured takes and how much of them shows through the authored pose.
const fist = (k, zone, o = {}) => ({ by: 'fist', k, zone, ...o });
const foot = (zone, o = {}) => ({ by: 'foot', k: R, zone, ...o });
const blade = (zone, o = {}) => ({ by: 'blade', k: R, zone, ...o });
const heavy = c => c.st.weight > 1.3;
export const BLOWS = {
  punch: fist(R, 'head', { clips: c => (heavy(c) ? ['blow_cross2', 'blow_hay1', 'blow_cross3'] : ['blow_cross1', 'blow_cross3', 'blow_cross2']) }),
  punch2: fist(L, 'head', { clips: ['blow_jab1', 'blow_jab2'] }),
  hook: fist(L, 'head', { sweep: -1, clips: ['blow_hook1', 'blow_hook2'] }),
  uppercut: fist(R, 'chin', { lift: 1, clips: ['blow_upper1', 'blow_upper2'] }),
  hammer: fist(2, 'top', { down: 1 }),
  slap: fist(R, 'head', { sweep: 1, palm: 1 }),
  claw: fist(L, 'chest', { sweep: -1, palm: 1 }),
  shove: fist(2, 'chest', { palm: 1, apart: 1 }),
  grab: fist(2, 'chest', { palm: 1, apart: 1 }),
  kick: foot('gut', { clips: ['blow_kick2', 'blow_kick1'] }),
  kick_high: foot('head', { clips: ['blow_round1', 'blow_round2'], sweep: 1 }),
  kick_spin: foot('head', { sweep: 1, brief: 1 }),
  sweep: foot('low', { sweep: 1, brief: 1 }),
  flying_kick: foot('chest'),
  headbutt: { by: 'head', zone: 'head' },
  bite: { by: 'head', zone: 'chest' },
  belly_bump: { by: 'belly', zone: 'gut' },
  slash: blade('chest', { sweep: 1, clips: ['blow_cut1'] }),
  slash2: blade('chest', { sweep: -1, clips: ['blow_cut2'] }),
  slash3: blade('chest', { down: 1, clips: ['blow_cut3'] }),
  swing_weapon: blade('chest', { sweep: 1, clips: ['blow_cut1', 'blow_cut3'] }),
  overhead: blade('top', { down: 1, two: 1, clips: ['blow_chop1'] }),
  thrust: blade('chest', { stab: 1, clips: ['blow_cross1'] }),
  lunge: blade('chest', { stab: 1, clips: ['blow_cross1'] }),
  counter: blade('chest', { down: 1, late: 0.6 }),
  throw: { clips: ['blow_throw1'], body: 0.5, arms: 0.3 },
  parry: { clips: ['blow_parry1'], body: 0.4, arms: 0, at: 0.2 },
  taunt: { clips: ['blow_taunt1', 'blow_taunt2'], body: 0.6, arms: 0.5, at: 0.4, ok: c => !armed(c.prop) && !heavy(c) },
};
// How each reaction is meant.
export const HURT = { hit: { zone: 'chest', k: 1 }, hit_head: { zone: 'head', k: 1 }, hit_gut: { zone: 'gut', k: 1 }, hit_heavy: { zone: 'chest', k: 1.7 }, stagger: { zone: 'chest', k: 1.2 } };
const BACKWARD = [C.hz, C.pitch, C.bend, C.nod];
const SPINS = new Set(['spin_attack', 'spin_slash', 'kick_spin', 'sweep', 'twirl', 'cartwheel', 'transform']);

// ---------------------------------------------------------------- captured strikes
const FIT = { body: 1, neck: 0.6, travel: 1, wide: 0, out: 0, head: 0.3, upper: false, aim: 1 };
const hitU = d => (d.info.hits.length ? d.info.hits[0] / d.info.dur : 0.4);

function choose(E, d, c) {
  const st = (c.blow ||= { n: -1, d: null, k: null });
  const n = c.n || 0;
  if (st.n === n && st.d === d) return st.k;
  st.n = n; st.d = d; st.k = null;
  if (E.ok && !E.ok(c)) return null;
  if (E.by === 'blade' && gripOf(c.prop || '') === 'pole') return null;
  if (c.B.H > 8) return null;
  const forced = c.force && clip(c.force);
  const list = typeof E.clips === 'function' ? E.clips(c) : E.clips;
  // Each fighter walks through the variations in turn.
  const i = (Math.floor((c.seed || 0) * 7) + (c.blows = (c.blows || 0) + 1)) % list.length;
  return (st.k = forced || clip(list[i]));
}

// Time in the clip for progress u, with the clip's contact on the move's.
function warp(k, u, h, pre, post) {
  const hit = k.hit * k.dur, hold = Math.min(0.1, T.contactHoldSec / Math.max(0.1, pre + post));
  const r0 = clamp(hit / Math.max(0.05, pre), 1, T.blowMaxRate), r1 = clamp((k.dur - hit) / Math.max(0.1, post), 1, T.blowMaxRate);
  if (u < h) return Math.max(0, hit - (1 - u / h) * pre * r0);
  const after = clamp((u - h - hold) / (1 - h - hold));
  return Math.min(k.dur, hit + after * post * r1);
}

function perform(E, d, P, t, u, c, base) {
  const k = T.on.brawl && T.on.mocap && choose(E, d, c);
  if (!k) return base(d, P, t, u, c);
  const B = P.B, mv = c.mv, dur = c.dur || d.info.dur, h = E.at ?? hitU(d), real = mv?.hitAt !== undefined && d.info.hits.length ? clamp(mv.hitAt, 0.05, 0.9) : h;
  base(d, P, t, u, c);
  Q1 ||= new Pose(B); Q1.B = B;
  const upper = !!c.upper || !!c.aloft, odd = Math.max(B.stout, B.short);
  at(k, warp(k, u, h, real * dur, (1 - real) * dur), buf);
  // Round bodies twist and fold less.
  buf[M.yaw] *= 1 - odd * 0.3; buf[M.twist] *= 1 - odd * 0.3; buf[M.bend] *= 1 - odd * 0.35; buf[M.pitch] *= 1 - odd * 0.4; buf[M.roll] *= 1 - odd * 0.5;
  if (buf[M.hy] < 0) buf[M.hy] *= 1 - odd * 0.3;
  if (B.skirt) for (let i = 0; i < 2; i++) { const g = MG0 + i * MGN; if (buf[g + 1] < 0.2) { buf[g] = buf[M.hx] + (buf[g] - buf[M.hx]) * 0.75; buf[g + 2] = buf[M.hz] + (buf[g + 2] - buf[M.hz]) * 0.75; } }
  FIT.upper = upper; FIT.wide = Math.max(0, c.st.wide) * 0.5; FIT.out = c.st.out * 0.5; FIT.aim = E.by === 'blade' ? 0 : 1;
  Q1.copy(P); fit(Q1, k, buf, FIT);
  const q = Q1.v, v = P.v;
  if (!upper) q[C.bend] += c.st.stoop * 0.5;
  // Keep the eyes on the target.
  q[C.turn] = clamp(-(q[C.yaw] + q[C.twist] * 0.4) * 0.8, -1.1, 1.1);
  const w = ease(u / Math.min(0.3, h * 0.6)) * (mv?.hold ? 1 : 1 - ease(seg(u, Math.max(h + 0.15, 0.72), 1)));
  const wb = (E.body ?? T.blowBody) * w, wl = upper ? 0 : (E.legs ?? (E.by === 'foot' ? 1 : T.blowLegs)) * w;
  const wa = (E.arms ?? (E.by === 'blade' ? T.blowBlade : T.blowArms)) * w * (1 - odd * 0.25);
  for (let i = 0; i < ARM0; i++) {
    const lower = i <= C.roll || (i >= C.hipTwist && i <= C.hipPitch) || i === C.plant;
    if (i === C.squash || i === C.jaw || i === C.look || i === C.tail || i === C.tailUp) continue;
    v[i] += (q[i] - v[i]) * (lower ? wl : wb);
  }
  for (let i = 0; i < 2; i++) {
    const a = ARM0 + i * ARMN, held = E.by === 'blade' && i === R, wi = E.by === 'blade' && !held ? T.blowArms * w : wa;
    for (let j = 0; j < ARMN; j++) { if (held && j >= A.ow) break; v[a + j] += (q[a + j] - v[a + j]) * wi; }
  }
  if (wl > 0) for (let i = LEG0; i < SIZE; i++) v[i] += (q[i] - v[i]) * wl;
  c.shown = k.name;
  return P;
}

// Captured bounce under a fighting stance.
function stance(E, d, P, t, u, c, base) {
  base(d, P, t, u, c);
  const list = T.on.brawl && !c.aloft && family('guard_m'); if (!list) return P;
  const k = list[Math.floor(c.seed || 0) % list.length], mu = meanOf(k), v = P.v, B = P.B, w = E.w;
  at(k, t, buf);
  const D = (i, cap = 0.2) => clamp(buf[i] - mu[i], -cap, cap) * w;
  v[C.hx] += D(M.hx, 0.1) * B.leg; v[C.hy] += D(M.hy, 0.1) * B.leg; v[C.hz] += D(M.hz, 0.1) * B.leg;
  v[C.bend] += D(M.bend); v[C.twist] += D(M.twist) + D(M.yaw); v[C.lean] += D(M.lean); v[C.nod] += D(M.nod); v[C.turn] += D(M.turn) * 0.5;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) v[ARM0 + i * ARMN + j] += D(MA0 + i * MAN + j, 0.15) * B.arm * (E.arms ?? 1);
  c.shown = k.name;
  return P;
}

export function attachBrawl(LIB) {
  for (const n in BLOWS) {
    const d = LIB[n], E = BLOWS[n]; if (!d) continue;
    d.blow = E;
    if (E.clips) d.perform = (P, t, u, c, base) => perform(E, d, P, t, u, c, base);
  }
  for (const [n, E] of [['fight_idle', { w: 1.2 }], ['guard', { w: 0.8, arms: 0.4 }], ['fence_idle', { w: 0.9, arms: 0.6 }]]) {
    const d = LIB[n]; if (d) d.perform = (P, t, u, c, base) => stance(E, d, P, t, u, c, base);
  }
}

// ---------------------------------------------------------------- hearing blows land
// One listener per game hands each hit to the bodies involved.
const ears = new WeakMap();
export function listen(g, reg) {
  if (!g?.on) return;
  let e = ears.get(g);
  if (e && e.gen === g.gen) return;
  if (e) for (const off of e.off) off?.();
  e = { gen: g.gen, off: [] }; ears.set(g, e);
  e.off.push(g.on('hit', ev => {
    if (!T.on.brawl) return;
    const t = ev.target, s = ev.src;
    const tv = reg.get(t), sv = s && reg.get(s);
    if (tv?.brawl) tv.brawl.heard(ev);
    if (t?.mount?.on) reg.get(t.mount.on)?.brawl?.heard(ev);
    if (sv?.brawl) sv.brawl.landed(ev);
    if (s?.mount?.on) reg.get(s.mount.on)?.brawl?.landed(ev);
  }));
  e.off.push(g.on('blocked', ev => { if (!T.on.brawl) return; reg.get(ev.target)?.brawl?.heard({ target: ev.target, src: g.player, blocked: true }); reg.get(g.player)?.brawl?.landed({ target: ev.target, src: g.player, blocked: true }); }));
}

// What every fighter shares: who is being struck and where the last blow came from.
export class Fighter {
  constructor(D) { this.D = D; this.O = new Other(); this.reset(); }
  reset() { this.ev = null; this.evT = 9; this.hits = []; this.foe = null; this.lag = 0; this.dyaw = this.snapped = 0; this.fighting = false; this.jx = this.jz = 0; this.px = this.pz = 0; this.pyaw = 0; this.seen = false; }
  heard(ev) {
    const s = ev.src, from = s && (s.mount?.on?.char ? s.mount.on : s);
    const S = from && this.D.reg.get(from)?.brawl, E = S?.E || BLOWS[from?.move?.name];
    this.ev = { dir: ev.dir, from, heavy: !!ev.heavy, blocked: !!ev.blocked, zone: S?.zone || E?.zone || 'chest', sweep: E?.sweep || 0, lift: E?.lift || (ev.lift ? 1 : 0), down: E?.down || 0, quiet: !!ev.quiet };
    this.evT = 0; this.fresh = true;
  }
  landed(ev) {
    const t = ev.target, o = t?.mount?.on?.char ? t.mount.on : t;
    (this.hits ||= []).push(o);
  }

  // Whoever this strike is aimed at.
  target(a, g, range) {
    const reg = this.D.reg, ok = o => { const D = o && o !== a && !o.gone && o.visible !== false && reg.get(o); return D && D.proxy && !D.life.fresh ? D : null; };
    const body = o => (o && g && o === g.player && g.body ? g.body() : o);
    if (a.data?.target) { const o = typeof a.data.target === 'string' ? g?.actor?.(a.data.target) : a.data.target; return ok(o); }
    const P = g?.play;
    if (P && g.body?.() === a) { const s = P.strike; return s && s.f && !s.def?.ring ? ok(s.f) : null; }
    if (a.f?.kind && a.f.tgt && !g?.cine) return ok(body(a.f.tgt));
    if (!g?.actors) return null;
    // In a scene: whoever stands just ahead.
    let best = null, bd = range;
    const fx = sin(a.yaw), fz = cos(a.yaw);
    for (const o of g.actors.values()) {
      if (o === a || o.mount || !o.visible || o.gone || Math.abs(o.pos[1] - a.pos[1]) > a.height * 0.7) continue;
      const dx = o.pos[0] - a.pos[0], dz = o.pos[2] - a.pos[2], d = Math.hypot(dx, dz), gap = d - (o.radius || 0) - (a.radius || 0);
      if (d < 1e-3 || gap > bd || (dx * fx + dz * fz) / d < 0.75) continue;
      const D = ok(o); if (D) { bd = gap; best = D; }
    }
    return best;
  }

  // How far the fight itself will still carry me before the blow lands, in model space.
  ahead(a, g, out) {
    out.set(0, 0, 0);
    const s = g?.play?.strike;
    if (!s?.vel || s.done || !(s.t < s.hitAt) || g.body?.() !== a) return out;
    const v = s.vel(s), k = (s.hitAt - s.t) / (this.D.life.sc || 1), x = v[0] * k, z = v[1] * k, c = cos(a.yaw), n = sin(a.yaw);
    return out.set(x * c - z * n, 0, x * n + z * c);
  }

  // Direction a blow travels, in my model space. Without an event it comes from in front.
  blowDir(out, a) {
    const e = this.evT < 0.25 ? this.ev : null; let x = 0, z = 0;
    if (e) {
      if (e.dir && (e.dir[0] || e.dir[2])) { x = e.dir[0]; z = e.dir[2]; }
      else if (e.from?.pos) { x = a.pos[0] - e.from.pos[0]; z = a.pos[2] - e.from.pos[2]; }
    }
    const l = Math.hypot(x, z);
    if (l < 1e-4) { out.x = 0; out.z = -1; return null; }
    x /= l; z /= l; const c = cos(a.yaw), s = sin(a.yaw);
    out.x = x * c - z * s; out.z = x * s + z * c;
    return e;
  }

  // Absorb sudden turns and hops of the actor, to be paid back over a few frames.
  steady(dt, a, g, H, fresh) {
    const r = this.D.fig.root.position, sc = this.D.life.sc || 1;
    const live = T.on.brawl && !fresh && this.seen && !a.mount && a.mode !== 'fixed' && g && !g.cine && (!!a.f?.kind || (g.player === a && !!(g.play?.fight || g.play?.strike)));
    this.fighting = live;
    if (live && dt > 0) {
      const dy = angle(a.yaw - this.pyaw), mx = (r.x - this.px) / sc, mz = (r.z - this.pz) / sc, m = Math.hypot(mx, mz);
      this.dyaw = dy; this.snapped = 0;
      if (Math.abs(dy) > T.snapRad && Math.abs(dy) / dt > 25) { this.lag = angle(this.lag - dy); this.snapped = dy; }
      if (m > H * 0.08 && m < H * 1.2 && m / dt > Math.max(14, H * 9) && a.f?.kind) { this.jx -= mx; this.jz -= mz; }
    } else if (!live) { this.lag = 0; this.jx = this.jz = 0; this.dyaw = this.snapped = 0; }
    if (dt > 0 || fresh) { this.px = r.x; this.pz = r.z; this.pyaw = a.yaw; this.seen = true; }
    if (this.lag) {
      const step = Math.min(T.snapMaxRadps * dt, Math.max(Math.abs(this.lag) * (1 - Math.exp(-T.snapRate * dt)), T.snapMinRadps * dt));
      this.lag -= clamp(this.lag, -step, step);
      if (Math.abs(this.lag) < 1e-3) this.lag = 0;
    }
    if (this.jx || this.jz) {
      this.jx = damp(this.jx, 0, T.hopRate, dt); this.jz = damp(this.jz, 0, T.hopRate, dt);
      if (Math.abs(this.jx) + Math.abs(this.jz) < 1e-3) this.jx = this.jz = 0;
    }
  }
  // The absorbed hop in model space.
  hop(a, out) { const c = cos(a.yaw), s = sin(a.yaw); out.x = this.jx * c - this.jz * s; out.z = this.jx * s + this.jz * c; return out; }
}

// ---------------------------------------------------------------- aiming
// A point inside the target for a zone, in my space, and the capsules around it.
export function inside(O, zone, out) {
  const D = O.D; O.posed();
  if (D.B) {
    const F = frameOf(D), B = D.B;
    if (zone === 'head' || zone === 'chin') { O.to(out, F.head); if (zone === 'chin') out.y -= F.hr * O.k * 0.5; return O.heads.length ? O.heads : O.core; }
    if (zone === 'top') { O.to(out, F.head); return O.core; }
    if (zone === 'low' || zone === 'knee') {
      // The nearer leg.
      let best = null, bd = Infinity;
      for (const b of zone === 'low' ? ['thigh_l', 'thigh_r'] : ['shin_l', 'shin_r']) {
        if (!O.on[b]) continue;
        O.at(t5, b); const d = t5.x * t5.x + t5.z * t5.z; if (d < bd) { bd = d; best = b; }
      }
      if (best) { const c = O.on[best][0]; out.lerpVectors(c.A, c.B, zone === 'low' ? 0.5 : 0.15); return O.on[best]; }
    }
    O.to(t5, F.lo); O.to(t6, F.hi);
    out.lerpVectors(t5, t6, zone === 'chest' ? 0.75 : 0.3);
    return O.torso;
  }
  // Four legs: the head when it is near, otherwise the barrel.
  const list = zone === 'head' || zone === 'chin' ? O.heads : O.torso;
  let best = null, bd = Infinity;
  for (const c of list.length ? list : O.core) { t5.lerpVectors(c.A, c.B, 0.5); const d = t5.lengthSq(); if (d < bd) { bd = d; best = c; } }
  if (!best) return null;
  out.lerpVectors(best.A, best.B, 0.5);
  return list.length ? list : O.core;
}
// Surface of the target facing `from`.
export function surface(O, list, mid, from, out, n) {
  t4.subVectors(from, mid); const l = t4.length(); if (l < 1e-5) t4.set(0, 0, -1); else t4.divideScalar(l);
  O.exit(mid, t4, O.D.a.height * 1.5, H, list);
  if (!H.c) { O.near(t3.copy(mid).addScaledVector(t4, 0.01), H, list); if (!H.c) { out.copy(mid); n.copy(t4); return out; } }
  out.copy(H.p); n.copy(H.n).lerp(t4, 0.6).normalize();
  return out;
}
export const ZONES = ['head', 'chest', 'gut', 'low', 'knee'];

// ---------------------------------------------------------------- bipeds
export class Brawl extends Fighter {
  constructor(D) {
    super(D); this.B = D.B;
    this.P = new Pose(D.B, new Float32Array(SIZE));
    this.root = V(); this.tip = V(); this.mid = V(); this.pt = V(); this.n = V(); this.dir = V(); this.shift = V(); this.carry = V(); this.now = V(); this.go = V(); this.held = V(); this.hn = V();
    this.o2 = { x: 0, z: 0 }; this.bd = { x: 0, z: 0 };
    this.sp = Array.from({ length: 9 }, () => new Spring());
    this.small = D.B.short > 0.5 && D.B.H < 1.2;
    this.k = Math.sqrt(clamp(Math.max(D.B.leg, D.B.H * 0.4) / 0.85, 0.2, 6));
    this.clear();
  }
  clear() {
    this.E = null; this.M = null; this.w = 0; this.lw = 0; this.carry?.set(0, 0, 0); this.shift?.set(0, 0, 0); this.now?.set(0, 0, 0); this.lean = this.drop = this.turn = 0; this.cl = this.cd = this.ct = this.nl = this.nd = this.nt = 0;
    if (this.sp) for (const s of this.sp) s.reset();
    this.reel = 0; this.seq = -1; this.gap = Infinity; this.zone = null; this.fresh = false; this.spin = 0; this.spinOn = false;
  }
  reset() { super.reset(); this.clear(); }

  // Called once the move for this frame is known.
  begin(dt, a, g, M, mv, fresh) {
    const D = this.D, c = D.c;
    listen(g, D.reg);
    this.evT += dt;
    this.steady(dt, a, g, this.B.H, fresh);
    // What is showing stays put in the world when the actor snaps round.
    if (this.snapped) { const c2 = cos(-this.snapped), s2 = sin(-this.snapped); for (const o of [this.now, this.carry, this.shift]) { const x = o.x, z = o.z; o.x = x * c2 + z * s2; o.z = -x * s2 + z * c2; } this.snapped = 0; }
    const seq = M ? mv.seq : -1;
    if (seq !== this.seq || M !== this.M) {
      // Whatever offset is showing carries over and fades.
      this.carry.copy(this.now); this.cl = this.nl; this.cd = this.nd; this.ct = this.nt;
      this.shift.set(0, 0, 0); this.lean = this.drop = this.turn = 0; this.w = this.lw = 0;
      this.seq = seq; this.M = M; this.E = null; this.foe = null; this.zone = null; this.locked = false; this.gap = Infinity;
      if (M && T.on.brawl) {
        const E = M.blow;
        if (E?.by && !c.aloft && this.B.H < 8) this.start(E, M, mv, a, g);
        const hurt = HURT[M.name];
        if (hurt && !fresh) this.struck(hurt, a);
      }
    }
    // The blow found someone else: turn it onto them.
    if (this.hits.length) {
      if (this.E && !this.locked && !this.hits.includes(this.foe.a)) { const o = D.reg.get(this.hits[0]); if (o?.proxy && !o.life.fresh && this.hits[0] !== a) this.foe = o; }
      this.hits.length = 0;
    }
    // A blow that drew no reaction of its own still rocks the body.
    if (this.fresh) {
      this.fresh = false;
      if (!fresh && this.evT < 0.2 && !(M && (HURT[M.name] || M.down)) && !this.took) this.struck({ zone: this.ev.zone, k: this.ev.blocked ? 0.35 : this.ev.quiet ? 0.4 : 0.6 }, a, true);
    }
    this.took = false;
    this.g = g;
  }

  start(E, M, mv, a, g) {
    const D = this.D, B = this.B, c = D.c, sc = D.life.sc || 1;
    const foe = this.target(a, g, (B.arm + B.leg) * sc * 1.1);
    if (!foe) return;
    // How the pose stands at contact.
    const h = hitU(M), P = this.P;
    P.copy(D.base); const over = c.over, ow = c.overW, shown = c.shown;
    sample(M, P, h * M.info.dur, h, c);
    c.over = over; c.overW = ow; c.shown = shown;
    B.solve(P.v, { fingers: false });
    let by = E.by, k = E.k;
    this.len = 0; this.stab = !!E.stab; this.two = !!E.two;
    if (by === 'blade') {
      const S = c.shapes?.[R], kind = gripOf(c.prop || '');
      if (!armed(c.prop)) { by = 'fist'; }
      else {
        this.len = S ? S.max.z : B.arm * (kind === 'pole' ? 2 : 1.4);
        if (kind === 'pole') { this.stab = true; this.two = true; }
      }
    }
    this.by = by; this.kk = k; this.h = h; this.E = E; this.foe = foe; this.live = !!(a.f?.kind || (g?.play?.strike && g.body?.() === a));
    const real = mv.hitAt !== undefined ? clamp(mv.hitAt, 0.05, 0.9) : h, dur = mv.dur / (mv.speed || 1);
    this.pre = real * dur; this.post = (1 - real) * dur;
    // Some strikes are joined partway through.
    this.u0 = c.u < h ? Math.max(0, c.u - (c.dt || 0) / Math.max(0.02, this.pre) * h) : 0;
    if (this.u0 < h * 0.15) this.u0 = 0;
    this.lead0 = Math.max(0.04, this.pre * (1 - this.u0 / h));
    this.effector(this.root, this.tip);
    this.reach = by === 'fist' ? B.arm * 0.93 + B.palm : by === 'foot' ? B.leg * 0.95 + B.toe.z * 0.6 : by === 'blade' ? B.arm * 0.85 + B.palm + this.len * (this.stab ? 0.95 : 0.8) : 0;
    this.lead = P.v[LEG0 + 2] >= P.v[LEG0 + LEGN + 2] ? L : R;
    if (by === 'foot') this.lead = k;
    // Pick the zone nearest the blow's natural height when the intended one is far off.
    const O = this.O.set(D, foe);
    let zone = E.zone;
    if (foe.B && zone !== 'top') {
      inside(O, zone, this.mid);
      const lim = (by === 'foot' ? B.leg : B.arm) * (zone === 'chin' ? 0.9 : 0.55);
      if (Math.abs(this.mid.y - this.tip.y) > lim) {
        let bd = Infinity;
        for (const z of ZONES) { if ((z === 'low' || z === 'knee') && (by === 'head' || by === 'belly')) continue; inside(O, z, this.mid); const d = Math.abs(this.mid.y - this.tip.y) + (z === 'low' ? B.arm * 0.2 : z === 'knee' ? B.arm * 0.3 : 0); if (d < bd) { bd = d; zone = z; } }
      }
    }
    this.zone = zone;
    D.proxy.moved();
  }

  // Root joint and striking point of the solved pose.
  effector(root, tip) {
    const B = this.B, k = this.kk;
    switch (this.by) {
      case 'fist': case 'blade':
        if (k === 2) { root.lerpVectors(B.arms[0].a.p, B.arms[1].a.p, 0.5); B.gripOf(tip, 0).lerp(B.gripOf(t1, 1), 0.5); }
        else { root.copy(B.arms[k].a.p); B.gripOf(tip, k); }
        break;
      case 'foot': root.copy(B.legs[k].a.p); tip.copy(B.legs[k].end); break;
      case 'head': { const s = skullOf(B); B.onHead(root, s.c.x, s.c.y, s.c.z); t1.set(0, 0.5, 1).normalize().applyQuaternion(B.S.j.head.q); tip.copy(root).addScaledVector(t1, s.r); break; }
      default: { const y = lerp(B.hip.y, B.sh.y, 0.35); B.onHips(root, 0, y, 0); B.onHips(tip, 0, y, B.frontAt(y)); }
    }
  }

  aim() {
    const D = this.D, O = this.O.set(D, this.foe), E = this.E, B = this.B;
    const list = inside(O, this.zone, this.mid); if (!list) return false;
    // Come at it from where the blow starts.
    const from = t2.copy(this.root);
    from.y = lerp(from.y, this.mid.y, 0.6);
    if (this.zone === 'top') { from.lerp(this.mid, 0.3); from.y = this.mid.y + Math.max(B.H * 0.3, Math.hypot(from.x - this.mid.x, from.z - this.mid.z) * (this.by === 'fist' ? 0.8 : 1.5)); }
    else if (E.lift) from.y = this.mid.y - B.arm * 0.8;
    else if (E.down) from.y = this.mid.y + B.arm * 0.6;
    if (E.sweep) { const dx = this.mid.x - from.x, dz = this.mid.z - from.z; from.x -= dz * E.sweep * 0.35; from.z += dx * E.sweep * 0.35; }
    surface(O, list, this.mid, from, this.pt, this.n);
    return true;
  }

  // Work out how far to step in, stoop and turn.
  plan() {
    const B = this.B, D = this.D, c = D.c, go = this.ahead(D.a, this.g, this.go);
    const mid = t6.subVectors(this.mid, go), pt = t5.subVectors(this.pt, go);
    const dir = this.dir.subVectors(mid, this.root); dir.y = 0;
    if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1); dir.normalize();
    const limb = this.by === 'fist' || this.by === 'foot' || this.by === 'blade';
    const dy = pt.y - this.tip.y; let drop = 0, lean = 0, rise = 0;
    const grounded = !c.upper;
    if (limb) {
      // Stoop to low targets, stretch up to high ones.
      if (dy < 0 && this.by !== 'foot') { const need = -dy; lean = clamp((need / B.arm - 0.15) * 0.6, 0, 0.55); drop = clamp(need - lean * B.torso * 0.6 - B.arm * 0.25, 0, B.leg * 0.4); }
      else if (dy > 0 && this.by !== 'foot') { lean = -clamp((dy / B.arm - 0.3) * 0.3, 0, 0.2); if (this.live && this.small) rise = clamp(dy - B.arm * (this.by === 'blade' ? 1.2 : 0.6), 0, B.H * 0.4); }
      else if (dy < 0) drop = clamp(-dy - B.leg * 0.2, 0, B.leg * 0.3);
      else if (this.live && this.small) rise = clamp(dy - B.leg * 0.3, 0, B.H * 0.5);
    } else if (this.by === 'head') { lean = clamp(-dy / B.torso * 0.5, -0.2, 0.5); drop = clamp(-dy - lean * B.torso * 0.5, 0, B.leg * 0.4); }
    if (!grounded) { drop = rise = 0; lean *= 0.5; }
    const ry = this.root.y - drop + rise - lean * B.torso * 0.25, rf = lean * B.torso * 0.8;
    const ex = pt.x - this.root.x, ez = pt.z - this.root.z, along = ex * dir.x + ez * dir.z - rf, vert = pt.y - ry;
    let s;
    if (limb) {
      const want = this.reach * (this.by === 'blade' ? 0.85 : 0.9), hz = Math.sqrt(Math.max(want * want * 0.2, want * want - vert * vert));
      s = along - hz;
      // A blade need not close in while its tip already reaches.
      if (this.by === 'blade' && s > 0) { const far = this.reach * 0.97, hz2 = Math.sqrt(Math.max(0, far * far - vert * vert)); s = Math.max(0, along - hz2) + Math.max(0, Math.min(s, hz2 - hz)) * 0.3; }
    } else s = (pt.x - this.tip.x) * dir.x + (pt.z - this.tip.z) * dir.z - rf;
    const max = this.live ? Math.max(B.leg * T.lungeMaxFrac, B.H * T.lungeMaxBodies * (this.small ? 1.6 : 1)) : B.leg * 0.5;
    // Out of all reach: lean in a little and let it go.
    this.far = s > max * 1.8;
    s = clamp(s, -B.leg * 0.4, max);
    if (this.far) s = max * 0.4;
    // Never wade into the target.
    const room = Math.hypot(mid.x, mid.z) - B.front - (this.foe.a.radius || 0.3) / (D.life.sc || 1) * 0.6;
    if (s > 0 && this.by !== 'belly') s = Math.min(s, Math.max(0, room));
    if (!grounded) { lean += clamp(s / B.torso, -0.2, 0.4); s = 0; }
    else if (s > 0 && this.by === 'fist') lean += clamp(s / B.leg, 0, 1) * 0.15;
    if (this.zone === 'top' && this.by === 'fist') lean = Math.min(lean, 0.05) - 0.2 * B.stout;
    this.shift.set(dir.x * s, rise, dir.z * s);
    this.lean = lean; this.drop = drop;
    this.turn = Math.hypot(mid.x, mid.z) > B.H * 0.15 ? clamp(Math.atan2(mid.x, mid.z), -0.8, 0.8) : 0;
  }

  // Before solving: carry the body into the blow and reel from blows taken.
  apply(dt, v, a, fresh) {
    const B = this.B, D = this.D, c = D.c;
    if (this.E) {
      const foe = this.foe, u = c.u, h = this.h, E = this.E;
      const gone = !foe || foe.a.gone || D.reg.get(foe.a) !== foe;
      // Seconds from contact.
      const dtC = u < h ? -(1 - u / h) * this.pre : ((u - h) / (1 - h)) * this.post;
      this.dtC = dtC;
      if (!gone && !this.locked) {
        if (this.aim()) { this.plan(); D.life.publish(this.pt, (this.wp ||= [0, 0, 0])); }
        else this.E = null;
        if (dtC >= 0) this.locked = true;
      } else if (this.locked && this.wp) {
        // After contact the blow stays where it landed, giving a little with the target.
        const l = D.life.local(this.wp, (this.lp ||= [0, 0, 0]));
        this.held.copy(this.pt.set(l[0], l[1], l[2]));
        if (!gone && this.lw > 0 && dtC < 0.15) {
          this.hn.copy(this.n);
          if (this.aim()) { t1.subVectors(this.pt, this.held).clampLength(0, B.H * 0.12); this.pt.copy(this.held).add(t1); }
          else this.pt.copy(this.held);
          this.n.copy(this.hn);
        }
      }
      if (this.E) {
        const inU = clamp((u - this.u0) / (h - this.u0)), lead = E.late || 0;
        const rise = smooth(seg(inU, lead, 1)) * 0.6 + seg(inU, lead, 1) * 0.4, fall = 1 - ease(seg(dtC, T.contactHoldSec, Math.max(0.2, this.post * 0.95)));
        this.w = u < h ? rise : fall;
        const hold = Math.min(T.blowHoldSec, this.post * 0.3), out = Math.min(E.brief || E.sweep ? T.blowOutSec * 0.6 : T.blowOutSec, this.post * 0.6);
        const inn = Math.min(0.14, this.lead0 * 0.8);
        this.lw = this.far ? 0 : dtC < 0 ? smooth(1 + dtC / inn) : 1 - smooth((dtC - hold) / out);
      }
    }
    const w = this.E ? this.w : 0, N = this.now;
    let lean, drop, turn;
    if (this.E && this.dtC < 0) {
      // Straight from wherever the last blow left the body.
      t1.lerpVectors(this.carry, this.shift, w); lean = lerp(this.cl, this.lean, w); drop = lerp(this.cd, this.drop, w); turn = lerp(this.ct, this.turn, w);
    } else if (this.E) { t1.copy(this.shift).multiplyScalar(w); lean = this.lean * w; drop = this.drop * w; turn = this.turn * w; }
    else { const f = Math.exp(-T.lungeOutRate * dt); t1.copy(N).multiplyScalar(f); if (t1.lengthSq() < 1e-7) t1.set(0, 0, 0); lean = this.nl * f; drop = this.nd * f; turn = this.nt * f; if (Math.abs(lean) + Math.abs(drop) + Math.abs(turn) < 1e-3) lean = drop = turn = 0; }
    // Never faster than a body could travel.
    const cap = B.H * T.lungeBodiesPerSec * (this.small ? 2 : 1) * dt;
    t1.sub(N); if (t1.length() > cap) t1.setLength(cap);
    N.add(t1);
    const rc = 8 * dt;
    this.nl = lean = this.nl + clamp(lean - this.nl, -rc, rc); this.nd = drop = this.nd + clamp(drop - this.nd, -cap, cap); this.nt = turn = this.nt + clamp(turn - this.nt, -rc, rc);
    const sx = N.x, sy = N.y, sz = N.z;
    if (Math.abs(turn) > 1e-3) spin(v, turn);
    if (sx || sz || sy || drop || lean) {
      v[C.hx] += sx; v[C.hz] += sz; v[C.hy] += sy - drop;
      v[C.bend] += lean; v[C.nod] -= lean * 0.3;
      const s = Math.hypot(sx, sz), stepK = clamp(s / B.leg);
      // The leading foot strides out; the trailing one drags after it.
      const lift = this.E && this.dtC < 0 ? bump(clamp(c.u / this.h), 0.1, 1) * 0.15 * B.leg * stepK : 0;
      for (let i = 0; i < 2; i++) {
        const g = LEG0 + i * LEGN; if (v[g + G.free] > 0.5) continue;
        const lead = i === this.lead, f = lead ? 1.1 : lerp(1, 0.55, stepK);
        v[g] += sx * f; v[g + 2] += sz * f; v[g + 1] += sy + (lead ? lift : 0);
        if (!lead) v[g + G.pitch] += stepK * 0.5;
      }
      if (stepK > 0) v[C.hy] -= stepK * 0.12 * B.leg;
    }
    this.react(dt, v);
    if (this.lag) { spin(v, this.lag); v[C.turn] -= clamp(this.lag, -1, 1) * 0.5; }
    this.limit(dt, v, fresh);
    if (this.jx || this.jz) {
      const o = this.hop(a, this.o2); v[C.hx] += o.x; v[C.hz] += o.z;
      for (let i = 0; i < 2; i++) { const g = LEG0 + i * LEGN; if (v[g + G.free] < 0.5) { v[g] += o.x; v[g + 2] += o.z; } }
    }
  }

  // After solving: put the fist, foot or blade on the target.
  finish() {
    const w = this.lw; if (!this.E || w <= 0.01) return;
    const B = this.B, E = this.E, k = this.kk;
    if (this.by === 'fist') {
      if (k === 2) {
        t1.subVectors(this.pt, this.root); t1.y = 0; t1.normalize();
        const half = E.apart ? Math.min(B.sh.x * 0.8, (this.foe.B ? this.foe.B.sh.x * this.O.k : B.sh.x) * 0.8) : B.palm * 0.8;
        for (let i = 0; i < 2; i++) { t6.copy(this.pt); t6.x += t1.z * half * side(i); t6.z -= t1.x * half * side(i); this.hand(i, t6, w); }
      } else this.hand(k, this.pt, w);
    } else if (this.by === 'foot') {
      const Lm = B.legs[k];
      t1.subVectors(this.pt, Lm.a.p).normalize();
      t2.copy(this.pt).addScaledVector(t1, -B.toe.z * 0.5);
      t3.subVectors(Lm.mid, Lm.a.p).normalize();
      t4.copy(Lm.end).lerp(t2, w);
      B.placeLeg(k, t4, t3);
      this.gap = B.legs[k].end.distanceTo(t2);
    } else if (this.by === 'blade') this.cut(w);
    else return;
    B.S.write(); this.D.proxy.moved();
  }

  hand(k, p, w) {
    const B = this.B, Lm = B.arms[k], E = this.E, s = side(k);
    const d = t2.subVectors(p, Lm.a.p).normalize();
    if (E.palm) {
      // Fingers across the line of the blow, palm into it.
      if (E.sweep) { t3.copy(d); t3.y += 0.3; t4.copy(this.n).negate(); }
      else { t3.set(0, 1, 0).addScaledVector(d, 0.3); t4.copy(d); }
      t3.addScaledVector(t4, -t3.dot(t4)); if (t3.lengthSq() < 1e-6) t3.set(0, 1, 0); t3.normalize();
      B.handQ(q1, k, t3, t4);
      t5.set(s * B.palm, -B.thick, 0);
    } else {
      // Knuckles first, back of the hand up (or out, for an uppercut).
      if (E.lift) t4.set(-d.x, 0.2, -d.z).normalize(); else if (E.sweep) t4.copy(this.n).negate(); else t4.set(0, -1, 0);
      t3.copy(d);
      if (E.lift) t3.set(d.x * 0.6, 1, d.z * 0.6).normalize();
      if (E.sweep && !E.lift) { t3.addScaledVector(this.n, -t3.dot(this.n) * 0.6).normalize(); }
      B.handQ(q1, k, t3, t4);
      t5.set(s * B.palm * 1.25, -B.thick * 0.6, 0);
    }
    t5.applyQuaternion(q1); const wrist = t1.copy(p).sub(t5);
    const pole = t4.subVectors(Lm.mid, Lm.a.p).normalize();
    if (E.lift) pole.set(d.x * 0.5 + s * 0.2, -1, d.z * 0.5); else { pole.x += s * 0.15; pole.y -= 0.15; }
    B.placeArm(k, wrist, pole, q1, w);
    this.gap = Lm.end.distanceTo(wrist);
  }

  cut(w) {
    const B = this.B, Lm = B.arms[R], E = this.E;
    const d = t2.subVectors(this.pt, Lm.a.p), dist = d.length(); d.divideScalar(dist || 1);
    const grip = B.gripOf(t3, R), len = this.len;
    let along, reach;
    if (this.stab) {
      // The point goes in a little way.
      along = len * 0.92; reach = clamp(dist - along, B.arm * 0.35, B.arm * 0.95 + B.palm);
      t1.copy(Lm.a.p).addScaledVector(d, reach);
      t5.subVectors(this.pt, t1).normalize();
    } else {
      along = len * (E.down ? 0.7 : 0.65);
      // Keep the hand on its own arc and swing the blade through the target.
      const cur = grip.distanceTo(Lm.a.p);
      reach = clamp(dist - along, Math.min(cur, B.arm * 0.5), B.arm * 0.9 + B.palm);
      t1.subVectors(grip, Lm.a.p).normalize().lerp(d, 0.6).normalize().multiplyScalar(reach).add(Lm.a.p);
      if (t1.distanceTo(this.pt) > len * 0.95) t1.copy(Lm.a.p).addScaledVector(d, clamp(dist - len * 0.9, B.arm * 0.4, B.arm + B.palm));
      t5.subVectors(this.pt, t1).normalize();
    }
    // Knuckles follow the forearm.
    t4.subVectors(t1, Lm.a.p).normalize(); t4.addScaledVector(t5, -t4.dot(t5)); if (t4.lengthSq() < 1e-4) t4.set(0, -1, 0);
    align(q1, NX, Z, t4.normalize(), t5);
    const wrist = t6.copy(t1).sub(t3.set(-B.grip.x, B.grip.y, B.grip.z).applyQuaternion(q1));
    const pole = t4.subVectors(Lm.mid, Lm.a.p).normalize(); pole.y -= 0.2;
    B.placeArm(R, wrist, pole, q1, w);
    if (B.edgeW[R] < 0.01) B.edge[R].set(0, 0, 1).applyQuaternion(Lm.c.q);
    B.edge[R].lerp(t5, w).normalize(); B.edgeW[R] = Math.max(B.edgeW[R], w);
    B.gripOf(t3, R);
    this.gap = segDist(t3, t2.copy(t3).addScaledVector(B.edge[R], len), this.pt, this.pt);
    if (this.two && !this.D.c.propL) {
      // The other hand stays on the haft.
      const Lo = B.arms[L], pole2 = gripOf(this.D.c.prop) === 'pole';
      t1.copy(t3).addScaledVector(B.edge[R], pole2 ? Math.min(len * 0.4, B.arm * 0.6) : -B.palm * 1.6);
      if (t1.distanceTo(Lo.a.p) < B.arm * 1.1) {
        t4.subVectors(t1, Lo.a.p).normalize(); t4.addScaledVector(B.edge[R], -t4.dot(B.edge[R])); if (t4.lengthSq() < 1e-4) t4.set(0, -1, 0);
        align(q2, X, Z, t4.normalize(), B.edge[R]);
        t6.copy(t1).sub(t2.set(B.grip.x, B.grip.y, B.grip.z).applyQuaternion(q2));
        B.placeArm(L, t6, t4.set(0.6, -1, 0), q2, w);
      }
    }
  }

  // ------------------------------------------------------------ taking a blow
  struck(hurt, a, light = false) {
    const bd = this.bd, e = this.blowDir(bd, a);
    this.took = !light;
    const zone = e ? (e.zone === 'chin' || e.zone === 'top' ? 'head' : e.zone === 'low' || e.zone === 'knee' ? 'gut' : e.zone) : hurt.zone;
    const mass = clamp(1 / Math.sqrt(this.D.st.weight), 0.7, 1.3), k = hurt.k * mass * T.reelAmt * (e?.heavy && hurt.k < 1.5 ? 1.3 : 1);
    const hz = (this.hz = T.reelHz / Math.sqrt(this.k));
    const [px, pz, tw, hx, hz2, ht, dip, ax, az] = this.sp;
    const sweep = e ? e.sweep : (this.D.c.flip ? 0.6 : -0.6);
    // A sweeping blow carries the body across its line.
    let dx = bd.x, dz = bd.z;
    if (e && sweep) { dx += bd.z * sweep * 0.7; dz -= bd.x * sweep * 0.7; const l = Math.hypot(dx, dz); dx /= l; dz /= l; }
    const gut = zone === 'gut', head = zone === 'head';
    // Fold over a blow to the belly; everything else throws the trunk along the blow.
    const fold = gut ? -1.1 : 1, amp = (head ? 0.22 : 0.32) * k * fold;
    kick(px, dx * amp, hz); kick(pz, dz * amp, hz);
    kick(tw, (e ? -sweep * 0.45 : sweep * 0.4) * k + (dx * (head ? 0.2 : 0.3)) * k, hz);
    const ha = (head ? 0.5 : 0.3) * k * (gut ? -0.6 : 1);
    kick(hx, dx * ha, hz * 1.3); kick(hz2, dz * ha - (e?.lift ? 0.3 * k : 0), hz * 1.3);
    kick(ht, (e ? -sweep : sweep) * (head ? 0.6 : 0.25) * k, hz * 1.3);
    kick(dip, (gut || e?.down ? 0.14 : 0.06) * k, hz);
    // Arms are left behind, then swing through.
    kick(ax, -dx * 0.5 * k, hz * 0.8); kick(az, -dz * 0.5 * k, hz * 0.8);
    // The keyed reaction assumes a blow from in front.
    this.keyed = clamp(-bd.z);
    this.reel = 1.5; this.rx = bd.x; this.rz = bd.z; this.rk = k; this.rt = 0; this.rstep = !light && k > 0.8;
    this.rfoot = Math.abs(bd.x) > 0.5 ? (bd.x > 0 ? L : R) : this.D.c.flip ? L : R;
  }

  react(dt, v) {
    if (this.reel <= 0) return;
    const B = this.B, c = this.D.c, hz = this.hz, [px, pz, tw, hx, hz2, ht, dip, ax, az] = this.sp;
    this.reel -= dt; this.rt += dt;
    for (const s of [px, pz, tw, dip]) s.step(0, hz, T.reelDamp, dt);
    for (const s of [hx, hz2, ht]) s.step(0, hz * 1.3, T.reelDamp * 0.9, dt);
    ax.step(-px.x * 0.8, hz * 0.8, 0.35, dt); az.step(-pz.x * 0.8, hz * 0.8, 0.35, dt);
    const fade = clamp(this.reel / 0.3);
    if (this.rstep && this.keyed < 1 && this.M && HURT[this.M.name]) {
      const b0 = this.D.base, k = this.keyed;
      for (const i of BACKWARD) v[i] = b0[i] + (v[i] - b0[i]) * k;
    }
    // Into the chest's own frame.
    const yaw = v[C.yaw] + v[C.twist], cy = cos(yaw), sy = sin(yaw);
    const lx = clamp(px.x, -0.7, 0.7) * fade, lz = clamp(pz.x, -0.7, 0.7) * fade;
    v[C.bend] += lx * sy + lz * cy; v[C.lean] += lx * cy - lz * sy; v[C.twist] += clamp(tw.x, -0.8, 0.8) * fade;
    const mx = clamp(hx.x, -0.8, 0.8) * fade, mz = clamp(hz2.x, -0.8, 0.8) * fade;
    v[C.nod] += mx * sy + mz * cy; v[C.tilt] += (mx * cy - mz * sy) * 0.8; v[C.turn] += clamp(ht.x, -1, 1) * fade;
    const ox = clamp(ax.x, -0.8, 0.8) * fade, oz = clamp(az.x, -0.8, 0.8) * fade, fx = (ox * cy - oz * sy) * B.arm, fz = (ox * sy + oz * cy) * B.arm;
    for (let i = 0; i < 2; i++) {
      const o = ARM0 + i * ARMN, m = i === this.rfoot ? 1 : 0.6;
      v[o] += (fx + side(i) * Math.abs(fz) * 0.3) * m; v[o + 1] += (Math.abs(fx) + Math.abs(fz)) * 0.3 * m; v[o + 2] += fz * 0.8 * m;
    }
    if (!c.upper || !this.M) {
      if (c.seated || c.aloft) return;
      v[C.hy] -= clamp(dip.x, -0.05, 0.3) * B.leg * fade;
      // The hips give way and one foot steps back to catch the weight.
      const push = Math.hypot(px.x, pz.x) * fade;
      v[C.hx] += this.rx * push * 0.35 * B.leg; v[C.hz] += this.rz * push * 0.35 * B.leg;
      if (this.rstep) {
        const t = this.rt / (0.5 * Math.sqrt(this.k)), s = ease(t / 0.35) * (1 - ease((t - 0.6) / 0.6)), g = LEG0 + this.rfoot * LEGN;
        if (s > 0 && v[g + G.free] < 0.5) {
          const d = 0.3 * B.leg * Math.min(1.5, this.rk) * s;
          v[g] += this.rx * d; v[g + 2] += this.rz * d; v[g + 1] += (bump(t, 0, 0.35) + bump(t, 0.7, 1.15) * 0.6) * 0.1 * B.leg;
        }
      }
    }
  }

  // ------------------------------------------------------------ no one-frame spins
  limit(dt, v, fresh) {
    const spinning = this.M && SPINS.has(this.M.name), on = spinning || (this.fighting && !this.M?.down);
    if (fresh || !T.on.brawl || (!on && !this.spinOn)) { this.spin = v[C.yaw]; this.spinOn = false; return; }
    if (dt <= 0) { if (this.spinOn) spin(v, angle(this.spin - v[C.yaw])); return; }
    // Turning of the actor counts toward the same budget.
    const was = this.spin - (this.fighting ? this.dyaw : 0), d = angle(v[C.yaw] - was), max = (spinning ? T.spinMaxRadps : T.turnMaxRadps) * dt;
    if (Math.abs(d) > max) { this.spin = was + clamp(d, -max, max); spin(v, angle(this.spin - v[C.yaw])); this.spinOn = true; }
    else { this.spin = v[C.yaw]; this.spinOn = !!spinning; }
  }
}

// Kick a spring so that it shows part of the blow on the very first frame.
export function kick(s, amp, hz) { s.x += amp * 0.35; s.kick(amp * 0.8, hz); }

// Turn a pose about the vertical through the origin.
function spin(v, a) {
  const c = cos(a), s = sin(a);
  v[C.yaw] += a; rot(v, C.hx, c, s);
  for (let k = 0; k < 2; k++) {
    const g = LEG0 + k * LEGN, o = ARM0 + k * ARMN;
    if (v[g + G.free] < 0.5) { rot(v, g, c, s); rot(v, g + G.kx, c, s); v[g + G.yaw] += a; }
    if (v[o + A.ww] > 0) rot(v, o + A.wx, c, s);
  }
}
function rot(v, i, c, s) { const x = v[i], z = v[i + 2]; v[i] = x * c + z * s; v[i + 2] = -x * s + z * c; }
