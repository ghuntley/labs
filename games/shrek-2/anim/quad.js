// Drives a quadruped: walk, trot, gallop, and a whole-body performance for every move.
import { clamp, damp, lerp, smooth } from '../core/math.js';
import { MOVES } from '../core/ids.js';
import { SOCKETS } from '../core/rig.js';
import { Euler } from '../vendor/three.module.min.js';
import { Skel, Limb, V, Q, X, Y, euler } from './skel.js';
import { ease } from './pose.js';
import { Life, cutShort } from './life.js';
import { Proxy, quadCaps } from './proxy.js';
import { ANIM as T } from './tuning.js';
import { QC, QL, QN, Q0, QSIZE, QPose, QLIB, qmix, qsample } from './quadmoves.js';
import { Hooves, kindOf } from './hooves.js';
import { beats } from './perform.js';
import { QuadActing } from './quadact.js';
import { QuadBrawl } from './quadbrawl.js';

const buf = () => new Float32Array(QSIZE);
const t1 = V(), t2 = V(), t3 = V(), tT = V(), tP = V(), tC = V(), q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q();
// Speeds for gaits played on the spot, in m/s for a leg of 0.7 m.
const NOMINAL = { walk: 1.3, jog: 2.8, run: 5.5, sprint: 7.5, sneak: 0.9, tiptoe: 0.9, strut: 1.3, skip: 2.6, limp: 0.9, crouch_walk: 1.1 };

class Frame {
  constructor(fig) {
    const S = (this.S = new Skel(fig)), J = S.j, b = fig.body || {};
    this.H = fig.height || 1.45; this.k = this.H / 1.45;
    this.hip = J.hips.rest.clone(); this.chest = J.upperchest.rest.clone();
    this.len = this.chest.z - this.hip.z;
    this.mid = this.hip.clone().lerp(this.chest, 0.5);
    this.girth = typeof b.girth === 'number' ? b.girth : this.H * 0.16;
    this.legs = [];
    for (const f of ['f', 'b']) for (const [s, k] of [['_l', 1], ['_r', -1]]) {
      const j1 = J[f + 'leg1' + s], j2 = J[f + 'leg2' + s], j3 = J[f + 'leg3' + s], j4 = J[f + 'hoof' + s];
      const L = { front: f === 'f', s: k, j1, j2, j3, j4, rest: j4.rest.clone(), top: j1.rest.clone() };
      if (L.front) { L.ik = new Limb(S, j2.n, j3.n, j4.n, V(1, 0, 0)); L.up = j2.off.clone().normalize(); }
      else {
        L.ik = new Limb(S, j1.n, j2.n, j3.n, V(1, 0, 0));
        L.can = j4.off.clone(); L.canL = L.can.length(); L.can.normalize();
        L.span = V().subVectors(j4.rest, j1.rest); L.spanL = L.span.length(); L.span.normalize();
      }
      L.len = j1.rest.y - j4.rest.y; L.span0 = j1.rest.distanceTo(j4.rest);
      this.legs.push(L);
    }
    this.leg = (this.legs[0].len + this.legs[2].len) / 2;
    this.spine = ['spine', 'chest', 'upperchest'].map(n => J[n]);
    this.neck = ['neck', 'neck2'].map(n => J[n]).filter(Boolean);
    this.tails = ['tail1', 'tail2', 'tail3'].map(n => J[n]).filter(Boolean);
    this.ears = [J.ear_l, J.ear_r]; this.ears2 = [J.ear2_l, J.ear2_r];
    for (const n in J) if (/^(eye|jaw)/.test(n)) J[n].skip = true;
    const eye = J.eye_l ? J.eye_l.rest : V(0, J.head.rest.y + 0.05 * this.k, J.head.rest.z + 0.1 * this.k);
    this.eye = V(0, eye.y, eye.z); this.head = J.head.rest.clone();
    const m = fig.def?.sockets?.mouth; this.mouth = this.head.clone().add(m ? V(...m.pos) : V(...SOCKETS.quad.mouth.pos).multiplyScalar(this.k));
    this.rq = Q(); this.eyes = V(); this.piv = V(); this.off = V();
    this.stride = 0; this.tailLag = 0; this.earSwing = [0, 0];
     }
  place(v) {
    const C = QC, L = this.leg, pv = v[C.pivot];
    // Pivot between the hind and fore feet.
    this.piv.set(0, lerp(this.mid.y, this.legs[0].rest.y, Math.min(1, Math.abs(pv))), this.mid.z + pv * this.len * 0.5);
    euler(this.rq, v[C.pitch], v[C.yaw], v[C.roll]);
    this.off.set(v[C.hx] * L, v[C.hy] * L, v[C.hz] * L);
  }

