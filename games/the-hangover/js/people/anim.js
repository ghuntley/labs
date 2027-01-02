// Drives one body: locomotion, held poses, talk, one-off actions, gaze, held things, reach and grounding.
import { B, NT, SIDE, NF, Pose, Rig, clamp, mix, smooth, damp, wrap, rng, wobble, qrot, qinvrot, qeuler, qmul, qlerp, qaxis, qfrom } from './rig.js';
import { Poser, GRIP, ease } from './poser.js';
import { ACTS, MANNER, TALK, FIDGETS, holdOf, phoneUp, toMouth, bothHands } from './acting.js';
import * as Seat from './seated.js';
import { HITS, clipOf } from './clips.js';
import { FEEL } from './tuning.js';

const mask = f => Float32Array.from({ length: NT }, (_, i) => f(i));
const UPPER = mask(i => (i === 0 || i >= B.thighL ? 0 : i === B.spine ? 0.4 : i === B.chest ? 0.75 : 1));
const ARMS = mask(i => (i >= B.shoulderL && i < B.thighL ? 1 : i === B.upperChest ? 0.5 : i === B.chest ? 0.3 : 0));

const v = new Float32Array(3), v2 = new Float32Array(3), v3 = new Float32Array(3), q = new Float32Array(4), q2 = new Float32Array(4);

export class Animator {
  constructor(lib, frame, o = {}) {
    this.lib = lib; this.F = frame; this.rig = new Rig(frame); this.c = new Poser(this.rig);
    this.fem = !!o.fem; this.who = o.who || 'man'; this.r = rng(o.seed ?? 1); this.seed = this.r() * 100;
    this.m = { ...MANNER.base, ...(this.fem ? MANNER.f : {}), ...(MANNER[o.build] || {}), ...(MANNER[this.who] || {}), ...((typeof o.manner === 'string' ? MANNER[o.manner] : o.manner) || {}) };
    this.pick = Math.floor(this.r() * 997);
    this.A = new Pose(); this.Bp = new Pose(); this.C = new Pose(); this.out = new Pose(); this.from = new Pose(); this.actPose = new Pose(); this.lastAct = new Pose();
    this.gaits = (this.m.gaits || MANNER.base.gaits).map(([n, at]) => ({ c: lib.get(n, this.fem), at })).filter(g => g.c);
    this.idle = this.choose(this.m.idle); this.glasses = !!o.glasses;
    this.t = this.r() * 20; this.face = null; this.faceW = 0; this.eyeYaw = 0; this.eyePitch = 0;
    this.sway = [0, 0, 0]; this.swayV = [0, 0, 0]; this.prevHead = null;
    this.footY = [0, 0]; this.reachW = [0, 0]; this.reachP = [[0, 0, 0], [0, 0, 0]]; this.holdW = [0, 0]; this.held = [null, null];
    this.around = null; this.plan = null; this.planKey = ''; this.used = [0, 0]; this.keep = [0, 0];
    this.detail = 2; this.prop = null; this.propW = 0; this.partner = 0; this.actLook = 1; this.actBusy = 0;
    this.reset();
  }
  choose(s) { return Array.isArray(s) ? s[this.pick % s.length] : s; }
  reset() {
    this.snap = true; this.fade = 1; this.key = ''; this.act = null; this.actW = 0; this.outW = 0;
    this.speed = 0; this.moveW = 0; this.phase = this.r(); this.talkW = 0; this.talkHold = 0; this.talkClip = null; this.talkT = 0;
    this.yaw = 0; this.pitch = 0; this.lookW = 0; this.lean = 0; this.bank = 0; this.prev = null; this.turnRate = 0; this.dirA = 0; this.back = false;
    this.idleT = 0; this.fidget = null; this.nextFidget = FEEL.fidgetAfterSec + this.r() * FEEL.fidgetGapSec; this.shift = 0; this.shiftTo = 0; this.shiftT = 2 + this.r() * 5;
    this.stateT = 0; this.prevHead = null; this.sway.fill(0); this.swayV.fill(0); this.lying = null; this.beatT = 9; this.latch = null; this.babyW = 0; this.phoneW = 0; this.crab = 0;
    this.plan = null; this.planKey = '';
    this.holdW[0] = this.holdW[1] = 0; this.reachW[0] = this.reachW[1] = 0; this.footY[0] = this.footY[1] = 0; this.drop = 0;
  }

  // ------------------------------------------------------------ sampling
  // Captured clip into pose, root in metres.
  sample(name, t, pose, loop) {
    const c = typeof name === 'string' ? this.lib.get(name, this.fem) || this.lib.get('idle') : name;
    this.lib.sample(c, t, pose, loop);
    const h = this.F.hip; pose.p[0] *= h; pose.p[1] *= h; pose.p[2] *= h;
    return c;
  }
  def(name) { return ACTS[name] || ACTS.idle; }

  // Builds the pose of a clip definition on the rig.
  build(d, name, t, u, a, layer) {
    const c = this.c, r = this.rig, P = this.C;
    c.reset(); c.t = t; c.u = u; c.a = a; c.anim = this; c.seat = a.seat ?? (d.kind === 'lie' ? 0.5 : d.kind === 'sit' ? 0.45 : 0); c.m = this.m; c.seed = this.seed; c.layer = layer;
    c.sec = clipOf(name)?.sec || 1; c.hitAt = HITS[name] ? HITS[name] / c.sec : 0.5; c.name = name; c.partner = this.partner; c.kind = layer ? this.kind : d.kind || 'stand';
    c.hand = a.hands?.L && !a.hands?.R ? 0 : 1; c.item = a.hands?.R || a.hands?.L || null; c.loop = !this.inAct || !!this.act?.loop;
    c.other = a.hands?.R && !a.hands?.L ? 0 : 1; // the hand free to gesture
    c.look = d.look ?? 1;
    if ((layer || d.over) && !d.src) { r.set(this.out); if (d.over) c.kind = this.kind; }
    else {
      let src = d.src || this.idle; if (typeof src === 'function') src = src(this); src = this.choose(src);
      const cl = this.lib.get(src, this.fem) || this.lib.get('idle');
      let ct;
      if (d.once || !cl.l) { const [t0, t1] = d.span || [0, cl.d]; ct = mix(t0, t1, d.warp ? d.warp(u, c) : u); }
      else ct = t * (d.rate || 1) + (d.at || 0) + (d.sync ? 0 : this.seed);
      this.sample(cl, ct, P, d.once ? false : undefined);
      if (d.mirror) P.mirror();
      if (d.kind === 'sit') this.seat(P, cl, c.seat, d);
      if (layer) { // keep the lower body and lay the clip's upper body over it
        const keep = this.Bp.copy(this.out); keep.blend(P, 1, d.mask === 'arms' ? ARMS : UPPER); P.copy(keep);
      }
      r.set(P);
      if (d.kind === 'sit') this.seatLegs(c.seat, d, src);
    }
    if (d.fn) { d.fn(c, t, u); c.settle(); }
    if (d.hands && !layer) this.sitHands(d, name, t, a);
    if (d.face) c.emote(d.face, d.faceW ?? 0.8);
    if (d.busy) c.busy |= d.busy;
  }

