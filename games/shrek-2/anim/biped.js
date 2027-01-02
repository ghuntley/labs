// Drives one biped: base pose, gait, one-shots, speech, props and partners.
import { clamp, damp, smooth, angle } from '../core/math.js';
import { MOVES } from '../core/ids.js';
import { Body, C, A, G, SIZE, LEG0, LEGN, LOWER, armAt, mix, mixUpper } from './body.js';
import { Pose, sin, ease, TAU } from './pose.js';
import { sample } from './clip.js';
import { Gait, GAITS, NOMINAL } from './gait.js';
import { Life, cutShort } from './life.js';
import { styleOf } from './style.js';
import { LIB, idle, FIDGETS, air } from './moves.js';
import { Acting } from './act.js';
import { Proxy, bipedCaps } from './proxy.js';
import { Contact } from './contact.js';
import { choose } from './touch.js';
import { holdProp, gripOf, seatProp, shapeOf } from './hold.js';
import { pairUp } from './pairs.js';
import { ANIM as T } from './tuning.js';
import { V } from './skel.js';
import { Steps } from './steps.js';
import { clip, play, layer, MASK } from './motion.js';
import { beats, tempoOf } from './perform.js';
import { Brawl } from './brawl.js';

const buf = () => new Float32Array(SIZE);

export class Biped {
  constructor(fig, a, reg) {
    this.fig = fig; this.a = a; this.reg = reg;
    this.B = new Body(fig); this.st = styleOf(fig.id, fig.look);
    this.life = new Life(fig, a, reg); this.gait = new Gait(this.B, this.st); this.steps = new Steps(this.B, this.st);
    this.gait.ph = this.life.rand();
    const mk = () => new Pose(this.B, buf());
    this.P = mk(); this.Q = mk(); this.R = mk(); this.out = buf(); this.from = buf(); this.baseFrom = buf(); this.base = buf();;
    this.eyes = [0, 0, 0]; this.eyeL = V().copy(this.B.eye);
    this.c = { B: this.B, st: this.st, a, life: this.life, me: this, seed: this.life.seed, side: 1, v: Math.floor(this.life.rand() * 4) };
    this.act = new Acting(this); this.proxy = new Proxy(fig, this.B.S, () => bipedCaps(this.B)); this.touch = new Contact(this); this.brawl = new Brawl(this);
    this.reset();
  }
  reset() {
    this.life.reset(); this.steps.reset(); this.act.reset(); this.touch.reset(); this.brawl.reset();
    Object.assign(this, { key: '', seq: -1, mname: '', fade: 1, fadeDur: 0.2, bfade: 1, bfadeDur: 0.3, moving: 0, baseT: this.life.rand() * 10, fidget: null, fidgetT: 0,
      nextFidget: this.life.rand.range(...T.fidgetAfterSec), gOff: [0, 0], turnAcc: 0, stepping: 0, wasDown: false, wasFront: false, liftW: 0 });
    this.c.pair = null; this.c.carrying = 0; this.c.lain = null; this.c.show = null; this.floorW = 0;
  }