  // Model-space point carried by the whole body.
  carry(out, x, y, z) { return out.set(x - this.piv.x, y - this.piv.y, z - this.piv.z).applyQuaternion(this.rq).add(this.piv).add(this.off); }

  solve(v, lookYaw = 0, lookPitch = 0) {
    const S = this.S, J = S.j, C = QC;
    this.place(v);
    const hips = J.hips;
    this.carry(hips.p, this.hip.x, this.hip.y, this.hip.z);
    S.set(hips, this.rq);
    for (const j of this.spine) { euler(j.l, v[C.bend] / 3, v[C.twist] / 3, v[C.side] / 3); S.fk(j); }

    // neck and head
    const lv = v[C.level], comp = -(v[C.pitch] + v[C.bend]) * lv;
    const np = v[C.npitch] + comp * 0.5 + lookPitch * 0.4, ny = v[C.nyaw] + lookYaw * 0.55;
    for (const j of this.neck) { euler(j.l, np / this.neck.length, ny / this.neck.length, 0); S.fk(j); }
    euler(J.head.l, v[C.nod] + comp * 0.5 + lookPitch * 0.6, v[C.turn] + lookYaw * 0.45, v[C.tilt]); S.fk(J.head);
    this.eyes.subVectors(this.eye, this.head).applyQuaternion(J.head.q).add(J.head.p);

    for (let i = 0; i < 2; i++) {
      const e = this.ears[i]; if (!e) continue; const s = i ? -1 : 1, own = v[i ? C.earR : C.earL];
      const back = clamp(v[C.earBack], -0.6, 1.3), down = clamp(v[C.earDown] + own, -0.5, 1.4);
      e.l.setFromEuler(E3.set(-back - own * 0.3, s * this.earSwing[i], -s * down, 'YXZ'));
      const e2 = this.ears2[i]; if (e2) e2.l.setFromEuler(E3.set(-back * 0.3, 0, -s * down * 0.4));
    }
    for (let i = 0; i < this.tails.length; i++) { const j = this.tails[i]; j.l.setFromEuler(E3.set(clamp(v[C.tailUp], -0.5, 1.2) * (i ? 0.15 : 0.5), 0, v[C.tail] * (0.5 + i * 0.25) + this.tailLag * i * 0.6)); }

    for (let i = 0; i < 4; i++) this.solveLeg(this.legs[i], v, Q0 + i * QN);
    S.write();
  }