  // Seated: pelvis on the seat, eyes near where the camera expects them.
  seat(P, cl, seat, d) {
    const F = this.F, k = F.k, torso = F.eye[1] - F.hip;
    // hips ride a hand above the cushion; split the difference with the framing height
    const phys = seat + 0.1 * k, want = seat + 0.78 * k - torso * 0.96;
    P.p[1] += clamp(mix(phys, want, 0.5), seat + 0.07 * k, seat + 0.15 * k) + (d.slouch || 0) * k - this.lib.meanY(cl) * F.hip;
    P.p[2] += -0.06 * k + (d.dz || 0) * k;
  }
  seatLegs(seat, d, src) {
    const r = this.rig, F = this.F, k = F.k;
    for (let s = 0; s < 2; s++) {
      const S = SIDE[s], f = S.foot * 3; let x = r.wp[f], y = r.wp[f + 1], z = r.wp[f + 2];
      if (d.car) { x = S.sg * 0.14 * k; y = F.ankle + 0.02; z = 0.62 * k; r.reachLeg(s, x, y, z, S.sg * 0.2, 1, 0.3); qeuler(q, 0, -0.5, 0, 0); r.setWorld(S.foot, q); continue; }
      const floor = F.ankle;
      if (seat > 0.55 * k) { y = Math.max(floor, r.wp[1] - F.shin - 0.06 * k); z = Math.min(z, r.wp[2] + F.thigh * 0.85); } // high stool: feet on the rung
      else y = floor;
      if (d.hands && src === 'sitRelax') { // legs stretched out and apart, so that there is a lap
        const out = (this.fem ? 0.13 : 0.19) * k + Math.max(0, F.waist - 0.2 * k);
        z = r.wp[2] + F.thigh + (seat > 0.55 * k ? 0 : (d.hands === 'slump' ? 0.16 : 0.1) * k) + (s ? 0.05 * k : 0);
        r.reachLeg(s, S.sg * out, y, z, S.sg * 0.35, 1, 0.4); qeuler(q, 0, 0, S.sg * 0.2, 0); r.setWorld(S.foot, q); continue;
      }
      r.nudge(s, true, x, y, z);
    }
  }

  // ------------------------------------------------------------ seated hands
  // What is in front of this seat. `around` looks at the scenery; without it a table is assumed where the pose expects one.
  sitPlan(d, name, a) {
    const c = this.c, p = a.pos || [0, 0, 0], style = d.hands, host = a.ride?.host;
    const wheel = style === 'wheel' ? this.around?.wheel?.(a) || null : null;
    const key = host ? `${name}|${c.seat}|${host.uid ?? host.id}|${!!wheel}` : `${name}|${c.seat}|${p[0].toFixed(2)}|${p[1].toFixed(2)}|${p[2].toFixed(2)}|${(a.heading || 0).toFixed(2)}|${a.hands?.R || ''}${a.hands?.L || ''}`;
    const looks = style === 'table' || style === 'eat' || style === 'keys' || style === 'talk';
    // furniture that arrives late gets a second look
    let again = false;
    if (key === this.planKey && this.lookAgain && this.t >= this.lookAgain) { this.lookAgain = 0; const t = this.around.table(a, c.seat, style === 'keys'); again = !!t || (this.blind && t !== undefined); }
    if (key !== this.planKey || !this.plan || again) {
      let table = null; this.lookAgain = 0; this.blind = false;
      if (looks) {
        table = this.around?.table && !host ? this.around.table(a, c.seat, style === 'keys') : undefined;
        if (this.around?.table && !host && table === undefined) { this.blind = true; this.lookAgain = this.t; }
        else if (table === null && !again) this.lookAgain = this.t + 1.5;
        if (style === 'keys') table ||= { y: Math.max(0.72, c.seat + 0.22), edge: [0.36 * this.F.k, 0.36 * this.F.k], guess: true };
        else if (table === undefined && style !== 'talk') table = Seat.guessTable(c.seat, this.F.k);
      }
      if (this.plan && this.planKey.startsWith(name + '|') && !this.snap && this.fade >= 1) this.crossfade(FEEL.poseBlendSec);
      this.plan = Seat.plan(c, style, table, wheel); this.planKey = key;
    }
    const W = this.plan.wheel;
    if (W) { if (wheel) Object.assign(W, wheel); else W.turn = clamp(host?.steer || 0, -1, 1) * 0.9; W.turn += wobble(this.t * 0.5, this.seed) * 0.04; }
    return this.plan;
  }
  sitHands(d, name, t, a) {
    const c = this.c, P = this.sitPlan(d, name, a);
    Seat.settleIn(c, P);
    this.chat = d.chat ?? this.talkW * (this.talkK || 0.8) * (d.talk ?? 1);
    this.placeHands(P, t, a, 1, 1);
    // hands on a table or wheel stay there with what they hold
    for (let s = 0; s < 2; s++) {
      const id = a.hands?.[SIDE[s].s];
      if (P.on[s] && !(id && !P.wheel && (holdOf(id).both || (id === 'phone' && (this.phoneHold > 0 || this.ctx?.g?.line?.phone))))) c.busy |= 1 << s;
    }
  }
  placeHands(P, t, a, w0, w1) {
    const c = this.c;
    if (P.style === 'eat') return Seat.bite(c, P, t, toMouth, w0, w1);
    if (P.style === 'keys') return Seat.keysPlay(c, P, t, w0, w1);
    if (P.wheel) { Seat.rest(c, 0, P, w0); Seat.rest(c, 1, P, w1); return; }
    const lead = a.hands?.[SIDE[P.lead].s] ? 1 - P.lead : P.lead, keep = P.lead; P.lead = lead;
    for (let s = 0; s < 2; s++) {
      const id = a.hands?.[SIDE[s].s], w = s ? w1 : w0;
      if (id && P.on[s]) { if (w > 0.001) Seat.holdOnTable(c, s, P, holdOf(id), w); } else Seat.gesture(c, s, P, id ? 0 : this.chat, this.t, this.energy || 0, w);
    }
    P.lead = keep;
  }