  // ------------------------------------------------------------ per frame
  update(dt, a, ctx, lod = 0) {
    const L = this.life, B = this.B, c = this.c, P = this.P, g = ctx.g || a.g;
    this.a = c.a = a; L.a = a; L.drift = a.mode === 'ground';
    L.sense(dt, a); L.t += dt; L.speak(dt, a, g, lod);
    const fresh = L.fresh;

    // ---- what to play
    let pose = a.pose || 'idle', mv = a.move;
    if (!LIB[pose]) pose = 'idle';
    const info = MOVES[pose];
    if (info && !info.loop && !mv) mv = this.fake ||= { name: pose, t: info.dur, dur: info.dur, hold: true, ended: true, seq: -2, fade: 0.2, speed: 1 };
    if (mv === this.fake && mv) { mv.name = pose; mv.t = mv.dur = info.dur; pose = 'idle'; }
    if (a.alive === false && !mv && !LIB[pose].down) pose = 'knocked_out';
    if (a.crouch && (pose === 'idle' || LIB[pose].gait)) pose = 'crouch';
    if (a.mode === 'fly' && pose === 'idle') pose = 'hover';
    if (pose === 'ride' && a.mount && L.speed > 6) pose = 'ride_gallop';
    if (pose === 'idle' && a.mount && typeof a.mount.seat === 'string' && a.mount.on?.char) pose = a.mount.seat === 'carry' ? 'carried' : 'ride_shoulder';
    c.held = a.held || {}; c.prop = c.held.hand_r || null; c.propL = c.held.hand_l || null;
    let D = LIB[pose];
    if (D.alt) { const alt = D.alt(c, a); if (alt) { pose = alt; D = LIB[alt]; } }

    // context for the authors
    c.t = L.t; c.dt = dt; c.speed = L.speed; c.g = g; c.pose = pose;
    const sh = (c.shapes ||= [null, null]);
    sh[0] = c.propL && T.on.contact ? shapeOf(ctx.held?.hand_l) : null; sh[1] = c.prop && T.on.contact ? shapeOf(ctx.held?.hand_r) : null; c.seated = !!D.lock;
    c.seat = this.seat(a, D); c.mounted = !!a.mount; c.over = null; c.overW = 1;
    c.mountW = a.mount?.on?.char ? this.mountWidth(a.mount.on) : 0.16 * B.H;
    c.aloft = a.mode === 'fly' || !!a.mount || !!a.f?.held; c.tilt = 0; c.hat = null;

    // ---- partners
    if (T.on.pairs) { const ans = pairUp(this, a, mv, g); if (ans) mv = ans; }

    // ---- base layer
    const key = pose;
    if (key !== this.key) {
      if (!fresh && this.key) { this.baseFrom.set(this.base); this.bfade = 0; this.bfadeDur = D.slow || LIB[this.key]?.slow ? T.slowBlendSec : T.poseBlendSec; }
      this.key = key; this.baseT = D.sync ? 0 : this.life.rand() * 10; c.since = 0;
    }
    c.since = (c.since || 0) + dt;
    this.baseT += dt * (D.rate ? D.rate(c) : 1);
    const bt = D.sync ? (g?.time ?? L.t) : this.baseT;
    c.beat = beats(this, g, dt, fresh); c.bps = tempoOf(g);
    c.shown = null; c.feetFree = false; c.floorW = 0; c.legsW = 0;

    // gait
    const canWalk = T.on.gait && (D.walk || D.gait) && !a.mount;
    let sp = L.speed, G0 = GAITS[D.gait || D.walk] || GAITS.walk;
    if (D.gait && sp < 0.1) sp = (NOMINAL[D.gait] || 1.8) * Math.max(B.leg, B.H * 0.4);
    let want = canWalk && sp > B.leg * T.moveStartFrac && !L.inAir ? 1 : 0;
    const stepping = T.on.steps && canWalk && !D.gait && a.mode === 'ground' && lod < 2;
    if (stepping) {
      const told = (a.speed || 0) / (L.sc || 1);
      if (!want && told > B.leg * T.moveStartFrac && !L.inAir) { want = 1; sp = Math.max(sp, told); }
      want = this.steps.sense(dt, L, a, this.gait, want, fresh) ? 1 : 0;
    }
    if (this.moving < 0.05 || fresh) this.gait.mood = D.free && (a.faceW ?? 1) > 0.5 ? MOOD_GAIT[a.face] || null : null;
    // Turning on the spot takes a few steps.
    if (canWalk && !want && !fresh && !stepping) {
      this.turnAcc = Math.abs(L.turn) > 1.2 ? this.turnAcc + Math.abs(L.turn) * dt : damp(this.turnAcc, 0, 3, dt);
      if (this.turnAcc > T.turnStepRad) { this.stepping = 0.35; this.turnAcc = 0; }
    }
    this.stepping -= dt;
    const shuffle = !want && this.stepping > 0 && canWalk;
    this.moving = fresh ? want : damp(this.moving, want || (shuffle ? 0.6 : 0), want ? T.moveBlendRate * 1.3 : stepping ? T.stopBlendRate : T.moveBlendRate, dt);
    c.moving = this.moving;

    P.rest(); c.layer = 'base';
    if (D.kind === 'loop') sample(D, P, bt, 0, c); else idle(P, bt, c);
    const baseOver = c.over, baseOverW = c.overW; c.over = null; c.overW = 1;

    if (this.moving > 0.01 && canWalk) {
      const gs = shuffle ? B.leg * 0.8 : Math.max(sp, this.gait.v * (1 - this.moving) * 0.5);
      if (stepping && !want) this.gait.advance(dt * 0.3, damp(this.gait.v, 0, 8, dt), G0);
      else this.gait.advance(dt, want || shuffle ? gs : damp(this.gait.v, 0, 6, dt), G0);
      if (shuffle) this.gait.sweep = 0;
      const Q = this.Q; Q.rest();
      const upper = D.upper;
      this.gait.apply(Q, shuffle ? 0 : L.dx, shuffle ? 1 : L.dz, G0, !upper);
      if (upper) {
        // Keep the pose's arms and add its lean to the walk.
        const keepB = Q.v[C.bend];
        mixUpper(Q.v, Q.v, P.v, 1);
        Q.v[C.bend] = P.v[C.bend] + keepB * 0.5;
        for (const n of UPPER_FIX) Q.v[C[n]] = P.v[C[n]];
      } else D.moving?.(Q, bt, c);
      mix(P.v, P.v, Q.v, smooth(this.moving));
    } else if (!canWalk) this.moving = 0;
    c.run = this.gait.run * this.moving;

    // in the air
    if (L.air > 0.01 && canWalk) { const Q = this.Q; Q.rest(); air(Q, L.t, c, a.vel?.[1] || 0); if (D.upper) mixUpper(Q.v, Q.v, P.v, 1); mix(P.v, P.v, Q.v, L.air); }

    // bearing, fidgets, props
    const free = !!D.free;
    if (free || D.bear) { const k = 1 - this.moving * 0.5; P.v[C.bend] += L.bear[0] * k; P.v[C.nod] += L.bear[1] * k; P.v[C.shL] += L.bear[2] * k; P.v[C.shR] += L.bear[2] * k; }
    this.fidgets(dt, P, free && !want && !mv && !a.line && !(L.hearing && L.addressed) && lod === 0);
    if (T.on.props && (D.free || D.props)) {
      if (c.prop) holdProp(P, -1, c.prop, c, this.moving);
      if (c.propL) holdProp(P, 1, c.propL, c, this.moving);
    }
    if (this.bfade < 1) { this.bfade = Math.min(1, this.bfade + dt / this.bfadeDur); mix(P.v, this.baseFrom, P.v, ease(this.bfade), true); }
    this.base.set(P.v);

    // ---- speech
    const talkable = c.pair ? 0 : D.talk ?? (free ? 1 : 0);
    this.talkW = L.talk; this.act.took[0] = this.act.took[1] = 0;
    if (T.on.talk && (lod < 2 || L.talk > 0.01) && (this.act.busy() || a.line || L.hearing)) this.act.apply(dt, P, talkable, c.pair ? QUIET : D, fresh);

    // ---- one-shot
    if (mv && (mv.seq === this.cut || (LIB[mv.name] && !LIB[mv.name].soft && cutShort(a, mv, g)))) { this.cut = mv.seq; mv = null; }
    let over = baseOver, overW = baseOverW;
    const M = mv && LIB[mv.name];
    const seq = M ? mv.seq : -1;
    if (seq !== this.seq || (M && mv.name !== this.mname)) {
      if (!fresh) {
        this.from.set(this.out); this.fade = 0;
        this.fadeDur = M ? clamp(mv.fade ?? 0.15, 0.03, T.moveInMaxSec) * (M.strike ? 0.6 : 1) : (LIB[this.mname]?.out ?? T.moveOutSec);
        if (M && M.strike) this.fadeDur = Math.min(this.fadeDur, T.attackInSec);
        this.turnIn = !!M && M.strike && T.on.brawl;
        // Dropped out of a dip, the body keeps falling from where it hung.
        if (M && M.down && M.show && T.on.perform && this.from[C.pitch] < -0.4) this.fadeDur = T.dropBlendSec;
        // Keyed moves that start from the pose underneath need no fade of their own.
        if (M && this.seq === -1 && M.kind === 'keys' && !M.K[0].fn && mv.t < 0.05) this.fade = 1;
      }
      if (M) { c.n = (c.n || 0) + 1; c.flip = this.life.rand() < 0.5; c.wasDown = this.wasDown; c.front = this.wasFront; c.lifted = false; c.tilt0 = fresh ? 0 : this.from[C.pitch]; }
      this.seq = seq; this.mname = M ? mv.name : '';
    }
    if (M && !c.lifted) c.lifted = L.inAir || a.grounded === false || (a.mode === 'fixed' && (Math.abs(L.vy) > B.H * 0.4 || L.raw > B.H * 1.5)) || (a.f?.act?.kind === 'leap');
    this.full = 0;
    if (M) {
      const u = this.phase(mv, M);
      c.u = u; c.mv = mv; c.layer = 'move'; c.dur = mv.dur / (mv.speed || 1);
      const Q = this.Q;
      // Captured gestures carry through the legs of someone standing at ease.
      if (c.wholeN !== c.n) { c.wholeN = c.n; c.whole = !!M.grounded && T.on.perform && T.on.mocap && !!(D.free || D.bear) && this.moving < 0.3 && L.air < 0.1 && !a.mount && !c.carrying; c.wholeW = 1; }
      const whole = c.whole;
      const upper = (mv.upper && !M.full && !whole) || (D.lock && !M.force) || (this.moving > 0.5 && M.soft) || (L.air > 0.5 && M.soft);
      c.upper = !!upper;
      if (upper || M.kind !== 'loop' && !M.abs) Q.copy(P); else Q.rest();
      if (M.abs && upper) { Q.rest(); }
      c.feetFree = false;
      sample(M, Q, M.kind === 'loop' ? L.t : mv.t, u, c);
      let w = 1;
      if (M.kind !== 'keys' || M.K[0].fn) {
        const real = mv.dur / (mv.speed || 1), tin = Math.min(0.3, (M.in ?? 0.12) / real), tout = Math.min(0.35, (M.out ?? 0.2) / real);
        if (M.kind === 'once' && M.env !== false) w = ease(u / tin) * (mv.hold || mv.loop ? 1 : 1 - ease((u - (1 - tout)) / tout));
        if (M.kind === 'loop' && !mv.loop && !mv.hold) w = ease(u / tin) * (1 - ease((u - (1 - tout)) / tout));
      }
      if (upper) {
        mixUpper(P.v, P.v, Q.v, w);
        // A little of the lower body's effort still shows.
        if (!D.lock && !M.soft) P.v[C.hy] += (Q.v[C.hy] - this.base[C.hy]) * 0.3 * w;
      } else if (whole && mv.upper) {
        mixUpper(P.v, P.v, Q.v, w);
        if (this.moving > 0.3 || L.air > 0.1 || D.lock) c.wholeW = Math.max(0, c.wholeW - dt * 6);
        const lw = w * c.legsW * c.wholeW;
        for (let i = 0; i < SIZE; i++) if (LOWER[i]) P.v[i] += (Q.v[i] - P.v[i]) * lw;
        this.full = lw > 0.01 ? 0.5 : 0;
      } else { mix(P.v, P.v, Q.v, w); this.full = w; }
      if (c.over) { over = c.over; overW = c.overW * (M.kind === 'keys' ? Math.min(1, u * 8, mv.hold ? 1 : (1 - u) * 6) : w); }
      else if (M.face) { over = M.face; overW = (M.faceW ?? 0.9) * (M.kind === 'keys' ? clamp(Math.min(u * 8, mv.hold ? 1 : (1 - u) * 5)) : w); }
      this.wasDown = !!M.down && u > 0.4; this.wasFront = !!M.front;
    } else { this.wasDown = !!D.down; this.wasFront = !!D.front; c.mv = null; if (!D.down && this.fade >= 1) c.lain = null; }
    if (!over && D.face) { over = D.face; overW = D.faceW ?? 0.8; }

    // Arms stay on whatever they hold.
    const overhead = g?.play?.held && a === g.player;
    const load = overhead ? 2 : c.carrying && !(D === LIB.carry || D === LIB.carry_person || M === LIB.carry || M === LIB.carry_person) ? 1 : 0;
    if (load) this.loadKind = load;
    this.liftW = fresh ? +!!load : damp(this.liftW, load ? 1 : 0, 12, dt);
    if (this.liftW > 0.01) {
      const R = this.R; R.copy(P);
      if (this.loadKind === 2) { R.arms(0.25, 0.92, 0.15); R.elbows(1, 0, 0); R.aims(0, 0.5, 1, 0, 1, 0); R.grips(0.7); R.spine(-0.1); }
      else { const k = c.carrying; c.carrying ||= B.H * 0.1; LIB.carry_person.fn(R, L.t, c); c.carrying = k; }
      mixUpper(P.v, P.v, R.v, this.liftW * (M && this.loadKind === 1 ? 0.6 : 1));
    }

    // held things keep the fist closed
    if (c.prop) P.grip(-1, Math.max(P.v[armAt(-1) + A.curl], firm(c.prop)));
    if (c.propL) P.grip(1, Math.max(P.v[armAt(1) + A.curl], firm(c.propL)));

    // Chaining into a strike that faces another way takes a moment longer.
    if (this.turnIn) { this.turnIn = false; const d = Math.abs(angle(P.v[C.yaw] - this.from[C.yaw])); if (d > 0.6) this.fadeDur = Math.max(this.fadeDur, Math.min(0.12, d / 14)); }
    this.brawl.begin(dt, a, g, M || null, mv, fresh);
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeDur); mix(P.v, this.from, P.v, ease(this.fade), true); }
    this.out.set(P.v);

    // ---- additive life on top of the blended pose
    const v = P.v;
    if (canWalk || D.walk) {
      if (T.on.lean) {
        const k = this.moving * (1 - this.full);
        v[C.bend] += clamp(L.accel * T.leanPerAccel, -T.maxLeanRad, T.maxLeanRad) * (1 - this.full) * (D.lock ? 0 : 1);
        const bank = clamp(L.turn * T.turnLeanPerRadps * clamp(L.speed / (B.leg * 4)), -T.maxTurnLeanRad, T.maxTurnLeanRad) * k;
        v[C.roll] += bank * 0.6; v[C.lean] += bank * 0.5; v[C.turn] += clamp(L.turn * 0.08, -0.4, 0.4) * k;
      }
      if (Math.abs(L.land) > 0.002 && !c.floorW) { v[C.hy] -= L.land * T.landSquashFrac * B.leg * 2.2; v[C.bend] += L.land * 0.3; }
    }
    if (T.on.brawl) this.brawl.apply(dt, v, a, fresh);
    if (stepping) {
      const free = 1 - this.full;
      if (T.on.lean) this.steps.overlay(v, free * (1 - L.air), !D.upper);
      const grounded = v[C.plant] > 0.9 && free > 0.99 && L.air < 0.05 && this.bfade > 0.5 && !L.inAir && v[LEG0 + G.free] < 0.01 && v[LEG0 + LEGN + G.free] < 0.01;
      // Bodies told to walk without travelling have nothing to plant on.
      this.tread = want && L.raw < L.speed * 0.3 ? (this.tread || 0) + dt : 0;
      const real = this.tread < 0.25;
      this.steps.plant(dt, v, this.fig.root.position, a.yaw, L.sc || 1, this.gait, !grounded || !real ? null : want ? 'walk' : D.steps === false || (c.feetFree && !M) ? null : 'stand', fresh);
    } else if (this.steps.on) this.steps.plant(dt, v, null, 0, 1, null, null, fresh);
    if (T.on.ground && lod === 0 && a.mode === 'ground' && !a.mount && ctx.ground && v[C.plant] > 0.5) this.ground(dt, v, a, ctx, fresh);

    // ---- attention
    const lw = clamp(v[C.look]) * (1 - (M && mv.upper && M.grounded ? 0 : this.full * 0.7)) * (lod > 1 ? 0 : 1);
    L.attend(dt, a, g, this.eyeL, lw);
    const share = T.gazeChestShare * (D.lock ? 0.5 : 1);
    v[C.twist] += L.lookYaw * share;

    // tail
    if (B.tails.length) { v[C.tail] += sin(L.t * 1.7 + c.seed) * 0.25 + sin(this.gait.ph * TAU) * 0.2 * this.moving - clamp(L.turn * 0.08, -0.5, 0.5); v[C.tailUp] += this.moving * 0.2; }

    const so = (this.so ||= {}); so.lookYaw = L.lookYaw * (1 - share); so.lookPitch = L.lookPitch; so.fingers = lod === 0 && !this.coarse;
    // Bodies on the floor stay above it.
    const fw = a.mount || a.mode === 'fly' || lod > 1 ? 0 : c.floorW;
    this.floorW = fresh || fw >= this.floorW ? fw : damp(this.floorW, fw, 8, dt);
    so.floor = this.floorW > 0.02 ? 0 : null; so.floorW = this.floorW;
    c.ctx = ctx;
    if (T.on.contact && lod < 2) choose(this, D, M, mv, load);
    else { this.touch.begin(null, 0, null); this.touch.hasRaw = false; }
    if (this.touch.active) this.touch.solve(v, so, dt, fresh);
    else { B.solve(v, so); this.proxy.moved(); }
    if (this.brawl.E && lod < 2) this.brawl.finish();

    // squash and stretch, scaled about the feet
    // A body lying down would squash along its length.
    // Only being flattened squashes at full strength.
    if (M || this.fade >= 1) this.pancake = !!M?.pancake;
    const keyed = this.pancake ? v[C.squash] : 0;
    const sq = T.on.squash ? clamp(keyed + (v[C.squash] - keyed + L.land * 0.5 - (L.inAir ? clamp((a.vel?.[1] || 0) * 0.08, -0.3, 0.6) : 0)) * (1 - this.floorW) * T.squashAmt * (this.st.weight < 0.8 ? 1.6 : 1), -0.3, 0.5) : 0;
    const hips = this.fig.bones.hips;
    if (Math.abs(sq) > 1e-3 || this.squashed) {
      this.squashed = Math.abs(sq) > 1e-3; const y = 1 - sq, xz = 1 + sq * 0.5;
      hips.scale.set(xz, y, xz); hips.position.y *= y;
    }

    if (ctx.held) { seatProp(B, -1, ctx.held.hand_r, c.tilt, this.touch); seatProp(B, 1, ctx.held.hand_l, c.tilt, this.touch); }
    if (this.fig.motion?.hat) this.fig.hatOff = c.hat ?? undefined;

    // publish where the eyes are
    L.publish(this.eyeL.copy(B.eyes), this.eyes);
    L.express(dt, a, over, overW, v[C.jaw]);
    L.fresh = false;
  }

  // Progress through a move, warped so its contact lands when gameplay lands the hit.
  phase(mv, M) {
    const u = clamp(mv.t / (mv.dur || 1)), h = M.info?.hits?.[0];
    if (mv.hitAt === undefined || h === undefined) return u;
    const at = clamp(mv.hitAt, 0.05, 0.9), k = h / mv.dur;
    return u < at ? (u / at) * k : k + ((u - at) / (1 - at)) * (1 - k);
  }

  seat(a, D) {
    const B = this.B, s = a.data?.seat;
    if (a.mount) return 0;
    if (s !== undefined && s !== null) return s / (this.life.sc || 1);
    return D.floor ? 0 : Math.min(0.48, B.H * 0.27);
  }
  mountWidth(m) {
    const e = this.reg.get(m), k = (m.size || 1) / (this.life.sc || 1);
    if (e?.width) return e.width * k;
    return m.height * (m.rig === 'quad' ? 0.16 : 0.12) / (this.life.sc || 1);
  }

  ground(dt, v, a, ctx, fresh) {
    const B = this.B, r = this.fig.root.position, s = this.life.sc, cy = Math.cos(a.yaw), sy = Math.sin(a.yaw), max = B.leg * T.groundMaxFrac;
    let low = 0;
    for (let k = 0; k < 2; k++) {
      const o = LEG0 + k * LEGN, x = v[o] * s, z = v[o + 2] * s;
      const wx = r.x + x * cy + z * sy, wz = r.z - x * sy + z * cy;
      const gr = ctx.world?.ground ? ctx.world.ground(wx, r.y, wz, max * s) : { y: ctx.ground(wx, r.y, wz) };
      let d = gr ? (gr.y - r.y) / s : 0;
      d = Math.abs(d) > max * 1.5 ? 0 : clamp(d, -max, max);
      this.gOff[k] = fresh ? d : damp(this.gOff[k], d, T.groundRate, dt);
      v[o + 1] += this.gOff[k] * (1 - v[o + G.free]);
      low = Math.min(low, this.gOff[k]);
    }
    v[C.hy] += low * 0.8;
  }

  fidgets(dt, P, ok) {
    if (!T.on.fidget) return;
    const L = this.life;
    if (!ok) { this.fidgetT = 0; if (this.fidget) { this.fidgetW = damp(this.fidgetW, 0, 12, dt); if (this.fidgetW < 0.02) this.fidget = null; } }
    else if (!this.fidget) {
      this.fidgetT += dt;
      if (this.fidgetT > this.nextFidget) {
        const n = L.rand.pick(this.st.fidgets); this.fidget = FIDGETS[n] || FIDGETS.look; this.fu = 0;
        const k = FIDGET_CLIP[n] || n; this.fclip = (this.st.fem && clip(`fg_${k}_f`)) || clip(`fg_${k}`); this.fidgetW = 1; this.fidgetT = 0; this.nextFidget = L.rand.range(...T.fidgetAfterSec); this.c.fs = L.rand() < 0.5 ? 1 : -1; }
    }
    if (!this.fidget) return;
    const fc = this.fclip, dur = fc ? clamp(fc.dur, 2.5, 4.5) : T.fidgetSec;
    this.fu += dt / dur; if (this.fu >= 1) { this.fidget = null; return; }
    const w = ease(this.fu / 0.25) * (1 - ease((this.fu - 0.7) / 0.3)) * this.fidgetW;
    this.R.copy(P);
    if (fc) {
      const t = this.fu * fc.dur, busy = this.c.prop || this.c.propL;
      FID.mask = this.c.prop ? MASK.noR : this.c.propL ? MASK.noL : MASK.upper;
      play(this.R, fc, t, 1, FID); layer(this.R, fc, t, 0.8, FID_L);
      if (this.fidget === FIDGETS.yawn) this.R.jaw(0.7);
      if (busy && this.c.prop && this.c.propL) return;
    } else this.fidget(this.R, this.fu, this.c);
    mix(P.v, P.v, this.R.v, w);
  }
}
const QUIET = { still: true };
const FIDGET_CLIP = { claws: 'nails', fuss: 'dust' }, FID = { upper: true, neck: 0.8 }, FID_L = { arms: 0, lower: true };
const MOOD_GAIT = { sad: 'sad', grief: 'sad', cry: 'sad', angry: 'angry', rage: 'angry', grin: 'happy', laugh: 'happy' };
const firm = id => (/^(tray|palm|read)$/.test(gripOf(id)) ? 0.2 : 0.75);
const UPPER_FIX = ['shL', 'shR', 'fwdL', 'fwdR'];