  solveLeg(g, v, o) {
    const S = this.S, L = this.leg, free = clamp(v[o + QL.free]), fold = v[o + QL.fold];
    const x = g.rest.x + g.s * v[o] * L, y = g.rest.y + v[o + 1] * L, z = g.rest.z + v[o + 2] * L;
    const T0 = tT.set(x, y + (g.lift || 0), z);
    if (free > 0.001) T0.lerp(this.carry(t1, x, y, z), free);
    const par = g.j1.parent;
    if (g.front) {
      // The shoulder swings part of the way with the leg.
      S.place(g.j1);
      t2.subVectors(T0, g.j1.p).applyQuaternion(q1.copy(par.q).invert()).normalize();
      q2.setFromUnitVectors(g.up, t2); g.j1.l.identity().slerp(q2, 0.45); S.fk(g.j1);
      if (this.stride > 0.01 && fold >= 0) {
        // Striding, the shoulder blade swings further so the hoof can reach.
        S.place(g.j2); const over = (g.j2.p.distanceTo(T0) - g.ik.len * 0.93) / (g.ik.len * 0.12);
        if (over > 0) { g.j1.l.identity().slerp(q2, 0.45 + 0.5 * clamp(over) * this.stride); S.fk(g.j1); }
      }
      // A negative fold on a foreleg hangs it from the hoof, knee down like an elbow.
      if (fold < 0) tP.set(g.s * 0.3, -1, 0.2); else tP.set(g.s * 0.05, 0.1, 1).applyQuaternion(par.q);
      g.ik.solve(T0, tP, 0.02);
    } else {
      S.place(g.j1);
      t2.subVectors(T0, g.j1.p); const d = t2.length() || 1e-4; t2.divideScalar(d);
      // The cannon follows the leg and tucks as the leg shortens.
      t3.copy(g.span).applyQuaternion(par.q);
      q2.setFromUnitVectors(t3, t2);
      const tuck = clamp(1 - d / g.spanL, -0.2, 0.7) * 1.1 + fold * 0.4;
      q3.setFromAxisAngle(X, tuck);
      tC.copy(g.can).applyQuaternion(q3).applyQuaternion(par.q).applyQuaternion(q2);
      t1.copy(T0).addScaledVector(tC, -g.canL);
      tP.set(g.s * 0.1, 0, 1).applyQuaternion(par.q);
      g.ik.solve(t1, tP, 0.02);
      t2.subVectors(T0, g.ik.end).normalize();
      t3.copy(g.can).applyQuaternion(par.q); q4.setFromUnitVectors(t3, t2).multiply(par.q); S.set(g.j3, q4);
    }
    S.place(g.j4);
    // Hooves stay flat when planted and curl when lifted.
    if (g.front && fold < 0) { q2.setFromUnitVectors(g.ik.d2, g.ik.dir); S.set(g.j4, q2); return; }
    q1.copy(this.rq); q2.setFromAxisAngle(X, fold * 1.1 + v[o + QL.toe]);
    if (free < 0.999) { q3.setFromAxisAngle(Y, v[QC.yaw]); q1.copy(q3).slerp(this.rq, free); }
    S.set(g.j4, q1.multiply(q2));
  }
}
const E3 = new Euler();

export class Quad {
  constructor(fig, a, reg) {
    this.fig = fig; this.a = a; this.reg = reg;
    this.F = new Frame(fig); this.width = this.F.girth * 0.9; this.proxy = new Proxy(fig, this.F.S, () => quadCaps(this.F, fig));
    this.life = new Life(fig, a, reg);
    this.kind = kindOf(fig); this.hooves = new Hooves(this);
    const mk = () => new QPose(this.F, buf());
    this.P = mk(); this.Q = mk(); this.out = buf(); this.from = buf(); this.base = buf(); this.baseFrom = buf();
    this.eyes = [0, 0, 0]; this.eyeL = V().copy(this.F.eye);
    this.c = { F: this.F, a, life: this.life, seed: this.life.seed, v: Math.floor(this.life.rand() * 3) };
    this.c.kind = this.kind; this.act = new QuadActing(this); this.brawl = new QuadBrawl(this);
    this.reset();
  }
  get ph() { return this.hooves.ph; } set ph(x) { this.hooves.ph = x; }
  get trot() { return this.hooves.trot; } get gallop() { return this.hooves.gallop; }
  get cyc() { return this.hooves.cyc; } get duty() { return this.hooves.duty; }
  reset() {
    this.life.reset(); this.hooves.reset(); this.act.reset(); this.brawl.reset();
    Object.assign(this, { key: '', seq: -1, mname: '', fade: 1, fadeDur: 0.2, bfade: 1, bfadeDur: 0.3, moving: 0, gv: 0, baseT: this.life.rand() * 10, stepping: 0, turnAcc: 0, tread: 0 });
    this.c.chained = false; for (const g of this.F.legs) g.lift = 0;
  }