  // ------------------------------------------------------------ frame
  update(dt, a, ctx = {}) {
    const r = this.rig, c = this.c, F = this.F, snap = this.snap;
    dt = Math.min(dt, 0.1); this.t += dt; this.stateT += dt;
    this.track(dt, a);

    // ---- what the body is doing
    let name = a.pose || 'idle'; if (!ACTS[name]) name = 'idle';
    this.ctx = ctx; this.inAct = false;
    let gait = a.gait || '';
    if (!gait && ctx.g && ctx.g.me === a && ctx.g.gaitLimit === 'sneak') gait = 'sneak';
    let d = this.def(name);
    if (d.gait) { gait = gait || name; name = d.still || 'idle'; d = this.def(name); }
    if (name === 'idle' && gait) { const st = ACTS[gait]?.still; if (st) { name = st; d = this.def(name); } }
    const kind = d.kind || 'stand', upright = kind === 'stand' || kind === 'low';
    const key = name + (a.seat ?? '');
    if (key !== this.key) {
      if (!snap && this.key) this.crossfade(d.blend || FEEL.poseBlendSec);
      this.key = key; this.stateT = 0; this.idleT = 0;
    }
    this.kind = kind;

    // ---- base
    const canMove = upright && !a.fixed;
    const moving = canMove && this.speed > FEEL.moveMinMps;
    const stepping = canMove && !moving && Math.abs(this.turnRate) > FEEL.turnStepRadPerSec && kind === 'stand';
    const mw = moving ? 1 : stepping ? 0.45 : 0;
    this.moveW = snap ? mw : damp(this.moveW, mw, mw > this.moveW ? FEEL.moveInPerSec : FEEL.moveOutPerSec, dt);
    if (this.moveW < 0.002) this.moveW = 0;

    // speech
    const line = a.line;
    if (line) { if (this.talkHold <= 0 || (line !== this.line && this.talkFor !== talkStyle(line))) { this.talkFor = talkStyle(line); this.talkClip = this.choose(this.m.talk?.[this.talkFor] || TALK[this.talkFor]); if (this.talkW < 0.05) this.talkT = this.r() * 6; } this.talkHold = FEEL.talkHoldSec; this.talkK = clamp(0.55 + 0.18 * (line.power || 2), 0.5, 1) * (this.m.chat ?? 1); }
    else this.talkHold -= dt;
    this.line = line;
    const chatty = FEEL.on.talk && (d.talk ?? (name === 'idle' || name === 'sit')) && !a.marks?.cuffs;
    this.talkW = snap ? (line && chatty ? 1 : 0) : damp(this.talkW, this.talkHold > 0 && chatty ? 1 : 0, this.talkHold > 0 ? FEEL.talkInPerSec : FEEL.talkOutPerSec, dt);
    this.talkT += dt;

    if (this.itemAt) this.itemAt.w = 0;
    let busy = 0, look = 1; this.face = null; this.faceW = 0; this.prop = null; this.propW = 0; this.air = false;
    if (this.moveW < 0.999) {
      this.build(d, name, this.stateT, (this.stateT / (clipOf(name)?.sec || 2)) % 1, a, null);
      busy = c.busy; look = c.look; this.takeFace(1); this.air = c.air;
      r.get(this.out);
      if (this.talkW > 0.01 && this.talkClip) {
        this.sample(this.talkClip, this.talkT, this.A, true);
        const w = this.talkW * this.talkK * (d.talk ?? 1);
        if (kind === 'sit') { if (!d.hands) this.out.blend(this.A, w * 0.8, ARMS); } else { this.out.blend(this.A, w, UPPER); }
      }
    }
    if (this.moveW > 0) {
      this.locomote(dt, gait, a, stepping && !moving);
      if (this.moveW >= 0.999) this.out.copy(this.A); else this.out.blend(this.A, this.moveW);
      // a pose that occupies the arms keeps them while walking
      if (d.carry || (d.walkKeep && this.moveW > 0)) {
        r.set(this.out);
        c.reset(); c.t = this.stateT; c.a = a; c.anim = this; c.m = this.m; c.seed = this.seed; c.w = this.moveW; c.hand = a.hands?.L && !a.hands?.R ? 0 : 1; c.other = a.hands?.R && !a.hands?.L ? 0 : 1; c.item = a.hands?.R || a.hands?.L || null; c.moving = true; c.name = name; c.loop = true; c.kind = kind; c.phase = this.phase;
        (d.carry || d.fn)(c, this.stateT, 0); c.planted = false;
        busy |= c.busy; look = Math.min(look, c.look); this.takeFace(1); r.get(this.out);
      } else if (this.moveW > 0.5) { busy = 0; look = 0.7; }
      if (this.talkW > 0.01 && this.talkClip && !busy) { this.sample(this.talkClip, this.talkT, this.Bp, true); this.out.blend(this.Bp, this.talkW * 0.5 * this.moveW, ARMS); }
    }
    if (kind === 'lie' || d.down) this.lying = d.front ? 'front' : 'back'; else if (!a.act && this.stateT > 0.5) this.lying = null;

    // ---- idle business
    if (FEEL.on.fidget && name === 'idle' && this.detail > 0 && !a.act && !line && this.moveW === 0 && !a.hands?.R && !a.hands?.L && !a.marks?.cuffs && !a.marks?.carrier) {
      this.idleT += dt;
      if (!this.fidget && this.idleT > this.nextFidget) { const f = FIDGETS[Math.floor(this.r() * FIDGETS.length)]; this.fidget = { name: f, t: 0, sec: clipOf(f)?.sec || 2 }; }
    } else { this.idleT = 0; if (this.fidget) this.fidget.cut = true; }
    if (this.fidget) {
      const f = this.fidget; f.t += dt; f.w = f.cut ? (f.w ?? 1) - dt * 4 : 1;
      if (f.t >= f.sec || f.w <= 0) { this.fidget = null; this.idleT = 0; this.nextFidget = FEEL.fidgetGapSec * (0.6 + this.r()); }
      else {
        const u = f.t / f.sec, w = smooth(0, 0.2, u) * (1 - smooth(0.75, 1, u)) * f.w * 0.85;
        this.inAct = true; this.build(ACTS[f.name], f.name, f.t, u, a, f); this.inAct = false;
        r.get(this.actPose); this.out.blend(this.actPose, w, UPPER_FULL); look = Math.min(look, 1 - w * 0.7);
      }
    }

    // ---- one-off action
    this.actLayer(dt, a, kind, upright);
    busy |= this.actBusy; look = Math.min(look, this.actLook);

    // ---- crossfade
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeSec);
      const w = ease(this.fade); this.C.copy(this.out); this.out.copy(this.from).blend(this.C, w);
    }

    r.set(this.out);
    c.reset(); c.a = a; c.anim = this; c.m = this.m; c.t = this.t; c.seed = this.seed; c.busy = busy; c.seat = a.seat ?? 0.45; c.hand = 1;

    // ---- life
    const full = this.fullW || 0, free = 1 - full;
    if (this.detail > 0 || this.near) this.live(dt, a, kind, free, d);
    this.carry(dt, a, kind, free);
    if (a.marks?.cuffs && !d.cuffed && !this.actCuffed && kind !== 'lie' && full < 0.5) { ACTS.cuffed.carry(c, this.t, 0); }
    this.gaze(dt, a, ctx, kind, Math.min(look, this.actLook));
    // turning to look must not drag resting hands off the table
    if (d.hands && this.plan && this.fade >= 1 && !a.marks?.cuffs) {
      for (let s = 0; s < 2; s++) {
        const o = 1 - s, both = this.held[o] && holdOf(this.held[o]).both ? this.holdW[o] : 0;
        this.keep[s] = (1 - this.used[s]) * (1 - full) * (1 - Math.max(this.holdW[s], both)) * (s === 0 ? 1 - this.babyW : 1);
      }
      if (this.keep[0] > 0.01 || this.keep[1] > 0.01) {
        this.placeHands(this.plan, this.stateT, a, this.keep[0], this.keep[1]);
        for (let s = 0; s < 2; s++) { const id = a.hands?.[SIDE[s].s]; if (id) c.grip(s, holdOf(id).g, 1); }
      }
    }
    this.reachFor(dt, a);
    if (FEEL.on.feet && upright && !a.fixed && ctx.ground && this.detail > 0 && !this.air) this.ground(dt, a, ctx);
    this.secondary(dt, a);
    r.finish();
    this.snap = false;
  }
  takeFace(w) { const c = this.c; if (c.face && c.faceW * w > this.faceW) { this.face = c.face; this.faceW = c.faceW * w; } if (c.prop) { this.prop = c.prop; this.propW = c.propW * w; } }
  crossfade(sec) { this.from.copy(this.out); this.fade = 0; this.fadeSec = sec; }

  // Speed and direction from what the actor reports and how it actually moved.
  track(dt, a) {
    const p = a.pos || [0, 0, 0], h = a.heading || 0; let sp = a.speed || 0;
    if (this.prev && dt > 0) {
      const dx = p[0] - this.prev[0], dz = p[2] - this.prev[2], dist = Math.hypot(dx, dz);
      this.turnRate = damp(this.turnRate, wrap(h - this.prev[3]) / dt, 10, dt);
      if (dist > 1e-4 && dist < 1.5) {
        const ang = wrap(Math.atan2(dx, dz) - h); this.dirA = ang;
        if (!sp && !a.ride && !a.fixed && !this.act) sp = Math.min(dist / dt, 6); // gliding
      }
      const acc = (sp - this.speed) / Math.max(dt, 1e-3);
      this.lean = damp(this.lean, clamp(acc * FEEL.leanPerAccel * 0.5, -FEEL.leanMaxRad, FEEL.leanMaxRad), 6, dt);
    } else if (this.prev === null) this.speed = sp;
    if (a.ride) sp = 0;
    this.speed = this.snap ? sp : damp(this.speed, sp, sp > this.speed ? FEEL.speedFollowPerSec * 1.5 : FEEL.speedFollowPerSec, dt);
    if (sp === 0 && this.speed < 0.05) this.speed = 0;
    this.bank = damp(this.bank, clamp(this.turnRate * FEEL.bankPerTurn * Math.min(1, this.speed / 3), -FEEL.bankMaxRad, FEEL.bankMaxRad), 6, dt);
    (this.prev ||= [0, 0, 0, 0]); this.prev[0] = p[0]; this.prev[1] = p[1]; this.prev[2] = p[2]; this.prev[3] = h;
  }

  locomote(dt, gait, a, stepping) {
    const F = this.F, P = this.A, sp = stepping ? 0.5 : Math.max(this.speed, 0.3), G = gait && ACTS[gait]?.gait ? ACTS[gait] : null;
    const back = G?.back || (Math.abs(this.dirA) > 2.2 && this.speed > 0.2);
    let c0, c1 = null, w = 0;
    if (G && G.src && !(G.until && sp > G.until)) c0 = this.lib.get(G.src, this.fem);
    else {
      const g = this.gaits; let i = 0; while (i < g.length - 1 && sp > g[i + 1].at) i++;
      c0 = g[i].c;
      if (i < g.length - 1) { c1 = g[i + 1].c; const a0 = g[i].at, a1 = g[i + 1].at; w = smooth(mix(a0, a1, 0.35), a1, sp); }
    }
    const stride = c => (c.sp * F.hip * c.d) / (c.cy || 1); // metres per cycle
    const len = c1 ? mix(stride(c0), stride(c1), w) : stride(c0), nat = c1 ? mix(c0.cy / c0.d, c1.cy / c1.d, w) : (c0.cy || 1) / c0.d;
    const rate = clamp(sp / len, nat * FEEL.cadenceMin, nat * (G?.max || FEEL.cadenceMax));
    this.phase = (this.phase + (back ? -1 : 1) * rate * dt + 1000) % 1000;
    const at = c => (this.phase / (c.cy || 1)) * c.d;
    this.sample(c0, at(c0), P, true);
    if (c1 && w > 0.01) { this.sample(c1, at(c1), this.Bp, true); P.blend(this.Bp, w); }
    // short steps at low speed
    if (stepping || sp < 0.6) { this.sample(this.idle, this.t, this.Bp, true); P.blend(this.Bp, stepping ? 0.3 : 0.4 * (1 - sp / 0.6)); }
    const r = this.rig, c = this.c; r.set(P);
    // sideways travel turns the hips under the chest
    if (!back && Math.abs(this.dirA) > 0.5 && this.speed > 0.2 && !stepping) this.crab = damp(this.crab || 0, clamp(this.dirA, -1.2, 1.2), 8, dt); else this.crab = damp(this.crab || 0, 0, 8, dt);
    if (Math.abs(this.crab) > 0.01) { r.bend(B.hips, 0, this.crab, 0); r.bend(B.spine, 0, -this.crab * 0.4, 0); r.bend(B.chest, 0, -this.crab * 0.4, 0); }
    if (FEEL.on.lean) { r.bend(B.spine, this.lean + (this.m.lean || 0) * 0.5, 0, -this.bank); }
    if (G?.fn) { c.reset(); c.t = this.t; c.a = a; c.anim = this; c.m = this.m; c.seed = this.seed; c.moving = true; c.phase = this.phase; G.fn(c, this.t, this.phase % 1); c.settle(); this.takeFace(this.moveW); }
    r.get(P);
  }

  actLayer(dt, a, kind, upright) {
    const act = a.act; this.actBusy = 0; this.used[0] = this.used[1] = 0; this.actLook = 1; this.fullW = 0; this.actCuffed = false;
    if (act && (!this.act || this.act.n !== act.n || this.act.clip !== act.clip)) {
      let name = act.clip, d = ACTS[name];
      if (name === 'get_up' && this.lying === 'front') { name = 'get_up_front'; d = ACTS[name]; }
      if (this.act && this.actW > 0.05) this.crossfade(0.15);
      else if (d?.from && this.fade < 1) this.fade = 1; // getting up starts where the body lay
      const info = clipOf(act.clip) || {};
      const quick = d?.quick || HITS[name] != null || /^hit|startle|recoil|dodge|duck|zap/.test(name);
      const upper = !d?.full && (act.upper || !upright || (kind === 'low' && !d?.low));
      this.act = d ? { n: act.n, clip: act.clip, name, d, upper: !!upper, t: act.t, sec: act.sec || info.sec || 1, loop: !!act.loop, hold: !!act.hold, age: 0, inSec: d.in ?? (quick ? FEEL.hitInSec : d.from ? 0.12 : FEEL.actInSec), seat: a.seat } : null;
      if (this.act && d.full && kind === 'sit' && !d.any) this.act.upper = true;
      if (this.act && kind === 'lie' && !d.full) this.act = null;
      this.actW = this.snap && act.t > 0.1 ? 1 : 0;
      if (this.snap && act.done) this.actW = 1;
      this.partner = d?.pair ? this.findPartner(a) : 0;
    }
    const A = this.act;
    if (!A) return;
    const live = act && act.n === A.n;
    if (live) { A.t = act.t; A.age += dt; A.done = act.done; }
    else if (!A.ending) { A.ending = true; }
    if (A.ending) { A.age += dt; this.actW -= dt / (A.d.out ?? FEEL.actOutSec); if (this.actW <= 0) { this.act = null; this.actW = 0; return; } }
    else this.actW = Math.min(1, this.actW + dt / Math.max(0.01, A.inSec));
    const d = A.d, u = clamp(A.t / A.sec, 0, 1);
    let w = ease(this.actW);
    if (!A.hold && !A.loop && !(d.stay && !A.upper)) { const o = Math.min(0.4, ((d.out ?? FEEL.actOutSec) * (act?.rate || 1)) / A.sec); w *= 1 - smooth(1 - o, 1, u); }
    if (w <= 0.001) return;
    const upper = A.upper || (this.moveW > 0.5 && !d.full && !d.ground);
    const t = A.loop ? A.age : A.t;
    const seat = a.seat ?? A.seat; this.inAct = true;
    this.build(d, A.name, t, u, seat === a.seat ? a : Object.assign(Object.create(a), { seat }), upper ? A : null); this.inAct = false;
    const c = this.c; this.rig.get(this.actPose);
    if (w > 0.3) this.actBusy = c.busy | (d.src && !d.fn ? 3 : 0);
    for (let s = 0; s < 2; s++) this.used[s] = d.src || d.busy & (1 << s) ? w : Math.min(1, c.used[s] * 3) * w;
    this.actLook = mix(1, c.look, w); this.takeFace(w); this.actCuffed = !!d.cuffed;
    if (c.air) this.air = true;
    if (d.latch && u > 0.5 && !A.latched) { A.latched = true; this.latch = { on: d.latch > 0, was: !!a.marks?.shades }; }
    this.out.blend(this.actPose, w, upper ? UPPER_FULL : null);
    if (!upper) this.fullW = w;
    if (d.down) this.lying = d.front ? 'front' : 'back';
    if (d.from && u > 0.8) this.lying = null;
  }
  // Distance to whoever stands in front, for hugs, kisses and handshakes.
  findPartner(a) {
    const g = this.ctx?.g; if (!g?.actors || !a.pos) return 0; let best = 0;
    for (const o of g.actors.values()) {
      if (o === a || o.creature || o.gone || !o.visible || o.ride?.socket) continue;
      this.toLocal(v, o.pos, a); const d = Math.hypot(v[0], v[2]);
      if (v[2] > 0.2 && d < 1.6 && Math.abs(v[0]) < d * 0.6 && (!best || d < best)) best = d;
    }
    return best;
  }

  // ------------------------------------------------------------ procedural life
  live(dt, a, kind, free, d) {
    const c = this.c, r = this.rig, m = this.m, t = this.t, still = 1 - this.moveW;
    const up = kind === 'stand' || kind === 'low';
    // posture of this person
    const pk = (up ? 1 : kind === 'sit' ? 0.6 : 0) * free * (d.posture ?? 1);
    if (pk > 0.01) {
      if (m.slouch || m.chest) c.spine(((m.slouch || 0) - (m.chest || 0)) * pk, 0, (m.tilt || 0) * pk);
      if (m.chin || m.cock) c.head(-(m.chin || 0) * pk - (m.slouch || 0) * 0.6 * pk, 0, (m.cock || 0) * pk);
      if (m.shoulders) c.shrug(m.shoulders * pk, (m.round || 0) * pk);
      const wide = (m.arms || 0) + c.wide * 2.2;
      if (wide && up) for (let s = 0; s < 2; s++) if (!(c.busy & (1 << s))) c.arm(s, 0, wide * pk);
      if (m.swagger && this.moveW > 0.1) { const ph = this.phase * Math.PI * 2; c.spine(0, Math.sin(ph) * m.swagger * this.moveW, Math.cos(ph) * m.swagger * 0.5 * this.moveW); }
    }
    // breathing
    if (FEEL.on.breathe) {
      const rate = (m.breath || 1) * (this.exert = damp(this.exert || 0, this.speed > 3 ? 1 : 0, this.speed > 3 ? 0.5 : 0.1, dt)) * 1.2 + (m.breath || 1);
      this.br = (this.br || 0) + (dt / FEEL.breathSec) * rate * Math.PI * 2;
      const b = Math.sin(this.br) * FEEL.breathRad * (1 + this.exert * 1.5) * (kind === 'lie' ? 1.5 : 1);
      r.bend(B.chest, -b, 0, 0, B.spine); r.bend(B.upperChest, -b * 0.6, 0, 0, B.chest); r.bend(B.neck, b * 1.2, 0, 0, B.upperChest);
      if (up) c.shrug(b * 0.8);
      this.breath = Math.sin(this.br);
    }
    // weight shifts
    if (FEEL.on.shift && kind === 'stand' && still > 0.5 && free > 0.5 && !d.fn) {
      if ((this.shiftT -= dt) < 0) { this.shiftT = FEEL.shiftEverySec * (0.6 + this.r() * 0.8); this.shiftTo = (this.shiftTo > 0 ? -1 : 1) * (0.5 + this.r() * 0.5); }
      this.shift = damp(this.shift, this.shiftTo, 1.8, dt);
      const s = this.shift * still * free;
      if (Math.abs(s) > 0.01) { c.hips(s * FEEL.shiftM, -0.006, 0, 0, 0, -s * 0.03); c.settle(); c.spine(0, 0, s * 0.04); }
    }
    // speech moves the head
    if (this.talkW > 0.05 || a.line) {
      const e = (this.energy || 0) * (a.line ? 1 : 0.3), k = (this.talkK || 0.7) * free;
      const q = a.line?.lips ? 0.5 : 1;
      c.head((wobble(t * 5, this.seed) * 0.05 * e * k + 0.02 * e) * q, wobble(t * 2.2, this.seed + 3) * 0.07 * k * (a.line ? 1 : 0) * q, wobble(t * 1.7, this.seed + 7) * 0.05 * k * q);
    }
    // stressed words and a listener's nods
    const P = this.perform;
    if (P && free > 0.05 && (Math.abs(P.nod) + Math.abs(P.tilt) + Math.abs(P.turn)) > 1e-3) { const k = Math.min(1.3, (this.talkK || 0.7) + 0.3) * free; c.head(P.nod * k, P.turn * k, P.tilt * k); }
    // beat from a rhythm game
    const beat = a.data?.beat;
    if (beat !== undefined) { if (beat !== this.beat) { this.beat = beat; this.beatT = 0; } this.beatT += dt; if (this.beatT < 1) { const p = Math.exp(-this.beatT * 9); c.head(0.12 * p); c.spine(0.04 * p); } }
  }

  // Hands that hold something.
  carry(dt, a, kind, free) {
    const c = this.c;
    for (let s = 0; s < 2; s++) {
      const id = a.hands?.[SIDE[s].s] || null;
      if (id) this.held[s] = id;
      const H = this.held[s] && holdOf(this.held[s]);
      const ok = id && !(c.busy & (1 << s)) && kind !== 'lie' && !a.marks?.cuffs;
      this.holdW[s] = this.snap ? (ok ? 1 : 0) : damp(this.holdW[s], ok ? 1 : 0, 8, dt);
      if (id && H) c.grip(s, H.g, 1);
      if (!H || this.holdW[s] < 0.01) { if (!id) this.held[s] = null; continue; }
      const w = this.holdW[s] * (0.3 + 0.7 * free);
      if (id === 'phone' && kind === 'sit' && this.ctx?.g?.line?.phone) this.phoneHold = 4;
      if (id === 'phone' && this.phoneHold > 0) { this.phoneHold -= dt; c.w = w; phoneUp(c, s, this.t); c.w = 1; continue; }
      const bob = Math.sin(this.phase * Math.PI * 4) * 0.008 * this.moveW, low = kind === 'sit' ? -0.05 : 0;
      if (H.both) {
        if (!c.busy && !a.hands?.[SIDE[1 - s].s]) bothHands(c, s, H, w, bob + low);
        else if (H.up) c.reach(s, 'c', 0.17, -0.3 + bob + low, 0.3, { f: ONE_UP.f, n: ONE_UP.n, w });
        else c.reach(s, 'c', 0.15, -0.3 + bob + low, 0.3, { f: ONE_FLAT.f, n: ONE_FLAT.n, w });
      } else if (H.at) c.reach(s, 'c', H.at[0], H.at[1] + bob + low, H.at[2], { f: H.f, n: H.n, e: H.e, w: w * (H.w ?? 1) });
      else if (H.hang && kind !== 'sit') c.arm(s, 0.05 * w, (H.out || 0.12) * w);
    }
    const bw = a.marks?.carrier && kind !== 'lie' && !(c.busy & 1) && free > 0.5 && !a.hands?.L ? 1 : 0;
    this.babyW = this.snap ? bw : damp(this.babyW, bw, 5, dt);
    if (this.babyW > 0.02 && this.chestAt) { const p = this.chestAt, m = p.baby || BABY_SIZE; this.rig.at(v2, B.upperChest, p[0] + m.w + 0.035, p[1] + 0.13, p[2] + 0.02); c.solveHand(0, 'c', v2[0], v2[1], v2[2], BABY, this.babyW); }
  }

  gaze(dt, a, ctx, kind, allow) {
    const r = this.rig, F = this.F;
    let target = FEEL.on.look && a.gazePoint ? a.gazePoint() : null, k = 1;
    // notice whoever is talking nearby, or the player
    if (!target && FEEL.on.notice && ctx.g && kind !== 'lie' && !a.line && this.detail > 0) {
      const g = ctx.g, sp = g.line?.body;
      let who = sp && sp !== a && !sp.gone ? sp : null;
      if (!who && g.me && g.me !== a && !a.leader && this.moveW < 0.2 && (this.pick % 3)) who = g.me;
      if (who && who.pos && a.pos) { const d = Math.hypot(who.pos[0] - a.pos[0], who.pos[2] - a.pos[2]); if (d < FEEL.noticeM && d > 0.3) { target = who.eye; k = sp ? 0.85 : 0.6; } }
    }
    let yaw = 0, pitch = 0, w = 0;
    r.at(v, B.head, F.eye[0], F.eye[1], F.eye[2]);
    if (target && allow > 0.01 && kind !== 'lie') {
      this.toLocal(v2, target, a);
      // in the chest's frame
      qinvrot(v3, 0, r.wq, B.upperChest * 4, v2[0] - v[0], v2[1] - v[1], v2[2] - v[2]);
      yaw = Math.atan2(v3[0], v3[2]); pitch = Math.atan2(v3[1], Math.hypot(v3[0], v3[2]));
      if (Math.abs(yaw) < FEEL.lookGiveUpRad || (a.gaze && Math.abs(yaw) < 2.8)) w = allow * k;
    }
    const lim = kind === 'sit' ? 1.35 : FEEL.lookMaxYawRad;
    const ty = clamp(yaw, -lim, lim) * w, tp = clamp(pitch, -FEEL.lookMaxPitchRad, FEEL.lookMaxPitchRad) * w;
    const rate = FEEL.lookPerSec * (this.m.glance || 1);
    if (this.snap) { this.yaw = ty; this.pitch = tp; this.lookW = w; this.gyaw = yaw; this.gpitch = pitch; }
    else {
      // on a large shift the eyes go first and the head follows
      if (Math.abs(ty - (this.aim ?? ty)) > 0.35) this.lag = FEEL.lookLagSec;
      this.lag = Math.max(0, (this.lag || 0) - dt);
      const k = this.lag > 0 ? 0.15 : 1;
      this.yaw = damp(this.yaw, ty, rate * k, dt); this.pitch = damp(this.pitch, tp, rate * k, dt); this.lookW = damp(this.lookW, w, rate * k, dt);
    }
    this.aim = ty;
    // where the head points now, relative to the chest
    qrot(v3, 0, r.wq, B.head * 4, 0, 0, 1); qinvrot(v3, 0, r.wq, B.upperChest * 4, v3[0], v3[1], v3[2]);
    const cy = Math.atan2(v3[0], v3[2]), cp = Math.asin(clamp(v3[1], -1, 1));
    if (this.lookW > 0.005) {
      const hy = this.yaw * 0.85, hp = this.pitch * 0.75;
      const dy = (hy - cy * this.lookW * 0.8), dp = hp - cp * this.lookW * 0.6;
      const body = kind === 'stand' ? 0.25 * smooth(0.3, 1.2, Math.abs(dy)) : 0.15;
      if (body > 0.01) { r.bend(B.chest, 0, dy * body * 0.5, 0, B.spine); r.bend(B.upperChest, 0, dy * body * 0.5, 0, B.chest); }
      const rest = dy * (1 - body);
      r.bend(B.neck, -dp * 0.4, rest * 0.4, 0, B.upperChest);
      r.bend(B.head, -dp * 0.6, rest * 0.6, 0, B.neck);
    }
    // eyes cover the remainder
    let ey = 0, ep = 0;
    if (w > 0) {
      r.at(v, B.head, F.eye[0], F.eye[1], F.eye[2]);
      qinvrot(v3, 0, r.wq, B.head * 4, v2[0] - v[0], v2[1] - v[1], v2[2] - v[2]);
      ey = clamp(Math.atan2(v3[0], v3[2]), -FEEL.eyeMaxRad, FEEL.eyeMaxRad); ep = clamp(Math.atan2(v3[1], Math.hypot(v3[0], v3[2])), -0.35, 0.35);
    }
    this.eyeDist = w > 0 ? Math.hypot(v3[0], v3[1], v3[2]) : 0; this.eyeOn = w > 0 && this.eyeDist < 4 && !(Array.isArray(a.gaze) && !a.line);
    this.eyeYaw = this.snap ? ey : damp(this.eyeYaw, ey, FEEL.eyePerSec, dt); this.eyePitch = this.snap ? ep : damp(this.eyePitch, ep, FEEL.eyePerSec, dt);
  }
  toLocal(o, p, a) {
    const dx = p[0] - a.pos[0], dz = p[2] - a.pos[2], s = Math.sin(a.heading || 0), c = Math.cos(a.heading || 0);
    o[0] = dx * c - dz * s; o[1] = p[1] - a.pos[1]; o[2] = dx * s + dz * c; return o;
  }
  eyes(dx, dy) {
    // the eyes converge on what they look at
    const v = this.eyeDist > 0 ? Math.min(0.08, (this.F.head?.eye?.[0] || 0.032) / Math.max(this.eyeDist, 0.3)) : 0.01;
    for (const S of SIDE) qeuler(this.rig.q, S.eye * 4, -(this.eyePitch + dy), this.eyeYaw + dx - S.sg * v, 0);
  }

  reachFor(dt, a) {
    for (let s = 0; s < 2; s++) {
      const t = a.reach?.[SIDE[s].s];
      if (t) { const p = Array.isArray(t) ? t : t.pos || t.eye; if (p) this.toLocal(this.reachP[s], p, a); }
      this.reachW[s] = this.snap ? (t ? 1 : 0) : damp(this.reachW[s], t ? 1 : 0, FEEL.reachPerSec, dt);
      if (this.reachW[s] > 0.01) { const p = this.reachP[s]; this.c.solveHand(s, 'w', p[0], p[1], p[2], REACH, ease(this.reachW[s])); }
    }
  }

  ground(dt, a, ctx) {
    const r = this.rig, F = this.F, s_ = Math.sin(a.heading || 0), c_ = Math.cos(a.heading || 0); let low = 0;
    for (let s = 0; s < 2; s++) {
      const f = SIDE[s].foot * 3, x = r.wp[f], z = r.wp[f + 2];
      const wx = a.pos[0] + x * c_ + z * s_, wz = a.pos[2] - x * s_ + z * c_;
      let g = ctx.ground(wx, a.pos[1] + 0.3, wz); g = typeof g === 'number' ? g - a.pos[1] : 0;
      if (!(Math.abs(g) <= FEEL.footMaxStepM)) g = 0;
      this.footY[s] = this.snap ? g : damp(this.footY[s], g, FEEL.footPerSec, dt); low = Math.min(low, this.footY[s]);
    }
    const f0 = B.footL * 3, f1 = B.footR * 3;
    if (Math.abs(this.footY[0]) < 0.005 && Math.abs(this.footY[1]) < 0.005) {
      // keep soles out of the floor
      for (let s = 0; s < 2; s++) { const f = SIDE[s].foot * 3; if (r.wp[f + 1] < F.ankle * 0.8) r.nudge(s, true, r.wp[f], F.ankle * 0.8, r.wp[f + 2]); }
      return;
    }
    v[0] = r.wp[f0]; v[1] = r.wp[f0 + 1]; v[2] = r.wp[f0 + 2]; v2[0] = r.wp[f1]; v2[1] = r.wp[f1 + 1]; v2[2] = r.wp[f1 + 2];
    r.wp[1] += low; r.fk(0, NT);
    r.nudge(0, true, v[0], Math.max(v[1], F.ankle * 0.8) + this.footY[0], v[2]); r.nudge(1, true, v2[0], Math.max(v2[1], F.ankle * 0.8) + this.footY[1], v2[2]);
  }

  // Hair, loose cloth and bellies lag behind.
  secondary(dt, a) {
    const r = this.rig; if (!FEEL.on.sway || dt <= 0) return;
    const h = B.head * 3, s_ = Math.sin(a.heading || 0), c_ = Math.cos(a.heading || 0), p = a.pos || [0, 0, 0];
    const x = p[0] + r.wp[h] * c_ + r.wp[h + 2] * s_, y = p[1] + r.wp[h + 1], z = p[2] - r.wp[h] * s_ + r.wp[h + 2] * c_;
    if (this.prevHead && !a.ride) {
      const dx = x - this.prevHead[0], dy = y - this.prevHead[1], dz = z - this.prevHead[2];
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 1) {
        const lx = dx * c_ - dz * s_, lz = dx * s_ + dz * c_, S = this.sway, V = this.swayV, n = dt > 0.034 ? 3 : 1, st = dt / n;
        S[0] -= lx * 0.5; S[1] -= dy * 0.6; S[2] -= lz * 0.5;
        for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { V[j] += (-S[j] * FEEL.swayStiffness - V[j] * FEEL.swayDamping) * st; S[j] = clamp(S[j] + V[j] * st, -FEEL.swayMaxM, FEEL.swayMaxM); }
      }
    }
    this.prevHead = this.prevHead || [0, 0, 0]; this.prevHead[0] = x; this.prevHead[1] = y; this.prevHead[2] = z;
    qinvrot(v, 0, r.wq, h / 3 * 4, this.sway[0], this.sway[1], this.sway[2]);
    qeuler(r.q, B.hair * 4, v[2] * 4, 0, -v[0] * 4);
    qeuler(r.q, B.belly * 4, -this.sway[1] * 1.5 + (this.breath || 0) * 0.01, 0, 0);
  }
}
const UPPER_FULL = mask(i => (i === 0 || i >= B.thighL ? 0 : 1));
const REACH = { g: 'open' };
const ONE_UP = { f: [-0.3, 0, 1], n: [-1, 0, -0.2] }, ONE_FLAT = { f: [-0.5, 0.4, 1], n: [-0.3, 1, -0.5] };
const BABY = { f: [-0.45, 0.1, 1], n: [-1, 0.3, -0.3], g: 'relax', e: [0.8, -1, -0.3] }, BABY_SIZE = { w: 0.085 };

export function talkStyle(l) {
  switch (l.mood) {
    case 'excited': case 'giddy': case 'triumphant': case 'urgent': case 'surprised': case 'awed': case 'joking': return 'excited';
    case 'angry': case 'furious': case 'shouting': case 'annoyed': case 'menacing': case 'exasperated': return 'angry';
    case 'anxious': case 'panicked': case 'scared': case 'awkward': case 'sheepish': case 'confused': return 'nervous';
    case 'sad': case 'desperate': case 'pleading': case 'pained': case 'weary': return 'sad';
    case 'calm': case 'warm': case 'tender': case 'deadpan': case 'whispering': case 'cold': return 'calm';
    case 'smug': case 'proud': case 'sarcastic': case 'determined': return 'proud';
    case 'drunk': return 'drunk';
    case 'singing': return 'sing';
    default: return 'talk';
  }
}