  update(dt, a, ctx, lod = 0) {
    const L = this.life, F = this.F, c = this.c, P = this.P, g = ctx.g || a.g, C = QC;
    this.a = c.a = a; L.a = a; L.drift = a.mode === 'ground';
    L.sense(dt, a); L.t += dt; L.speak(dt, a, g, lod);
    const fresh = L.fresh;

    let pose = a.pose || 'idle', mv = a.move;
    if (!QLIB[pose]) pose = 'idle';
    const info = MOVES[pose];
    if (info && !info.loop && !mv) { mv = this.fake ||= { hold: true, ended: true, seq: -2, fade: 0.2, speed: 1 }; mv.name = pose; mv.t = mv.dur = info.dur; pose = 'idle'; }
    if (a.alive === false && !mv && !QLIB[pose].down) pose = 'knocked_out';
    if (a.crouch && pose === 'idle') pose = 'crouch';
    if (a.mode === 'fly' && pose === 'idle') pose = 'hover';
    if (pose === 'shackled' || a.data?.chained) c.chained = true; else if (a.mode !== 'fixed') c.chained = false;
    const D = QLIB[pose];
    c.t = L.t; c.pose = pose; c.speed = L.speed; c.beat = beats(this, g, dt, fresh); c.dt = dt; c.g = g;
    c.seat = a.data?.seat != null ? a.data.seat / (L.sc || 1) : null;

    if (pose !== this.key) {
      if (!fresh && this.key) { this.baseFrom.set(this.base); this.bfade = 0; this.bfadeDur = D.slow || QLIB[this.key]?.slow ? T.slowBlendSec * 1.3 : T.poseBlendSec; }
      this.key = pose;
    }
    this.baseT += dt;
    P.rest(); c.over = null; D.fn(P, this.baseT, c);

    // gait
    const canWalk = T.on.gait && !D.lock && !a.mount && a.mode !== 'fly';
    let sp = L.speed;
    const H = this.hooves, onSpot = !!D.gait && sp < 0.1;
    if (onSpot) sp = NOMINAL[D.gait] * H.k;
    let want = canWalk && sp > F.leg * T.moveStartFrac && !L.inAir ? 1 : 0;
    const stepping = T.on.steps && canWalk && !onSpot && a.mode === 'ground' && lod < 2;
    if (stepping) {
      const told = (a.speed || 0) / (L.sc || 1);
      if (!want && told > F.leg * T.moveStartFrac && !L.inAir) { want = 1; sp = Math.max(sp, told); }
      want = H.sense(dt, L, a, want, fresh) ? 1 : 0;
    }
    if (canWalk && !want && !fresh && !stepping) {
      this.turnAcc = Math.abs(L.turn) > 1.2 ? this.turnAcc + Math.abs(L.turn) * dt : damp(this.turnAcc, 0, 3, dt);
      if (this.turnAcc > T.turnStepRad) { this.stepping = 0.4; this.turnAcc = 0; }
    }
    this.stepping -= dt;
    const shuffle = !want && this.stepping > 0 && canWalk;
    this.moving = !canWalk ? 0 : fresh ? want : damp(this.moving, want || (shuffle ? 0.6 : 0), stepping ? (want ? T.moveBlendRate * 1.3 : T.stopBlendRate) : T.moveBlendRate, dt);
    c.moving = this.moving;
    if (this.moving > 0.01) {
      this.gv = want ? sp : shuffle ? F.leg : damp(this.gv, 0, stepping ? 8 : 6, dt);
      if (want && stepping) this.gv = Math.max(this.gv, Math.min(L.raw, ((a.speed || 0) / (L.sc || 1))));
      const Qp = this.Q; Qp.copy(P);
      // Setting off, judge the gait by where the trip is headed.
      const goal = want && a.trip?.speed ? Math.max(this.gv, (a.trip.speed / (L.sc || 1)) * 0.8) : this.gv;
      H.advance(stepping && !want ? dt * 0.3 : dt, this.gv, D.gait, fresh || this.moving < 0.05 && !this.strode, !!want, goal);
      this.strode = true;
      H.apply(Qp, shuffle ? 0 : L.dx, shuffle ? 0 : L.dz);
      qmix(P.v, P.v, Qp.v, smooth(this.moving) * P.v[C.gait]);
    } else this.strode = false;
    if (L.air > 0.01 && canWalk) {
      const Qp = this.Q; Qp.rest(); const up = clamp((a.vel?.[1] || 0) / 5, -1, 1);
      Qp.fore(0.05, 0.45, 0.35, 1, 0.9); Qp.hind(0.08, 0.3, -0.5, 1, 0.4); Qp.rot(-0.2 * up); Qp.tail(0, 0.6);
      qmix(P.v, P.v, Qp.v, L.air);
    }
    const v = P.v;
    if (this.bfade < 1) { this.bfade = Math.min(1, this.bfade + dt / this.bfadeDur); qmix(v, this.baseFrom, v, ease(this.bfade)); }
    this.base.set(v);

    // speech, listening and idling, carried by the whole body
    if (lod < 2 || L.talk > 0.01) this.act.apply(dt, v, a, D, fresh);

    // one-shot
    let over = c.over, overW = c.overW ?? 1;
    if (mv && (mv.seq === this.cut || (QLIB[mv.name] && !QLIB[mv.name].soft && !QLIB[mv.name].upper && cutShort(a, mv, g)))) { this.cut = mv.seq; mv = null; }
    const M = mv && QLIB[mv.name], seq = M ? mv.seq : -1;
    if (seq !== this.seq || (M && mv.name !== this.mname)) {
      if (!fresh) { this.from.set(this.out); this.fade = 0; this.fadeDur = M ? (M.strike ? T.attackInSec : clamp(mv.fade ?? 0.15, 0.05, T.moveInMaxSec)) : T.moveOutSec; if (M?.from && this.seq !== -1) this.fadeDur = 0.1; }
      this.seq = seq; this.mname = M ? mv.name : ''; c.lifted = false;
    }
    let full = 0;
    if (M) {
      if (!c.lifted) c.lifted = L.inAir || a.grounded === false || (a.mode === 'fixed' && (Math.abs(L.vy) > F.H * 0.4 || L.raw > F.H * 1.5));
      let u = clamp(mv.t / (mv.dur || 1));
      if (mv.hitAt !== undefined && M.strike) { const at = clamp(mv.hitAt, 0.05, 0.9); u = u < at ? (u / at) * M.h : M.h + ((u - at) / (1 - at)) * (1 - M.h); }
      c.mv = mv; c.dur = mv.dur / (mv.speed || 1); c.over = null; c.u = u;
      const Qp = this.Q, upper = M.upper || ((mv.upper || D.lock) && !M.force) || (this.moving > 0.5 && M.soft);
      c.upper = !!upper;
      if (M.upper) Qp.copy(P); else Qp.rest();
      const w = qsample(M, Qp, u, c);
      qmix(v, v, Qp.v, w, !!upper);
      if (!upper) full = w;
      if (c.over) { over = c.over; overW = c.overW; } else if (M.face) { over = M.face; overW = (M.faceW ?? 0.9) * (M.upper || M.strike ? env1(u, mv.hold) : w); }
    } else c.mv = null;
    if (!over && D.face) { over = D.face; overW = D.faceW ?? 0.8; }
    c.locked = !!D.lock || !!a.mount || c.chained;
    this.brawl.begin(dt, a, g, M || null, mv, fresh);
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeDur); qmix(v, this.from, v, ease(this.fade)); }
    this.out.set(v);

    // additive
    const loose = canWalk ? (1 - full) * clamp(v[C.gait]) : 0;
    if (canWalk && T.on.lean) {
      if (stepping) H.overlay(v, loose * (1 - L.air), L);
      else {
        const k = this.moving * (1 - full);
        v[C.roll] += clamp(L.turn * T.turnLeanPerRadps * clamp(L.speed / (F.leg * 5)), -T.maxTurnLeanRad, T.maxTurnLeanRad) * k;
        const bendIn = clamp(L.turn * 0.1, -0.4, 0.4) * k; v[C.twist] += bendIn; v[C.nyaw] += bendIn * 0.6;
        v[C.npitch] += clamp(L.accel * T.leanPerAccel, -0.15, 0.15) * k;
      }
      if (Math.abs(L.land) > 0.002) { v[C.hy] -= L.land * T.landSquashFrac; v[C.npitch] += L.land * 0.3; v[C.pitch] += L.land * 0.08; }
    }
    if (T.on.brawl) this.brawl.apply(dt, v, a, fresh);
    if (stepping) {
      const grounded = loose > 0.98 && !this.brawl.busy && L.air < 0.05 && this.bfade > 0.5 && !L.inAir && Math.abs(v[C.pitch]) < 0.5;
      this.tread = want && L.raw < L.speed * 0.3 ? this.tread + dt : 0;
      H.plant(dt, v, this.fig.root.position, a.yaw, L.sc || 1, !grounded || this.tread >= 0.25 ? null : want ? 'walk' : 'stand', fresh);
    } else if (H.on || H.f[0].rel > 0) H.plant(dt, v, null, 0, 1, null, fresh);
    if (T.on.ground && lod === 0 && a.mode === 'ground' && !a.mount && ctx.world?.ground && !D.lock) this.ground(dt, v, a, ctx, fresh);
    else for (const l of F.legs) l.lift = 0;
    F.stride = canWalk ? Math.max(this.moving, H.settle > 0 ? 0.6 : 0) * loose : 0;
    H.ground(dt, v, lod < 2 ? F.stride : 0, fresh);
    if (lod < 2) H.follow(dt, v, L, fresh, D.down ? 0.3 : 1); else F.tailLag = 0;

    L.attend(dt, a, g, this.eyeL, clamp(v[C.look]) * (1 - full * 0.7) * (lod > 1 ? 0 : 1));
    F.solve(v, L.lookYaw, L.lookPitch * 0.8); this.proxy.moved();
    if (this.brawl.E && lod < 2) this.brawl.finish(v, L.lookYaw, L.lookPitch * 0.8);

    const sq = T.on.squash ? clamp((v[C.squash] * 0.6 + L.land * 0.4) * T.squashAmt, -0.2, 0.3) : 0;
    if (Math.abs(sq) > 1e-3 || this.squashed) { this.squashed = Math.abs(sq) > 1e-3; const y = 1 - sq, xz = 1 + sq * 0.5; this.fig.bones.hips.scale.set(xz, y, xz); this.fig.bones.hips.position.y *= y; }

    L.publish(this.eyeL.copy(F.eyes), this.eyes);
    L.express(dt, a, over, overW, v[C.jaw]);
    L.fresh = false;
  }

  ground(dt, v, a, ctx, fresh) {
    const F = this.F, r = this.fig.root.position, s = this.life.sc, cy = Math.cos(a.yaw), sy = Math.sin(a.yaw), max = F.leg * T.groundMaxFrac;
    const at = z => { const gr = ctx.world.ground(r.x + z * sy * s, r.y, r.z + z * cy * s, max * s); const d = gr ? (gr.y - r.y) / s : 0; return Math.abs(d) > max * 2 ? 0 : clamp(d, -max * 1.5, max * 1.5); };
    const f = at(F.legs[0].rest.z), b = at(F.legs[2].rest.z);
    for (let i = 0; i < 4; i++) { const l = F.legs[i], d = i < 2 ? f : b; l.lift = fresh ? d : damp(l.lift || 0, d, T.groundRate, dt); }
    const lf = F.legs[0].lift, lb = F.legs[2].lift;
    if (Math.abs(lf) + Math.abs(lb) > 1e-3) { v[QC.hy] += ((lf + lb) / 2) / F.leg; v[QC.pitch] -= Math.atan2(lf - lb, F.legs[0].rest.z - F.legs[2].rest.z); }
  }
}
const env1 = (u, hold) => clamp(Math.min(u * 8, hold ? 1 : (1 - u) * 5));
